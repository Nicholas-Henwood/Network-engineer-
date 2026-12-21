import { describe, expect, it } from 'vitest';
import type { EngineEvent } from '../core/events';
import type { Engine } from '../engine';
import { makeNetworkEngine } from '../testing/fixtures';
import type { FacilitySpec } from '../types';
import { upsRuntimeMs } from './facility';

const spec: FacilitySpec = {
  baseLoadW: 9_000,
  confirmMs: 3_000,
  startMs: 10_000,
  returnMs: 60_000,
  cooldownMs: 30_000,
  generators: ['G1', 'G2'],
  ups: { capacityWh: 1_000, rechargeW: 2_000 },
};

function plant(over: Partial<FacilitySpec> = {}): { e: Engine; seen: EngineEvent['type'][] } {
  const e = makeNetworkEngine();
  e.setup.addFacility({ ...spec, ...over });
  e.setup.done();
  const seen: EngineEvent['type'][] = [];
  e.subscribe((events) => seen.push(...events.map((x) => x.type)));
  return { e, seen };
}
const f = (e: Engine) => {
  const s = e.state.facility;
  if (!s) throw new Error('no facility');
  return s;
};

describe('facility power chain', () => {
  it('carries the load through a grid failure: UPS, then generators, then back', () => {
    const { e, seen } = plant();
    e.setUtility(false);
    expect(f(e).ats).toBe('open');
    expect(f(e).ups.A.mode).toBe('battery');
    expect(e.state.feeds).toEqual({ A: true, B: true });
    expect(e.device('srv1')?.powered).toBe(true);

    e.advance(2_000);
    expect(f(e).generators.every((g) => g.phase === 'stopped')).toBe(true);
    e.advance(1_000);
    expect(f(e).generators.every((g) => g.phase === 'starting')).toBe(true);
    e.advance(10_000);
    expect(f(e).ats).toBe('generator');
    expect(f(e).ups.A.mode).toBe('online');
    expect(f(e).ups.A.batteryWh).toBeLessThan(1_000);

    e.setUtility(true);
    expect(f(e).ats).toBe('generator');
    e.advance(59_000);
    expect(f(e).ats).toBe('generator');
    e.advance(1_000);
    expect(f(e).ats).toBe('utility');
    expect(f(e).generators[0]?.phase).toBe('cooling');
    e.advance(30_000);
    expect(f(e).generators[0]?.phase).toBe('stopped');

    // The racks never lost power, and the steps came in this order.
    expect(seen).not.toContain('feedChanged');
    expect(seen).not.toContain('linkDown');
    const order = ['utilityLost', 'generatorStarting', 'generatorRunning', 'utilityRestored'];
    const at = order.map((t) => seen.indexOf(t as EngineEvent['type']));
    expect(at).toEqual([...at].sort((a, b) => a - b));
    expect(at).not.toContain(-1);
  });

  it('drains the battery at the rate of the load, and recharges it afterwards', () => {
    const { e } = plant();
    e.advance(1_000);
    const load = f(e).ups.A.loadW;
    expect(load).toBeGreaterThan(9_000);
    expect(upsRuntimeMs(e.state, 'A')).toBeCloseTo((1_000 / load) * 3_600_000, 3);
    e.setUtility(false);
    e.advance(5_000);
    expect(f(e).ups.A.batteryWh).toBeCloseTo(1_000 - (load * 5) / 3600, 6);
    e.advance(120_000);
    e.setUtility(true);
    e.advance(600_000);
    expect(f(e).ups.A.batteryWh).toBe(1_000);
  });

  it('rides through one failed generator, but not two', () => {
    const one = plant();
    one.e.setup.setPlantFault({ generator: 'G1' });
    one.e.setUtility(false);
    one.e.advance(20_000);
    expect(f(one.e).generators.map((g) => g.phase)).toEqual(['failed', 'running']);
    expect(f(one.e).ats).toBe('generator');

    const both = plant({ ups: { capacityWh: 100, rechargeW: 2_000 } });
    both.e.setup.setPlantFault({ generator: 'G1' });
    both.e.setup.setPlantFault({ generator: 'G2' });
    both.e.setUtility(false);
    both.e.advance(120_000);
    expect(f(both.e).ups.A).toMatchObject({ mode: 'off', batteryWh: 0 });
    expect(both.e.state.feeds).toEqual({ A: false, B: false });
    expect(both.e.device('srv1')?.powered).toBe(false);
    expect(both.seen).toContain('linkDown');

    // The grid comes back: nothing else is carrying the load, so there is no wait.
    both.e.setUtility(true);
    expect(both.e.state.feeds).toEqual({ A: true, B: true });
    expect(both.e.device('srv1')?.powered).toBe(true);
  });

  it('drops a feed at once when its UPS is in bypass, and dual-fed kit stays up', () => {
    const { e } = plant();
    e.setup.setPlantFault({ bypass: 'A' });
    e.setUtility(false);
    expect(e.state.feeds).toEqual({ A: false, B: true });
    expect(e.device('srv1')).toMatchObject({ powered: true, psuLive: { '1': false, '2': true } });
    e.advance(13_000);
    expect(e.state.feeds).toEqual({ A: true, B: true });
  });

  it('is saved and restored exactly, and sites without a plant refuse grid events', () => {
    const { e } = plant();
    e.setUtility(false);
    e.advance(5_000);
    const deps = { catalogue: e.catalogue, layout: e.layout };
    const copy = (e.constructor as typeof Engine).restore(deps, e.snapshot());
    e.advance(20_000);
    copy.advance(20_000);
    expect(copy.snapshot()).toEqual(e.snapshot());
    expect(makeNetworkEngine().setUtility(false)).toMatchObject({ reason: 'no-facility' });
  });
});
