/** Headless Act 2: each mission played well for full marks, and in the usual wrong ways. */
import { describe, expect, it } from 'vitest';
import type { GameSession } from './session';
import {
  begin,
  cli,
  failing,
  finishWell,
  HALL,
  labelCable,
  must,
  rack,
  takeStock,
} from './testing/play';

const FULL = { total: 100, mastered: true, penalty: 0 };
const A = 'a01-sw1:Ethernet1/49';
const B = 'a02-sw1:Ethernet1/49';

/** Take a transceiver from the stock shelf and fit it. */
function fit(s: GameSession, port: string, model = 'kx-10g-sr') {
  must(s.moveTo(HALL));
  must(s.pickUp({ kind: 'stock', model }), model);
  must(s.moveTo(rack(port.startsWith('a01') ? 'A01' : 'A02')));
  must(s.fitOptic(port), `fit ${port}`);
}

function lead(s: GameSession, from: string, to: string, model = 'om4-1m'): string {
  const id = takeStock(s, model);
  must(s.moveTo(rack(from.startsWith('a01') ? 'A01' : 'A02')));
  must(s.connect(from, to), `${from} → ${to}`);
  return id;
}

function clearAndWatch(s: GameSession, port = 'ethernet 1/49') {
  cli(s, 'a01-sw1', 'enable', `clear counters ${port}`);
}

describe('Mission 2.1: Light match', () => {
  it('can be played start to finish for full marks', () => {
    const s = begin('2.1');
    expect(s.engine.link(A)?.up ?? false).toBe(false);
    fit(s, A);
    fit(s, B);
    labelCable(s, lead(s, A, 'a01-fp1:F01'), 'A01-U42-ETH1-49 / A01-U40-F01');
    labelCable(s, lead(s, B, 'a02-fp1:F01'), 'A02-U41-ETH1-49 / A02-U40-F01');
    expect(s.engine.link(A)).toMatchObject({ up: true, speed: 10000 });
    const levels = cli(s, 'a01-sw1', 'show interfaces transceiver');
    expect(levels[1]).toMatch(/Eth1\/49/);
    expect(failing(s)).toEqual({});
    expect(finishWell(s)).toMatchObject(FULL);
  });

  it('says why a mixed pair of transceivers won’t link', () => {
    const s = begin('2.1');
    fit(s, A);
    fit(s, B, 'kx-10g-lr');
    lead(s, A, 'a01-fp1:F01');
    lead(s, B, 'a02-fp1:F01');
    expect(s.engine.link(A)).toMatchObject({ up: false, reason: 'optic-mismatch' });
    expect(failing(s)).toMatchObject({ link: 'link-down', levels: 'not-run' });
  });

  it('says why multimode leads on the singlemode trunk won’t link', () => {
    const s = begin('2.1');
    fit(s, A);
    fit(s, B);
    lead(s, A, 'a01-fp1:F05');
    lead(s, B, 'a02-fp1:F05', 'om4-5m');
    expect(s.engine.link(A)).toMatchObject({ up: false, reason: 'wrong-fibre' });
    expect(failing(s)).toMatchObject({
      link: 'link-down',
      tidy: 'lead-too-long',
      labelled: 'lead-not-labelled',
    });
  });
});

/** Unplug a lead at both ends, inspect and clean both ends until they pass, and plug it back. */
function service(s: GameSession, cable: string) {
  const c = s.engine.state.cables[cable];
  const [a, b] = [c?.ends.a ?? '', c?.ends.b ?? ''];
  must(s.moveTo(rack(a.startsWith('a01') ? 'A01' : 'A02')));
  must(s.unplug(a), 'unplug a');
  must(s.unplug(b), 'unplug b');
  for (const end of ['a', 'b'] as const) {
    for (let i = 0; i < 3 && !must(s.scopeEnd(end)).pass; i++) must(s.cleanEnd(end));
    expect(must(s.scopeEnd(end)).pass).toBe(true);
  }
  must(s.connect(a, b), 'back in');
}

/** Light source at A01-SW1's end of the run, meter at A02-SW1's, then everything back. */
function testRun(s: GameSession, kind: 'loss' | 'vfl', port = 49, between?: () => void) {
  const [a, b] = [`a01-sw1:Ethernet1/${port}`, `a02-sw1:Ethernet1/${port}`];
  must(s.moveTo(rack('A01')));
  must(s.unplug(a));
  must(s.lightOnLead('source', 'a'));
  must(s.moveTo(rack('A02')));
  must(s.unplug(b));
  must(s.lightOnLead('meter', 'a'));
  const first = must(s.testLight(kind));
  between?.();
  const result = between ? must(s.testLight(kind)) : first;
  must(s.collectLight('meter'));
  must(s.plug(b));
  must(s.moveTo(rack('A01')));
  must(s.collectLight('source'));
  must(s.plug(a));
  return { first, result };
}

describe('Mission 2.2: Clean, inspect, prove it', () => {
  it('starts up but damaging frames, with the light close to the limit', () => {
    const s = begin('2.2');
    expect(s.engine.link(A)?.up).toBe(true);
    s.tick(30_000);
    expect(s.engine.port(A)?.counters.crc).toBeGreaterThan(0);
  });

  it('can be played start to finish for full marks', () => {
    const s = begin('2.2');
    s.tick(10_000);
    cli(s, 'a01-sw1', 'show interfaces ethernet 1/49', 'show interfaces transceiver');
    service(s, 'fib-a01-49');
    service(s, 'fib-a02-49');
    const { result } = testRun(s, 'loss');
    expect(result).toMatchObject({ pass: true });
    clearAndWatch(s);
    const v = must(s.verify());
    expect(v.results.filter((r) => !r.pass)).toEqual([]);
    expect(finishWell(s)).toMatchObject(FULL);
  });

  it('fails the loss test while an end is still dirty', () => {
    const s = begin('2.2');
    cli(s, 'a01-sw1', 'show interfaces transceiver');
    const { result } = testRun(s, 'loss');
    expect(result.pass).toBe(false);
    clearAndWatch(s);
    expect(failing(s)).toEqual({
      inspected: 'not-inspected',
      loss: 'test-failed',
      clean: 'errors',
    });
  });

  it('won’t look at an end that is still plugged in', () => {
    const s = begin('2.2');
    must(s.moveTo(rack('A01')));
    must(s.unplug(A));
    // End a is in your hand; end b is still in the panel.
    expect(s.scopeEnd('b')).toMatchObject({ ok: false, reason: 'wrong-item' });
    expect(must(s.scopeEnd('a')).pass).toBe(true);
  });
});

describe('Mission 2.3: Crossed wires', () => {
  const P = 'a01-sw1:Ethernet1/50';

  it('can be played start to finish for full marks', () => {
    const s = begin('2.3');
    expect(s.engine.link(P)).toMatchObject({ up: false, reason: 'polarity' });
    cli(s, 'a01-sw1', 'show interfaces transceiver');
    service(s, 'fib-a01-50');
    const { first, result } = testRun(s, 'vfl', 50, () => {
      // Red light comes out of fibre 1: find the reversed lead and turn its clip over.
      must(s.unplug('a02-fp1:F02'));
      for (const end of ['b'] as const) expect(must(s.scopeEnd(end)).pass).toBe(true);
      must(s.flipLead('b'));
      must(s.plug('a02-fp1:F02'));
    });
    expect(first).toMatchObject({ pass: false, glows: 1 });
    expect(result).toMatchObject({ pass: true, glows: 2 });
    // The A02 lead's switch end was scoped while it was in the meter's hand? Scope it now.
    must(s.moveTo(rack('A02')));
    must(s.unplug('a02-sw1:Ethernet1/50'));
    expect(must(s.scopeEnd('a')).pass).toBe(true);
    must(s.plug('a02-sw1:Ethernet1/50'));
    expect(s.engine.link(P)).toMatchObject({ up: true });
    expect(failing(s)).toEqual({});
    expect(finishWell(s)).toMatchObject(FULL);
  });

  it('marks down a flipped clip with no evidence, even when it works', () => {
    const s = begin('2.3');
    must(s.moveTo(rack('A02')));
    must(s.unplug('a02-sw1:Ethernet1/50'));
    must(s.unplug('a02-fp1:F02'));
    must(s.flipLead('a'));
    must(s.connect('a02-sw1:Ethernet1/50', 'a02-fp1:F02'));
    expect(s.engine.link(P)?.up).toBe(true);
    expect(failing(s)).toMatchObject({ method: 'no-evidence', vfl: 'not-tested' });
  });
});

describe('Mission 2.4: Dying optic', () => {
  it('starts with one end’s laser below its range', () => {
    const s = begin('2.4');
    expect(s.engine.opticReadings(B)?.txLow).toBe(true);
    expect(s.engine.opticReadings(A)?.txLow).toBe(false);
    const out = cli(s, 'a02-sw1', 'show interfaces transceiver');
    expect(out[1]).toContain('Tx LOW');
  });

  it('can be played start to finish for full marks', () => {
    const s = begin('2.4');
    cli(s, 'a02-sw1', 'show interfaces transceiver');
    must(s.moveTo(rack('A02')));
    must(s.unplug(B), 'lead out');
    must(s.removeOptic(B), 'optic out');
    must(s.discard(), 'bin');
    fit(s, B);
    // The lead hung from the panel: pick it up there, inspect it, plug it back.
    must(s.unplug('a02-fp1:F01'));
    expect(s.hand?.kind).toBe('lead');
    for (const end of ['a', 'b'] as const) expect(must(s.scopeEnd(end)).pass).toBe(true);
    must(s.connect(B, 'a02-fp1:F01'));
    service(s, 'fib-a01-49');
    clearAndWatch(s);
    const v = must(s.verify());
    expect(v.results.filter((r) => !r.pass)).toEqual([]);
    expect(finishWell(s)).toMatchObject(FULL);
  });

  it('notices the wrong transceiver swapped without reading the levels', () => {
    const s = begin('2.4');
    must(s.moveTo(rack('A01')));
    must(s.unplug(A));
    must(s.removeOptic(A));
    must(s.discard());
    fit(s, A);
    must(s.unplug('a01-fp1:F01'));
    must(s.connect(A, 'a01-fp1:F01'));
    expect(failing(s)).toMatchObject({
      method: 'no-evidence',
      swapped: 'fault-present',
      healthy: 'optic-weak',
    });
  });
});
