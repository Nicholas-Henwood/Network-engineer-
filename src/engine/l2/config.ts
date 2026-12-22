/** Layer 2 configuration of switches (VLANs, switch ports, spanning tree, LACP) and hosts. */
import type { DeviceState, SwitchL2, SwitchportConfig } from '../types';

export const DEFAULT_VLAN = 1;
export const VLAN_MAX = 4094;
/** Default bridge priority, and the step priorities move in. VERIFY (V15): IEEE 802.1Q. */
export const DEFAULT_PRIORITY = 32768;
export const PRIORITY_STEP = 4096;

/** Switches have a VLAN 1 interface; hosts don't. */
export function isSwitch(d: DeviceState): boolean {
  return d.macs['Vlan1'] !== undefined;
}

export function defaultPort(): SwitchportConfig {
  return { mode: 'access', access: DEFAULT_VLAN, native: DEFAULT_VLAN, allowed: null, group: null };
}

export function defaultL2(): SwitchL2 {
  return { vlans: {}, ports: {}, stp: { enabled: true, priority: DEFAULT_PRIORITY } };
}

export function l2Config(d: DeviceState): SwitchL2 {
  return d.l2 ?? defaultL2();
}

export function portConfig(d: DeviceState, port: string): SwitchportConfig {
  return d.l2?.ports[port] ?? defaultPort();
}

export function vlanExists(d: DeviceState, vlan: number): boolean {
  return vlan === DEFAULT_VLAN || d.l2?.vlans[String(vlan)] !== undefined;
}

export function vlansOf(d: DeviceState): number[] {
  return [
    DEFAULT_VLAN,
    ...Object.keys(d.l2?.vlans ?? {})
      .map(Number)
      .sort((a, b) => a - b),
  ];
}

export const channelName = (group: number): string => `Port-channel${group}`;

/** VLAN number of a switch's VLAN interface (`Vlan10`), or null for anything else. */
export function sviVlan(iface: string): number | null {
  const m = /^Vlan(\d+)$/.exec(iface);
  return m ? Number(m[1]) : null;
}
