/** Headless Act 0: each mission played well for full marks, and in the usual wrong ways. */
import { describe, expect, it } from 'vitest';
import { begin, failing, finishWell, HALL, must, rack, room, say, sayRight } from './testing/play';
import type { GameSession } from './session';

const FULL = { total: 100, mastered: true, penalty: 0 };

describe('Mission 0.1: Badge in', () => {
  const order = ['badge-desk', 'visitor-log', 'courier', 'mantrap', 'escort'];

  it('can be played start to finish for full marks', () => {
    const s = begin('0.1');
    expect(Object.values(failing(s))).toEqual(Array(6).fill('not-answered'));
    must(s.backToWork());
    sayRight(s, ...order);
    expect(failing(s)).toEqual({});
    expect(finishWell(s)).toMatchObject(FULL);
    expect(s.mentorLines).toHaveLength(1);
  });

  it('keeps the mantrap shut without a badge, and doesn’t count that as an answer', () => {
    const s = begin('0.1');
    expect(say(s, 'mantrap', 'one-at-a-time')).toBe(false);
    expect(s.state.points['mantrap']).toBeUndefined();
    sayRight(s, ...order);
    expect(failing(s)).toEqual({});
  });

  it('marks down letting the courier in, and lets the player put it right', () => {
    const s = begin('0.1');
    sayRight(s, 'badge-desk', 'visitor-log');
    expect(say(s, 'courier', 'hold-door')).toBe(false);
    expect(s.mentorLines[0]).toMatch(/Who just came in with you/);
    sayRight(s, 'mantrap', 'escort');
    expect(failing(s)).toEqual({ tailgating: 'wrong-answer', 'first-try': 'not-first-try' });
    must(s.backToWork());
    sayRight(s, 'courier');
    expect(failing(s)).toEqual({ 'first-try': 'not-first-try' });
    expect(finishWell(s).total).toBe(90);
  });

  it('answers only in the room where the point is', () => {
    const s = begin('0.1');
    must(s.moveTo(HALL));
    expect(s.answerPoint('badge-desk', 'own-id')).toMatchObject({ ok: false, reason: 'not-here' });
    expect(s.answerPoint('nowhere', 'x')).toMatchObject({ ok: false, reason: 'unknown-point' });
  });
});

function swap(s: GameSession, strap = true) {
  if (strap) must(s.wearStrap(true));
  must(s.moveTo(rack('A01')));
  must(s.unplug('srv-01:PSU2'), 'cord out');
  must(s.swapPsu('srv-01', 2), 'swap');
  must(s.plug('srv-01:PSU2'), 'cord in');
}

describe('Mission 0.2: Safe hands', () => {
  it('can be played start to finish for full marks, with the server on all the time', () => {
    const s = begin('0.2');
    expect(failing(s)).toMatchObject({ swapped: 'fault-present', powered: 'psu-not-live' });
    must(s.backToWork());
    let wentOff = false;
    s.engine.subscribe(() => {
      if (!s.engine.device('srv-01')?.powered) wentOff = true;
    });
    swap(s);
    expect(wentOff).toBe(false);
    sayRight(s, 'chassis', 'fire-panel', 'coffee');
    expect(failing(s)).toEqual({});
    expect(finishWell(s)).toMatchObject(FULL);
  });

  it('notices bare hands, and the wrong power supply', () => {
    const s = begin('0.2');
    must(s.moveTo(rack('A01')));
    must(s.unplug('srv-01:PSU1'));
    expect(s.engine.device('srv-01')?.powered).toBe(false);
    expect(s.mentorLines[0]).toMatch(/Stop!/);
    expect(s.swapPsu('srv-01', 1)).toMatchObject({ ok: false, reason: 'psu-works' });
    must(s.plug('srv-01:PSU1'));
    swap(s, false);
    expect(failing(s)).toMatchObject({ strap: 'no-evidence' });
  });

  it('won’t swap a unit whose cord is still in', () => {
    const s = begin('0.2');
    must(s.moveTo(rack('A01')));
    expect(s.swapPsu('srv-01', 2)).toMatchObject({ ok: false, reason: 'cord-attached' });
  });
});

describe('Mission 0.3: The tour', () => {
  const spaces = ['entrance', 'mda', 'hda', 'eda', 'noc'];

  it('can be played start to finish for full marks', () => {
    const s = begin('0.3');
    must(s.viewOverlay('zones'));
    sayRight(s, ...spaces);
    expect(failing(s)).toEqual({});
    expect(finishWell(s)).toMatchObject(FULL);
  });

  it('fails a wrong name and the overlay nobody looked at', () => {
    const s = begin('0.3');
    sayRight(s, 'entrance', 'mda', 'eda', 'noc');
    expect(say(s, 'hda', 'mda')).toBe(false);
    expect(failing(s)).toEqual({
      zones: 'no-evidence',
      hda: 'wrong-answer',
      'first-try': 'not-first-try',
    });
  });
});

function uncord(s: GameSession) {
  must(s.moveTo(HALL));
  must(s.moveCart('A02'));
  must(s.moveTo(rack('A02')));
  for (const psu of ['PSU1', 'PSU2']) {
    const cable = s.engine.port(`lab-01:${psu}`)?.plug?.cable ?? '';
    must(s.unplug(`lab-01:${psu}`), psu);
    const far = s.engine.state.cables[cable]?.ends.b ?? '';
    must(s.unplug(far), far);
    must(s.drop(), 'cord on cart');
  }
}

function record(s: GameSession, model = 'power-1m') {
  for (const [psu, pdu] of [
    ['PSU1', 'a02-pdu-a'],
    ['PSU2', 'a02-pdu-b'],
  ] as const) {
    must(s.pickUp({ kind: 'stock', model }), model);
    must(s.connect(`lab-01:${psu}`, `${pdu}:OUT06`), psu);
  }
}

describe('Mission 0.4: Hot and cold', () => {
  it('starts with a warm rack beside a cool one', () => {
    const s = begin('0.4');
    expect(s.engine.state.env?.racks['A02']?.inletC).toBeCloseTo(27.2, 1);
    expect(s.engine.state.env?.racks['A01']?.inletC).toBeCloseTo(20, 1);
  });

  it('can be played start to finish for full marks', () => {
    const s = begin('0.4');
    must(s.moveTo(HALL));
    must(s.viewOverlay('air'));
    sayRight(s, 'cold-aisle');
    uncord(s);
    must(s.unmount('lab-01'), 'out');
    must(s.mount('A02', 20, 'front'), 'in');
    record(s);
    must(s.pickUp({ kind: 'device', device: 'spare-blank' }), 'blank');
    must(s.mount('A02', 22, 'front'), 'blank in');
    const v = must(s.verify());
    expect(v.waitedMs).toBeGreaterThan(30_000);
    expect(v.results.filter((r) => !r.pass)).toEqual([]);
    expect(finishWell(s)).toMatchObject(FULL);
  });

  it('stays too warm with only one of the two causes fixed', () => {
    const s = begin('0.4');
    must(s.moveTo(HALL));
    must(s.viewOverlay('air'));
    sayRight(s, 'cold-aisle');
    uncord(s);
    must(s.unmount('lab-01'));
    must(s.mount('A02', 20, 'front'));
    record(s);
    expect(failing(s)).toEqual({ gap: 'fault-present', cool: 'too-warm' });
  });

  it('notices when nobody read the temperatures first', () => {
    const s = begin('0.4');
    uncord(s);
    expect(failing(s)).toMatchObject({ method: 'no-evidence', powered: 'not-powered' });
  });
});

describe('Mission 0.5: Lights flicker', () => {
  it('can be played start to finish for full marks, and the racks never lose power', () => {
    const s = begin('0.5');
    must(s.moveTo(room('plant')));
    // Lerato won't let you skip ahead.
    expect(say(s, 'radio', 'wait-then-back')).toBe(false);
    sayRight(s, 'panel');
    expect(s.engine.state.facility?.ups.A.mode).toBe('battery');
    s.tick(20_000);
    expect(s.engine.state.facility?.ats).toBe('generator');
    sayRight(s, 'who-carried', 'ats-job', 'board', 'allowed', 'radio');
    expect(s.engine.device('srv-01')?.powered).toBe(true);
    const v = must(s.verify());
    expect(v.waitedMs).toBeGreaterThan(0);
    expect(v.results.filter((r) => !r.pass)).toEqual([]);
    expect(finishWell(s)).toMatchObject(FULL);
    expect(s.mentorLines).toHaveLength(5);
  });

  it('needs the generators to have carried the load, and can be tried again', () => {
    const s = begin('0.5');
    sayRight(s, 'panel', 'who-carried', 'ats-job', 'board', 'allowed', 'radio');
    expect(failing(s)).toEqual({ sequence: 'no-evidence' });
    must(s.backToWork());
    sayRight(s, 'panel');
    s.tick(20_000);
    sayRight(s, 'radio');
    expect(failing(s)).toEqual({});
  });

  it('marks touching the board as wrong', () => {
    const s = begin('0.5');
    expect(say(s, 'board', 'reset')).toBe(false);
    expect(failing(s)).toMatchObject({ board: 'wrong-answer', sequence: 'no-evidence' });
  });
});
