import { describe, expect, it } from 'vitest';
import { makeNetworkEngine, makeTestEngine } from '../testing/fixtures';
import type { EngineEvent } from '../core/events';

describe('power', () => {
  it('powers a switched-on device with a live PSU', () => {
    const e = makeNetworkEngine();
    expect(e.device('sw1')?.powered).toBe(true);
    expect(e.device('sw1')?.psuLive).toEqual({ '1': true, '2': true });
  });

  it('keeps a device off until it is switched on', () => {
    const e = makeNetworkEngine();
    e.pressPower('srv1');
    expect(e.device('srv1')?.powered).toBe(false);
    expect(e.device('srv1')?.psuLive).toEqual({ '1': true, '2': true });
    e.pressPower('srv1');
    expect(e.device('srv1')?.powered).toBe(true);
  });

  it('runs on one PSU when the other loses power, and goes off with neither', () => {
    const e = makeNetworkEngine();
    e.unplug('pwr-srv1-a', 'b');
    expect(e.device('srv1')?.powered).toBe(true);
    expect(e.device('srv1')?.psuLive).toEqual({ '1': false, '2': true });
    e.unplug('pwr-srv1-b', 'b');
    expect(e.device('srv1')?.powered).toBe(false);
  });

  it('cannot power a device that is not mounted', () => {
    const e = makeTestEngine();
    expect(e.pressPower('srv1')).toMatchObject({ ok: false, reason: 'device-not-mounted' });
  });

  it('powers nothing from an unmounted cord end', () => {
    const e = makeNetworkEngine();
    e.unplug('pwr-sw1-a', 'a');
    e.unplug('pwr-sw1-b', 'a');
    expect(e.device('sw1')?.powered).toBe(false);
  });

  it('shares a device’s load across its live PSUs', () => {
    const e = makeNetworkEngine();
    // R2: srv1 (300 W) split over both PDUs.
    expect(e.device('r2-pdu-a')?.loadW).toBe(150);
    expect(e.device('r2-pdu-b')?.loadW).toBe(150);
    e.unplug('pwr-srv1-a', 'b');
    expect(e.device('r2-pdu-a')?.loadW).toBe(0);
    expect(e.device('r2-pdu-b')?.loadW).toBe(300);
  });

  it('reports power changes as events', () => {
    const e = makeNetworkEngine();
    const seen: EngineEvent[] = [];
    e.subscribe((ev) => seen.push(...ev));
    e.pressPower('srv1');
    expect(seen).toContainEqual({ type: 'powerChanged', device: 'srv1', powered: false });
  });

  it('trips a breaker when the PDU is overloaded, then cascades to the other feed', () => {
    const e = makeNetworkEngine();
    // Push the rating down so a 300 W server overloads a PDU on its own.
    const model = e.catalogue.devices['t-pdu'];
    const saved = model?.breakerA;
    if (!model || saved === undefined) throw new Error('fixture');
    model.breakerA = 1; // 230 W
    try {
      e.pressPower('srv1');
      e.pressPower('srv1');
      // 150 W each: fine. Lose feed A's cord: 300 W on B trips it.
      e.unplug('pwr-srv1-a', 'b');
      expect(e.device('r2-pdu-b')?.tripped).toBe(true);
      expect(e.device('srv1')?.powered).toBe(false);
      expect(e.resetBreaker('r2-pdu-b').ok).toBe(true);
      // Still overloaded: trips again.
      expect(e.device('r2-pdu-b')?.tripped).toBe(true);
      expect(e.resetBreaker('srv1')).toMatchObject({ ok: false, reason: 'unknown-device' });
    } finally {
      model.breakerA = saved;
    }
  });
});
