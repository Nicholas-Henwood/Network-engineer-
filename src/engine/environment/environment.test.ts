import { describe, expect, it } from 'vitest';
import type { Engine } from '../engine';
import { makeNetworkEngine } from '../testing/fixtures';
import type { EnvSpec } from '../types';

const spec: EnvSpec = {
  supplyC: 22,
  openUPerKwC: 0.5,
  maxRecirculationC: 8,
  reversedPerKwC: 30,
  maxReversedC: 12,
  exhaustPerKwC: 12,
  settleMs: 120_000,
};

/** R2 holds srv1 (2U) and a 1U panel, with `blanks` 10U blanking panels below. */
function hall(opts: { blanks: number; reversed?: boolean }): Engine {
  const e = makeNetworkEngine();
  for (let i = 0; i < opts.blanks; i++) {
    e.setup.addDevice({
      id: `blank${i}`,
      model: 't-blank-10u',
      location: { kind: 'rack', rack: 'R2', u: [1, 22, 32][i] ?? 1, side: 'front' },
    });
  }
  if (opts.reversed) e.setup.moveDevice('srv1', { kind: 'rack', rack: 'R2', u: 20, side: 'rear' });
  e.setup.addEnvironment(spec);
  e.setup.done();
  return e;
}
const inlet = (e: Engine) => e.state.env?.racks['R2']?.inletC ?? NaN;

describe('rack temperatures', () => {
  it('starts settled, and open positions warm the intake', () => {
    const open = hall({ blanks: 0 });
    const filled = hall({ blanks: 3 });
    expect(open.rackAir('R2')).toMatchObject({ openU: 39, loadW: 300, reversed: [] });
    expect(filled.rackAir('R2')?.openU).toBe(9);
    expect(inlet(open)).toBeGreaterThan(inlet(filled));
    expect(inlet(filled)).toBeGreaterThan(22);
    const before = inlet(open);
    open.advance(60_000);
    expect(inlet(open)).toBeCloseTo(before, 6);
  });

  it('cools down gradually once a blanking panel goes in', () => {
    const e = hall({ blanks: 2 });
    e.setup.addDevice({
      id: 'b',
      model: 't-blank-10u',
      location: { kind: 'store', place: 'cart' },
    });
    const start = inlet(e);
    expect(e.mount('b', 'R2', 32, 'front')).toMatchObject({ ok: true });
    const target = e.rackAir('R2')?.targetInletC ?? NaN;
    expect(target).toBeLessThan(start);
    e.advance(60_000);
    expect(inlet(e)).toBeLessThan(start);
    expect(inlet(e)).toBeGreaterThan(target);
    e.advance(1_800_000);
    expect(inlet(e)).toBeCloseTo(target, 2);
  });

  it('spots a server that blows into the cold aisle, unless it is off', () => {
    const e = hall({ blanks: 3, reversed: true });
    expect(e.rackAir('R2')?.reversed).toEqual(['srv1']);
    expect(inlet(e)).toBeGreaterThan(inlet(hall({ blanks: 0 })));
    e.pressPower('srv1');
    expect(e.rackAir('R2')).toMatchObject({ reversed: [], loadW: 0, targetInletC: 22 });
  });

  it('has no air model on sites without one', () => {
    expect(makeNetworkEngine().rackAir('R2')).toBeNull();
  });
});
