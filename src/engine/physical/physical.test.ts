import { describe, expect, it } from 'vitest';
import { Engine } from '../engine';
import { makeTestEngine, testCatalogue, testLayout } from '../testing/fixtures';
import { RACK_UNIT_M, portPlacement, uBottomY } from './geometry';

describe('rack units', () => {
  it('U1 starts at the rack base and each U is 44.45 mm', () => {
    const rack = testLayout.racks['R1']!;
    expect(uBottomY(rack, 1)).toBeCloseTo(0.1, 6);
    expect(uBottomY(rack, 2) - uBottomY(rack, 1)).toBeCloseTo(RACK_UNIT_M, 6);
  });
});

describe('rails and mounting', () => {
  it('refuses to mount a rail-mounted server without rails', () => {
    const e = makeTestEngine();
    const r = e.mount('srv1', 'R2', 20, 'front');
    expect(r).toMatchObject({ ok: false, reason: 'rails-missing' });
  });

  it('moves stored devices between places, but not mounted ones', () => {
    const e = makeTestEngine();
    expect(e.moveStored('srv1', 'hand').ok).toBe(true);
    expect(e.device('srv1')?.location).toEqual({ kind: 'store', place: 'hand' });
    expect(e.moveStored('nope', 'hand')).toMatchObject({ ok: false, reason: 'unknown-device' });
    e.installRails('R2', 20, 't-rails-2u');
    e.mount('srv1', 'R2', 20, 'front');
    expect(e.moveStored('srv1', 'cart')).toMatchObject({ ok: false, reason: 'device-not-stored' });
  });

  it('mounts on matching rails', () => {
    const e = makeTestEngine();
    expect(e.installRails('R2', 20, 't-rails-2u').ok).toBe(true);
    expect(e.mount('srv1', 'R2', 20, 'front').ok).toBe(true);
    expect(e.device('srv1')?.location).toEqual({ kind: 'rack', rack: 'R2', u: 20, side: 'front' });
  });

  it('refuses rails at the wrong U for the server', () => {
    const e = makeTestEngine();
    e.installRails('R2', 20, 't-rails-2u');
    expect(e.mount('srv1', 'R2', 21, 'front')).toMatchObject({
      ok: false,
      reason: 'rails-missing',
    });
  });

  it('refuses rails or devices in occupied U', () => {
    const e = makeTestEngine();
    // pp2 sits at U42 in R2; 2U rails at U41 would overlap U42.
    expect(e.installRails('R2', 41, 't-rails-2u')).toMatchObject({
      ok: false,
      reason: 'u-occupied',
    });
    e.installRails('R2', 20, 't-rails-2u');
    expect(e.installRails('R2', 21, 't-rails-2u')).toMatchObject({
      ok: false,
      reason: 'u-occupied',
    });
  });

  it('refuses positions outside the rack', () => {
    const e = makeTestEngine();
    expect(e.installRails('R2', 0, 't-rails-2u')).toMatchObject({
      ok: false,
      reason: 'u-out-of-range',
    });
    expect(e.installRails('R2', 42, 't-rails-2u')).toMatchObject({
      ok: false,
      reason: 'u-out-of-range',
    });
  });

  it('refuses to mount a device that is already mounted', () => {
    const e = makeTestEngine();
    expect(e.mount('sw1', 'R2', 10, 'front')).toMatchObject({
      ok: false,
      reason: 'device-not-stored',
    });
  });

  it('records which way the device faces', () => {
    const e = makeTestEngine();
    e.installRails('R2', 20, 't-rails-2u');
    e.mount('srv1', 'R2', 20, 'rear');
    const loc = e.device('srv1')?.location;
    expect(loc?.kind === 'rack' && loc.side).toBe('rear');
  });

  it('unmounts only when no cables are attached', () => {
    const e = makeTestEngine();
    e.installRails('R2', 20, 't-rails-2u');
    e.mount('srv1', 'R2', 20, 'front');
    const c = e.createCable('cat6a-2m');
    if (!c.ok) throw new Error('cable');
    expect(e.plug(c.value, 'a', 'srv1:eth0').ok).toBe(true);
    expect(e.unmount('srv1', 'cart')).toMatchObject({ ok: false, reason: 'cables-attached' });
    e.unplug(c.value, 'a');
    expect(e.unmount('srv1', 'cart').ok).toBe(true);
    // Rails stay, and the server can go back on them.
    expect(e.mount('srv1', 'R2', 20, 'front').ok).toBe(true);
  });

  it('a device must be mounted before its power button works', () => {
    const e = makeTestEngine();
    expect(e.pressPower('srv1')).toMatchObject({ ok: false, reason: 'device-not-mounted' });
  });
});

describe('port placement', () => {
  it('a rear-mounted switch has its port side facing the hot aisle (-z)', () => {
    const e = makeTestEngine();
    const p = portPlacement(e.state, testCatalogue, testLayout, 'sw1:Ethernet1/1');
    expect(p?.side).toBe('rear');
    expect(p?.normal.z).toBe(-1);
  });

  it('a front-facing server has its NICs at the rear', () => {
    const e = makeTestEngine();
    e.installRails('R2', 20, 't-rails-2u');
    e.mount('srv1', 'R2', 20, 'front');
    const p = portPlacement(e.state, testCatalogue, testLayout, 'srv1:eth0');
    expect(p?.side).toBe('rear');
  });

  it('a device in storage has no placement', () => {
    const e = makeTestEngine();
    expect(portPlacement(e.state, testCatalogue, testLayout, 'srv1:eth0')).toBeNull();
  });
});

describe('plugging cables', () => {
  function rackedEngine(): Engine {
    const e = makeTestEngine();
    e.installRails('R2', 20, 't-rails-2u');
    e.mount('srv1', 'R2', 20, 'front');
    return e;
  }

  it('connects a lead between two RJ45 ports', () => {
    const e = rackedEngine();
    const c = e.createCable('cat6a-2m');
    if (!c.ok) throw new Error('cable');
    expect(e.plug(c.value, 'a', 'srv1:eth0').ok).toBe(true);
    expect(e.plug(c.value, 'b', 'pp2:P01').ok).toBe(true);
    expect(e.farEnd('srv1:eth0')).toBe('pp2:P01');
    expect(e.cableRoute(c.value)?.points.length).toBeGreaterThan(2);
  });

  it('refuses an RJ45 plug in a power inlet', () => {
    const e = rackedEngine();
    const c = e.createCable('cat6a-2m');
    if (!c.ok) throw new Error('cable');
    expect(e.plug(c.value, 'a', 'srv1:PSU1')).toMatchObject({
      ok: false,
      reason: 'connector-mismatch',
    });
  });

  it('power cords fit PSU inlets at one end and PDU outlets at the other', () => {
    const e = rackedEngine();
    const c = e.createCable('power-2m');
    if (!c.ok) throw new Error('cable');
    expect(e.plug(c.value, 'a', 'srv1:PSU1').ok).toBe(true);
    expect(e.plug(c.value, 'b', 'pduA:OUT1').ok).toBe(true);
    const d = e.createCable('power-2m');
    if (!d.ok) throw new Error('cable');
    expect(e.plug(d.value, 'a', 'pduB:OUT1')).toMatchObject({
      ok: false,
      reason: 'connector-mismatch',
    });
  });

  it('refuses a second plug in an occupied port', () => {
    const e = rackedEngine();
    const c1 = e.createCable('cat6a-2m');
    const c2 = e.createCable('cat6a-2m');
    if (!c1.ok || !c2.ok) throw new Error('cable');
    e.plug(c1.value, 'a', 'pp2:P01');
    expect(e.plug(c2.value, 'a', 'pp2:P01')).toMatchObject({ ok: false, reason: 'port-occupied' });
  });

  it('refuses a lead that is too short for the route', () => {
    const e = rackedEngine();
    const c = e.createCable('cat6a-1m');
    if (!c.ok) throw new Error('cable');
    e.plug(c.value, 'a', 'srv1:eth0'); // U20
    const r = e.plug(c.value, 'b', 'pp2:P01'); // U42: about 1 m higher
    expect(r).toMatchObject({ ok: false, reason: 'cable-too-short' });
    expect(e.state.cables[c.value]?.ends.b).toBeNull();
  });

  it('routes between racks through the overhead tray', () => {
    const e = rackedEngine();
    const route = e.routeForPorts('srv1:eth0', 'sw1:Ethernet1/1');
    expect(route).not.toBeNull();
    const maxY = Math.max(...(route?.points.map((p) => p.y) ?? [0]));
    expect(maxY).toBeCloseTo(testLayout.rows['ROW']!.trayM, 6);
    // The same route inside one rack never goes up to the tray.
    const local = e.routeForPorts('srv1:eth0', 'pp2:P01');
    expect(Math.max(...(local?.points.map((p) => p.y) ?? [0]))).toBeLessThan(2.2);
  });

  it('a cross-rack route is longer than a same-rack route', () => {
    const e = rackedEngine();
    const cross = e.routeForPorts('srv1:eth0', 'sw1:Ethernet1/1')?.lengthM ?? 0;
    const local = e.routeForPorts('srv1:eth0', 'pp2:P01')?.lengthM ?? 0;
    expect(cross).toBeGreaterThan(local);
  });

  it('refuses to plug into a device in storage', () => {
    const e = makeTestEngine();
    const c = e.createCable('cat6a-2m');
    if (!c.ok) throw new Error('cable');
    expect(e.plug(c.value, 'a', 'srv1:eth0')).toMatchObject({
      ok: false,
      reason: 'device-not-mounted',
    });
  });

  it('unplugging frees the port and the cable end', () => {
    const e = rackedEngine();
    const c = e.createCable('cat6a-2m');
    if (!c.ok) throw new Error('cable');
    e.plug(c.value, 'a', 'srv1:eth0');
    expect(e.unplug(c.value, 'a')).toEqual({ ok: true, value: 'srv1:eth0' });
    expect(e.port('srv1:eth0')?.plug).toBeNull();
    expect(e.unplug(c.value, 'a')).toMatchObject({ ok: false, reason: 'port-empty' });
  });
});

describe('labels', () => {
  it('applies and replaces labels on a cable end', () => {
    const e = makeTestEngine();
    const c = e.createCable('cat6a-2m');
    if (!c.ok) throw new Error('cable');
    e.applyLabel('FIRST', { kind: 'cable-end', cable: c.value, end: 'a' });
    e.applyLabel('  SECOND ', { kind: 'cable-end', cable: c.value, end: 'a' });
    expect(e.labelsOn({ kind: 'cable-end', cable: c.value, end: 'a' })).toEqual(['SECOND']);
  });

  it('refuses labels on things that do not exist', () => {
    const e = makeTestEngine();
    expect(e.applyLabel('X', { kind: 'device', device: 'nope' })).toMatchObject({
      ok: false,
      reason: 'unknown-device',
    });
  });
});

describe('revision and events', () => {
  it('bumps the revision and emits events on change', () => {
    const e = makeTestEngine();
    const seen: string[] = [];
    e.subscribe((events) => {
      for (const ev of events) seen.push(ev.type);
    });
    const before = e.revision;
    e.installRails('R2', 20, 't-rails-2u');
    expect(e.revision).toBe(before + 1);
    expect(seen).toContain('railsInstalled');
  });
});

describe('serialisation', () => {
  it('restores to an identical state and keeps behaving the same', () => {
    const e = makeTestEngine(7);
    e.installRails('R2', 20, 't-rails-2u');
    e.mount('srv1', 'R2', 20, 'front');
    const snap = e.snapshot();
    const r = Engine.restore({ catalogue: testCatalogue, layout: testLayout }, snap);
    expect(r.snapshot()).toEqual(snap);
    expect(JSON.parse(JSON.stringify(snap))).toEqual(snap);
    // Both engines accept and refuse the same next move.
    expect(r.mount('srv1', 'R2', 20, 'front')).toEqual(e.mount('srv1', 'R2', 20, 'front'));
  });

  it('the snapshot is a copy, not a live view', () => {
    const e = makeTestEngine();
    const snap = e.snapshot();
    e.installRails('R2', 20, 't-rails-2u');
    expect(Object.keys(snap.rails)).toHaveLength(0);
  });
});
