/** Helpers both shells use. */
import type { Engine } from '../engine';
import { parseIp } from '../net/ping';
import type { DeviceState, PortModel } from '../types';
import type { CliContext, CliResult } from './types';
import { fail, out } from './types';

export const lines = (...text: string[]): CliResult => ({ lines: text.map(out) });
export const error = (...text: string[]): CliResult => ({ lines: text.map(fail) });

export function deviceOf(ctx: CliContext): DeviceState {
  const d = ctx.engine.device(ctx.session.device);
  if (!d) throw new Error(`CLI session for unknown device ${ctx.session.device}`);
  return d;
}

/** Every IPv4 address configured on any device, in numeric order (for completion chips). */
export function knownIps(engine: Engine): string[] {
  const all = new Set<string>();
  for (const d of Object.values(engine.state.devices)) for (const ip of d.ips) all.add(ip.addr);
  return [...all].sort((a, b) => (parseIp(a) ?? 0) - (parseIp(b) ?? 0));
}

/** The device's ports that carry traffic (network and management), in model order. */
export function dataPorts(engine: Engine, deviceId: string): PortModel[] {
  return (engine.model(deviceId)?.ports ?? []).filter(
    (p) =>
      (p.kind === 'rj45' || p.kind === 'sfp-cage') && (p.role === 'network' || p.role === 'mgmt'),
  );
}

/** Network address and broadcast address for an address and prefix. */
export function subnetOf(addr: string, prefix: number): { network: string; broadcast: string } {
  const n = parseIp(addr) ?? 0;
  const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  const net = (n & mask) >>> 0;
  const bc = (net | (~mask >>> 0)) >>> 0;
  const dotted = (x: number) => [24, 16, 8, 0].map((s) => (x >>> s) & 0xff).join('.');
  return { network: dotted(net), broadcast: dotted(bc) };
}

export const PING_MAX = 100;

/** `10,20-22` as numbers, or null if any part isn't a VLAN list. */
export function parseVlanList(text: string): number[] | null {
  const all = new Set<number>();
  for (const part of text.split(',')) {
    const m = /^(\d{1,4})(?:-(\d{1,4}))?$/.exec(part);
    if (!m) return null;
    const from = Number(m[1]);
    const to = m[2] === undefined ? from : Number(m[2]);
    if (from < 1 || to > 4094 || from > to) return null;
    for (let v = from; v <= to; v++) all.add(v);
  }
  return [...all].sort((a, b) => a - b);
}

/** Numbers as a VLAN list: `10,20-22`. */
export function vlanRanges(vlans: readonly number[]): string {
  const sorted = [...vlans].sort((a, b) => a - b);
  const parts: string[] = [];
  for (let i = 0; i < sorted.length; i++) {
    const from = sorted[i] ?? 0;
    let to = from;
    while (sorted[i + 1] === to + 1) to = sorted[++i] ?? to;
    parts.push(from === to ? String(from) : `${from}-${to}`);
  }
  return parts.join(',');
}

/** `10.0.0.1/24`, or an address and a mask such as 255.255.255.0, as address and prefix. */
export function parseCidr(text: string): { addr: string; prefix: number } | null {
  const [addr = '', bits, ...rest] = text.split('/');
  if (rest.length || parseIp(addr) === null || !/^\d{1,2}$/.test(bits ?? '')) return null;
  const prefix = Number(bits);
  return prefix <= 32 ? { addr, prefix } : null;
}

export function maskToPrefix(mask: string): number | null {
  const n = parseIp(mask);
  if (n === null) return null;
  const bits = n.toString(2).padStart(32, '0');
  return /^1*0*$/.test(bits) ? bits.lastIndexOf('1') + 1 : null;
}
