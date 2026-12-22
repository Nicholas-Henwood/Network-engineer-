/** The laptop, the certifier, the bin, the world clock and mission steps on a session. */
import { describe, expect, it } from 'vitest';
import { content } from '../../content';
import { startMission } from './missions';
import { GameSession } from './session';
import type { ToolId } from './state';

function freePlay(belt: ToolId[] = ['tablet', 'laptop', 'certifier', 'label-maker']) {
  return GameSession.start(
    content.sites[0]!,
    content.catalogue,
    { seed: 3, belt },
    { now: () => 5 },
  );
}

const A01 = { kind: 'rack', rack: 'A01' } as const;
const A02 = { kind: 'rack', rack: 'A02' } as const;
const ROOM = { kind: 'room', room: 'hall-a' } as const;

describe('laptop terminal', () => {
  it('needs the laptop on the belt', () => {
    const s = freePlay(['tablet']);
    expect(s.openTerminal('a01-sw1')).toMatchObject({ ok: false, reason: 'no-laptop' });
  });

  it('opens once, keeps its mode, logs commands in full and keeps a history', () => {
    const s = freePlay();
    expect(s.openTerminal('a01-sw1')).toEqual({ ok: true, value: 'A01-SW1>' });
    s.runCommand('a01-sw1', 'en');
    expect(s.openTerminal('a01-sw1')).toEqual({ ok: true, value: 'A01-SW1#' });
    expect(s.terminalPrompt('a01-sw1')).toBe('A01-SW1#');
    const r = s.runCommand('a01-sw1', 'sh ver');
    expect(r.ok && r.value.command).toBe('show version');
    s.runCommand('a01-sw1', 'bogus');
    s.runCommand('a01-sw1', '   ');
    s.runCommand('a01-sw1', 'sh ver');
    const cmds = s.evidence.filter((e) => e.kind === 'command');
    expect(cmds.map((e) => [e.what, e.ok])).toEqual([
      ['a01-sw1 enable', true],
      ['a01-sw1 show version', true],
      ['a01-sw1 ! bogus', false],
      ['a01-sw1 show version', true],
    ]);
    expect(cmds[1]?.data?.['output']).toEqual(expect.arrayContaining(['Hostname: A01-SW1']));
    expect(s.state.history).toEqual(['en', 'bogus', 'sh ver']);
    expect(s.completeCommand('a01-sw1', 'sh').options).toEqual(['show']);
    expect(s.completeCommand('srv-01', 'ip ').options).toEqual([]);
  });

  it('keeps passwords out of the save, the evidence log and the history', () => {
    const s = freePlay();
    const secret = 'Tr4iningRack';
    s.openTerminal('a01-sw1');
    for (const line of [
      'enable',
      'configure terminal',
      `username nomsa secret ${secret}`,
      'crypto key generate rsa',
      'ip ssh',
    ])
      s.runCommand('a01-sw1', line);
    s.openTerminal('srv-01');
    s.runCommand('srv-01', 'ssh nomsa@10.20.0.2');
    expect(s.terminalAsksSecret('srv-01')).toBe(true);
    s.runCommand('srv-01', secret);
    expect(s.terminalAsksSecret('srv-01')).toBe(false);
    s.runCommand('srv-01', 'show version');
    expect(s.evidence.at(-1)?.what).toBe('a01-sw1 show version');
    expect(JSON.stringify([s.snapshot(), s.evidence])).not.toContain(secret);
    expect(s.state.history).not.toContain('********');
    // The session inside ssh survives a save.
    const back = GameSession.restore(content.sites[0]!, content.catalogue, s.snapshot(), {
      now: () => 6,
    });
    expect(back.terminalPrompt('srv-01')).toBe('A01-SW1>');
    back.runCommand('srv-01', 'exit');
    expect(back.terminalPrompt('srv-01')).toBe('admin@srv-01:~$');
  });

  it('refuses devices it can’t open and commands on a closed terminal', () => {
    const s = freePlay();
    expect(s.openTerminal('a01-pp1')).toMatchObject({ ok: false, reason: 'not-a-host' });
    expect(s.openTerminal('srv-02')).toMatchObject({ ok: false, reason: 'device-not-powered' });
    expect(s.runCommand('srv-01', 'ip a')).toMatchObject({ ok: false, reason: 'terminal-closed' });
    expect(s.terminalPrompt('srv-01')).toBeNull();
    s.openTerminal('srv-01');
    s.runCommand('srv-01', 'exit');
    expect(s.terminalPrompt('srv-01')).toBeNull();
    expect(s.runCommand('srv-01', 'ip a')).toMatchObject({ ok: false, reason: 'terminal-closed' });
    expect(s.openTerminal('srv-01')).toEqual({ ok: true, value: 'admin@srv-01:~$' });
    expect(s.closeTerminal('srv-01').ok).toBe(true);
    expect(s.closeTerminal('srv-01')).toMatchObject({ ok: false, reason: 'terminal-closed' });
  });
});

describe('certifier', () => {
  it('needs the certifier, the right rack and an empty panel port', () => {
    const s = freePlay(['tablet']);
    s.moveTo(A02);
    expect(s.placeCertifier('main', 'a02-pp1:P05')).toMatchObject({ reason: 'no-certifier' });
    expect(s.testLink()).toMatchObject({ reason: 'no-certifier' });
    expect(s.testLead()).toMatchObject({ reason: 'no-certifier' });
    const t = freePlay();
    t.moveTo(A02);
    expect(t.placeCertifier('main', 'a01-pp1:P05')).toMatchObject({ reason: 'not-here' });
    t.moveTo(A01);
    expect(t.placeCertifier('main', 'a01-sw1:Ethernet1/9')).toMatchObject({
      reason: 'not-a-panel-port',
    });
    expect(t.placeCertifier('main', 'a01-pp1:P99')).toMatchObject({ reason: 'unknown-port' });
    t.moveTo(ROOM);
    t.pickUp({ kind: 'stock', model: 'cat6a-0_5m' });
    t.moveTo(A01);
    expect(t.connect('a01-pp1:P07', 'a01-sw1:Ethernet1/7').ok).toBe(true);
    expect(t.placeCertifier('main', 'a01-pp1:P07')).toMatchObject({ reason: 'port-occupied' });
    expect(t.placeCertifier('main', 'a01-pp1:P08').ok).toBe(true);
    expect(t.certifierAt('a01-pp1:P08')).toBe('main');
    expect(t.placeCertifier('remote', 'a01-pp1:P08')).toMatchObject({ reason: 'same-port' });
    expect(t.testLink()).toMatchObject({ reason: 'certifier-not-placed' });
    expect(t.placeCertifier('remote', 'a01-pp1:P09').ok).toBe(true);
    expect(t.certifierAt('a01-pp1:P09')).toBe('remote');
    expect(t.certifierAt('a01-pp1:P10')).toBeNull();
    // Both units on the same panel: no permanent link joins those ports.
    expect(t.testLink()).toMatchObject({ ok: true, value: { pass: false, reason: 'open' } });
    t.moveTo(A02);
    expect(t.collectCertifier('main')).toMatchObject({ reason: 'not-here' });
    t.moveTo(A01);
    expect(t.collectCertifier('main').ok).toBe(true);
    expect(t.collectCertifier('main')).toMatchObject({ reason: 'certifier-not-placed' });
  });

  it('tests only a loose lead in the hand', () => {
    const s = freePlay();
    expect(s.testLead()).toMatchObject({ reason: 'hands-empty' });
    s.moveTo(A01);
    s.unplug('srv-01:eth0');
    expect(s.testLead()).toMatchObject({ reason: 'wrong-item' });
    s.unplug('a01-sw1:Ethernet1/1');
    expect(s.testLead()).toMatchObject({ ok: true, value: { pass: true } });
    expect(s.evidence.at(-1)).toMatchObject({
      what: 'testLead lead-srv01',
      ok: true,
      data: { pass: true, reason: 'ok' },
    });
  });
});

describe('the bin', () => {
  it('takes only a loose lead', () => {
    const s = freePlay();
    expect(s.discard()).toMatchObject({ reason: 'hands-empty' });
    s.moveTo(A01);
    s.unplug('srv-01:eth0');
    expect(s.discard()).toMatchObject({ reason: 'end-in-hand' });
    s.unplug('a01-sw1:Ethernet1/1');
    expect(s.discard().ok).toBe(true);
    expect(s.hand).toBeNull();
    const t = GameSession.start(
      content.sites[0]!,
      content.catalogue,
      { seed: 1, cartRails: ['kx-rails-2u'] },
      { now: () => 0 },
    );
    t.moveTo(ROOM);
    t.pickUp({ kind: 'rails', kit: 'kx-rails-2u' });
    expect(t.discard()).toMatchObject({ reason: 'wrong-item' });
  });
});

describe('world clock', () => {
  it('moves game time on without writing evidence', () => {
    const s = freePlay();
    const n = s.evidence.length;
    s.tick(5000);
    s.tick(0);
    expect(s.engine.state.clockMs).toBe(5000);
    expect(s.evidence).toHaveLength(n);
  });
});

describe('mission steps', () => {
  it('are refused in free play', () => {
    const s = freePlay();
    expect(s.run).toBeNull();
    expect(s.phase).toBeNull();
    expect(s.advancePhase()).toMatchObject({ ok: false, reason: 'no-mission' });
    expect(s.verify()).toMatchObject({ ok: false, reason: 'no-mission' });
    expect(s.hint('x')).toMatchObject({ ok: false, reason: 'no-mission' });
    expect(s.answerQuiz('q', 'a')).toMatchObject({ ok: false, reason: 'unknown-item' });
    expect(s.finishMission()).toMatchObject({ ok: false, reason: 'no-mission' });
    expect(s.backToWork()).toMatchObject({ ok: false, reason: 'no-mission' });
    expect(s.startQuiz()).toMatchObject({ ok: false, reason: 'no-mission' });
  });

  it('report the runner’s refusals', () => {
    const s = startMission('1.1', { now: () => 0 });
    if (!s) throw new Error('mission');
    expect(s.verify()).toMatchObject({ ok: false, reason: 'wrong-phase' });
    expect(s.finishMission()).toMatchObject({ ok: false, reason: 'wrong-phase' });
    const item = s.run?.quiz.items[0] ?? '';
    expect(s.answerQuiz(item, 'a')).toMatchObject({ ok: false, reason: 'wrong-phase' });
  });

  it('survive a save and restore, with the evidence the method checks need', () => {
    const s = startMission('1.3', { now: () => 0 });
    if (!s) throw new Error('mission');
    s.advancePhase();
    s.advancePhase();
    s.openTerminal('a01-sw1');
    s.runCommand('a01-sw1', 'show interfaces e1/1');
    const snap = JSON.parse(JSON.stringify(s.snapshot())) as ReturnType<typeof s.snapshot>;
    const restored = GameSession.restore(
      content.sites[0]!,
      content.catalogue,
      snap,
      { now: () => 0 },
      { ...(s.mission ? { mission: s.mission } : {}), evidence: s.evidence },
    );
    expect(restored.phase).toBe('do');
    expect(restored.terminalPrompt('a01-sw1')).toBe('A01-SW1>');
    const v = restored.verify();
    const method = v.ok ? v.value.results.find((r) => r.id === 'method') : undefined;
    expect(method?.pass).toBe(true);
  });
});
