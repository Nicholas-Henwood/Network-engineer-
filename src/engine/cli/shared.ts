/** Helpers both shells use. */
import type { Engine } from '../engine';
import { parseIp } from '../net/ping';
import type { PortModel } from '../types';

/** Every IPv4 address configured on any device, in numeric order (for completion chips). */
export function knownIps(engine: Engine): string[] {
  const all = new Set<string>();
  for (const d of Object.values(engine.state.devices)) for (const ip of d.ips) all.add(ip.addr);
  return [...all].sort((a, b) => (parseIp(a) ?? 0) - (parseIp(b) ?? 0));
}

/** The device's copper ports that carry traffic (network and management), in model order. */
export function dataPorts(engine: Engine, deviceId: string): PortModel[] {
  return (engine.model(deviceId)?.ports ?? []).filter(
    (p) => p.kind === 'rj45' && (p.role === 'network' || p.role === 'mgmt'),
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
