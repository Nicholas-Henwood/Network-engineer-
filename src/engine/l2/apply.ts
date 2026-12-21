/**
 * Changing a switch's configuration. Each change is data, so the CLI, faults and mission set-up
 * all go through the same rules. The running configuration is what the switch uses now; the
 * startup configuration is what it loads when it powers up or reloads.
 */
import { hash32 } from '../core/prng';
import { err, ok, type Result } from '../core/result';
import { parseIp } from '../net/address';
import type {
  DeviceState,
  EngineState,
  SwitchAccess,
  SwitchConfig,
  SwitchL2,
  SwitchportConfig,
} from '../types';
import {
  defaultL2,
  defaultPort,
  DEFAULT_VLAN,
  isSwitch,
  PRIORITY_STEP,
  sviVlan,
  VLAN_MAX,
  vlanExists,
} from './config';

export const FACTORY_HOSTNAME = 'switch';
export const GROUP_MAX = 64;
export const SECRET_MIN = 8;

export type ConfigChange =
  /** Create a VLAN, or rename one. */
  | { kind: 'vlan'; vlan: number; name?: string }
  | { kind: 'no-vlan'; vlan: number }
  | { kind: 'switchport'; port: string; set: Partial<SwitchportConfig> }
  | { kind: 'stp'; enabled?: boolean; priority?: number }
  /** The switch keeps one management address, so a new one replaces the old. */
  | { kind: 'address'; vlan: number; addr: string; prefix: number }
  | { kind: 'no-address'; vlan: number }
  | { kind: 'user'; name: string; secret: string }
  | { kind: 'keys' }
  | { kind: 'ssh'; on: boolean }
  | { kind: 'console-login'; on: boolean };

export const secretHash = (user: string, secret: string): string =>
  hash32(`${user}/${secret}`).toString(16);

export function accessOf(d: DeviceState): SwitchAccess {
  return d.access ?? { user: null, keys: false, ssh: false, consoleLogin: false };
}

function validVlan(v: number): boolean {
  return Number.isInteger(v) && v >= 1 && v <= VLAN_MAX;
}

export function applyChange(st: EngineState, d: DeviceState, c: ConfigChange): Result {
  if (!isSwitch(d)) return err('not-a-switch');
  const l2 = (): SwitchL2 => (d.l2 ??= defaultL2());
  switch (c.kind) {
    case 'vlan': {
      if (!validVlan(c.vlan)) return err('bad-vlan');
      if (c.vlan === DEFAULT_VLAN) return c.name === undefined ? ok() : err('default-vlan');
      const old = l2().vlans[String(c.vlan)]?.name;
      const name = c.name ?? old ?? `VLAN${String(c.vlan).padStart(4, '0')}`;
      l2().vlans[String(c.vlan)] = { name };
      return ok();
    }
    case 'no-vlan':
      if (c.vlan === DEFAULT_VLAN) return err('default-vlan');
      if (!vlanExists(d, c.vlan)) return err('unknown-vlan');
      delete l2().vlans[String(c.vlan)];
      return ok();
    case 'switchport': {
      if (!d.ports[c.port]) return err('unknown-port');
      const next = { ...(d.l2?.ports[c.port] ?? defaultPort()), ...c.set };
      const vlans = [next.access, next.native, ...(next.allowed ?? [])];
      if (!vlans.every(validVlan)) return err('bad-vlan');
      if (next.group !== null && (next.group < 1 || next.group > GROUP_MAX))
        return err('bad-group');
      // An access port's VLAN is created if the switch doesn't have it yet.
      if (c.set.access !== undefined && !vlanExists(d, c.set.access))
        applyChange(st, d, { kind: 'vlan', vlan: c.set.access });
      const ports = l2().ports;
      // Members of a group share one set-up, or the group would not work as one link.
      const members =
        next.group === null
          ? []
          : Object.keys(ports).filter((p) => p !== c.port && ports[p]?.group === next.group);
      if (c.set.group !== undefined) {
        const first = ports[members[0] ?? ''];
        ports[c.port] = first ? { ...first } : next;
      } else for (const p of [c.port, ...members]) ports[p] = { ...next };
      return ok();
    }
    case 'stp':
      if (c.priority !== undefined) {
        if (c.priority < 0 || c.priority > 61440 || c.priority % PRIORITY_STEP !== 0)
          return err('bad-priority');
        l2().stp.priority = c.priority;
      }
      if (c.enabled !== undefined) l2().stp.enabled = c.enabled;
      return ok();
    case 'address': {
      const ip = parseIp(c.addr);
      if (ip === null || c.prefix < 1 || c.prefix > 30) return err('bad-address');
      const span = 2 ** (32 - c.prefix);
      // The first address names the network and the last is its broadcast address.
      if (ip % span === 0 || ip % span === span - 1) return err('bad-address');
      const taken = Object.values(st.devices).some(
        (x) => x.id !== d.id && x.ips.some((i) => i.addr === c.addr),
      );
      if (taken) return err('address-in-use');
      if (!validVlan(c.vlan)) return err('bad-vlan');
      d.ips = [{ iface: `Vlan${c.vlan}`, addr: c.addr, prefix: c.prefix }];
      d.arp = {};
      return ok();
    }
    case 'no-address':
      d.ips = d.ips.filter((i) => sviVlan(i.iface) !== c.vlan);
      return ok();
    case 'user':
      if (c.secret.length < SECRET_MIN) return err('weak-secret');
      d.access = {
        ...accessOf(d),
        user: { name: c.name, secretHash: secretHash(c.name, c.secret) },
      };
      return ok();
    case 'keys':
      d.access = { ...accessOf(d), keys: true };
      return ok();
    case 'ssh':
      if (c.on && !accessOf(d).keys) return err('no-keys');
      d.access = { ...accessOf(d), ssh: c.on };
      return ok();
    case 'console-login':
      // Asking for a login nobody has would lock everyone out.
      if (c.on && !accessOf(d).user) return err('no-user');
      d.access = { ...accessOf(d), consoleLogin: c.on };
      return ok();
  }
}

/** The configuration a device is running now, as a copy. */
export function runningConfig(d: DeviceState): SwitchConfig {
  const ports: SwitchConfig['ports'] = {};
  for (const [name, p] of Object.entries(d.ports))
    ports[name] = { adminUp: p.adminUp, description: p.description };
  const cfg: SwitchConfig = { hostname: d.hostname, ports, ips: d.ips };
  if (d.l2) cfg.l2 = d.l2;
  if (d.access) cfg.access = d.access;
  return JSON.parse(JSON.stringify(cfg)) as SwitchConfig;
}

/** Load the startup configuration, or the factory settings if none was saved. */
export function loadStartup(d: DeviceState): void {
  const cfg = d.startup ? (JSON.parse(JSON.stringify(d.startup)) as SwitchConfig) : null;
  d.hostname = cfg?.hostname ?? FACTORY_HOSTNAME;
  for (const [name, p] of Object.entries(d.ports)) {
    p.adminUp = cfg?.ports[name]?.adminUp ?? true;
    p.description = cfg?.ports[name]?.description ?? '';
  }
  // Startup configurations saved before addresses were part of them leave the address alone.
  d.ips = cfg ? (cfg.ips ?? d.ips) : [];
  delete d.l2;
  delete d.access;
  if (cfg?.l2) d.l2 = cfg.l2;
  if (cfg?.access) d.access = cfg.access;
  d.arp = {};
  d.macTable = {};
}

/** Switches that have just powered up load their startup configuration. */
export function bootSwitches(st: EngineState, wasOn: ReadonlySet<string>): boolean {
  let any = false;
  for (const d of Object.values(st.devices)) {
    if (!d.powered || wasOn.has(d.id) || !isSwitch(d)) continue;
    loadStartup(d);
    any = true;
  }
  return any;
}

/** What two linked ports disagree on, if anything. */
export type Mismatch = 'mode' | 'access-vlan' | 'native-vlan' | 'allowed-vlans';

export function mismatch(a: SwitchportConfig, b: SwitchportConfig): Mismatch | null {
  if (a.mode !== b.mode) return 'mode';
  if (a.mode === 'access') return a.access === b.access ? null : 'access-vlan';
  if (a.native !== b.native) return 'native-vlan';
  const key = (p: SwitchportConfig) => (p.allowed ? [...p.allowed].sort().join() : 'all');
  return key(a) === key(b) ? null : 'allowed-vlans';
}
