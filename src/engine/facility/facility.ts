/**
 * The building's power chain: utility supply and generators → automatic transfer switch (ATS) →
 * one UPS per feed → feeds A and B, which the rack PDUs draw from.
 *
 * Rules:
 * - The ATS feeds both UPSs from the utility while it is up.
 * - When the utility fails, the UPSs carry the load from their batteries at once, so the feeds
 *   never blink. After `confirmMs` the generators get the start signal; a healthy one is at speed
 *   after `startMs`, and the ATS moves to generator supply.
 * - When the utility returns, the ATS waits until it has been steady for `returnMs`, then moves
 *   back. The generators run on without load for `cooldownMs`, then stop.
 * - A UPS on battery loses charge at the rate of its load. When it is empty its feed goes dead,
 *   and comes back when the ATS has a supply again. With a supply, the battery recharges.
 * - A UPS in maintenance bypass passes the ATS supply straight through, with no battery behind it.
 *
 * All times and sizes come from the site's spec and are game values, not claims about real plant.
 */
import type { EngineEvent } from '../core/events';
import type { EngineState, FacilitySpec, FacilityState, Feed } from '../types';

const FEEDS: readonly Feed[] = ['A', 'B'];
const MS_PER_HOUR = 3_600_000;

export function createFacility(spec: FacilitySpec): FacilityState {
  const ups = () => ({
    mode: 'online' as const,
    bypass: false,
    batteryWh: spec.ups.capacityWh,
    loadW: spec.baseLoadW,
  });
  return {
    spec,
    utility: true,
    utilitySince: 0,
    ats: 'utility',
    generators: spec.generators.map((id) => ({ id, phase: 'stopped', since: 0, faulty: false })),
    ups: { A: ups(), B: ups() },
  };
}

/** Load on a feed in watts: the hall's base load plus what the PDUs on that feed draw. */
export function feedLoadW(st: EngineState, feed: Feed): number {
  let w = st.facility?.spec.baseLoadW ?? 0;
  for (const d of Object.values(st.devices)) if (d.feed === feed && d.powered) w += d.loadW ?? 0;
  return w;
}

/** How long a UPS can carry its present load on battery, in ms. Infinity with no load. */
export function upsRuntimeMs(st: EngineState, feed: Feed): number {
  const u = st.facility?.ups[feed];
  if (!u || u.bypass) return 0;
  return u.loadW > 0 ? (u.batteryWh / u.loadW) * MS_PER_HOUR : Infinity;
}

export function setUtility(st: EngineState, up: boolean, events: EngineEvent[]): boolean {
  const f = st.facility;
  if (!f || f.utility === up) return false;
  f.utility = up;
  f.utilitySince = st.clockMs;
  events.push({ type: up ? 'utilityRestored' : 'utilityLost' });
  return settle(st, events);
}

function stepGenerators(st: EngineState, f: FacilityState, events: EngineEvent[]): void {
  const now = st.clockMs;
  const wanted = !f.utility && now - f.utilitySince >= f.spec.confirmMs;
  for (const g of f.generators) {
    if (wanted && (g.phase === 'stopped' || g.phase === 'cooling')) {
      // One that is still turning takes load again at once.
      const turning = g.phase === 'cooling';
      g.phase = turning ? 'running' : 'starting';
      g.since = now;
      events.push({ type: turning ? 'generatorRunning' : 'generatorStarting', generator: g.id });
    }
    if (g.phase === 'starting' && now - g.since >= f.spec.startMs) {
      g.phase = g.faulty ? 'failed' : 'running';
      g.since = now;
      events.push({ type: g.faulty ? 'generatorFailed' : 'generatorRunning', generator: g.id });
    }
    if (g.phase === 'cooling' && now - g.since >= f.spec.cooldownMs) {
      g.phase = 'stopped';
      g.since = now;
      events.push({ type: 'generatorStopped', generator: g.id });
    }
  }
}

function stepAts(st: EngineState, f: FacilityState, events: EngineEvent[]): void {
  const steady = f.utility && st.clockMs - f.utilitySince >= f.spec.returnMs;
  const generator = f.generators.some((g) => g.phase === 'running');
  let next = f.ats;
  if (f.ats === 'utility') {
    if (!f.utility) next = generator ? 'generator' : 'open';
  } else if (steady || (f.utility && !generator)) {
    // Nothing to gain by waiting if the generators aren't carrying the load.
    next = 'utility';
  } else {
    next = generator ? 'generator' : 'open';
  }
  if (next !== f.ats) {
    f.ats = next;
    events.push({ type: 'atsTransferred', to: next });
  }
  if (f.ats === 'utility') {
    for (const g of f.generators) {
      if (g.phase === 'running' || g.phase === 'starting') {
        g.phase = 'cooling';
        g.since = st.clockMs;
      }
    }
  }
}

/** Bring the ATS, UPS modes and feeds in line with the supplies. True if a feed changed. */
function settle(st: EngineState, events: EngineEvent[]): boolean {
  const f = st.facility;
  if (!f) return false;
  stepAts(st, f, events);
  const supply = f.ats !== 'open';
  let changed = false;
  for (const feed of FEEDS) {
    const u = f.ups[feed];
    const mode = supply ? 'online' : !u.bypass && u.batteryWh > 0 ? 'battery' : 'off';
    if (mode !== u.mode) {
      u.mode = mode;
      events.push({ type: 'upsMode', feed, mode });
    }
    const live = mode !== 'off';
    if (st.feeds[feed] !== live) {
      st.feeds[feed] = live;
      changed = true;
      events.push({ type: 'feedChanged', feed, live });
    }
  }
  return changed;
}

/** Move the plant on by `ms` (the clock has already moved). True if a feed changed. */
export function stepFacility(st: EngineState, ms: number, events: EngineEvent[]): boolean {
  const f = st.facility;
  if (!f) return false;
  for (const feed of FEEDS) {
    const u = f.ups[feed];
    u.loadW = u.mode === 'off' ? 0 : feedLoadW(st, feed);
    if (u.mode === 'battery') {
      u.batteryWh = Math.max(0, u.batteryWh - (u.loadW * ms) / MS_PER_HOUR);
    } else if (u.mode === 'online' && !u.bypass) {
      const gain = (f.spec.ups.rechargeW * ms) / MS_PER_HOUR;
      u.batteryWh = Math.min(f.spec.ups.capacityWh, u.batteryWh + gain);
    }
  }
  stepGenerators(st, f, events);
  return settle(st, events);
}
