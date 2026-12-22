import { useEffect, useRef, useState } from 'react';
import { useT } from '../../i18n';
import { looksLikePrivateWindow } from '../../save/persistence';
import { gameStore, useGame } from '../hooks';
import { useInstallPrompt } from '../../pwa/install';
import { MISSIONS } from '../../game/missions';
import { missionCards, type MissionCard } from '../../game/progress';
import { pickReview, reviewsOpen } from '../../game/reviews';
import { REVIEWS } from '../../game/missions';
import type { Translate } from '../../i18n';

function missionTitle(id: string, t: Translate): string {
  const review = REVIEWS.find((r) => r.id === id);
  if (review) return t('review.name', { title: review.title });
  const m = MISSIONS.find((x) => x.id === id);
  return m ? `${m.id} ${m.title}` : t(`title.missionName.${id}`, { defaultValue: id });
}

function statusText(card: MissionCard, t: Translate): string {
  if (card.status === 'locked') {
    const i = MISSIONS.findIndex((m) => m.id === card.mission.id);
    return t('title.status.locked', { prev: MISSIONS[i - 1]?.id ?? '' });
  }
  return t(`title.status.${card.status}`, { best: card.best ?? 0 });
}

function MissionSelect() {
  const t = useT();
  const progress = useGame((s) => s.progress);
  const saved = useGame((s) => s.saved);
  const [confirm, setConfirm] = useState<string | null>(null);
  const start = (id: string) => {
    if (saved && saved.missionId !== id && confirm !== id) {
      setConfirm(id);
      return;
    }
    setConfirm(null);
    gameStore.getState().startMission(id);
  };
  return (
    <section className="space-y-3" aria-labelledby="missions-h" data-testid="mission-select">
      <h2 id="missions-h" className="text-lg font-semibold text-white">
        {t('title.missions')}
      </h2>
      {missionCards(progress).map(({ act, cards }) => (
        <div key={act} className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-400">
            {t('title.act', { act })}
          </h3>
          <ul className="space-y-2">
            {cards.map((c) => (
              <li key={c.mission.id}>
                <button
                  type="button"
                  className="btn h-auto w-full flex-col items-start gap-0.5 py-2 text-left"
                  data-testid={`mission-${c.mission.id}`}
                  data-status={c.status}
                  disabled={c.status === 'locked'}
                  onClick={() => {
                    start(c.mission.id);
                  }}
                >
                  <span className="text-base font-semibold">
                    {c.mission.id} · {c.mission.title}
                    {c.status === 'mastered' && (
                      <span className="ml-2 text-emerald-300" aria-hidden="true">
                        ★
                      </span>
                    )}
                  </span>
                  <span className="text-xs font-normal text-slate-300">{c.mission.summary}</span>
                  <span className="text-xs font-normal text-slate-400">{statusText(c, t)}</span>
                </button>
                {confirm === c.mission.id && saved && (
                  <div
                    className="mt-1 rounded-lg bg-amber-900/50 p-2 text-sm text-amber-100"
                    role="alert"
                    data-testid="replace-warning"
                  >
                    <p>
                      {t('title.replaceWarning', {
                        what: c.mission.id,
                        current: missionTitle(saved.missionId, t),
                      })}
                    </p>
                    <div className="mt-2 flex gap-2">
                      <button
                        type="button"
                        className="btn btn-primary"
                        data-testid="replace-yes"
                        onClick={() => {
                          start(c.mission.id);
                        }}
                      >
                        {t('title.replaceYes')}
                      </button>
                      <button
                        type="button"
                        className="btn"
                        onClick={() => {
                          setConfirm(null);
                        }}
                      >
                        {t('title.replaceNo')}
                      </button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

/** Offered once two Acts are finished: an incident that brings back an earlier skill. */
function ReviewShift() {
  const t = useT();
  const progress = useGame((s) => s.progress);
  const saved = useGame((s) => s.saved);
  const [confirm, setConfirm] = useState(false);
  const next = pickReview(progress);
  if (!reviewsOpen(progress) || !next) return null;
  const done = Object.values(progress.reviews).reduce((n, r) => n + r.shifts, 0);
  const start = () => {
    setConfirm(false);
    gameStore.getState().startReview();
  };
  return (
    <section className="space-y-2" aria-labelledby="review-h" data-testid="review-shift">
      <h2 id="review-h" className="text-lg font-semibold text-white">
        {t('review.title')}
      </h2>
      <p className="text-sm text-slate-300">{t('review.about')}</p>
      <button
        type="button"
        className="btn btn-lg w-full"
        data-testid="start-review"
        onClick={() => {
          if (saved) setConfirm(true);
          else start();
        }}
      >
        {t('review.start')}
      </button>
      {confirm && saved && (
        <div className="rounded-lg bg-amber-900/50 p-2 text-sm text-amber-100" role="alert">
          <p>
            {t('title.replaceWarning', {
              what: t('review.aShift'),
              current: missionTitle(saved.missionId, t),
            })}
          </p>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              className="btn btn-primary"
              data-testid="review-yes"
              onClick={start}
            >
              {t('title.replaceYes')}
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => {
                setConfirm(false);
              }}
            >
              {t('title.replaceNo')}
            </button>
          </div>
        </div>
      )}
      {done > 0 && <p className="text-xs text-slate-400">{t('review.done', { count: done })}</p>}
    </section>
  );
}

function isIos(): boolean {
  return (
    /iPhone|iPad|iPod/.test(navigator.userAgent) &&
    !(navigator as Navigator & { standalone?: boolean }).standalone
  );
}

export function TitleScreen() {
  const t = useT();
  const saved = useGame((s) => s.saved);
  const bootError = useGame((s) => s.bootError);
  const [privateWin, setPrivateWin] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const install = useInstallPrompt();

  useEffect(() => {
    void looksLikePrivateWindow(navigator.storage).then(setPrivateWin);
  }, []);

  const onImport = async (f: File | undefined) => {
    if (!f) return;
    try {
      await gameStore.getState().importFile(await f.text());
      setMessage(t('settings.imported'));
    } catch {
      setMessage(t('settings.importBad'));
    }
  };

  return (
    <main
      className="screen flex min-h-full items-center justify-center p-4"
      data-testid="title-screen"
    >
      <div className="w-full max-w-lg space-y-5">
        <header className="space-y-2 text-center">
          <h1 className="text-4xl font-bold tracking-tight text-white">{t('app.name')}</h1>
          <p className="text-slate-300">{t('app.tagline')}</p>
        </header>
        <div className="flex flex-col gap-2">
          {saved && (
            <button
              type="button"
              className="btn btn-primary btn-lg"
              data-testid="continue"
              onClick={() => {
                void gameStore.getState().continueGame();
              }}
            >
              {t('title.continueWhat', { what: missionTitle(saved.missionId, t) })}
            </button>
          )}
        </div>
        <MissionSelect />
        <ReviewShift />
        <div className="flex flex-col gap-2">
          <button
            type="button"
            className="btn btn-lg"
            data-testid="free-play"
            title={t('title.freePlayHint')}
            onClick={() => {
              gameStore.getState().startFreePlay();
            }}
          >
            {t('title.freePlay')}
          </button>
          <button
            type="button"
            className="btn btn-lg"
            onClick={() => {
              file.current?.click();
            }}
          >
            {t('title.import')}
          </button>
          <input
            ref={file}
            type="file"
            accept=".json,application/json"
            className="hidden"
            data-testid="import-file"
            onChange={(e) => {
              void onImport(e.target.files?.[0]);
            }}
          />
          <button
            type="button"
            className="btn btn-lg"
            data-testid="open-settings"
            onClick={() => {
              gameStore.getState().openSettings();
            }}
          >
            {t('title.settings')}
          </button>
          {install && (
            <button type="button" className="btn btn-lg" onClick={install}>
              {t('title.install')}
            </button>
          )}
        </div>
        <p className="text-center text-sm text-slate-400">{t('title.phaseNote')}</p>
        {message && <p className="rounded-lg bg-slate-800 p-3 text-sm text-slate-100">{message}</p>}
        {bootError && (
          <p className="rounded-lg bg-rose-900/60 p-3 text-sm text-rose-100">
            {t('title.saveError', { error: bootError })}
          </p>
        )}
        {privateWin && (
          <p
            className="rounded-lg bg-amber-900/50 p-3 text-sm text-amber-100"
            data-testid="private-warning"
          >
            {t('title.privateWindow')}
          </p>
        )}
        {isIos() && <p className="text-center text-xs text-slate-400">{t('title.installIos')}</p>}
      </div>
    </main>
  );
}
