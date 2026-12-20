import { describe, expect, it } from 'vitest';
import { catalogue } from '../../content/catalogue';
import { jnb1 } from '../../content/sites/jnb1';
import { scoring } from '../../content/scoring';
import { MissionSchema, QuizItemSchema, type Check } from '../../content/schema';
import { sampleMission, sampleQuiz } from '../../content/schema/fixtures';
import { makeNetworkEngine } from '../engine/testing/fixtures';
import { evaluateCheck, psuFeeds, waitNeeded, type EvidenceLike } from './checks';
import {
  cableLabelFor,
  checkCableLabel,
  checkDeviceLabel,
  composeDeviceLabel,
  composePortId,
  deviceLabelFor,
  labelShape,
  normaliseLabel,
  portId,
} from './labels';
import {
  advance,
  answer,
  backToWork,
  computeScore,
  coreComplete,
  failures,
  finish,
  hintCost,
  newRun,
  optionOrder,
  pickQuiz,
  takeHint,
  toQuiz,
  verify,
} from './runner';
import { buildEngine } from './scenario';

const site = () => buildEngine(jnb1, catalogue, [], 1);

/** A check of one type, with the boilerplate fields filled in and the schema's defaults applied. */
function check<T extends Check['type']>(
  input: { type: T } & Record<string, unknown>,
): Extract<Check, { type: T }> {
  const base = {
    id: 'c',
    weight: 1,
    task: 'Do the thing',
    hints: ['hint one', 'hint two', 'hint three'],
    debrief: { pass: 'well done', fail: 'not done' },
  };
  return MissionSchema.shape.checks.element.parse({ ...base, ...input }) as Extract<
    Check,
    { type: T }
  >;
}

describe('label scheme', () => {
  it('names ports by rack, lowest U and port label', () => {
    const e = site();
    expect(portId(e, 'srv-01:eth0')).toBe('A01-U20-ETH0');
    expect(portId(e, 'a01-sw1:Ethernet1/5')).toBe('A01-U42-ETH1-5');
    expect(portId(e, 'a02-pp1:P05')).toBe('A02-U42-P05');
    expect(portId(e, 'srv-02:eth0')).toBeNull(); // on the cart
    expect(portId(e, 'srv-01:nope')).toBeNull();
  });

  it('builds device and cable labels from where things are', () => {
    const e = site();
    expect(deviceLabelFor(e, 'srv-01')).toBe('A01-U20 SRV-01');
    expect(deviceLabelFor(e, 'srv-02')).toBeNull();
    expect(cableLabelFor(e, 'lead-srv01')).toBe('A01-U20-ETH0 / A01-U42-ETH1-1');
    expect(cableLabelFor(e, 'nope')).toBeNull();
  });

  it('ignores case and spacing', () => {
    expect(normaliseLabel('  a01-u20-eth0/a01-u42-eth1-1 ')).toBe('A01-U20-ETH0 / A01-U42-ETH1-1');
  });

  it('composes labels from their parts, as the label maker does', () => {
    expect(composePortId('A02', 3, 'eth0')).toBe('A02-U03-ETH0');
    expect(composeDeviceLabel('a02', 20, 'srv-02')).toBe('A02-U20 SRV-02');
  });

  it('flags a label that breaks the scheme before it is printed', () => {
    expect(labelShape('A02-U20 SRV-02')).toBe('device');
    expect(labelShape('a02-u20-eth0 / a02-u42-p05')).toBe('cable');
    expect(labelShape('srv-02 to the panel')).toBeNull();
    expect(labelShape('A02-U20-ETH0')).toBeNull(); // one end only
    expect(labelShape('A02-U2-ETH0 / A02-U42-P05')).toBeNull(); // U needs two digits
    expect(labelShape('')).toBeNull();
  });

  it('accepts a correct label and flags one that breaks the scheme', () => {
    const e = site();
    expect(checkDeviceLabel(e, 'srv-01', 'a01-u20 srv-01')).toEqual({ ok: true });
    expect(checkDeviceLabel(e, 'srv-01', '')).toEqual({ ok: false, problem: 'empty' });
    expect(checkDeviceLabel(e, 'srv-01', 'SRV-01 in A01')).toEqual({
      ok: false,
      problem: 'format',
    });
    expect(checkDeviceLabel(e, 'srv-01', 'A01-U21 SRV-01')).toEqual({
      ok: false,
      problem: 'wrong-place',
    });
    expect(checkDeviceLabel(e, 'srv-02', 'A02-U20 SRV-02')).toEqual({
      ok: false,
      problem: 'not-placed',
    });
  });

  it('accepts a cable label with either end first', () => {
    const e = site();
    const ok = { ok: true };
    expect(checkCableLabel(e, 'lead-srv01', 'A01-U20-ETH0 / A01-U42-ETH1-1')).toEqual(ok);
    expect(checkCableLabel(e, 'lead-srv01', 'A01-U42-ETH1-1 / A01-U20-ETH0')).toEqual(ok);
    expect(checkCableLabel(e, 'lead-srv01', ' ')).toEqual({ ok: false, problem: 'empty' });
    expect(checkCableLabel(e, 'lead-srv01', 'srv-01 to switch')).toEqual({
      ok: false,
      problem: 'format',
    });
    expect(checkCableLabel(e, 'lead-srv01', 'A01-U20-ETH0 / A01-U42-ETH1-2')).toEqual({
      ok: false,
      problem: 'wrong-place',
    });
    e.unplug('lead-srv01', 'b');
    expect(checkCableLabel(e, 'lead-srv01', 'A01-U20-ETH0 / A01-U42-ETH1-1')).toEqual({
      ok: false,
      problem: 'not-placed',
    });
  });
});

describe('checks', () => {
  const ctx = (evidence: EvidenceLike[] = []) => ({ engine: makeNetworkEngine(), evidence });

  it('psusOnDistinctFeeds reports uncorded supplies and a shared feed', () => {
    const c = ctx();
    expect(psuFeeds(c.engine, 'srv1')).toEqual(['A', 'B']);
    expect(psuFeeds(c.engine, 'nope')).toEqual([]);
    const feeds = check({ type: 'psusOnDistinctFeeds', device: 'srv1' });
    expect(evaluateCheck(feeds, c)).toEqual({ pass: true });
    c.engine.unplug('pwr-srv1-b', 'b');
    expect(evaluateCheck(feeds, c)).toMatchObject({ why: 'psu-not-corded' });
    expect(c.engine.plug('pwr-srv1-b', 'b', 'r2-pdu-a:OUT2').ok).toBe(true);
    expect(evaluateCheck(feeds, c)).toMatchObject({ why: 'same-feed' });
  });

  it('devicePowered can insist on every PSU being live', () => {
    const c = ctx();
    const all = check({ type: 'devicePowered', device: 'srv1' });
    const any = check({ type: 'devicePowered', device: 'srv1', allPsus: false });
    c.engine.unplug('pwr-srv1-b', 'b');
    expect(evaluateCheck(all, c)).toMatchObject({ why: 'psu-not-live' });
    expect(evaluateCheck(any, c)).toEqual({ pass: true });
    c.engine.pressPower('srv1');
    expect(evaluateCheck(any, c)).toMatchObject({ why: 'not-powered' });
  });

  it('device placement checks', () => {
    const c = ctx();
    expect(evaluateCheck(check({ type: 'railsInstalled', rack: 'R1', u: 3 }), c)).toMatchObject({
      why: 'no-rails',
    });
    const mounted = check({ type: 'deviceMounted', device: 'srv1', rack: 'R2', u: 21 });
    expect(evaluateCheck(mounted, c)).toMatchObject({ why: 'wrong-place' });
    const facing = check({ type: 'deviceFacing', device: 'pp1', side: 'front' });
    expect(evaluateCheck(facing, c)).toMatchObject({ why: 'wrong-facing' });
    expect(
      evaluateCheck(check({ type: 'deviceFacing', device: 'r1-pdu-a', side: 'front' }), c),
    ).toMatchObject({ why: 'not-mounted' });
  });

  it('linkUp, channelComplete and linkCertified', () => {
    const c = ctx();
    expect(evaluateCheck(check({ type: 'linkUp', port: 'srv1:eth0', minSpeed: 10000 }), c)).toEqual(
      {
        pass: true,
      },
    );
    const tooFast = check({ type: 'linkUp', port: 'srv1:eth0', minSpeed: 40000 });
    expect(evaluateCheck(tooFast, c)).toMatchObject({ why: 'too-slow' });
    const channel = check({ type: 'channelComplete', a: 'srv1:eth0', b: 'sw1:Ethernet1/2' });
    expect(evaluateCheck(channel, c)).toEqual({ pass: true });
    c.engine.unplug('lead-sw1', 'b');
    expect(evaluateCheck(channel, c)).toMatchObject({ why: 'open' });
    expect(evaluateCheck(check({ type: 'linkUp', port: 'srv1:eth0' }), c)).toMatchObject({
      why: 'link-down',
    });
    const cert = check({ type: 'linkCertified', a: 'pp1:P03', b: 'pp2:P03' });
    expect(evaluateCheck(cert, c)).toMatchObject({ why: 'not-tested' });
    c.engine.certifyLink('pp1:P03', 'pp2:P04');
    c.engine.certifyLink('pp1:P03', 'pp2:P03');
    expect(evaluateCheck(cert, c)).toEqual({ pass: true });
    const pl = c.engine.internal.permanentLinks[2];
    if (pl) pl.lengthM = 95;
    c.engine.certifyLink('pp2:P03', 'pp1:P03');
    expect(evaluateCheck(cert, c)).toMatchObject({ why: 'test-failed' });
  });

  it('channel lead checks need every lead certified, labelled and not too long', () => {
    const c = ctx();
    const certified = check({ type: 'channelLeadsCertified', port: 'srv1:eth0' });
    const labelled = check({ type: 'channelLabelled', port: 'srv1:eth0' });
    const tidy = check({ type: 'channelTidy', port: 'srv1:eth0', maxSlackM: 0.5 });
    expect(evaluateCheck(certified, c)).toMatchObject({ why: 'lead-not-certified' });
    expect(evaluateCheck(labelled, c)).toMatchObject({ why: 'lead-not-labelled' });
    expect(evaluateCheck(tidy, c)).toMatchObject({ why: 'lead-too-long' });
    const empty = check({ type: 'channelLabelled', port: 'sw1:Ethernet1/3' });
    expect(evaluateCheck(empty, c)).toMatchObject({ why: 'open' });
    expect(evaluateCheck({ ...certified, port: 'sw1:Ethernet1/3' }, c)).toMatchObject({
      why: 'open',
    });
    expect(evaluateCheck({ ...tidy, port: 'sw1:Ethernet1/3' }, c)).toMatchObject({ why: 'open' });
  });

  it('pingSucceeds pings in a copy and leaves the real engine alone', () => {
    const c = ctx();
    const before = c.engine.state.clockMs;
    const p = check({ type: 'pingSucceeds', from: 'srv1', to: 'srv2', minReplies: 3 });
    expect(evaluateCheck(p, c)).toEqual({ pass: true });
    expect(evaluateCheck({ ...p, to: '10.0.0.12' }, c)).toEqual({ pass: true });
    expect(c.engine.state.clockMs).toBe(before);
    expect(c.engine.device('srv1')?.arp).toEqual({});
    expect(evaluateCheck({ ...p, to: 'nobody' }, c)).toMatchObject({ why: 'ping-failed' });
    expect(evaluateCheck({ ...p, to: '192.168.1.1' }, c)).toMatchObject({ why: 'ping-failed' });
    c.engine.unplug('lead-sw1', 'b');
    expect(evaluateCheck(p, c)).toMatchObject({ why: 'ping-failed', detail: { replies: 0 } });
  });

  it('countersClean wants a clear, a quiet stretch and no errors', () => {
    const e = makeNetworkEngine(7, { splitPairOnSrv2: true });
    const c = { engine: e, evidence: [] };
    const clean = check({ type: 'countersClean', port: 'sw1:Ethernet1/1', forMs: 10_000 });
    expect(evaluateCheck(clean, c)).toMatchObject({ why: 'not-cleared' });
    e.clearCounters('sw1', 'Ethernet1/1');
    expect(evaluateCheck(clean, c)).toMatchObject({ why: 'too-soon' });
    expect(waitNeeded([clean], e)).toBe(10_000);
    e.advance(10_000);
    expect(evaluateCheck(clean, c)).toMatchObject({ why: 'errors' });
    expect(waitNeeded([clean, check({ type: 'railsInstalled', rack: 'R1', u: 1 })], e)).toBe(0);
  });

  it('cableOutOfService passes once both ends are out (or the cable is gone)', () => {
    const c = ctx();
    const out = check({ type: 'cableOutOfService', cable: 'lead-srv2' });
    expect(evaluateCheck(out, c)).toMatchObject({ why: 'still-in-service' });
    c.engine.unplug('lead-srv2', 'a');
    expect(evaluateCheck(out, c)).toMatchObject({ why: 'still-in-service' });
    c.engine.unplug('lead-srv2', 'b');
    expect(evaluateCheck(out, c)).toEqual({ pass: true });
    expect(evaluateCheck({ ...out, cable: 'gone' }, c)).toEqual({ pass: true });
  });

  it('commandRun matches the device and the start of the full command', () => {
    const ran = check({ type: 'commandRun', device: 'sw1', command: 'show interfaces' });
    const anywhere = check({ type: 'commandRun', command: 'ping' });
    const log: EvidenceLike[] = [
      { kind: 'command', what: 'srv1 show interfaces status', ok: true },
      { kind: 'command', what: 'sw1 ! show interfaces bogus', ok: false },
      { kind: 'action', what: 'sw1 show interfaces' },
    ];
    expect(evaluateCheck(ran, ctx(log))).toMatchObject({ why: 'not-run' });
    log.push({ kind: 'command', what: 'sw1 show interfaces status', ok: true });
    expect(evaluateCheck(ran, ctx(log))).toEqual({ pass: true });
    expect(evaluateCheck(anywhere, ctx(log))).toMatchObject({ why: 'not-run' });
    log.push({ kind: 'command', what: 'srv2 ping -c 4 10.0.0.11', ok: true });
    expect(evaluateCheck(anywhere, ctx(log))).toEqual({ pass: true });
  });

  it('methodBefore wants the evidence before the change', () => {
    const m = check({
      type: 'methodBefore',
      evidence: ['^command sw1 show interfaces', '^action inspect sw1:Ethernet1/1$'],
      before: '^action unplug srv2:eth0$',
    });
    const look = { kind: 'action', what: 'inspect sw1:Ethernet1/1' };
    const swap = { kind: 'action', what: 'unplug srv2:eth0' };
    expect(evaluateCheck(m, ctx([]))).toMatchObject({ why: 'no-evidence' });
    expect(evaluateCheck(m, ctx([swap, look]))).toMatchObject({ why: 'too-late' });
    expect(evaluateCheck(m, ctx([look, swap]))).toEqual({ pass: true });
    expect(evaluateCheck(m, ctx([look]))).toEqual({ pass: true });
  });
});

describe('mission runner', () => {
  const mission = MissionSchema.parse({ ...sampleMission, quizShown: 2 });
  const quiz = sampleQuiz.map((q) => QuizItemSchema.parse(q));
  const engineCtx = () => ({ engine: makeNetworkEngine(), evidence: [] });

  it('moves through the phases in order and refuses steps out of order', () => {
    let run = newRun(mission, 1);
    expect(run.phase).toBe('briefing');
    expect(verify(run, mission, engineCtx())).toMatchObject({ ok: false, reason: 'wrong-phase' });
    expect(toQuiz(run)).toMatchObject({ ok: false });
    expect(backToWork(run)).toMatchObject({ ok: false });
    run = (advance(run) as { ok: true; value: typeof run }).value;
    expect(run.phase).toBe('learn');
    expect(takeHint(run, mission, mission.checks[0]?.id ?? '')).toMatchObject({
      ok: false,
      reason: 'wrong-phase',
    });
    run = (advance(run) as { ok: true; value: typeof run }).value;
    expect(run.phase).toBe('do');
    expect(advance(run)).toMatchObject({ ok: false, reason: 'wrong-phase' });
    expect(toQuiz(run)).toMatchObject({ ok: false, reason: 'wrong-phase' });
    const v = verify(run, mission, engineCtx());
    if (!v.ok) throw new Error(v.reason);
    expect(v.value.run.phase).toBe('verify');
    expect(v.value.run.verifies).toBe(1);
    const back = backToWork(v.value.run);
    expect(back.ok && back.value.phase).toBe('do');
    const q = toQuiz(v.value.run);
    if (!q.ok) throw new Error(q.reason);
    expect(finish(v.value.run, mission, quiz, scoring)).toMatchObject({ ok: false });
    const item = quiz.find((x) => x.id === q.value.quiz.items[0]);
    if (!item) throw new Error('quiz');
    const a1 = answer(q.value, item, item.answer);
    if (!a1.ok) throw new Error(a1.reason);
    expect(a1.value.correct).toBe(true);
    expect(answer(a1.value.run, item, item.answer)).toMatchObject({ reason: 'answered' });
    expect(answer(a1.value.run, item, 'zz')).toMatchObject({ reason: 'unknown-item' });
    expect(answer(run, item, item.answer)).toMatchObject({ reason: 'wrong-phase' });
    const done = finish(a1.value.run, mission, quiz, scoring);
    expect(done.ok && done.value.phase).toBe('debrief');
  });

  it('picks the quiz deterministically, keeping the mission’s order', () => {
    const big = MissionSchema.parse({
      ...sampleMission,
      quiz: ['q.a', 'q.b', 'q.c', 'q.d'],
      quizShown: 3,
    });
    expect(pickQuiz(big, 5)).toEqual(pickQuiz(big, 5));
    for (const seed of [1, 2, 3]) {
      const picked = pickQuiz(big, seed);
      expect(picked).toHaveLength(3);
      expect([...picked].sort()).toEqual(picked);
    }
  });

  it('scores checks, quiz and tidiness, minus hints', () => {
    const run = {
      ...newRun(mission, 1),
      phase: 'quiz' as const,
      results: mission.checks.map((c) => ({ id: c.id, pass: true })),
    };
    const items = run.quiz.items;
    const right = Object.fromEntries(
      items.map((id) => [id, quiz.find((q) => q.id === id)?.answer ?? '']),
    );
    expect(
      computeScore({ ...run, quiz: { items, answers: right } }, mission, quiz, scoring),
    ).toMatchObject({
      total: 100,
      mastered: true,
    });
    const noQuiz = computeScore(run, mission, quiz, scoring);
    expect(noQuiz.quiz).toBe(0);
    expect(noQuiz.total).toBe(80);
    expect(noQuiz.mastered).toBe(true);
    const hinted = computeScore({ ...run, hints: { x: 3 } }, mission, quiz, scoring);
    expect(hinted.penalty).toBe(14);
    expect(hintCost(2, scoring)).toBe(6);
    const failed = {
      ...run,
      results: mission.checks.map((c) => ({ id: c.id, pass: false, why: 'open' })),
    };
    // The sample has no tidiness checks, so its tidiness share is given in full.
    expect(computeScore(failed, mission, quiz, scoring).total).toBe(10);
    expect(coreComplete(failed, mission)).toBe(false);
    expect(coreComplete(run, mission)).toBe(true);
    expect(Object.values(failures(failed)).every((w) => w === 'open')).toBe(true);
    expect(failures(run)).toEqual({});
  });
});

describe('quiz option order', () => {
  it('shuffles options the same way for one attempt, and not always answer-first', () => {
    const q = QuizItemSchema.parse(sampleQuiz[0]);
    const m = MissionSchema.parse(sampleMission);
    const run = newRun(m, 1);
    const once = optionOrder(run, q).map((o) => o.id);
    expect(optionOrder(run, q).map((o) => o.id)).toEqual(once);
    expect([...once].sort()).toEqual(q.options.map((o) => o.id).sort());
    const firsts = new Set(
      ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8'].map(
        (mission) => optionOrder({ ...run, mission }, q)[0]?.id,
      ),
    );
    expect(firsts.size).toBeGreaterThan(1);
  });
});
