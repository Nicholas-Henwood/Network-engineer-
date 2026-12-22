/** What the switch shell prints about layer 2, transceivers and its own configuration. */
import { mismatch, accessOf } from '../l2/apply';
import {
  channelName,
  isSwitch,
  l2Config,
  portConfig,
  sviVlan,
  vlansOf,
  defaultPort,
} from '../l2/config';
import { exits, fabricOf, isBlocked } from '../l2/fabric';
import type { DeviceState, SwitchConfig, SwitchportConfig } from '../types';
import { columns, shortIface, wrapList } from './format';
import { dataPorts, deviceOf, lines, vlanRanges } from './shared';
import type { CliContext, CliResult } from './types';

const switchPorts = (ctx: CliContext) =>
  dataPorts(ctx.engine, ctx.session.device).filter((p) => p.role === 'network');

export function vlanColumn(p: SwitchportConfig): string {
  return p.mode === 'trunk' ? 'trunk' : String(p.access);
}

export function showVlanBrief(ctx: CliContext): CliResult {
  const d = deviceOf(ctx);
  const vlans = vlansOf(d).map((v) => ({
    v,
    name: v === 1 ? 'default' : (d.l2?.vlans[String(v)]?.name ?? ''),
  }));
  const nameW = Math.max(7, ...vlans.map((x) => x.name.length));
  const widths = [4, nameW, 6];
  const head = columns([['VLAN', 'Name', 'Status', 'Ports']], widths)[0] ?? '';
  const indent = ' '.repeat(head.indexOf('Ports'));
  const text = [head];
  for (const { v, name } of vlans) {
    const ports = switchPorts(ctx)
      .filter((p) => {
        const c = portConfig(d, p.name);
        return c.mode === 'access' && c.access === v;
      })
      .map((p) => shortIface(p.name));
    const wrapped = wrapList(ports, 48);
    text.push(columns([[String(v), name, 'active', wrapped[0] ?? '']], widths)[0] ?? '');
    text.push(...wrapped.slice(1).map((l) => indent + l));
  }
  const lost = switchPorts(ctx).filter((p) => {
    const c = portConfig(d, p.name);
    return c.mode === 'access' && !vlansOf(d).includes(c.access);
  });
  if (lost.length)
    text.push(
      `Ports in a VLAN that does not exist: ${lost.map((p) => shortIface(p.name)).join(', ')}`,
    );
  return lines(...text);
}

const MISMATCH = {
  mode: 'far end is an access port',
  'access-vlan': 'far end is in another VLAN',
  'native-vlan': 'native VLAN differs at the far end',
  'allowed-vlans': 'allowed VLANs differ at the far end',
} as const;

export function showInterfacesTrunk(ctx: CliContext): CliResult {
  const d = deviceOf(ctx);
  const f = fabricOf(ctx.engine.state);
  const rows = [['Port', 'State', 'Native', 'Allowed VLANs', 'Far end']];
  for (const p of switchPorts(ctx)) {
    const c = portConfig(d, p.name);
    if (c.mode !== 'trunk') continue;
    const out = exits(f, d.id).find((x) => x.near.ports.includes(p.name));
    const far = out ? ctx.engine.device(out.far.device) : undefined;
    let note = '-';
    if (far && !isSwitch(far)) note = 'not a switch';
    else if (far) {
      const m = mismatch(c, portConfig(far, out?.far.ports[0] ?? ''));
      note = m ? MISMATCH[m] : `${far.hostname}, matches`;
    }
    rows.push([
      shortIface(p.name),
      out ? 'up' : 'down',
      String(c.native),
      c.allowed ? vlanRanges(c.allowed) || 'none' : 'all',
      note,
    ]);
  }
  if (rows.length === 1) return lines('No trunk ports are configured.');
  return lines(...columns(rows, [7, 5, 6, 16]));
}

export function showSpanningTree(ctx: CliContext): CliResult {
  const d = deviceOf(ctx);
  const { stp } = l2Config(d);
  if (!stp.enabled)
    return lines(
      'Spanning tree is off on this switch.',
      'If a loop is patched, nothing here blocks it.',
    );
  const f = fabricOf(ctx.engine.state);
  const root = ctx.engine.device(f.roots[d.id] ?? d.id) ?? d;
  const rows = [['Port', 'Role', 'State']];
  for (const x of exits(f, d.id)) {
    const s = f.stp[`${d.id}:${x.near.ports[0] ?? ''}`];
    if (s) rows.push([shortIface(x.near.iface), s.role, s.state]);
  }
  return lines(
    'Spanning tree is on (rapid).',
    `This switch: priority ${stp.priority}, address ${d.macs['Vlan1'] ?? ''}`,
    root.id === d.id
      ? 'Root bridge: this switch'
      : `Root bridge: priority ${l2Config(root).stp.priority}, address ${root.macs['Vlan1'] ?? ''}`,
    '',
    ...(rows.length > 1 ? columns(rows, [13, 10]) : ['No ports have a link.']),
  );
}

/** State of one member port in its group. */
export function memberState(ctx: CliContext, port: string): 'active' | 'suspended' | 'down' {
  const d = deviceOf(ctx);
  const f = fabricOf(ctx.engine.state);
  if (f.suspended.includes(`${d.id}:${port}`)) return 'suspended';
  return exits(f, d.id).some((x) => x.near.ports.includes(port)) ? 'active' : 'down';
}

export function showEtherchannel(ctx: CliContext): CliResult {
  const d = deviceOf(ctx);
  const groups = new Map<number, string[]>();
  for (const p of switchPorts(ctx)) {
    const g = portConfig(d, p.name).group;
    if (g !== null) groups.set(g, [...(groups.get(g) ?? []), p.name]);
  }
  if (!groups.size) return lines('No link aggregation groups are configured.');
  const rows = [['Group', 'Interface', 'State', 'Members']];
  for (const [g, ports] of [...groups].sort(([a], [b]) => a - b)) {
    const states = ports.map((p) => ({ p, s: memberState(ctx, p) }));
    rows.push([
      String(g),
      shortIface(channelName(g)),
      states.some((x) => x.s === 'active') ? 'up' : 'down',
      states.map((x) => `${shortIface(x.p)} (${x.s})`).join(', '),
    ]);
  }
  const text = columns(rows, [5, 13, 5]);
  if (rows.some((r) => r[3]?.includes('suspended')))
    text.push('Suspended: the far end of that link is not in a matching LACP group.');
  return lines(...text);
}

const dbm = (n: number | null): string => (n === null ? 'none' : n.toFixed(1));

export function showTransceivers(ctx: CliContext): CliResult {
  const d = deviceOf(ctx);
  const rows = [['Port', 'Transceiver', 'Tx dBm', 'Tx min', 'Rx dBm', 'Rx min', 'State']];
  for (const p of switchPorts(ctx)) {
    if (p.kind !== 'sfp-cage') continue;
    const r = ctx.engine.opticReadings(`${d.id}:${p.name}`);
    if (!r) continue;
    const state = [
      ...(r.txLow ? ['Tx LOW'] : []),
      ...(r.rxDbm === null ? ['no light'] : r.rxLow ? ['Rx LOW'] : []),
    ];
    rows.push([
      shortIface(p.name),
      r.model.short ?? r.model.id,
      dbm(r.txDbm),
      dbm(r.model.txMinDbm),
      dbm(r.rxDbm),
      dbm(r.model.rxMinDbm),
      state.join(', ') || 'ok',
    ]);
  }
  if (rows.length === 1) return lines('No transceivers are fitted.');
  return lines(...columns(rows, [7, 11, 6, 6, 6, 6]));
}

/** One line per port with a link: the quickest way to see where traffic is going. */
export function showCounters(ctx: CliContext): CliResult {
  const d = deviceOf(ctx);
  const rows = [['Port', 'In frames', 'In broadcasts', 'Out frames', 'CRC']];
  for (const p of dataPorts(ctx.engine, d.id)) {
    const c = d.ports[p.name]?.counters;
    if (!c || !ctx.engine.link(`${d.id}:${p.name}`)?.up) continue;
    rows.push([
      shortIface(p.name),
      String(c.rxFrames),
      String(c.rxBroadcast),
      String(c.txFrames),
      String(c.crc),
    ]);
  }
  if (rows.length === 1) return lines('No interfaces have a link.');
  return lines(...columns(rows, [7, 13, 13, 13]));
}

export function showIpInterfaces(ctx: CliContext): CliResult {
  const d = deviceOf(ctx);
  if (!d.ips.length) return lines('No IP address is configured on this switch.');
  const rows = d.ips.map((ip) => {
    const v = sviVlan(ip.iface) ?? 1;
    const f = fabricOf(ctx.engine.state);
    // A VLAN interface is up when the VLAN exists and a port with a link carries it.
    const up =
      vlansOf(d).includes(v) &&
      exits(f, d.id).some((x) => {
        const c = portConfig(d, x.near.ports[0] ?? '');
        if (isBlocked(f, x.near)) return false;
        return c.mode === 'access' ? c.access === v : !c.allowed || c.allowed.includes(v);
      });
    return [ip.iface, `${ip.addr}/${ip.prefix}`, up ? 'up' : 'down'];
  });
  return lines(...columns([['Interface', 'Address', 'State'], ...rows], [9, 18]));
}

export function showSsh(ctx: CliContext): CliResult {
  const a = accessOf(deviceOf(ctx));
  return lines(
    `SSH: ${a.ssh ? 'on, version 2' : 'off'}`,
    `Encryption keys: ${a.keys ? 'created' : 'none'}`,
    `Local user: ${a.user?.name ?? 'none'}`,
  );
}

// ---------------------------------------------------------------------------
// Configuration as text
// ---------------------------------------------------------------------------

function portText(p: SwitchportConfig): string[] {
  const def = defaultPort();
  const text: string[] = [];
  if (p.mode === 'trunk') {
    text.push(' switchport mode trunk');
    if (p.native !== def.native) text.push(` switchport trunk native vlan ${p.native}`);
    if (p.allowed) text.push(` switchport trunk allowed vlan ${vlanRanges(p.allowed) || 'none'}`);
  } else if (p.access !== def.access) text.push(` switchport access vlan ${p.access}`);
  if (p.group !== null) text.push(` channel-group ${p.group} mode active`);
  return text;
}

export function configText(d: DeviceState, cfg: SwitchConfig, title: string): string[] {
  const text = [`! ${title}, ${cfg.hostname}`, '!', `hostname ${cfg.hostname}`, '!'];
  const a = cfg.access;
  if (a?.user) text.push(`username ${a.user.name} secret ********`);
  if (a?.keys) text.push('! encryption keys created');
  if (a?.ssh) text.push('ip ssh');
  if (a?.user || a?.keys || a?.ssh) text.push('!');
  const stp = cfg.l2?.stp;
  if (stp && !stp.enabled) text.push('no spanning-tree', '!');
  else if (stp && stp.priority !== 32768) text.push(`spanning-tree priority ${stp.priority}`, '!');
  for (const [v, { name }] of Object.entries(cfg.l2?.vlans ?? {}))
    text.push(`vlan ${v}`, ` name ${name}`, '!');
  for (const [name, p] of Object.entries(cfg.ports)) {
    const l2 = portText(cfg.l2?.ports[name] ?? defaultPort());
    if (!p.description && p.adminUp && !l2.length) continue;
    text.push(`interface ${name}`);
    if (p.description) text.push(` description ${p.description}`);
    text.push(...l2);
    if (!p.adminUp) text.push(' shutdown');
    text.push('!');
  }
  for (const ip of cfg.ips ?? d.ips)
    text.push(`interface ${ip.iface}`, ` ip address ${ip.addr}/${ip.prefix}`, '!');
  if (a?.consoleLogin) text.push('line console 0', ' login local', '!');
  text.push('end');
  return text;
}
