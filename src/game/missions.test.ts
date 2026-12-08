/**
 * Headless missions: Act 1 played through the action layer only, the same calls every input
 * method makes. Each mission is played the right way (all checks pass, full marks) and in
 * common wrong ways (the right checks fail).
 */
import { describe, expect, it } from 'vitest';
import { content } from '../../content';
import { MISSIONS, missionContext, startMission } from './missions';
import type { GameSession } from './session';

const ROOM = { kind: 'room', room: 'hall-a' } as const;
const rack = (id: string) => ({ kind: 'rack', rack: id }) as const;

function begin(id: string, attemptSeed = 1): GameSession {
  const s = startMission(id, { now: () => 1_700_000_000_000 }, attemptSeed);
  if (!s) throw new Error(`no mission ${id}`);
  expect(s.advancePhase().ok).toBe(true); // briefing → learn
  expect(s.advancePhase().ok).toBe(true); // learn → do
  return s;
}

/** Fail the test with the action's reason if it didn't work. */
function must<T>(r: { ok: true; value: T } | { ok: false; reason: string }, what = ''): T {
  if (!r.ok) throw new Error(`${what} failed: ${r.reason}`);
  return r.value;
}

function failing(s: GameSession): Record<string, string> {
  const r = must(s.verify(), 'verify');
  return Object.fromEntries(r.results.filter((x) => !x.pass).map((x) => [x.id, x.why ?? '']));
}

/** Answer the quiz correctly and finish. */
function finishWell(s: GameSession) {
  must(s.startQuiz(), 'startQuiz');
  const ctx = s.mission;
  for (const id of s.run?.quiz.items ?? []) {
    const item = ctx?.quiz.find((q) => q.id === id);
    if (!item) throw new Error(id);
    expect(must(s.answerQuiz(id, item.answer)).correct).toBe(true);
  }
  return must(s.finishMission(), 'finish');
}

function labelCable(s: GameSession, cable: string, text: string) {
  for (const end of ['a', 'b'] as const) {
    must(s.printLabel(text), 'print');
    must(
      s.applyLabel(s.state.labels.length - 1, { kind: 'cable-end', cable, end }),
      `label ${end}`,
    );
  }
}

function takeStock(s: GameSession, model: string): string {
  must(s.moveTo(ROOM), 'to room');
  must(s.pickUp({ kind: 'stock', model }), `take ${model}`);
  const h = s.hand;
  if (h?.kind !== 'lead') throw new Error('expected a lead');
  return h.cable;
}

// ---------------------------------------------------------------------------
// 1.1 Rack and stack
// ---------------------------------------------------------------------------

function rackAndStack(s: GameSession, opts: { sameFeed?: boolean; cord?: string } = {}) {
  const cord = opts.cord ?? 'power-1m';
  must(s.moveTo(ROOM), 'room');
  must(s.moveCart('A02'), 'cart');
  must(s.moveTo(rack('A02')), 'rack');
  must(s.pickUp({ kind: 'rails', kit: 'kx-rails-2u' }), 'rails');
  must(s.installRails('A02', 20), 'install');
  must(s.pickUp({ kind: 'device', device: 'srv-02' }), 'server');
  must(s.mount('A02', 20, 'front'), 'mount');
  must(s.pickUp({ kind: 'stock', model: cord }), 'cord');
  must(s.connect('srv-02:PSU1', 'a02-pdu-a:OUT06'), 'psu1');
  must(s.pickUp({ kind: 'stock', model: cord }), 'cord');
  must(s.connect('srv-02:PSU2', opts.sameFeed ? 'a02-pdu-a:OUT07' : 'a02-pdu-b:OUT06'), 'psu2');
  must(s.pressPower('srv-02'), 'power');
}

describe('Mission 1.1: Rack and stack', () => {
  it('can be played start to finish for full marks', () => {
    const s = begin('1.1');
    expect(failing(s)).toMatchObject({ rails: 'no-rails', mounted: 'not-mounted' });
    must(s.backToWork());
    rackAndStack(s);
    must(s.printLabel('a02-u20  srv-02'));
    must(s.applyLabel(0, { kind: 'device', device: 'srv-02' }));
    expect(failing(s)).toEqual({});
    const score = finishWell(s);
    expect(score).toMatchObject({ total: 100, mastered: true, penalty: 0 });
    expect(s.phase).toBe('debrief');
  });

  it('fails the airflow check when the server faces the hot aisle', () => {
    const s = begin('1.1');
    must(s.moveTo(ROOM));
    must(s.moveCart('A02'));
    must(s.moveTo(rack('A02')));
    must(s.pickUp({ kind: 'rails', kit: 'kx-rails-2u' }));
    must(s.installRails('A02', 20));
    must(s.pickUp({ kind: 'device', device: 'srv-02' }));
    must(s.mount('A02', 20, 'rear'));
    const f = failing(s);
    expect(f['facing']).toBe('wrong-facing');
    expect(f['mounted']).toBeUndefined();
    // Backwards, its PSUs sit at the cold-aisle side, out of reach of the stock cords.
    must(s.backToWork());
    must(s.pickUp({ kind: 'stock', model: 'power-2m' }));
    expect(s.connect('srv-02:PSU1', 'a02-pdu-a:OUT06')).toMatchObject({
      ok: false,
      reason: 'cable-too-short',
    });
  });

  it('fails the A+B check when both cords go to the same PDU', () => {
    const s = begin('1.1');
    rackAndStack(s, { sameFeed: true, cord: 'power-2m' });
    const f = failing(s);
    expect(f).toMatchObject({ feeds: 'same-feed' });
    expect(f['powered']).toBeUndefined();
  });

  it('flags a label that breaks the scheme', () => {
    const s = begin('1.1');
    rackAndStack(s);
    must(s.printLabel('SRV-02 RACK A02'));
    must(s.applyLabel(0, { kind: 'device', device: 'srv-02' }));
    expect(failing(s)).toEqual({ labelled: 'not-labelled' });
    const score = finishWell(s);
    expect(score.total).toBe(90);
  });

  it('charges for hints, cumulatively per check', () => {
    const s = begin('1.1');
    expect(must(s.hint('feeds'))).toMatchObject({ level: 1 });
    expect(must(s.hint('feeds')).text).toMatch(/PDU-A and A02-PDU-B/);
    expect(s.hint('feeds').ok).toBe(true);
    expect(s.hint('feeds')).toMatchObject({ ok: false, reason: 'no-more-hints' });
    expect(s.hint('nope')).toMatchObject({ ok: false, reason: 'unknown-check' });
    rackAndStack(s);
    must(s.printLabel('A02-U20 SRV-02'));
    must(s.applyLabel(0, { kind: 'device', device: 'srv-02' }));
    must(s.verify());
    const score = finishWell(s);
    expect(score.penalty).toBe(2 + 4 + 8);
    expect(score.total).toBe(86);
  });

  it('records each step in the evidence log', () => {
    const s = begin('1.1');
    rackAndStack(s);
    const kinds = new Set(s.evidence.map((e) => e.kind));
    expect([...kinds]).toEqual(expect.arrayContaining(['phase', 'action']));
    expect(s.evidence.some((e) => e.what === 'connect srv-02:PSU1 a02-pdu-a:OUT06')).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// 1.2 Patch it through
// ---------------------------------------------------------------------------

function certifyPermanentLink(s: GameSession) {
  must(s.moveTo(rack('A02')));
  must(s.placeCertifier('main', 'a02-pp1:P05'), 'main unit');
  must(s.moveTo(rack('A01')));
  must(s.placeCertifier('remote', 'a01-pp1:P05'), 'remote unit');
  const rec = must(s.testLink(), 'link test');
  expect(rec).toMatchObject({ pass: true, lengthM: 6 });
  must(s.collectCertifier('remote'));
  must(s.moveTo(rack('A02')));
  must(s.collectCertifier('main'));
}

function patch(s: GameSession, serverLead = 'cat6a-2m') {
  const l1 = takeStock(s, serverLead);
  must(s.moveTo(rack('A02')));
  must(s.connect('srv-02:eth0', 'a02-pp1:P05'), 'lead 1');
  labelCable(s, l1, 'A02-U20-ETH0 / A02-U42-P05');
  const l2 = takeStock(s, 'cat6a-0_5m');
  must(s.moveTo(rack('A01')));
  must(s.connect('a01-pp1:P05', 'a01-sw1:Ethernet1/5'), 'lead 2');
  labelCable(s, l2, 'A01-U42-ETH1-5 / A01-U41-P05');
}

function checkOnLaptop(s: GameSession) {
  must(s.openTerminal('a01-sw1'));
  const status = must(s.runCommand('a01-sw1', 'sh int stat'));
  const eth15 = status.lines.find((l) => l.kind === 'out' && l.text.startsWith('Eth1/5 '));
  expect(eth15 && 'text' in eth15 ? eth15.text : '').toMatch(/connected\s+1\s+10G/);
  must(s.openTerminal('srv-02'));
  const ping = must(s.runCommand('srv-02', 'ping -c 4 10.20.0.11'));
  expect(ping.lines.some((l) => l.kind === 'out' && l.text.includes(' 0% packet loss'))).toBe(true);
  const macs = must(s.runCommand('a01-sw1', 'show mac address-table'));
  expect(macs.lines.filter((l) => l.kind === 'out' && /dynamic/.test(l.text))).toHaveLength(2);
}

describe('Mission 1.2: Patch it through', () => {
  it('can be played start to finish for full marks', () => {
    const s = begin('1.2');
    certifyPermanentLink(s);
    patch(s);
    checkOnLaptop(s);
    expect(failing(s)).toEqual({});
    expect(finishWell(s)).toMatchObject({ total: 100, mastered: true });
  });

  it('cannot plug a lead into a port that holds a certifier unit', () => {
    const s = begin('1.2');
    must(s.moveTo(rack('A02')));
    must(s.placeCertifier('main', 'a02-pp1:P05'));
    takeStock(s, 'cat6a-2m');
    must(s.moveTo(rack('A02')));
    expect(s.connect('srv-02:eth0', 'a02-pp1:P05')).toMatchObject({
      ok: false,
      reason: 'port-occupied',
    });
  });

  it('notices a missing certification, a long lead, unlabelled ends and skipped commands', () => {
    const s = begin('1.2');
    const l1 = takeStock(s, 'cat6a-5m');
    must(s.moveTo(rack('A02')));
    must(s.connect('srv-02:eth0', 'a02-pp1:P05'));
    labelCable(s, l1, 'A02-U20-ETH0 / A02-U42-P05');
    takeStock(s, 'cat6a-0_5m');
    must(s.moveTo(rack('A01')));
    must(s.connect('a01-pp1:P05', 'a01-sw1:Ethernet1/5'));
    expect(failing(s)).toEqual({
      certified: 'not-tested',
      status: 'not-run',
      'ping-run': 'not-run',
      macs: 'not-run',
      labels: 'lead-not-labelled',
      tidy: 'lead-too-long',
    });
  });

  it('fails the channel when the lead goes to the wrong switch port', () => {
    const s = begin('1.2');
    certifyPermanentLink(s);
    takeStock(s, 'cat6a-2m');
    must(s.moveTo(rack('A02')));
    must(s.connect('srv-02:eth0', 'a02-pp1:P05'));
    takeStock(s, 'cat6a-0_5m');
    must(s.moveTo(rack('A01')));
    must(s.connect('a01-pp1:P05', 'a01-sw1:Ethernet1/6'));
    const f = failing(s);
    expect(f['channel']).toBe('wrong-port');
    expect(f['link']).toBeUndefined();
  });

  it('refuses a lead that is too short for the run', () => {
    const s = begin('1.2');
    takeStock(s, 'cat6a-1m');
    must(s.moveTo(rack('A02')));
    expect(s.connect('srv-02:eth0', 'a02-pp1:P05')).toMatchObject({
      ok: false,
      reason: 'cable-too-short',
    });
  });
});

// ---------------------------------------------------------------------------
// 1.3 It's up, but it's slow
// ---------------------------------------------------------------------------

function investigate(s: GameSession) {
  s.tick(30_000);
  must(s.openTerminal('a01-sw1'));
  const out = must(s.runCommand('a01-sw1', 'show interfaces ethernet 1/1'));
  const crc = out.lines.find((l) => l.kind === 'out' && l.text.includes('CRC'));
  const n = Number(/(\d+) CRC/.exec(crc && 'text' in crc ? crc.text : '')?.[1]);
  expect(n).toBeGreaterThan(0);
}

function swapLead(s: GameSession, model = 'cat6a-2m', certify = true) {
  must(s.moveTo(rack('A01')));
  must(s.unplug('srv-01:eth0'), 'unplug server end');
  must(s.unplug('a01-sw1:Ethernet1/1'), 'unplug switch end');
  const bad = must(s.testLead(), 'test old lead');
  expect(bad).toMatchObject({ pass: false, reason: 'split-pair' });
  must(s.discard(), 'bin');
  const fresh = takeStock(s, model);
  if (certify) expect(must(s.testLead(), 'test new lead').pass).toBe(true);
  must(s.moveTo(rack('A01')));
  must(s.connect('srv-01:eth0', 'a01-sw1:Ethernet1/1'), 'fit new lead');
  return fresh;
}

describe('Mission 1.3: It’s up, but it’s slow', () => {
  it('starts with the link up but CRC errors climbing', () => {
    const s = begin('1.3');
    expect(s.engine.link('srv-01:eth0')).toMatchObject({ up: true, speed: 10000 });
    s.tick(20_000);
    expect(s.engine.port('a01-sw1:Ethernet1/1')?.counters.crc).toBeGreaterThan(0);
  });

  it('can be played start to finish for full marks', () => {
    const s = begin('1.3');
    investigate(s);
    const fresh = swapLead(s);
    labelCable(s, fresh, 'A01-U20-ETH0 / A01-U42-ETH1-1');
    s.runCommand('a01-sw1', 'enable');
    must(s.runCommand('a01-sw1', 'clear counters e1/1'));
    const v = must(s.verify());
    expect(v.waitedMs).toBe(60_000);
    expect(v.results.filter((r) => !r.pass)).toEqual([]);
    expect(finishWell(s)).toMatchObject({ total: 100, mastered: true });
  });

  it('marks the method down when the lead is swapped before looking at any evidence', () => {
    const s = begin('1.3');
    const fresh = swapLead(s);
    labelCable(s, fresh, 'A01-U20-ETH0 / A01-U42-ETH1-1');
    must(s.openTerminal('a01-sw1'));
    s.runCommand('a01-sw1', 'enable');
    s.runCommand('a01-sw1', 'clear counters');
    expect(failing(s)).toEqual({ method: 'no-evidence' });
  });

  it('fails the counters check if they were never cleared after the fix', () => {
    const s = begin('1.3');
    investigate(s);
    s.runCommand('a01-sw1', 'enable');
    s.runCommand('a01-sw1', 'clear counters');
    s.tick(20_000);
    const fresh = swapLead(s);
    labelCable(s, fresh, 'A01-U20-ETH0 / A01-U42-ETH1-1');
    // Cleared before the swap: errors from the faulty lead since then are still counted.
    expect(failing(s)).toEqual({ clean: 'errors' });
  });

  it('catches an uncertified replacement and an unlabelled lead', () => {
    const s = begin('1.3');
    investigate(s);
    swapLead(s, 'cat6a-2m', false);
    s.runCommand('a01-sw1', 'enable');
    s.runCommand('a01-sw1', 'clear counters');
    expect(failing(s)).toEqual({ certified: 'lead-not-certified', labelled: 'lead-not-labelled' });
  });

  it('fails while the faulty lead is still in service', () => {
    const s = begin('1.3');
    investigate(s);
    s.runCommand('a01-sw1', 'enable');
    s.runCommand('a01-sw1', 'clear counters');
    const f = failing(s);
    expect(f).toMatchObject({ removed: 'still-in-service', clean: 'errors' });
  });
});

describe('mission content', () => {
  it('loads every mission with its quiz items and site', () => {
    expect(MISSIONS.map((m) => m.id)).toEqual(['1.1', '1.2', '1.3']);
    for (const m of MISSIONS) {
      const ctx = missionContext(m.id);
      expect(ctx?.quiz.length).toBe(m.quiz.length);
      expect(content.sites.some((s) => s.id === m.scenario.site)).toBe(true);
    }
    expect(missionContext('9.9')).toBeNull();
    expect(startMission('9.9', { now: () => 0 })).toBeNull();
  });

  it('shows different quiz items on different attempts, the same on the same attempt', () => {
    const items = (seed: number) => begin('1.1', seed).run?.quiz.items ?? [];
    expect(items(1)).toHaveLength(3);
    expect(items(1)).toEqual(items(1));
    const seen = new Set([1, 2, 3, 4, 5, 6, 7, 8].map((n) => items(n).join()));
    expect(seen.size).toBeGreaterThan(1);
  });
});
