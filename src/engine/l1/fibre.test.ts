import { describe, expect, it } from 'vitest';
import { makeFibreEngine, type FibreOpts } from '../testing/fibre';
import type { FibreEnd } from '../types';

const A = 'fs1:Ethernet1/1';
const link = (o?: FibreOpts) => makeFibreEngine(o).link(A);
const lead = (cable: string, end: 'a' | 'b'): FibreEnd => ({ kind: 'lead', cable, end });
const panel = (port: string): FibreEnd => ({ kind: 'port', port });

describe('fibre links', () => {
  it('comes up when optics, glass, polarity and light all match', () => {
    expect(link()).toMatchObject({ up: true, speed: 10000, errorRate: 0, lengthM: 64 });
  });

  it('gives a reason for each kind of mismatch', () => {
    const lr = { model: 'lr' };
    expect(link({ opticB: null })?.reason).toBe('no-optic');
    expect(link({ opticB: lr })?.reason).toBe('optic-mismatch');
    expect(link({ opticA: lr, opticB: lr })?.reason).toBe('wrong-fibre');
    expect(link({ leadA: { model: 'os2-2m' } })?.reason).toBe('wrong-fibre');
    expect(link({ trunk: { lengthM: 450 } })?.reason).toBe('too-long');
    const os2 = { model: 'os2-2m' };
    const sm = { trunk: { fibre: 'os2' as const }, leadA: os2, leadB: os2 };
    expect(link({ ...sm, opticA: lr, opticB: lr })?.up).toBe(true);
  });

  it('needs an odd number of crossings: one straight section breaks it, two cancel out', () => {
    expect(link({ trunk: { straight: true } })?.reason).toBe('polarity');
    expect(link({ leadA: { flipped: true } })?.reason).toBe('polarity');
    expect(link({ trunk: { straight: true }, leadA: { flipped: true } })?.up).toBe(true);
  });

  it('loses frames when little light arrives, and goes down when too little does', () => {
    const weak = link({ leadA: { faces: { a: 'clean', b: 'oil' } }, opticA: { fadedDb: 3.5 } });
    expect(weak?.up).toBe(true);
    expect(weak?.errorRate).toBeGreaterThan(0);
    const dark = link({ leadA: { faces: { a: 'clean', b: 'oil' } }, opticA: { fadedDb: 5 } });
    expect(dark).toMatchObject({ up: false, reason: 'low-light' });
  });
});

describe('transceivers', () => {
  it('fade while the clock runs, show it in their readings, and are cured by a swap', () => {
    const e = makeFibreEngine({ opticA: { fadeDbPerHour: 4 } });
    const down: string[] = [];
    e.subscribe((ev) => down.push(...ev.filter((x) => x.type === 'linkDown').map((x) => x.type)));
    expect(e.opticReadings(A)).toMatchObject({ txDbm: -2, txLow: false, rxLow: false });
    e.advance(90 * 60_000);
    expect(e.opticReadings(A)).toMatchObject({ txDbm: -8, txLow: true, rxLow: false });
    expect(e.opticReadings('fs2:Ethernet1/1')).toMatchObject({ txLow: false, rxDbm: -8.8 });
    expect(e.link(A)?.up).toBe(true);
    e.advance(30 * 60_000);
    expect(e.link(A)).toMatchObject({ up: false, reason: 'low-light' });
    expect(down).toHaveLength(1);

    expect(e.removeOptic(A, 'hand')).toMatchObject({ reason: 'cables-attached' });
    e.unplug('lead-a', 'a');
    expect(e.removeOptic(A, 'hand')).toMatchObject({ ok: true, value: 'opt1' });
    expect(e.plug('lead-a', 'a', A)).toMatchObject({ reason: 'no-optic' });
    const spare = e.createOptic('sr', 'hand');
    if (!spare.ok) throw new Error('no spare');
    expect(e.fitOptic(spare.value, 'fp1:P02')).toMatchObject({ reason: 'not-a-cage' });
    expect(e.fitOptic(spare.value, 'fs2:Ethernet1/1')).toMatchObject({ reason: 'cage-occupied' });
    expect(e.fitOptic(spare.value, A).ok).toBe(true);
    expect(e.plug('lead-a', 'a', A).ok).toBe(true);
    expect(e.link(A)).toMatchObject({ up: true, errorRate: 0 });
  });

  it('read no light when the far end is off or the polarity is wrong', () => {
    const e = makeFibreEngine();
    e.pressPower('fs2');
    expect(e.opticReadings(A)).toMatchObject({ rxDbm: null, rxLow: true, txLow: false });
    const crossed = makeFibreEngine({ trunk: { straight: true } });
    expect(crossed.opticReadings(A)?.rxDbm).toBeNull();
  });
});

describe('fibre tools', () => {
  it('inspects and cleans loose ends: dust in one pass, oil in two, scratches never', () => {
    const e = makeFibreEngine({ leadA: { faces: { a: 'damaged', b: 'oil' } } });
    expect(e.inspectEnd('lead-a', 'b')).toMatchObject({ reason: 'cable-not-loose' });
    expect(e.inspectEnd('pw', 'a')).toMatchObject({ reason: 'unknown-cable' });
    e.unplug('lead-a', 'a');
    e.unplug('lead-a', 'b');
    const see = (end: 'a' | 'b') => {
      const r = e.inspectEnd('lead-a', end);
      return r.ok ? r.value.face : r.reason;
    };
    expect(see('b')).toBe('oil');
    e.cleanEnd('lead-a', 'b');
    expect(see('b')).toBe('dust');
    e.cleanEnd('lead-a', 'b');
    expect(see('b')).toBe('clean');
    e.cleanEnd('lead-a', 'a');
    expect(see('a')).toBe('damaged');
  });

  it('measures loss end to end against the budget', () => {
    const e = makeFibreEngine({
      leadA: { faces: { a: 'clean', b: 'oil' } },
      trunk: { splices: 1 },
    });
    const ends = [lead('lead-a', 'a'), lead('lead-b', 'a')] as const;
    expect(e.testLoss(...ends)).toMatchObject({ reason: 'cable-not-loose' });
    e.unplug('lead-a', 'a');
    e.unplug('lead-b', 'a');
    const dirty = e.testLoss(...ends);
    // 2 connector pairs, 1 splice, 64 m of glass and an oily end face, against the budget.
    expect(dirty).toMatchObject({ value: { pass: false, connectors: 2, splices: 1, lengthM: 64 } });
    expect(dirty.ok && dirty.value.lossDb).toBeCloseTo(4.09, 1);
    expect(dirty.ok && dirty.value.budgetDb).toBeCloseTo(2.02, 1);
    e.unplug('lead-a', 'b');
    e.cleanEnd('lead-a', 'b');
    e.cleanEnd('lead-a', 'b');
    // Unplugged at the panel, no light gets from one end to the other.
    expect(e.testLoss(...ends)).toMatchObject({ value: { pass: false, lossDb: null } });
    e.plug('lead-a', 'b', 'fp1:P01');
    expect(e.testLoss(...ends)).toMatchObject({ value: { pass: true } });
  });

  it('refuses to test a run that is still plugged into equipment', () => {
    const e = makeFibreEngine();
    e.unplug('lead-a', 'a');
    expect(e.testLoss(lead('lead-a', 'a'), panel('fp2:P02'))).toMatchObject({
      reason: 'fibre-in-use',
    });
    expect(e.testLoss(panel('fp1:P01'), panel('fp2:P01'))).toMatchObject({
      reason: 'port-occupied',
    });
  });

  it('shows crossed and straight runs with the fault locator, and a flipped lead fixes one', () => {
    const e = makeFibreEngine({ trunk: { straight: true } });
    e.unplug('lead-a', 'b');
    e.unplug('lead-b', 'b');
    const ends = [panel('fp1:P01'), panel('fp2:P01')] as const;
    expect(e.testPolarity(...ends)).toMatchObject({ value: { pass: false, glows: 1 } });
    e.plug('lead-b', 'b', 'fp2:P01');
    e.flipLead('lead-a', 'b');
    e.plug('lead-a', 'b', 'fp1:P01');
    expect(e.link(A)?.up).toBe(true);
    const good = makeFibreEngine();
    good.unplug('lead-a', 'b');
    good.unplug('lead-b', 'b');
    expect(good.testPolarity(...ends)).toMatchObject({ value: { pass: true, glows: 2 } });
  });

  it('keeps copper testers off fibre', () => {
    const e = makeFibreEngine();
    e.unplug('lead-a', 'a');
    e.unplug('lead-a', 'b');
    e.unplug('lead-b', 'b');
    expect(e.certifyLead('lead-a')).toMatchObject({ reason: 'connector-mismatch' });
    expect(e.certifyLink('fp1:P01', 'fp2:P01')).toMatchObject({ reason: 'connector-mismatch' });
  });
});
