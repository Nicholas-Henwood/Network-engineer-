import { describe, expect, it } from 'vitest';
import { content } from '../../content';
import { GameSession } from './session';

function startSession() {
  let changes = 0;
  const s = GameSession.start(
    content.sites[0]!,
    content.catalogue,
    { seed: 7, cartRails: ['kx-rails-2u'] },
    {
      now: () => 1_000,
      onChange: () => {
        changes++;
      },
    },
  );
  return { s, changes: () => changes };
}

/** Walk to a rack the way the navigation stack does. */
function goToRack(s: GameSession, rack: string) {
  s.moveTo({ kind: 'room', room: 'hall-a' });
  s.moveTo({ kind: 'row', row: 'A' });
  return s.moveTo({ kind: 'rack', rack });
}

describe('every action writes evidence and schedules a save', () => {
  it('logs successes and failures alike', () => {
    const { s, changes } = startSession();
    const before = changes();
    const r1 = s.moveTo({ kind: 'room', room: 'hall-a' });
    const r2 = s.pickUp({ kind: 'device', device: 'nope' });
    expect(r1.ok).toBe(true);
    expect(r2).toMatchObject({ ok: false, reason: 'unknown-device' });
    expect(changes() - before).toBe(2);
    const ev = s.pendingEvidence;
    expect(ev).toHaveLength(2);
    expect(ev[0]).toMatchObject({ kind: 'action', what: 'moveTo room:hall-a', ok: true, t: 1000 });
    expect(ev[1]).toMatchObject({ ok: false, data: { reason: 'unknown-device' } });
  });

  it('hands evidence over once, with a running index', () => {
    const { s } = startSession();
    s.moveTo({ kind: 'room', room: 'hall-a' });
    s.moveTo({ kind: 'row', row: 'A' });
    const first = s.takeEvidence();
    expect(first.start).toBe(0);
    expect(first.entries).toHaveLength(2);
    s.moveTo({ kind: 'site' });
    const second = s.takeEvidence();
    expect(second.start).toBe(2);
    expect(second.entries).toHaveLength(1);
    expect(s.takeEvidence().entries).toHaveLength(0);
  });
});

describe('location rules', () => {
  it('refuses work on a rack the player is not at', () => {
    const { s } = startSession();
    goToRack(s, 'A01');
    expect(s.pickUp({ kind: 'stock', model: 'cat6a-1m' })).toMatchObject({
      ok: false,
      reason: 'out-of-reach',
    });
    s.moveCart('A01');
    s.pickUp({ kind: 'stock', model: 'cat6a-1m' });
    expect(s.hand?.kind).toBe('lead');
    // At A01, so plugging into A02's panel is refused.
    expect(s.plug('a02-pp1:P05')).toMatchObject({ ok: false, reason: 'not-here' });
    expect(s.pressPower('srv-01')).toMatchObject({ ok: true });
  });

  it('keeps locked racks closed', () => {
    const { s } = startSession();
    s.moveTo({ kind: 'room', room: 'hall-a' });
    expect(s.moveTo({ kind: 'rack', rack: 'A04' })).toMatchObject({
      ok: false,
      reason: 'rack-locked',
    });
    expect(s.at).toEqual({ kind: 'room', room: 'hall-a' });
  });

  it('needs the cart within reach to take things from it', () => {
    const { s } = startSession();
    goToRack(s, 'A02');
    expect(s.pickUp({ kind: 'rails', kit: 'kx-rails-2u' })).toMatchObject({
      ok: false,
      reason: 'out-of-reach',
    });
    expect(s.moveCart('A02').ok).toBe(true);
    expect(s.pickUp({ kind: 'rails', kit: 'kx-rails-2u' }).ok).toBe(true);
    expect(s.state.cart.rails).toEqual([]);
  });

  it('cannot move the cart from the site map', () => {
    const { s } = startSession();
    expect(s.moveCart('A02')).toMatchObject({ ok: false, reason: 'not-here' });
  });
});

describe('rack and stack through the action layer', () => {
  it('fits rails, mounts the server and powers it', () => {
    const { s } = startSession();
    goToRack(s, 'A02');
    s.moveCart('A02');
    expect(s.cartDevices()).toEqual(['srv-02']);
    expect(s.pickUp({ kind: 'rails', kit: 'kx-rails-2u' }).ok).toBe(true);
    expect(s.pickUp({ kind: 'device', device: 'srv-02' })).toMatchObject({
      ok: false,
      reason: 'hands-full',
    });
    expect(s.installRails('A02', 20).ok).toBe(true);
    expect(s.pickUp({ kind: 'device', device: 'srv-02' }).ok).toBe(true);
    expect(s.engine.device('srv-02')?.location).toEqual({ kind: 'store', place: 'hand' });
    expect(s.mount('A02', 20, 'front').ok).toBe(true);
    expect(s.hand).toBeNull();
    expect(s.engine.device('srv-02')?.location).toMatchObject({ kind: 'rack', rack: 'A02', u: 20 });
    expect(s.pressPower('srv-02')).toMatchObject({ ok: true, value: true });
  });

  it('keeps the device in hand when mounting fails', () => {
    const { s } = startSession();
    goToRack(s, 'A02');
    s.moveCart('A02');
    s.pickUp({ kind: 'device', device: 'srv-02' });
    expect(s.mount('A02', 20, 'front')).toMatchObject({ ok: false, reason: 'rails-missing' });
    expect(s.hand).toEqual({ kind: 'device', device: 'srv-02' });
    expect(s.drop().ok).toBe(true);
    expect(s.cartDevices()).toEqual(['srv-02']);
  });

  it('unmounts into the hand', () => {
    const { s } = startSession();
    goToRack(s, 'A02');
    s.moveCart('A02');
    s.pickUp({ kind: 'rails', kit: 'kx-rails-2u' });
    s.installRails('A02', 20);
    s.pickUp({ kind: 'device', device: 'srv-02' });
    s.mount('A02', 20, 'rear');
    expect(s.unmount('srv-02').ok).toBe(true);
    expect(s.hand).toEqual({ kind: 'device', device: 'srv-02' });
  });
});

describe('patching: carry, tap-tap and drag', () => {
  it('carries a cable end from one rack to another', () => {
    const { s } = startSession();
    goToRack(s, 'A02');
    s.moveCart('A02');
    s.pickUp({ kind: 'stock', model: 'cat6a-3m' });
    expect(s.plug('a02-pp1:P01').ok).toBe(true);
    expect(s.hand).toMatchObject({ kind: 'cable-end', end: 'b' });
    s.moveTo({ kind: 'row', row: 'A' });
    s.moveTo({ kind: 'rack', rack: 'A01' });
    expect(s.plug('a01-sw1:Ethernet1/3').ok).toBe(true);
    expect(s.hand).toBeNull();
  });

  it('reports a lead that is too short, and keeps the end in hand', () => {
    const { s } = startSession();
    goToRack(s, 'A02');
    s.moveCart('A02');
    s.pickUp({ kind: 'stock', model: 'cat6a-0_5m' });
    s.plug('a02-pp1:P01');
    s.moveTo({ kind: 'row', row: 'A' });
    s.moveTo({ kind: 'rack', rack: 'A01' });
    const r = s.plug('a01-sw1:Ethernet1/3');
    expect(r).toMatchObject({ ok: false, reason: 'cable-too-short' });
    expect(s.hand?.kind).toBe('cable-end');
  });

  it('connects both ends at once, or neither', () => {
    const { s } = startSession();
    goToRack(s, 'A01');
    s.moveCart('A01');
    s.pickUp({ kind: 'stock', model: 'cat6a-1m' });
    expect(s.connect('a01-pp1:P05', 'a01-sw1:Ethernet1/5').ok).toBe(true);
    expect(s.hand).toBeNull();
    s.pickUp({ kind: 'stock', model: 'cat6a-1m' });
    // Second port already taken: nothing is left plugged.
    expect(s.connect('a01-pp1:P06', 'a01-sw1:Ethernet1/5')).toMatchObject({
      ok: false,
      reason: 'port-occupied',
    });
    expect(s.engine.port('a01-pp1:P06')?.plug).toBeNull();
    expect(s.hand?.kind).toBe('lead');
  });

  it('unplugs into the hand: an end first, then the whole lead', () => {
    const { s } = startSession();
    goToRack(s, 'A01');
    s.moveCart('A01');
    s.pickUp({ kind: 'stock', model: 'cat6a-1m' });
    s.connect('a01-pp1:P05', 'a01-sw1:Ethernet1/5');
    expect(s.unplug('a01-sw1:Ethernet1/5').ok).toBe(true);
    expect(s.hand).toMatchObject({ kind: 'cable-end', end: 'b' });
    expect(s.unplug('a01-pp1:P05').ok).toBe(true);
    expect(s.hand?.kind).toBe('lead');
    expect(s.unplug('a01-pp1:P05')).toMatchObject({ ok: false, reason: 'port-empty' });
    expect(s.drop().ok).toBe(true);
    expect(s.state.cart.leads).toHaveLength(1);
  });
});

describe('labels', () => {
  it('prints and applies labels to devices and cable ends', () => {
    const { s } = startSession();
    goToRack(s, 'A01');
    expect(s.printLabel('  ')).toMatchObject({ ok: false, reason: 'label-empty' });
    s.printLabel('A01-U20');
    expect(s.applyLabel(3, { kind: 'device', device: 'srv-01' })).toMatchObject({
      ok: false,
      reason: 'no-label',
    });
    expect(s.applyLabel(0, { kind: 'device', device: 'srv-01' }).ok).toBe(true);
    expect(s.engine.labelsOn({ kind: 'device', device: 'srv-01' })).toEqual(['A01-U20']);
    expect(s.state.labels).toEqual([]);
    // A device in another rack is out of reach.
    s.printLabel('A02-U42');
    expect(s.applyLabel(0, { kind: 'device', device: 'a02-pp1' })).toMatchObject({
      ok: false,
      reason: 'not-here',
    });
  });
});

describe('snapshots', () => {
  it('restores exactly, including the held cable end', () => {
    const { s } = startSession();
    goToRack(s, 'A02');
    s.moveCart('A02');
    s.pickUp({ kind: 'stock', model: 'cat6a-3m' });
    s.plug('a02-pp1:P01');
    s.setView([{ level: 'site' }, { level: 'room', room: 'hall-a' }]);
    const snap = JSON.parse(JSON.stringify(s.snapshot())) as ReturnType<typeof s.snapshot>;
    const back = GameSession.restore(content.sites[0]!, content.catalogue, snap, { now: () => 0 });
    expect(back.snapshot()).toEqual(s.snapshot());
    expect(back.hand).toMatchObject({ kind: 'cable-end' });
  });

  it('rejects a damaged game state', () => {
    const { s } = startSession();
    const snap = s.snapshot();
    const bad = {
      ...snap,
      game: { ...snap.game, hand: { kind: 'banana' } },
    } as unknown as typeof snap;
    expect(() =>
      GameSession.restore(content.sites[0]!, content.catalogue, bad, { now: () => 0 }),
    ).toThrow();
  });
});
