/**
 * The layer 2 fabric: which links carry which VLANs, computed from the up links and the
 * switches' configuration after every change. Ping, address learning, storms and the packet
 * tracer all read it, so they always agree.
 *
 * Rules:
 * - Link aggregation (LACP): member links bundle when both ends are set up for it and lead to
 *   the same partner. A switch port in a group whose partner doesn't speak LACP is suspended.
 *   A bonded server whose switch isn't set up falls back to one link.
 * - VLANs: an access port sends and accepts untagged frames in its own VLAN. A trunk tags every
 *   allowed VLAN except its native one, which goes untagged. A switch drops frames in a VLAN it
 *   doesn't have.
 * - Spanning tree: the switch with the lowest bridge ID (priority, then address) is the root.
 *   Every other switch keeps its best path to it, and one end of each spare link blocks. A
 *   switch with spanning tree off never blocks, but passes the others' messages on, so one
 *   switch that has it on is enough to break a loop it is part of. Convergence is immediate.
 * - A loop nobody blocks is a broadcast storm in every VLAN that goes round it.
 */
import type { EngineEvent } from '../core/events';
import { splitPortRef } from '../physical/geometry';
import type {
  DeviceState,
  EngineState,
  FabricState,
  LinkState,
  PortRef,
  Segment,
  SegmentEnd,
  StpPort,
} from '../types';
import { channelName, isSwitch, portConfig, vlanExists, vlansOf } from './config';

/** Spanning tree path cost by link speed. VERIFY (V16): IEEE 802.1Q recommended values. */
const PATH_COST: Record<number, number> = { 100: 200_000, 1000: 20_000, 10000: 2_000 };

const ref = (device: string, port: string): PortRef => `${device}:${port}`;
export const vlanNode = (device: string, vlan: number): string => `${device}|${vlan}`;

function uniqueUpLinks(st: EngineState): LinkState[] {
  return Object.values(st.links)
    .filter((l) => l.up && l.a < l.b)
    .sort((x, y) => portIndex(st, x.a) - portIndex(st, y.a) || (x.a < y.a ? -1 : 1));
}

/** Position of a port on its device, used wherever the lowest port number wins. */
function portIndex(st: EngineState, r: PortRef): number {
  const { device, port } = splitPortRef(r);
  return Object.keys(st.devices[device]?.ports ?? {}).indexOf(port);
}

// ---------------------------------------------------------------------------
// Link aggregation
// ---------------------------------------------------------------------------

/** The logical interface a port belongs to, if it is part of a group or bond. */
function groupOf(d: DeviceState, port: string): string | null {
  if (isSwitch(d)) {
    const g = portConfig(d, port).group;
    return g === null ? null : channelName(g);
  }
  return d.bond?.members.includes(port) ? d.bond.name : null;
}

function buildSegments(st: EngineState): { segments: Segment[]; suspended: PortRef[] } {
  const segments: Segment[] = [];
  const suspended: PortRef[] = [];
  const bundles = new Map<string, Segment>();
  /** The partner each group settled on, and the bonds already using their one fallback link. */
  const partner = new Map<string, string>();
  const single = (l: LinkState, a: SegmentEnd, b: SegmentEnd) =>
    segments.push({ a, b, links: [l.a] });

  for (const l of uniqueUpLinks(st)) {
    const [pa, pb] = [splitPortRef(l.a), splitPortRef(l.b)];
    const [da, db] = [st.devices[pa.device], st.devices[pb.device]];
    if (!da || !db) continue;
    const [ga, gb] = [groupOf(da, pa.port), groupOf(db, pb.port)];
    const end = (device: string, port: string, group: string | null): SegmentEnd => ({
      device,
      iface: group ?? port,
      ports: [port],
    });
    const [ea, eb] = [end(da.id, pa.port, ga), end(db.id, pb.port, gb)];
    if (ga === null && gb === null) {
      single(l, ea, eb);
      continue;
    }
    if (ga !== null && gb !== null) {
      const [ka, kb] = [ref(da.id, ga), ref(db.id, gb)];
      if ((partner.get(ka) ?? kb) !== kb || (partner.get(kb) ?? ka) !== ka) {
        suspended.push(l.a, l.b);
        continue;
      }
      partner.set(ka, kb);
      partner.set(kb, ka);
      const key = [ka, kb].sort().join('|');
      const bundle = bundles.get(key);
      if (!bundle) {
        const seg: Segment = { a: ea, b: eb, links: [l.a] };
        bundles.set(key, seg);
        segments.push(seg);
      } else {
        const same = bundle.a.device === da.id && bundle.a.iface === ga;
        bundle.a.ports.push(same ? pa.port : pb.port);
        bundle.b.ports.push(same ? pb.port : pa.port);
        bundle.links.push(l.a);
      }
      continue;
    }
    // Only one end is grouped: a switch suspends the port; a server bond keeps one link.
    const grouped = ga !== null ? da : db;
    const key = ref(grouped.id, ga ?? gb ?? '');
    if (isSwitch(grouped) || partner.has(key)) suspended.push(l.a, l.b);
    else {
      partner.set(key, '');
      single(l, ea, eb);
    }
  }
  return { segments, suspended };
}

// ---------------------------------------------------------------------------
// VLANs across a segment
// ---------------------------------------------------------------------------

export interface Crossing {
  /** VLAN the receiving switch puts the frame in; 0 when it reaches a host. */
  vlan: number;
  /** The 802.1Q tag on the wire, or null when untagged. */
  tag: number | null;
}

/**
 * Send a frame in `vlan` out of one end of a segment. Null if a switch at either end drops it.
 * `vlan` is ignored when the sender is a host.
 */
export function cross(
  st: EngineState,
  from: SegmentEnd,
  to: SegmentEnd,
  vlan: number,
): Crossing | null {
  const [df, dt] = [st.devices[from.device], st.devices[to.device]];
  if (!df || !dt) return null;
  let tag: number | null = null;
  if (isSwitch(df)) {
    const p = portConfig(df, from.ports[0] ?? '');
    if (p.mode === 'access') {
      if (p.access !== vlan) return null;
    } else {
      if (p.allowed && !p.allowed.includes(vlan)) return null;
      tag = vlan === p.native ? null : vlan;
    }
  }
  if (!isSwitch(dt)) return tag === null ? { vlan: 0, tag } : null;
  const q = portConfig(dt, to.ports[0] ?? '');
  let into: number;
  if (q.mode === 'access') {
    if (tag !== null) return null;
    into = q.access;
  } else {
    into = tag ?? q.native;
    if (q.allowed && !q.allowed.includes(into)) return null;
  }
  return vlanExists(dt, into) ? { vlan: into, tag } : null;
}

export function isBlocked(f: FabricState, end: SegmentEnd): boolean {
  return f.stp[ref(end.device, end.ports[0] ?? '')]?.state === 'blocking';
}

/** Is either end of the segment blocked by spanning tree? */
export function segmentBlocked(f: FabricState, s: Segment): boolean {
  return isBlocked(f, s.a) || isBlocked(f, s.b);
}

// ---------------------------------------------------------------------------
// Spanning tree
// ---------------------------------------------------------------------------

function stpOn(d: DeviceState | undefined): boolean {
  return d !== undefined && (d.l2?.stp.enabled ?? true);
}

/** Sorts bridges by priority, then address: the lowest wins. */
export function bridgeId(d: DeviceState): string {
  const priority = d.l2?.stp.priority ?? 32768;
  return `${String(priority).padStart(5, '0')}.${d.macs['Vlan1'] ?? ''}`;
}

/** Best path so far: cost, then the neighbour's bridge ID, then its port, then our own. */
type Rank = [number, string, number, number];

function better(a: Rank, b: Rank | undefined): boolean {
  if (!b) return true;
  for (let i = 0; i < a.length; i++) {
    const [x, y] = [a[i] as number | string, b[i] as number | string];
    if (x !== y) return x < y;
  }
  return false;
}

/** The ends of the tree links that a spare link between two switches closes into a loop. */
function loopEnds(via: Map<string, Segment>, x: string, y: string): SegmentEnd[] {
  const climb = (from: string): Segment[] => {
    const out: Segment[] = [];
    for (let at = from, s = via.get(at); s && out.length < 32; s = via.get(at)) {
      out.push(s);
      at = s.a.device === at ? s.b.device : s.a.device;
    }
    return out;
  };
  const [px, py] = [climb(x), climb(y)];
  const loop = [...px.filter((s) => !py.includes(s)), ...py.filter((s) => !px.includes(s))];
  return loop.flatMap((s) => [s.a, s.b]);
}

function runStp(
  st: EngineState,
  segments: Segment[],
): { stp: Record<PortRef, StpPort>; roots: Record<string, string> } {
  const stp: Record<PortRef, StpPort> = {};
  const roots: Record<string, string> = {};
  const switches = Object.values(st.devices).filter((d) => isSwitch(d) && d.powered);
  const between = segments.filter((s) => {
    const [a, b] = [st.devices[s.a.device], st.devices[s.b.device]];
    return a && b && isSwitch(a) && isSwitch(b);
  });
  const cost = (s: Segment) => {
    const speed = st.links[s.links[0] ?? '']?.speed ?? 1000;
    return Math.round((PATH_COST[speed] ?? 20_000) / s.links.length);
  };
  const index = (e: SegmentEnd) => portIndex(st, ref(e.device, e.ports[0] ?? ''));
  const idOf = (device: string) => {
    const d = st.devices[device];
    return d ? bridgeId(d) : '';
  };

  const done = new Set<string>();
  const byId = [...switches].sort((a, b) => (bridgeId(a) < bridgeId(b) ? -1 : 1));
  for (const root of byId) {
    if (!stpOn(root) || done.has(root.id)) continue;
    // Best path from the root to every switch it can reach.
    const rank = new Map<string, Rank>([[root.id, [0, '', 0, 0]]]);
    const via = new Map<string, Segment>();
    for (let changed = true; changed;) {
      changed = false;
      for (const s of between) {
        for (const [near, far] of [
          [s.a, s.b],
          [s.b, s.a],
        ] as const) {
          const from = rank.get(near.device);
          if (!from || near.device === far.device || far.device === root.id) continue;
          const r: Rank = [from[0] + cost(s), idOf(near.device), index(near), index(far)];
          if (better(r, rank.get(far.device))) {
            rank.set(far.device, r);
            via.set(far.device, s);
            changed = true;
          }
        }
      }
    }
    for (const id of rank.keys()) {
      done.add(id);
      roots[id] = root.id;
    }
    const set = (e: SegmentEnd, p: StpPort) => {
      for (const port of e.ports) stp[ref(e.device, port)] = p;
    };
    // Tree links first: blocking a spare link can close a port on one of them.
    const spare: Segment[] = [];
    for (const s of between) {
      if (!rank.has(s.a.device)) continue;
      const rootEnd = [s.a, s.b].find((e) => via.get(e.device) === s);
      if (rootEnd) {
        const other = rootEnd === s.a ? s.b : s.a;
        if (stpOn(st.devices[rootEnd.device])) set(rootEnd, { role: 'root', state: 'forwarding' });
        if (stpOn(st.devices[other.device]))
          set(other, { role: 'designated', state: 'forwarding' });
      } else spare.push(s);
    }
    for (const s of spare) {
      // A spare link: the end nearer the root stays open, the other blocks.
      const order = (e: SegmentEnd): Rank => [
        rank.get(e.device)?.[0] ?? 0,
        idOf(e.device),
        index(e),
        0,
      ];
      const [near, far] = better(order(s.a), order(s.b)) ? [s.a, s.b] : [s.b, s.a];
      const farOn = stpOn(st.devices[far.device]);
      if (!farOn && !stpOn(st.devices[near.device])) {
        // Neither end can block, but another switch on the loop hears its own messages come back.
        const other = loopEnds(via, near.device, far.device).find((e) =>
          stpOn(st.devices[e.device]),
        );
        if (other) set(other, { role: 'alternate', state: 'blocking' });
        continue;
      }
      const blocked = farOn ? far : near;
      const open = farOn ? near : far;
      if (stpOn(st.devices[blocked.device])) set(blocked, { role: 'alternate', state: 'blocking' });
      if (farOn && stpOn(st.devices[open.device]))
        set(open, { role: 'designated', state: 'forwarding' });
    }
  }
  // Ports towards hosts are always forwarding.
  for (const s of segments) {
    for (const e of [s.a, s.b]) {
      const d = st.devices[e.device];
      if (!d || !isSwitch(d) || !stpOn(d)) continue;
      for (const p of e.ports)
        stp[ref(e.device, p)] ??= { role: 'designated', state: 'forwarding' };
    }
  }
  return { stp, roots };
}

// ---------------------------------------------------------------------------
// Storms
// ---------------------------------------------------------------------------

/** VLANs on switches that a broadcast goes round for ever, as `device|vlan`. */
function findStorms(st: EngineState, f: FabricState): string[] {
  const parent = new Map<string, string>();
  const find = (x: string): string => {
    const p = parent.get(x);
    return p === undefined || p === x ? x : find(p);
  };
  const loops: string[] = [];
  for (const s of f.segments) {
    const [a, b] = [st.devices[s.a.device], st.devices[s.b.device]];
    if (!a || !b || !isSwitch(a) || !isSwitch(b) || segmentBlocked(f, s)) continue;
    for (const v of vlansOf(a)) {
      const c = cross(st, s.a, s.b, v);
      if (!c) continue;
      const [x, y] = [find(vlanNode(a.id, v)), find(vlanNode(b.id, c.vlan))];
      if (x === y) loops.push(x);
      else parent.set(x, y);
    }
  }
  if (!loops.length) return [];
  const hot = new Set(loops.map(find));
  const out: string[] = [];
  for (const d of Object.values(st.devices)) {
    if (!isSwitch(d)) continue;
    for (const v of vlansOf(d)) if (hot.has(find(vlanNode(d.id, v)))) out.push(vlanNode(d.id, v));
  }
  return out.sort();
}

// ---------------------------------------------------------------------------

export function computeFabric(st: EngineState): FabricState {
  const { segments, suspended } = buildSegments(st);
  const { stp, roots } = runStp(st, segments);
  const f: FabricState = { segments, suspended, stp, roots, storm: [] };
  f.storm = findStorms(st, f);
  return f;
}

export function fabricOf(st: EngineState): FabricState {
  return st.fabric ?? computeFabric(st);
}

/** Recompute the fabric, report storms starting and stopping, and forget stale addresses. */
export function evaluateFabric(st: EngineState, events: EngineEvent[]): void {
  const before = st.fabric;
  const f = computeFabric(st);
  st.fabric = f;
  if (f.storm.length && !before?.storm.length) events.push({ type: 'stormStarted' });
  if (!f.storm.length && before?.storm.length) events.push({ type: 'stormStopped' });

  // A switch forgets an address when the interface it was heard on is no longer in use.
  const live = new Map<string, Segment>();
  for (const s of f.segments) {
    for (const e of [s.a, s.b]) if (!isBlocked(f, e)) live.set(ref(e.device, e.iface), s);
  }
  for (const d of Object.values(st.devices)) {
    for (const [mac, entry] of Object.entries(d.macTable)) {
      const seg = live.get(ref(d.id, entry.port));
      const end = seg?.a.device === d.id ? seg.a : seg?.b;
      const p = portConfig(d, end?.ports[0] ?? '');
      const moved = p.mode === 'access' && p.access !== entry.vlan;
      if (!seg || moved || !vlanExists(d, entry.vlan)) delete d.macTable[mac];
    }
  }
}

/** Every way out of a device: each segment it is on, seen from its side. */
export function exits(
  f: FabricState,
  device: string,
): { seg: Segment; near: SegmentEnd; far: SegmentEnd }[] {
  const out: { seg: Segment; near: SegmentEnd; far: SegmentEnd }[] = [];
  for (const seg of f.segments) {
    if (seg.a.device === device) out.push({ seg, near: seg.a, far: seg.b });
    if (seg.b.device === device) out.push({ seg, near: seg.b, far: seg.a });
  }
  return out;
}
