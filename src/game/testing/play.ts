/** Helpers for playing missions headlessly, through the action layer only. */
import { expect } from 'vitest';
import type { RunOutcome } from '../../engine';
import { startMission } from '../missions';
import type { GameSession } from '../session';

export const HALL = { kind: 'room', room: 'hall-a' } as const;
export const room = (id: string) => ({ kind: 'room', room: id }) as const;
export const rack = (id: string) => ({ kind: 'rack', rack: id }) as const;

/** Start a mission (or review shift) and go to the hands-on part. */
export function begin(id: string, attemptSeed = 1): GameSession {
  const s = startMission(id, { now: () => 1_700_000_000_000 }, attemptSeed);
  if (!s) throw new Error(`no mission ${id}`);
  while (s.phase !== 'do') must(s.advancePhase(), 'advance');
  return s;
}

/** Fail the test with the action's reason if it didn't work. */
export function must<T>(r: { ok: true; value: T } | { ok: false; reason: string }, what = ''): T {
  if (!r.ok) throw new Error(`${what} failed: ${r.reason}`);
  return r.value;
}

/** Check the work: the failing checks and why. */
export function failing(s: GameSession): Record<string, string> {
  const r = must(s.verify(), 'verify');
  return Object.fromEntries(r.results.filter((x) => !x.pass).map((x) => [x.id, x.why ?? '']));
}

/** Answer the quiz correctly and finish. */
export function finishWell(s: GameSession) {
  if (!s.mission?.review) must(s.startQuiz(), 'startQuiz');
  for (const id of s.run?.quiz.items ?? []) {
    const item = s.mission?.quiz.find((q) => q.id === id);
    if (!item) throw new Error(id);
    expect(must(s.answerQuiz(id, item.answer)).correct).toBe(true);
  }
  return must(s.finishMission(), 'finish');
}

export function labelCable(s: GameSession, cable: string, text: string): void {
  for (const end of ['a', 'b'] as const) {
    must(s.printLabel(text), 'print');
    must(
      s.applyLabel(s.state.labels.length - 1, { kind: 'cable-end', cable, end }),
      `label ${end}`,
    );
  }
}

/** Take a lead from the stock shelf. */
export function takeStock(s: GameSession, model: string): string {
  must(s.moveTo(HALL), 'to room');
  must(s.pickUp({ kind: 'stock', model }), `take ${model}`);
  const h = s.hand;
  if (h?.kind !== 'lead') throw new Error('expected a lead');
  return h.cable;
}

/** Answer the question at a point, and say whether it was right. */
export function say(s: GameSession, point: string, option: string): boolean {
  const p = s.points.find((x) => x.id === point);
  if (!p) throw new Error(`no point ${point}`);
  must(s.moveTo(room(p.room)), 'to point');
  return must(s.answerPoint(point, option), point).right;
}

/** Answer points with their right options, in the order given. */
export function sayRight(s: GameSession, ...points: string[]): void {
  for (const id of points) {
    const right = s.points.find((p) => p.id === id)?.options.find((o) => o.right);
    if (!right) throw new Error(`no right answer at ${id}`);
    expect(say(s, id, right.id), id).toBe(true);
  }
}

const text = (o: RunOutcome) => o.lines.map((l) => (l.kind === 'help' ? l.word : l.text));

/** Run lines on a device's terminal, opening it if needed. Returns the last line's output. */
export function cli(s: GameSession, device: string, ...lines: string[]): string[] {
  must(s.openTerminal(device), `terminal ${device}`);
  let out: string[] = [];
  for (const line of lines) out = text(must(s.runCommand(device, line), line));
  return out;
}

/** Like `cli`, but every line must be accepted without an error. */
export function config(s: GameSession, device: string, ...lines: string[]): void {
  for (const line of lines) {
    const bad = cli(s, device, line).filter((t) => t.startsWith('%') || t.includes('^'));
    expect(bad, line).toEqual([]);
  }
}
