/**
 * The cable certifier: where its two units are, the link and lead tests, and recent results.
 * Units are plugged in from a patch panel port's info card.
 */
import { useT } from '../../i18n';
import type { TestRecord } from '../../engine';
import type { GameSession } from '../../game/session';
import { gameStore, useGame } from '../hooks';

function subjectName(session: GameSession, r: TestRecord): string {
  if (r.kind === 'lead') {
    const c = session.engine.state.cables[r.subject];
    return c ? (session.engine.catalogue.cables[c.model]?.name ?? r.subject) : r.subject;
  }
  return r.subject.replace('|', ' ↔ ');
}

export function Certifier() {
  const t = useT();
  const session = useGame((s) => s.session);
  useGame((s) => s.rev);
  if (!session) return null;
  const { main, remote } = session.state.certifier;
  const hand = session.hand;
  const tests = [...session.engine.state.tests].reverse().slice(0, 6);

  const unit = (which: 'main' | 'remote', at: string | null) => (
    <div className="flex items-center justify-between gap-2 rounded-lg bg-slate-800/60 p-2">
      <div className="min-w-0">
        <p className="text-sm font-medium">{t(`certifier.${which}`)}</p>
        <p className="truncate text-xs text-slate-400" data-testid={`certifier-${which}-at`}>
          {at ? t('certifier.at', { port: at }) : t('certifier.onBelt')}
        </p>
      </div>
      {at && (
        <button
          type="button"
          className="btn text-xs"
          data-testid={`certifier-collect-${which}`}
          onClick={() =>
            gameStore.getState().run((s) => s.collectCertifier(which), 'ok.certifierCollected')
          }
        >
          {t('certifier.collect')}
        </button>
      )}
    </div>
  );

  return (
    <div className="space-y-3 text-sm" data-testid="certifier-panel">
      <p className="text-xs text-slate-400">{t('certifier.intro')}</p>
      {unit('main', main)}
      {unit('remote', remote)}
      {(!main || !remote) && <p className="text-xs text-slate-400">{t('certifier.place')}</p>}
      <div className="grid grid-cols-1 gap-2">
        <button
          type="button"
          className="btn btn-primary"
          data-testid="certifier-test-link"
          disabled={!main || !remote}
          onClick={() => gameStore.getState().run((s) => s.testLink())}
        >
          {t('certifier.testLink')}
        </button>
        <button
          type="button"
          className="btn"
          data-testid="certifier-test-lead"
          disabled={hand?.kind !== 'lead'}
          onClick={() => gameStore.getState().run((s) => s.testLead())}
        >
          {t('certifier.testLead')}
        </button>
      </div>
      {tests.length > 0 && (
        <section>
          <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-400">
            {t('certifier.history')}
          </h4>
          <ul className="space-y-1" data-testid="certifier-results">
            {tests.map((r) => (
              <li
                key={r.id}
                className={`rounded-lg p-2 text-xs ${
                  r.pass ? 'bg-emerald-900/40 text-emerald-100' : 'bg-rose-900/40 text-rose-100'
                }`}
                data-pass={String(r.pass)}
              >
                <p className="font-semibold">
                  {t('certifier.result', {
                    what: subjectName(session, r),
                    verdict: t(r.pass ? 'certifier.passed' : 'certifier.failed'),
                  })}
                  {r.lengthM > 0 && ` · ${t('certifier.length', { m: r.lengthM.toFixed(1) })}`}
                </p>
                <p>{t(`certifier.reason.${r.reason}`)}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
