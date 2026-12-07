import { describe, expect, it } from 'vitest';
import { Engine } from '../engine';
import { makeTestEngine, testCatalogue, testLayout } from '../testing/fixtures';
import type { Catalogue } from '../types';

/** The test world plus a 1U rail kit, a second server and a spare switch, all on the cart. */
function engineWithSpares(): Engine {
  const catalogue: Catalogue = {
    ...testCatalogue,
    railKits: {
      ...testCatalogue.railKits,
      't-rails-1u': { id: 't-rails-1u', name: '1U rail kit', heightU: 1 },
    },
  };
  const e = Engine.create({ catalogue, layout: testLayout }, 7);
  e.setup.addDevice({
    id: 'pp1',
    model: 't-panel',
    location: { kind: 'rack', rack: 'R1', u: 41, side: 'rear' },
  });
  e.setup.addDevice({ id: 'srv1', model: 't-server', location: { kind: 'store', place: 'cart' } });
  e.setup.addDevice({ id: 'srv2', model: 't-server', location: { kind: 'store', place: 'cart' } });
  e.setup.addDevice({ id: 'sw2', model: 't-switch', location: { kind: 'store', place: 'cart' } });
  e.setup.done();
  return e;
}

describe('mounting rules', () => {
  it('refuses rails of the wrong size for the device', () => {
    const e = engineWithSpares();
    expect(e.installRails('R1', 10, 't-rails-1u').ok).toBe(true);
    expect(e.mount('srv1', 'R1', 10, 'front')).toMatchObject({
      ok: false,
      reason: 'rails-wrong-size',
    });
  });

  it('refuses rails that already carry a device', () => {
    const e = engineWithSpares();
    e.installRails('R1', 10, 't-rails-2u');
    expect(e.mount('srv1', 'R1', 10, 'front').ok).toBe(true);
    expect(e.mount('srv2', 'R1', 10, 'front')).toMatchObject({ ok: false, reason: 'u-occupied' });
  });

  it('refuses ear-mounted equipment in an occupied U', () => {
    const e = engineWithSpares();
    expect(e.mount('sw2', 'R1', 41, 'rear')).toMatchObject({
      ok: false,
      reason: 'u-occupied',
      detail: { u: 41 },
    });
    expect(e.mount('sw2', 'R1', 40, 'rear').ok).toBe(true);
  });

  it('looks up a device model, or nothing for an unknown device', () => {
    const e = engineWithSpares();
    expect(e.model('sw2')?.id).toBe('t-switch');
    expect(e.model('nope')).toBeUndefined();
  });
});

describe('labels', () => {
  it('applies, lists and removes labels', () => {
    const e = makeTestEngine();
    const on = { kind: 'device', device: 'sw1' } as const;
    const r = e.applyLabel('  A01-SW1  ', on);
    expect(r.ok).toBe(true);
    expect(e.labelsOn(on)).toEqual(['A01-SW1']);
    if (!r.ok) return;
    expect(e.removeLabel(r.value).ok).toBe(true);
    expect(e.labelsOn(on)).toEqual([]);
    expect(e.removeLabel(r.value)).toMatchObject({ ok: false, reason: 'unknown-label' });
  });

  it('can place labels during set-up', () => {
    const e = Engine.create({ catalogue: testCatalogue, layout: testLayout }, 1);
    e.setup.addDevice({
      id: 'pp1',
      model: 't-panel',
      location: { kind: 'rack', rack: 'R1', u: 41, side: 'rear' },
    });
    e.setup.addLabel('PP1', { kind: 'device', device: 'pp1' });
    e.setup.done();
    expect(e.labelsOn({ kind: 'device', device: 'pp1' })).toEqual(['PP1']);
  });
});

describe('virtual clock', () => {
  it('advances only forwards', () => {
    const e = makeTestEngine();
    const start = e.state.clockMs;
    e.advance(0);
    e.advance(-5);
    expect(e.state.clockMs).toBe(start);
    const rev = e.revision;
    e.advance(1500);
    expect(e.state.clockMs).toBe(start + 1500);
    expect(e.revision).toBeGreaterThan(rev);
  });

  it('gives engine modules the same state object it publishes', () => {
    const e = makeTestEngine();
    expect(e.internal).toBe(e.state);
  });
});
