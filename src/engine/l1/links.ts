/**
 * Layer 1: channels and links.
 *
 * A channel runs from an active port (a switch or server port) through patch leads, patch
 * panels and the permanent links behind them, to the next active port. A link comes up when:
 * - both devices are powered and both ports are administratively up;
 * - the channel is complete and within the channel length limit;
 * - there is a speed both ends and the cable category support at that length.
 * It runs at the highest such speed. A fault on any cable raises the frame error rate.
 * Fibre ports (transceiver cages) follow the light instead: see optics.ts.
 */
import type { EngineEvent } from '../core/events';
import { findPortModel, splitPortRef } from '../physical/geometry';
import { opticalLink } from './optics';
import type {
  CableCategory,
  CableFault,
  Catalogue,
  EngineState,
  LinkState,
  PermanentLink,
  PortModel,
  PortRef,
  Speed,
} from '../types';

/** Longest channel (port to port, leads included). VERIFY: TIA-568.2-D channel model (see docs/VERIFY.md V5). */
export const CHANNEL_MAX_M = 100;
/** Longest permanent link (panel to panel). VERIFY: TIA-568.2-D permanent link (V6). */
export const PERMANENT_LINK_MAX_M = 90;

/**
 * Speeds each category carries, and up to what length. VERIFY (V7): 1000BASE-T and 10GBASE-T
 * reach figures from IEEE 802.3 clauses 40 and 55 and TIA guidance for Cat6 at 10G.
 */
export const CATEGORY_REACH: Record<CableCategory, readonly { speed: Speed; maxM: number }[]> = {
  cat5e: [
    { speed: 1000, maxM: 100 },
    { speed: 100, maxM: 100 },
  ],
  cat6: [
    { speed: 10000, maxM: 55 },
    { speed: 1000, maxM: 100 },
    { speed: 100, maxM: 100 },
  ],
  cat6a: [
    { speed: 10000, maxM: 100 },
    { speed: 1000, maxM: 100 },
    { speed: 100, maxM: 100 },
  ],
};

/** Share of frames damaged by a split pair. Game value: enough to show in counters and pings. */
export const SPLIT_PAIR_ERROR_RATE = 0.06;

const CATEGORY_RANK: Record<CableCategory, number> = { cat5e: 0, cat6: 1, cat6a: 2 };

export function lowerCategory(a: CableCategory | null, b: CableCategory): CableCategory {
  return a === null || CATEGORY_RANK[b] < CATEGORY_RANK[a] ? b : a;
}

export type PortClass = 'active' | 'passive' | 'power' | 'none';

export function portModelOf(
  st: EngineState,
  catalogue: Catalogue,
  ref: PortRef,
): PortModel | undefined {
  const { device, port } = splitPortRef(ref);
  const d = st.devices[device];
  const m = d ? catalogue.devices[d.model] : undefined;
  return m ? findPortModel(m, port) : undefined;
}

export function portClass(st: EngineState, catalogue: Catalogue, ref: PortRef): PortClass {
  const pm = portModelOf(st, catalogue, ref);
  if (!pm) return 'none';
  if (pm.kind !== 'rj45' && pm.kind !== 'sfp-cage' && pm.kind !== 'lc-duplex')
    return pm.role === 'power-in' || pm.role === 'power-out' ? 'power' : 'none';
  if (pm.role === 'network' || pm.role === 'mgmt') return 'active';
  if (pm.role === 'passive') return 'passive';
  return 'none';
}

/** The permanent link behind a panel port, and the port at its other end. */
export function permanentLinkAt(
  st: EngineState,
  ref: PortRef,
): { link: PermanentLink; other: PortRef } | null {
  for (const link of st.permanentLinks) {
    if (link.a === ref) return { link, other: link.b };
    if (link.b === ref) return { link, other: link.a };
  }
  return null;
}

export interface Channel {
  from: PortRef;
  /** The active port at the far end, or null if the channel is open. */
  to: PortRef | null;
  /** Where an open channel stops (a loose lead end or an unlinked panel port). */
  openAt: PortRef | null;
  cables: string[];
  links: PermanentLink[];
  /** `cable:<id>` and `pl:<a>|<b>` in order from `from`. */
  path: string[];
  lengthM: number;
  category: CableCategory | null;
  faults: CableFault[];
}

/** Follow the channel from an active port. */
export function walkChannel(st: EngineState, catalogue: Catalogue, from: PortRef): Channel {
  const ch: Channel = {
    from,
    to: null,
    openAt: null,
    cables: [],
    links: [],
    path: [],
    lengthM: 0,
    category: null,
    faults: [],
  };
  let cur = from;
  for (let hop = 0; hop < 8; hop++) {
    const { device, port } = splitPortRef(cur);
    const plug = st.devices[device]?.ports[port]?.plug;
    if (!plug) {
      ch.openAt = cur;
      return ch;
    }
    const cable = st.cables[plug.cable];
    const cm = cable ? catalogue.cables[cable.model] : undefined;
    if (!cable || !cm) {
      ch.openAt = cur;
      return ch;
    }
    ch.cables.push(cable.id);
    ch.path.push(`cable:${cable.id}`);
    ch.lengthM += cm.lengthM;
    if (cm.category) ch.category = lowerCategory(ch.category, cm.category);
    if (cable.fault) ch.faults.push(cable.fault);
    const far = plug.end === 'a' ? cable.ends.b : cable.ends.a;
    if (!far) {
      ch.openAt = null;
      return ch;
    }
    const cls = portClass(st, catalogue, far);
    if (cls === 'active') {
      ch.to = far;
      return ch;
    }
    if (cls !== 'passive') {
      ch.openAt = far;
      return ch;
    }
    const pl = permanentLinkAt(st, far);
    if (!pl) {
      ch.openAt = far;
      return ch;
    }
    ch.links.push(pl.link);
    ch.path.push(`pl:${pl.link.a}|${pl.link.b}`);
    ch.lengthM += pl.link.lengthM;
    if (pl.link.category) ch.category = lowerCategory(ch.category, pl.link.category);
    cur = pl.other;
  }
  return ch;
}

function speedsOf(pm: PortModel | undefined): Speed[] {
  return pm?.speeds ?? [1000];
}

/** Highest speed both ends support over this category and length, or null. */
export function negotiate(
  a: readonly Speed[],
  b: readonly Speed[],
  category: CableCategory | null,
  lengthM: number,
): Speed | null {
  const carried = category
    ? CATEGORY_REACH[category].filter((r) => lengthM <= r.maxM).map((r) => r.speed)
    : [];
  const common = a.filter((s) => b.includes(s) && carried.includes(s));
  return common.length ? (Math.max(...common) as Speed) : null;
}

/** Share of frames each kind of cable fault damages. */
const FAULT_ERROR_RATE: Record<CableFault['kind'], number> = {
  'split-pair': SPLIT_PAIR_ERROR_RATE,
};

/** Share of frames damaged by the worst fault on a channel. */
function faultErrorRate(faults: readonly CableFault[]): number {
  return Math.max(0, ...faults.map((f) => FAULT_ERROR_RATE[f.kind]));
}

function linkKey(a: PortRef, b: PortRef): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

/** Link events name their ends in a fixed order, so listeners and tests see one form. */
function ends(a: PortRef, b: PortRef): { a: PortRef; b: PortRef } {
  return a < b ? { a, b } : { a: b, b: a };
}

/** Recompute the link table and emit linkUp / linkDown for changes. */
export function evaluateLinks(st: EngineState, catalogue: Catalogue, events: EngineEvent[]): void {
  const prev = st.links;
  const next: Record<PortRef, LinkState> = {};
  for (const d of Object.values(st.devices)) {
    const model = catalogue.devices[d.model];
    if (!model) continue;
    for (const pm of model.ports) {
      const ref = `${d.id}:${pm.name}`;
      if (next[ref] || portClass(st, catalogue, ref) !== 'active') continue;
      const ch = walkChannel(st, catalogue, ref);
      if (!ch.to) continue;
      const peer = splitPortRef(ch.to);
      const peerDev = st.devices[peer.device];
      const peerPort = peerDev?.ports[peer.port];
      const port = d.ports[pm.name];
      let reason: LinkState['reason'] = null;
      let speed: Speed | null = null;
      let errorRate = faultErrorRate(ch.faults);
      if (!d.powered || !peerDev?.powered) reason = 'unpowered';
      else if (!port?.adminUp || !peerPort?.adminUp) reason = 'admin-down';
      else if (pm.kind === 'sfp-cage') {
        const o = opticalLink(st, catalogue, ch);
        if (o.up) ({ speed, errorRate } = o);
        else reason = o.reason;
      } else if (ch.lengthM > CHANNEL_MAX_M) reason = 'too-long';
      else {
        speed = negotiate(
          speedsOf(pm),
          speedsOf(portModelOf(st, catalogue, ch.to)),
          ch.category,
          ch.lengthM,
        );
        if (speed === null) reason = 'no-common-speed';
      }
      const up = reason === null;
      const old = prev[ref];
      const wasUp = old?.up === true && old.b === ch.to;
      const state: LinkState = {
        a: ref,
        b: ch.to,
        up,
        speed: up ? speed : null,
        lengthM: Math.round(ch.lengthM * 10) / 10,
        category: ch.category,
        errorRate: up ? errorRate : 0,
        reason,
        path: ch.path,
        since: wasUp === up && old ? old.since : st.clockMs,
      };
      next[ref] = state;
      next[ch.to] = { ...state, a: ch.to, b: ref, path: [...ch.path].reverse() };
    }
  }

  // Events for links that changed.
  const seen = new Set<string>();
  for (const [ref, l] of Object.entries(next)) {
    const key = linkKey(l.a, l.b);
    if (seen.has(key)) continue;
    seen.add(key);
    const old = prev[ref];
    const oldUp = old?.up === true && old.b === l.b;
    if (l.up && !oldUp) events.push({ type: 'linkUp', ...ends(l.a, l.b), speed: l.speed ?? 0 });
    if (!l.up && oldUp) events.push({ type: 'linkDown', ...ends(l.a, l.b) });
  }
  for (const [ref, old] of Object.entries(prev)) {
    if (!old.up) continue;
    const key = linkKey(old.a, old.b);
    if (seen.has(key)) continue;
    const now = next[ref];
    if (!now?.up || now.b !== old.b) {
      seen.add(key);
      events.push({ type: 'linkDown', ...ends(old.a, old.b) });
    }
  }
  st.links = next;

  // A switch forgets the addresses it learned on a port whose link went down.
  for (const d of Object.values(st.devices)) {
    for (const [mac, entry] of Object.entries(d.macTable)) {
      if (!next[`${d.id}:${entry.port}`]?.up) delete d.macTable[mac];
    }
  }
}
