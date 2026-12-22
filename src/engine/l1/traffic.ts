/**
 * Background traffic while the virtual clock runs: frame counters on every up link, damaged
 * frames (CRC errors) on faulty links, MAC learning on switches, ageing of learned entries, and
 * broadcast storms: links on an unblocked loop fill up, and addresses jump between ports.
 * Randomness comes only from the engine's seeded PRNG, so a replay gives the same counters.
 */
import type { EngineEvent } from '../core/events';
import { nextFloat, nextInt, type PrngState } from '../core/prng';
import { isSwitch } from '../l2/config';
import { cross, fabricOf, segmentBlocked, vlanNode } from '../l2/fabric';
import { splitPortRef } from '../physical/geometry';
import type { Catalogue, DeviceState, EngineState, LinkState, PortRef, Segment } from '../types';

/** Frames per second every up link carries even when idle (link keepalives). Game value. */
export const KEEPALIVE_FPS = 1;
/** How long a switch keeps a learned MAC address without new frames. VERIFY (V8): common default. */
export const MAC_AGEING_MS = 300_000;
/** How long a host keeps an ARP entry. Game value. */
export const ARP_TIMEOUT_MS = 20 * 60_000;

/** Round a fractional count up or down at random, in proportion (keeps long-run totals exact). */
export function roundRandom(rng: PrngState, x: number): number {
  const whole = Math.floor(x);
  return whole + (nextFloat(rng) < x - whole ? 1 : 0);
}

/** Damaged frames among `frames` sent over a link with this error rate. */
export function damaged(rng: PrngState, frames: number, errorRate: number): number {
  if (errorRate <= 0 || frames <= 0) return 0;
  return Math.min(frames, roundRandom(rng, frames * errorRate));
}

/** The MAC a host sends from on this port. */
function hostMac(d: DeviceState, port: string): string | undefined {
  // A bond uses its first member's address on every member.
  return d.macs[d.bond?.members.includes(port) ? (d.bond.members[0] ?? port) : port];
}

/** Record that an address was heard on a switch interface (a port or a port channel). */
export function learn(
  st: EngineState,
  sw: DeviceState,
  swPort: string,
  mac: string,
  vlan: number,
  events: EngineEvent[],
): void {
  const existing = sw.macTable[mac];
  if (!existing || existing.port !== swPort) {
    events.push({ type: 'macLearned', device: sw.id, mac, port: swPort });
  }
  sw.macTable[mac] = { port: swPort, vlan, at: st.clockMs };
}

function uniqueUpLinks(st: EngineState): LinkState[] {
  const out: LinkState[] = [];
  for (const [ref, l] of Object.entries(st.links)) {
    if (l.up && ref === l.a && l.a < l.b) out.push(l);
  }
  return out;
}

/** Send frames one way along a link and count them at both ends. Returns frames delivered. */
export function carry(
  st: EngineState,
  from: PortRef,
  to: PortRef,
  frames: number,
  errorRate: number,
): number {
  const a = splitPortRef(from);
  const b = splitPortRef(to);
  const pa = st.devices[a.device]?.ports[a.port];
  const pb = st.devices[b.device]?.ports[b.port];
  const bad = damaged(st.rng, frames, errorRate);
  if (pa) pa.counters.txFrames += frames;
  if (pb) {
    pb.counters.rxFrames += frames - bad;
    pb.counters.crc += bad;
    pb.counters.inErrors += bad;
  }
  return frames - bad;
}

export function runTraffic(
  st: EngineState,
  _catalogue: Catalogue,
  ms: number,
  events: EngineEvent[],
): void {
  const secs = ms / 1000;
  for (const l of uniqueUpLinks(st)) {
    const da = st.devices[splitPortRef(l.a).device];
    const db = st.devices[splitPortRef(l.b).device];
    if (!da || !db) continue;
    const fps = Math.max(da.trafficFps, db.trafficFps, KEEPALIVE_FPS);
    const framesAB = roundRandom(st.rng, fps * secs);
    const framesBA = roundRandom(st.rng, fps * secs);
    carry(st, l.a, l.b, framesAB, l.errorRate);
    carry(st, l.b, l.a, framesBA, l.errorRate);
  }
  const f = fabricOf(st);
  // A switch learns the address of a host that is sending.
  for (const s of f.segments) {
    for (const [near, far] of [
      [s.a, s.b],
      [s.b, s.a],
    ] as const) {
      const [host, sw] = [st.devices[near.device], st.devices[far.device]];
      if (!host || !sw || !isSwitch(sw) || isSwitch(host) || host.trafficFps <= 0) continue;
      const mac = hostMac(host, near.ports[0] ?? '');
      const c = cross(st, near, far, 0);
      if (mac && c) learn(st, sw, far.iface, mac, c.vlan, events);
    }
  }
  if (f.storm.length) runStorm(st, f.segments, new Set(f.storm), secs);
}

/** Frames a second on a link full of the smallest frames: 64 bytes, and 20 between frames. */
export function lineRateFps(speedMbps: number): number {
  return Math.floor((speedMbps * 1_000_000) / ((64 + 20) * 8));
}

function runStorm(st: EngineState, segments: Segment[], storm: Set<string>, secs: number): void {
  const f = fabricOf(st);
  const loopPorts = new Map<string, string[]>();
  for (const s of segments) {
    if (segmentBlocked(f, s)) continue;
    for (const [near, far] of [
      [s.a, s.b],
      [s.b, s.a],
    ] as const) {
      const hot = [...storm]
        .map((n) => n.split('|'))
        .filter(([dev]) => dev === near.device)
        .some(([, v]) => {
          const c = cross(st, near, far, Number(v));
          return c && (c.vlan === 0 || storm.has(vlanNode(far.device, c.vlan)));
        });
      if (!hot) continue;
      loopPorts.set(near.device, [...(loopPorts.get(near.device) ?? []), near.iface]);
      s.links.forEach((key, i) => {
        const frames = Math.floor(lineRateFps(st.links[key]?.speed ?? 1000) * secs);
        const tx = st.devices[near.device]?.ports[near.ports[i] ?? ''];
        const rx = st.devices[far.device]?.ports[far.ports[i] ?? ''];
        if (tx) tx.counters.txFrames += frames;
        if (rx) {
          rx.counters.rxFrames += frames;
          rx.counters.rxBroadcast += frames;
        }
      });
    }
  }
  // Copies of the same frame arrive everywhere, so switches keep moving the addresses.
  for (const [id, ports] of loopPorts) {
    for (const e of Object.values(st.devices[id]?.macTable ?? {})) {
      if (storm.has(vlanNode(id, e.vlan))) e.port = ports[nextInt(st.rng, ports.length)] ?? e.port;
    }
  }
}

/** Forget learned MAC addresses and ARP entries that have aged out. */
export function ageTables(st: EngineState): void {
  for (const d of Object.values(st.devices)) {
    for (const [mac, e] of Object.entries(d.macTable)) {
      if (st.clockMs - e.at > MAC_AGEING_MS) delete d.macTable[mac];
    }
    for (const [ip, e] of Object.entries(d.arp)) {
      if (st.clockMs - e.at > ARP_TIMEOUT_MS) delete d.arp[ip];
    }
  }
}
