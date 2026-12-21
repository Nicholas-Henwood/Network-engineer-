/**
 * The mission runner: one attempt at a mission as a small state machine,
 *
 *   briefing → learn → do ⇄ verify → quiz → debrief
 *
 * The state is plain JSON and is saved with the game after every step. Functions here take a
 * state and return a new one; they never touch the UI. The game session records each step in
 * the evidence log.
 */
import { z } from 'zod';
import { hash32 } from '../engine';
import type { Check, Mission, QuizItem, Scoring } from '../../content/schema';
import { evaluateCheck, waitNeeded, type CheckContext, type FailWhy } from './checks';

export const PHASES = ['briefing', 'learn', 'do', 'verify', 'quiz', 'debrief'] as const;
export type Phase = (typeof PHASES)[number];

export const CheckOutcomeSchema = z.strictObject({
  id: z.string(),
  pass: z.boolean(),
  why: z.string().optional(),
});
export type CheckOutcome = z.infer<typeof CheckOutcomeSchema>;

export const ScoreSchema = z.strictObject({
  core: z.number(),
  quiz: z.number(),
  tidiness: z.number(),
  penalty: z.number(),
  total: z.number().int().min(0).max(100),
  mastered: z.boolean(),
  /** Points lost for going over a review shift's time box. */
  late: z.number().exactOptional(),
});
export type Score = z.infer<typeof ScoreSchema>;

export const RunStateSchema = z.strictObject({
  mission: z.string(),
  phase: z.enum(PHASES),
  /** Hint level used on each check (0–3). */
  hints: z.record(z.string(), z.number().int().min(0).max(3)),
  verifies: z.number().int().min(0),
  /** Results of the latest verify. */
  results: z.array(CheckOutcomeSchema).nullable(),
  quiz: z.strictObject({
    items: z.array(z.string()),
    /** First answer given to each item: it can't be changed. */
    answers: z.record(z.string(), z.string()),
  }),
  score: ScoreSchema.nullable(),
  /** A review shift: straight from the briefing to work, and no quiz. */
  review: z.boolean().exactOptional(),
});
export type RunState = z.infer<typeof RunStateSchema>;

/** Pick the quiz items for an attempt: the same attempt always gets the same items. */
export function pickQuiz(mission: Mission, attemptSeed: number): string[] {
  const keyed = mission.quiz.map((id) => ({ id, k: hash32(`${attemptSeed}:${id}`) }));
  keyed.sort((a, b) => a.k - b.k || a.id.localeCompare(b.id));
  const chosen = new Set(keyed.slice(0, mission.quizShown).map((x) => x.id));
  // Keep the mission's own order for the chosen ones, so the quiz reads in a sensible order.
  return mission.quiz.filter((id) => chosen.has(id));
}

/**
 * The order an item's options are shown in. Content lists the answer anywhere (often first);
 * the screen shuffles them, the same way every time for one attempt.
 */
export function optionOrder(run: RunState, item: QuizItem): QuizItem['options'] {
  const key = `${run.mission}:${run.quiz.items.join(',')}:${item.id}`;
  return [...item.options]
    .map((o) => ({ o, k: hash32(`${key}:${o.id}`) }))
    .sort((a, b) => a.k - b.k || a.o.id.localeCompare(b.o.id))
    .map((x) => x.o);
}

export function newRun(mission: Mission, attemptSeed: number, review = false): RunState {
  return {
    mission: mission.id,
    phase: 'briefing',
    hints: {},
    verifies: 0,
    results: null,
    quiz: { items: pickQuiz(mission, attemptSeed), answers: {} },
    score: null,
    ...(review ? { review: true } : {}),
  };
}

export type RunError =
  'wrong-phase' | 'unknown-check' | 'no-more-hints' | 'unknown-item' | 'answered';
export type RunResult<T = RunState> = { ok: true; value: T } | { ok: false; reason: RunError };

const ok = <T>(value: T): RunResult<T> => ({ ok: true, value });
const no = (reason: RunError): { ok: false; reason: RunError } => ({ ok: false, reason });

/** Briefing → learn → do. */
export function advance(run: RunState): RunResult {
  if (run.phase === 'briefing') return ok({ ...run, phase: run.review ? 'do' : 'learn' });
  if (run.phase === 'learn') return ok({ ...run, phase: 'do' });
  return no('wrong-phase');
}

/** Take the next hint on a check. Returns the new state and the hint level now shown (1–3). */
export function takeHint(
  run: RunState,
  mission: Mission,
  checkId: string,
): RunResult<{ run: RunState; level: 1 | 2 | 3 }> {
  if (run.phase !== 'do' && run.phase !== 'verify') return no('wrong-phase');
  if (!mission.checks.some((c) => c.id === checkId)) return no('unknown-check');
  const level = (run.hints[checkId] ?? 0) + 1;
  if (level > 3) return no('no-more-hints');
  return ok({
    run: { ...run, hints: { ...run.hints, [checkId]: level } },
    level: level as 1 | 2 | 3,
  });
}

export interface VerifyOutput {
  run: RunState;
  /** Game time that passed while the counters were watched. */
  waitedMs: number;
}

/** Run every check. Allowed while working, and again from the results screen. */
export function verify(
  run: RunState,
  mission: Mission,
  ctx: CheckContext,
): RunResult<VerifyOutput> {
  if (run.phase !== 'do' && run.phase !== 'verify') return no('wrong-phase');
  const waitedMs = waitNeeded(mission.checks, ctx.engine);
  if (waitedMs > 0) ctx.engine.advance(waitedMs);
  const results: CheckOutcome[] = mission.checks.map((c) => {
    const v = evaluateCheck(c, ctx);
    return v.pass ? { id: c.id, pass: true } : { id: c.id, pass: false, why: v.why };
  });
  return ok({
    run: { ...run, phase: 'verify', verifies: run.verifies + 1, results },
    waitedMs,
  });
}

/** From the results screen: back to work. */
export function backToWork(run: RunState): RunResult {
  return run.phase === 'verify' ? ok({ ...run, phase: 'do' }) : no('wrong-phase');
}

/** Do all the core checks pass? The quiz opens either way, but the UI warns first. */
export function coreComplete(run: RunState, mission: Mission): boolean {
  const results = new Map((run.results ?? []).map((r) => [r.id, r.pass]));
  return mission.checks.every((c) => c.category !== 'core' || results.get(c.id) === true);
}

export function toQuiz(run: RunState): RunResult {
  return run.phase === 'verify' && run.results && !run.review
    ? ok({ ...run, phase: 'quiz' })
    : no('wrong-phase');
}

export function answer(
  run: RunState,
  item: QuizItem,
  optionId: string,
): RunResult<{ run: RunState; correct: boolean }> {
  if (run.phase !== 'quiz') return no('wrong-phase');
  if (!run.quiz.items.includes(item.id) || !item.options.some((o) => o.id === optionId))
    return no('unknown-item');
  if (run.quiz.answers[item.id] !== undefined) return no('answered');
  return ok({
    run: { ...run, quiz: { ...run.quiz, answers: { ...run.quiz.answers, [item.id]: optionId } } },
    correct: item.answer === optionId,
  });
}

/** Points lost for the hints used on one check (levels are cumulative). */
export function hintCost(level: number, scoring: Scoring): number {
  return scoring.hintPenalty.slice(0, level).reduce((a, b) => a + b, 0);
}

function share(checks: readonly Check[], results: readonly CheckOutcome[]): number {
  const total = checks.reduce((a, c) => a + c.weight, 0);
  if (total === 0) return 1;
  const pass = new Set(results.filter((r) => r.pass).map((r) => r.id));
  return checks.reduce((a, c) => a + (pass.has(c.id) ? c.weight : 0), 0) / total;
}

/** Points lost per minute over a review shift's time box, and the most it can cost. */
export const LATE_PER_MIN = 5;
export const LATE_MAX = 30;

export function computeScore(
  run: RunState,
  mission: Mission,
  quiz: readonly QuizItem[],
  scoring: Scoring,
  overtimeMin = 0,
): Score {
  const results = run.results ?? [];
  const w = scoring.weights;
  const core =
    w.core *
    share(
      mission.checks.filter((c) => c.category === 'core'),
      results,
    );
  const tidiness =
    w.tidiness *
    share(
      mission.checks.filter((c) => c.category === 'tidiness'),
      results,
    );
  const items = run.quiz.items;
  const right = items.filter((id) => {
    const q = quiz.find((x) => x.id === id);
    return q !== undefined && run.quiz.answers[id] === q.answer;
  }).length;
  const quizPts = items.length ? (w.quiz * right) / items.length : w.quiz;
  const penalty = Object.values(run.hints).reduce((a, lvl) => a + hintCost(lvl, scoring), 0);
  const late = Math.min(LATE_MAX, overtimeMin * LATE_PER_MIN);
  const total = Math.max(0, Math.min(100, Math.round(core + tidiness + quizPts - penalty - late)));
  return {
    core: Math.round(core * 10) / 10,
    quiz: Math.round(quizPts * 10) / 10,
    tidiness: Math.round(tidiness * 10) / 10,
    penalty,
    total,
    mastered: total >= scoring.mastery,
    ...(late > 0 ? { late } : {}),
  };
}

/** Finish the quiz (unanswered items count as wrong) and score the attempt. */
export function finish(
  run: RunState,
  mission: Mission,
  quiz: readonly QuizItem[],
  scoring: Scoring,
  overtimeMin = 0,
): RunResult {
  // A review shift has no quiz: it closes from the results screen.
  if (run.phase !== (run.review ? 'verify' : 'quiz')) return no('wrong-phase');
  const score = computeScore(run, mission, quiz, scoring, overtimeMin);
  return ok({ ...run, phase: 'debrief', score });
}

/** Failure codes of the latest verify, by check id (for the checklist and debrief). */
export function failures(run: RunState): Record<string, FailWhy> {
  const out: Record<string, FailWhy> = {};
  for (const r of run.results ?? []) if (!r.pass && r.why) out[r.id] = r.why as FailWhy;
  return out;
}
