/**
 * Just enough layer 2 and 3 for ping: hosts and switches with one IPv4 address each, frames
 * forwarded through the layer 2 fabric (VLANs, trunks, spanning tree, port channels), address
 * learning, ARP and ICMP echo. Every frame crosses the real links, so a faulty lead shows up as
 * lost pings and CRC errors, and a storm drowns most of them.
 */
import type { EngineEvent } from '../core/events';
import { hash32, nextFloat } from '../core/prng';
import { splitPortRef } from '../physical/geometry';
import { carry, learn } from '../l1/traffic';
import { isSwitch, sviVlan, vlanExists } from '../l2/config';
import { cross, exits, fabricOf, segmentBlocked, vlanNode } from '../l2/fabric';
import type { DeviceState, EngineState, HostIp, PortRef } from '../types';
import { parseIp, sameSubnet } from './address';

/** Share of frames lost at a switch whose links are full of a storm. Game value. */
export const STORM_LOSS = 0.85;

export interface Hop {
  from: PortRef;
  to: PortRef;
  errorRate: number;
  /** The interfaces at each end: a port, a port channel or a bond. */
  out: string;
  in: string;
  /** VLAN the receiver puts the frame in (0 at a host), and the tag it carried on the wire. */
  vlan: number;
  tag: number | null;
}

/** Where a device sends and receives IP traffic: a host interface, or a switch's VLAN interface. */
function ipOf(d: DeviceState): HostIp | undefined {
  return d.ips[0];
}

function ownerOf(st: EngineState, ip: string): DeviceState | undefined {
  return Object.values(st.devices).find((d) => d.powered && d.ips.some((x) => x.addr === ip));
}

function macOf(d: DeviceState): string {
  const iface = ipOf(d)?.iface ?? '';
  const bonded = d.bond?.name === iface ? d.bond.members[0] : undefined;
  return d.macs[bonded ?? iface] ?? d.macs['Vlan1'] ?? '00:00:00:00:00:00';
}

/** The VLAN a device's own IP traffic starts in: 0 for a host, or null if it has nowhere to go. */
export function homeVlan(d: DeviceState): number | null {
  if (!isSwitch(d)) return 0;
  const v = sviVlan(ipOf(d)?.iface ?? '');
  return v !== null && vlanExists(d, v) ? v : null;
}

/**
 * The hops from one device's IP interface to another's, passing only through switches. Null
 * when there is no path in the VLANs along the way.
 */
export function findPath(st: EngineState, from: DeviceState, to: DeviceState): Hop[] | null {
  const [fromIp, toIp, start, goal] = [ipOf(from), ipOf(to), homeVlan(from), homeVlan(to)];
  if (!fromIp || !toIp || start === null || goal === null) return null;
  if (from.id === to.id) return [];
  const f = fabricOf(st);
  const flow = hash32(`${macOf(from)}>${macOf(to)}`);
  const queue: { dev: string; vlan: number; via: Hop[] }[] = [
    { dev: from.id, vlan: start, via: [] },
  ];
  const seen = new Set<string>([vlanNode(from.id, start)]);
  for (let node = queue.shift(); node; node = queue.shift()) {
    const dev = st.devices[node.dev];
    if (!dev) continue;
    for (const { seg, near, far } of exits(f, node.dev)) {
      if (segmentBlocked(f, seg)) continue;
      // A host only sends from its own IP interface.
      if (!isSwitch(dev) && near.iface !== fromIp.iface) continue;
      const c = cross(st, near, far, node.vlan);
      if (!c) continue;
      const key = vlanNode(far.device, c.vlan);
      if (seen.has(key)) continue;
      // Each conversation stays on one member of a bundle.
      const member = flow % seg.links.length;
      const hop: Hop = {
        from: `${near.device}:${near.ports[member] ?? ''}`,
        to: `${far.device}:${far.ports[member] ?? ''}`,
        errorRate: st.links[seg.links[member] ?? '']?.errorRate ?? 0,
        out: near.iface,
        in: far.iface,
        ...c,
      };
      const via = [...node.via, hop];
      const next = st.devices[far.device];
      if (!next) continue;
      if (next.id === to.id && c.vlan === goal && (isSwitch(to) || far.iface === toIp.iface))
        return via;
      if (!isSwitch(next)) continue;
      seen.add(key);
      queue.push({ dev: next.id, vlan: c.vlan, via });
    }
  }
  return null;
}

/** Send one frame along a path. Switches learn the sender. Returns true if it arrived. */
function send(st: EngineState, path: Hop[], srcMac: string, events: EngineEvent[]): boolean {
  const storm = fabricOf(st).storm;
  for (const hop of path) {
    if (carry(st, hop.from, hop.to, 1, hop.errorRate) === 0) return false;
    const d = st.devices[splitPortRef(hop.to).device];
    if (!d || !isSwitch(d)) continue;
    if (storm.includes(vlanNode(d.id, hop.vlan)) && nextFloat(st.rng) < STORM_LOSS) return false;
    learn(st, d, hop.in, srcMac, hop.vlan, events);
  }
  return true;
}

/** Count a broadcast frame at every port it would reach (flooding), from the sender. */
function flood(st: EngineState, from: DeviceState): void {
  const start = homeVlan(from);
  if (start === null) return;
  const f = fabricOf(st);
  const seen = new Set<string>([vlanNode(from.id, start)]);
  const queue = [{ dev: from.id, vlan: start }];
  for (let node = queue.shift(); node; node = queue.shift()) {
    const d = st.devices[node.dev];
    for (const { seg, near, far } of exits(f, node.dev)) {
      if (segmentBlocked(f, seg)) continue;
      if (d && !isSwitch(d) && near.iface !== ipOf(d)?.iface) continue;
      const c = cross(st, near, far, node.vlan);
      const next = st.devices[far.device];
      const key = vlanNode(far.device, c?.vlan ?? 0);
      const port = next?.ports[far.ports[0] ?? ''];
      if (!c || !next || !port || seen.has(key)) continue;
      port.counters.rxBroadcast += 1;
      seen.add(key);
      if (isSwitch(next)) queue.push({ dev: next.id, vlan: c.vlan });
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
  const lost: PingProbe = { seq, rttMs: null };
  const dst = ownerOf(st, toIp);
  const srcIp = ipOf(src);
  if (!srcIp) return lost;
  const path = dst ? findPath(st, src, dst) : null;
  const back = dst ? findPath(st, dst, src) : null;
  if (!dst || !path || !back) {
    // Nobody answers, but the question still goes out to everyone.
    if (!src.arp[toIp]) flood(st, src);
    return lost;
  }
  if (path.length === 0) return { seq, rttMs: 0.02 };
  const srcMac = macOf(src);
  const dstMac = macOf(dst);
  if (!src.arp[toIp]) {
    // ARP request is broadcast; the reply comes straight back.
    flood(st, src);
    if (!send(st, path, srcMac, events)) return lost;
    dst.arp[srcIp.addr] = { mac: srcMac, at: st.clockMs };
    if (!send(st, back, dstMac, events)) return lost;
    src.arp[toIp] = { mac: dstMac, at: st.clockMs };
  }
  if (!send(st, path, srcMac, events)) return lost;
  if (!send(st, back, dstMac, events)) return lost;
  src.arp[toIp] = { mac: dstMac, at: st.clockMs };
  const rtt = 0.12 + path.length * 0.06 + nextFloat(st.rng) * 0.08;
  return { seq, rttMs: Math.round(rtt * 1000) / 1000 };
}

/** Is the target in the sender's subnet (there is no routing before Act 4)? */
export function routable(src: DeviceState, toIp: string): boolean {
  const ip = ipOf(src);
  return !!ip && parseIp(toIp) !== null && sameSubnet(ip.addr, toIp, ip.prefix);
}

export { ipOf, macOf, ownerOf, parseIp, sameSubnet };
