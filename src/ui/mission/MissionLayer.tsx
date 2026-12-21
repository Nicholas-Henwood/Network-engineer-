/**
 * The mission's full-screen steps around the hands-on work:
 *
 *   briefing → learn → (do: the world, with the tablet's checklist) ⇄ verify → quiz → debrief
 *
 * Each button calls one session step through the store, so every step is in the evidence log.
 */
import { useStore } from 'zustand';
import { useEffect, useRef, type ReactNode } from 'react';
import { useT } from '../../i18n';
import { castName } from '../../../content/cast/names';
import { coreComplete, optionOrder } from '../../curriculum/runner';
import type { GameSession, MissionContext } from '../../game/session';
import type { RunState } from '../../curriculum/runner';
import { codexEntry } from '../../game/codex';
import { missionUnlocked, nextMission } from '../../game/progress';
import { downloadSaveFile } from '../export';
import { gameStore, useGame } from '../hooks';
import { CodexPage } from './CodexPage';
import { missionUi } from './actions';

function Sheet({ children, testId }: { children: ReactNode; testId: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollTo({ top: 0 });
    ref.current?.focus();
  }, [testId]);
  return (
    <div
      ref={ref}
      tabIndex={-1}
      className="screen pointer-events-auto absolute inset-0 z-[55] overflow-y-auto bg-[#0b1220]/97 outline-none"
      data-testid={testId}
    >
      <div className="mx-auto w-full max-w-2xl space-y-4 pb-8">{children}</div>
    </div>
  );
}

function Briefing({ m }: { m: MissionContext }) {
  const t = useT();
  const { mission } = m;
  const b = mission.briefing;
  return (
    <Sheet testId="mission-briefing">
      <p className="text-xs uppercase tracking-wide text-slate-400">
        {t('mission.ticket', { id: b.ticket })} · {t('mission.from', { name: castName(b.from) })}
      </p>
      <h1 className="text-2xl font-bold text-white">
        {m.review ? t('review.name', { title: mission.title }) : `${mission.id} · ${mission.title}`}
      </h1>
      <p className="text-sm text-slate-300">
        {t('mission.customer', { name: castName(b.customer) })}
      </p>
      <section className="panel space-y-2">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-400">
          {t('mission.context')}
        </h2>
        <p className="text-slate-100">{b.context}</p>
      </section>
      <section className="panel space-y-2">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-400">
          {t('mission.task')}
        </h2>
        <p className="text-slate-100">{b.task}</p>
      </section>
      {m.review && (
        <p className="text-sm text-amber-200">{t('review.box', { min: m.review.minutes })}</p>
      )}
      <p className="text-xs text-slate-400">
        {t('mission.objectives', { list: mission.objectives.join(', ') })}
      </p>
      <button
        type="button"
        className="btn btn-primary btn-lg w-full"
        data-testid="mission-next"
        autoFocus
        onClick={() => gameStore.getState().run((s) => s.advancePhase())}
      >
        {t(m.review ? 'mission.toWork' : 'mission.toLearn')}
      </button>
    </Sheet>
  );
}

function Learn({ m }: { m: MissionContext }) {
  const t = useT();
  const entry = codexEntry(m.mission.codex);
  return (
    <Sheet testId="mission-learn">
      <p className="text-xs uppercase tracking-wide text-slate-400">{t('mission.learnTitle')}</p>
      {entry && <CodexPage entry={entry} />}
      <button
        type="button"
        className="btn btn-primary btn-lg w-full"
        data-testid="mission-next"
        onClick={() => gameStore.getState().run((s) => s.advancePhase())}
      >
        {t('mission.toWork')}
      </button>
    </Sheet>
  );
}

function CheckList({ m, run, debrief }: { m: MissionContext; run: RunState; debrief: boolean }) {
  const t = useT();
  const results = new Map((run.results ?? []).map((r) => [r.id, r]));
  return (
    <ul className="space-y-2" data-testid="results">
      {m.mission.checks.map((c) => {
        const r = results.get(c.id);
        const pass = r?.pass === true;
        return (
          <li
            key={c.id}
            className={`rounded-lg border p-3 text-sm ${
              pass ? 'border-emerald-500/30 bg-emerald-950/40' : 'border-rose-500/30 bg-rose-950/40'
            }`}
            data-testid={`result-${c.id}`}
            data-pass={String(pass)}
          >
            <p className="font-medium text-white">
              <span aria-hidden="true">{pass ? '✓ ' : '✗ '}</span>
              {c.task}
              <span className="sr-only">: {t(pass ? 'mission.pass' : 'mission.fail')}</span>
            </p>
            {debrief ? (
              <p className="mt-1 text-slate-300">{pass ? c.debrief.pass : c.debrief.fail}</p>
            ) : (
              !pass && r?.why && <p className="mt-1 text-rose-200">{t(`mission.why.${r.why}`)}</p>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function Verify({ m, run }: { m: MissionContext; run: RunState }) {
  const t = useT();
  const waited = useStore(missionUi, (s) => s.waitedMs);
  const complete = coreComplete(run, m.mission);
  return (
    <Sheet testId="mission-verify">
      <h1 className="text-2xl font-bold text-white">{t('mission.verifyTitle')}</h1>
      {waited > 0 && (
        <p className="text-sm text-slate-400">
          {t('mission.waited', { s: Math.round(waited / 1000) })}
        </p>
      )}
      <CheckList m={m} run={run} debrief={false} />
      {!complete && (
        <p
          className="rounded-lg bg-amber-900/40 p-3 text-sm text-amber-100"
          data-testid="core-missing"
        >
          {t(m.review ? 'review.coreMissing' : 'mission.coreMissing')}
        </p>
      )}
      <div className="flex flex-col gap-2 sm:flex-row">
        <button
          type="button"
          className={`btn btn-lg flex-1 ${complete ? '' : 'btn-primary'}`}
          data-testid="back-to-work"
          onClick={() => gameStore.getState().run((s) => s.backToWork())}
        >
          {t('mission.backToWork')}
        </button>
        <button
          type="button"
          className={`btn btn-lg flex-1 ${complete ? 'btn-primary' : ''}`}
          data-testid={m.review ? 'review-finish' : 'to-quiz'}
          onClick={() => {
            if (m.review) gameStore.getState().finishMission();
            else gameStore.getState().run((s) => s.startQuiz());
          }}
        >
          {t(m.review ? 'review.finish' : 'mission.toQuiz')}
        </button>
      </div>
    </Sheet>
  );
}

function Quiz({ m, run }: { m: MissionContext; run: RunState }) {
  const t = useT();
  const items = run.quiz.items
    .map((id) => m.quiz.find((q) => q.id === id))
    .filter((q) => q !== undefined);
  const unanswered = items.some((q) => run.quiz.answers[q.id] === undefined);
  return (
    <Sheet testId="mission-quiz">
      <h1 className="text-2xl font-bold text-white">{t('mission.quizTitle')}</h1>
      {items.map((q, n) => {
        const given = run.quiz.answers[q.id];
        const right = q.options.find((o) => o.id === q.answer);
        return (
          <section key={q.id} className="panel space-y-2" data-testid={`quiz-${q.id}`}>
            <p className="text-xs text-slate-400">
              {t('mission.question', { n: n + 1, total: items.length })}
            </p>
            <p className="font-medium text-white">{q.prompt}</p>
            <div className="flex flex-col gap-1.5" role="group" aria-label={q.prompt}>
              {optionOrder(run, q).map((o) => {
                const chosen = given === o.id;
                const tone =
                  given === undefined
                    ? ''
                    : o.id === q.answer
                      ? 'border-emerald-400/60 bg-emerald-900/50'
                      : chosen
                        ? 'border-rose-400/60 bg-rose-900/50'
                        : 'opacity-70';
                return (
                  <button
                    key={o.id}
                    type="button"
                    className={`btn h-auto justify-start py-2 text-left ${tone}`}
                    data-testid={`quiz-${q.id}-${o.id}`}
                    aria-pressed={chosen}
                    disabled={given !== undefined}
                    onClick={() => gameStore.getState().run((s) => s.answerQuiz(q.id, o.id))}
                  >
                    {o.text}
                  </button>
                );
              })}
            </div>
            {given !== undefined && (
              <div className="text-sm" data-testid={`quiz-${q.id}-feedback`}>
                <p className={given === q.answer ? 'text-emerald-300' : 'text-rose-300'}>
                  {given === q.answer
                    ? t('mission.correct')
                    : t('mission.wrong', { answer: right?.text ?? '' })}
                </p>
                <p className="text-slate-300">{q.explanation}</p>
              </div>
            )}
          </section>
        );
      })}
      {unanswered && <p className="text-sm text-slate-400">{t('mission.unanswered')}</p>}
      <button
        type="button"
        className="btn btn-primary btn-lg w-full"
        data-testid="quiz-finish"
        onClick={() => gameStore.getState().finishMission()}
      >
        {t('mission.finish')}
      </button>
    </Sheet>
  );
}

function Debrief({ m, run }: { m: MissionContext; run: RunState }) {
  const t = useT();
  const progress = useGame((s) => s.progress);
  const score = run.score;
  const next = nextMission(m.mission.id);
  const nextOpen = next !== null && missionUnlocked(next.id, progress);
  const parts = score
    ? [
        ['core', score.core],
        ['tidiness', score.tidiness],
        ...(m.review ? [] : [['quiz', score.quiz]]),
        ['penalty', -score.penalty],
        ...(score.late ? [['late', -score.late]] : []),
      ]
    : [];
  return (
    <Sheet testId="mission-debrief">
      <h1 className="text-2xl font-bold text-white">
        {t('mission.debriefTitle')}: {m.mission.title}
      </h1>
      {score && (
        <section className="panel flex flex-wrap items-center gap-4">
          <p className="text-4xl font-bold text-white" data-testid="score-total">
            {t('mission.total', { total: score.total })}
          </p>
          {!m.review && (
            <p
              className={score.mastered ? 'text-emerald-300' : 'text-amber-200'}
              data-testid="score-mastered"
              data-mastered={String(score.mastered)}
            >
              {score.mastered
                ? t('mission.mastered')
                : t('mission.notMastered', { need: m.scoring.mastery })}
            </p>
          )}
          <dl className="grid w-full grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-4">
            {parts.map(([k, v]) => (
              <div key={k}>
                <dt className="text-slate-400">{t(`mission.part.${String(k)}`)}</dt>
                <dd className="font-semibold text-white">{String(v)}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-400">
        {t('mission.howItWent')}
      </h2>
      <CheckList m={m} run={run} debrief />
      <section className="panel space-y-1">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-400">
          {t('mission.realWorld')}
        </h2>
        <p className="text-slate-100">{m.mission.debrief.realWorld}</p>
      </section>
      <section>
        <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-400">
          {t('mission.sources')}
        </h2>
        <ul className="text-xs text-slate-400">
          {m.mission.sources.map((s) => (
            <li key={s.ref}>{s.ref}</li>
          ))}
        </ul>
      </section>
      <div className="flex flex-col gap-2 sm:flex-row">
        {next && nextOpen && (
          <button
            type="button"
            className="btn btn-primary btn-lg flex-1"
            data-testid="debrief-next"
            onClick={() => {
              void gameStore
                .getState()
                .endAttempt()
                .then(() => gameStore.getState().startMission(next.id));
            }}
          >
            {t('mission.next', { title: next.title })}
          </button>
        )}
        <button
          type="button"
          className="btn btn-lg flex-1"
          data-testid="debrief-again"
          onClick={() => {
            void gameStore
              .getState()
              .endAttempt()
              .then(() => {
                if (m.review) gameStore.getState().startReview();
                else gameStore.getState().startMission(m.mission.id);
              });
          }}
        >
          {t(m.review ? 'review.another' : 'mission.again')}
        </button>
        <button
          type="button"
          className="btn btn-lg flex-1"
          data-testid="debrief-title"
          onClick={() => {
            void gameStore.getState().endAttempt();
          }}
        >
          {t('mission.toTitle')}
        </button>
      </div>
    </Sheet>
  );
}

export function ExportReminder() {
  const t = useT();
  const act = useGame((s) => s.exportReminder);
  if (act === null) return null;
  const close = () => {
    gameStore.getState().dismissExportReminder();
  };
  return (
    <div className="sheet-backdrop pointer-events-auto fixed inset-0 z-[65] flex items-center justify-center p-3">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('exportReminder.title', { act })}
        className="panel w-full max-w-md space-y-3"
        data-testid="export-reminder"
      >
        <h2 className="text-lg font-semibold">{t('exportReminder.title', { act })}</h2>
        <p className="text-sm text-slate-200">{t('exportReminder.body')}</p>
        <div className="flex gap-2">
          <button
            type="button"
            className="btn btn-primary flex-1"
            onClick={() => {
              void downloadSaveFile().then(close);
            }}
          >
            {t('exportReminder.export')}
          </button>
          <button type="button" className="btn flex-1" data-testid="export-later" onClick={close}>
            {t('exportReminder.later')}
          </button>
        </div>
      </div>
    </div>
  );
}

export function MissionLayer() {
  const session = useGame((s) => s.session);
  useGame((s) => s.rev);
  return <MissionStep session={session} />;
}

function MissionStep({ session }: { session: GameSession | null }) {
  const m = session?.mission;
  const run = session?.run;
  if (!m || !run) return null;
  switch (run.phase) {
    case 'briefing':
      return <Briefing m={m} />;
    case 'learn':
      return <Learn m={m} />;
    case 'do':
      return null;
    case 'verify':
      return <Verify m={m} run={run} />;
    case 'quiz':
      return <Quiz m={m} run={run} />;
    case 'debrief':
      return <Debrief m={m} run={run} />;
  }
}
