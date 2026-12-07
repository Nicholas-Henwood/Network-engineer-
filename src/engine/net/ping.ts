/**
 * Just enough layer 2 and 3 for ping: hosts with one IPv4 address, switches that forward
 * between their up ports in VLAN 1 and learn source addresses, ARP, and ICMP echo. Every frame
 * crosses the real links, so a faulty lead shows up as lost pings and CRC errors.
 */
import type { EngineEvent } from '../core/events';
import { nextFloat } from '../core/prng';
import { splitPortRef } from '../physical/geometry';
import { carry, isSwitch, learn } from '../l1/traffic';
import type { DeviceState, EngineState, HostIp, PortRef } from '../types';

export function parseIp(text: string): number | null {
  const parts = text.split('.');
  if (parts.length !== 4) return null;
  let n = 0;
  for (const p of parts) {
    if (!/^\d{1,3}$/.test(p)) return null;
    const v = Number(p);
    if (v > 255) return null;
    n = n * 256 + v;
  }
  return n;
}

export function sameSubnet(a: string, b: string, prefix: number): boolean {
  const x = parseIp(a);
  const y = parseIp(b);
  if (x === null || y === null) return false;
  const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  return (x & mask) >>> 0 === (y & mask) >>> 0;
}

export interface Hop {
  from: PortRef;
  to: PortRef;
  errorRate: number;
}

/** Where a device sends and receives IP traffic: a host port, or a switch's VLAN 1. */
function ipOf(d: DeviceState): HostIp | undefined {
  return d.ips[0];
}

function ownerOf(st: EngineState, ip: string): DeviceState | undefined {
  return Object.values(st.devices).find((d) => d.powered && d.ips.some((x) => x.addr === ip));
}

/**
 * The hops from one device's IP interface to another's through up links, passing only through
 * switches. Null when there is no path.
 */
export function findPath(st: EngineState, from: DeviceState, to: DeviceState): Hop[] | null {
  const fromIp = ipOf(from);
  const toIp = ipOf(to);
  if (!fromIp || !toIp) return null;
  interface Node {
    dev: string;
    via: Hop[];
  }
  const queue: Node[] = [{ dev: from.id, via: [] }];
  const seen = new Set<string>([from.id]);
  while (queue.length) {
    const node = queue.shift();
    if (!node) break;
    const dev = st.devices[node.dev];
    if (!dev) continue;
    for (const link of Object.values(st.links)) {
      if (!link.up) continue;
      const a = splitPortRef(link.a);
      if (a.device !== dev.id) continue;
      // A host only sends from its own IP interface.
      if (!isSwitch(dev) && a.port !== fromIp.iface) continue;
      const b = splitPortRef(link.b);
      const next = st.devices[b.device];
      if (!next || seen.has(next.id)) continue;
      const via = [...node.via, { from: link.a, to: link.b, errorRate: link.errorRate }];
      if (next.id === to.id) {
        if (isSwitch(to) || b.port === toIp.iface) return via;
        continue;
      }
      if (!isSwitch(next)) continue;
      seen.add(next.id);
      queue.push({ dev: next.id, via });
    }
  }
  return null;
}

/** Send one frame along a path. Switches learn the sender. Returns true if it arrived. */
function send(st: EngineState, path: Hop[], srcMac: string, events: EngineEvent[]): boolean {
  for (const hop of path) {
    if (carry(st, hop.from, hop.to, 1, hop.errorRate) === 0) return false;
    const { device, port } = splitPortRef(hop.to);
    const d = st.devices[device];
    if (d && isSwitch(d)) learn(st, d, port, srcMac, events);
  }
  return true;
}

function reverse(path: Hop[]): Hop[] {
  return [...path].reverse().map((h) => ({ from: h.to, to: h.from, errorRate: h.errorRate }));
}

function macOf(d: DeviceState): string {
  const ip = ipOf(d);
  return (ip ? d.macs[ip.iface] : undefined) ?? d.macs['Vlan1'] ?? '00:00:00:00:00:00';
}

/** Count a broadcast frame at every up port it would reach (flooding), from the sender. */
function flood(st: EngineState, from: DeviceState): void {
  const visited = new Set<string>([from.id]);
  const queue = [from];
  while (queue.length) {
    const d = queue.shift();
    if (!d) break;
    for (const link of Object.values(st.links)) {
      if (!link.up || splitPortRef(link.a).device !== d.id) continue;
      const b = splitPortRef(link.b);
      const next = st.devices[b.device];
      const port = next?.ports[b.port];
      if (!next || !port || visited.has(next.id)) continue;
      port.counters.rxBroadcast += 1;
      visited.add(next.id);
      if (isSwitch(next)) queue.push(next);
    }
  }
}

export interface PingProbe {
  seq: number;
  /** Round-trip time in ms, or null when no reply came back. */
  rttMs: number | null;
}

export type PingOutcome =
  | { kind: 'replies'; from: string; to: string; probes: PingProbe[] }
  | { kind: 'unreachable'; from: string; to: string; probes: PingProbe[] }
  | { kind: 'no-route'; from: string; to: string };

/**
 * One echo request (with ARP first if needed). The caller moves the clock on between probes.
 */
export function probe(
  st: EngineState,
  src: DeviceState,
  toIp: string,
  seq: number,
  events: EngineEvent[],
): PingProbe {
  const dst = ownerOf(st, toIp);
  const path = dst ? findPath(st, src, dst) : null;
  const srcIp = ipOf(src);
  if (!dst || !path || !srcIp) return { seq, rttMs: null };
  if (path.length === 0) return { seq, rttMs: 0.02 };
  const srcMac = macOf(src);
  const dstMac = macOf(dst);
  if (!src.arp[toIp]) {
    // ARP request is broadcast; the reply comes straight back.
    flood(st, src);
    if (!send(st, path, srcMac, events)) return { seq, rttMs: null };
    dst.arp[srcIp.addr] = { mac: srcMac, at: st.clockMs };
    if (!send(st, reverse(path), dstMac, events)) return { seq, rttMs: null };
    src.arp[toIp] = { mac: dstMac, at: st.clockMs };
  }
  if (!send(st, path, srcMac, events)) return { seq, rttMs: null };
  if (!send(st, reverse(path), dstMac, events)) return { seq, rttMs: null };
  src.arp[toIp] = { mac: dstMac, at: st.clockMs };
  const rtt = 0.12 + path.length * 0.06 + nextFloat(st.rng) * 0.08;
  return { seq, rttMs: Math.round(rtt * 1000) / 1000 };
}

/** Is the target in the sender's subnet (Phase 1 has no routing)? */
export function routable(src: DeviceState, toIp: string): boolean {
  const ip = ipOf(src);
  return !!ip && parseIp(toIp) !== null && sameSubnet(ip.addr, toIp, ip.prefix);
}

export { ipOf, macOf, ownerOf };
