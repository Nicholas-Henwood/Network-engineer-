/**
 * The tablet: the job (ticket, checklist, hints, "check my work"), the codex, the DCIM rack
 * elevations and the save file.
 */
import { useState } from 'react';
import { useT } from '../../i18n';
import type { GameSession } from '../../game/session';
import { castName } from '../../../content/cast/names';
import { hintCost } from '../../curriculum/runner';
import { CODEX } from '../../game/codex';
import { downloadSaveFile } from '../export';
import { gameStore, useGame } from '../hooks';
import { CodexPage } from '../mission/CodexPage';
import { verifyWork } from '../mission/actions';
import { Tracer } from './Tracer';

type Tab = 'job' | 'codex' | 'dcim' | 'trace' | 'save';

export function Tablet() {
  const t = useT();
  const session = useGame((s) => s.session);
  const [tab, setTab] = useState<Tab>('job');
  if (!session) return null;
  const tabs: Tab[] = ['job', 'codex', 'dcim', 'trace', 'save'];
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div role="tablist" className="mb-2 flex gap-1" aria-label={t('hud.tool.tablet')}>
        {tabs.map((k) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={tab === k}
            className={`btn min-w-0 flex-1 px-1 text-xs ${tab === k ? 'btn-primary' : ''}`}
            data-testid={`tablet-tab-${k}`}
            onClick={() => {
              setTab(k);
            }}
          >
            {t(`tablet.${k}`)}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto pr-1" data-testid={`tablet-${tab}`}>
        {tab === 'job' && <Job session={session} />}
        {tab === 'codex' && <Codex session={session} />}
        {tab === 'dcim' && <Dcim session={session} />}
        {tab === 'trace' && <Tracer />}
        {tab === 'save' && <SaveTab />}
      </div>
    </div>
  );
}

function Job({ session }: { session: GameSession }) {
  const t = useT();
  useGame((s) => s.rev);
  const [shown, setShown] = useState<Record<string, number>>({});
  const m = session.mission;
  const run = session.run;
  if (!m || !run) return <p className="text-sm text-slate-300">{t('tablet.noJob')}</p>;
  const { mission, scoring } = m;
  const left = m.review ? m.review.minutes * 60_000 - session.engine.state.clockMs : null;
  const results = new Map((run.results ?? []).map((r) => [r.id, r]));
  const costs = scoring.hintPenalty.map((p) => `−${p}`).join(', ');

  const takeHint = (id: string) => {
    const r = gameStore.getState().run((s) => s.hint(id));
    if (r.ok) setShown((x) => ({ ...x, [id]: r.value.level }));
  };

  return (
    <div className="space-y-3 text-sm">
      <div>
        <p className="text-xs uppercase tracking-wide text-slate-400">
          {t('mission.ticket', { id: mission.briefing.ticket })} ·{' '}
          {t('mission.from', { name: castName(mission.briefing.from) })}
        </p>
        <h3 className="font-semibold text-white">{mission.title}</h3>
        <p className="mt-1 text-slate-300">{mission.briefing.task}</p>
        {left !== null && (
          <p className="mt-1 text-amber-200" data-testid="time-left">
            {left >= 0
              ? t('review.left', { min: Math.ceil(left / 60_000) })
              : t('review.over', { min: Math.ceil(-left / 60_000) })}
          </p>
        )}
      </div>
      <div>
        <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-400">
          {t('tablet.checklist')}
        </h4>
        <ul className="space-y-2" data-testid="checklist">
          {mission.checks.map((c) => {
            const res = results.get(c.id);
            const level = Math.max(run.hints[c.id] ?? 0, shown[c.id] ?? 0);
            return (
              <li
                key={c.id}
                className="rounded-lg border border-white/10 bg-slate-800/60 p-2"
                data-testid={`check-${c.id}`}
                data-pass={res ? String(res.pass) : 'unknown'}
              >
                <div className="flex items-start gap-2">
                  <span
                    aria-hidden="true"
                    className={`mt-0.5 w-4 shrink-0 text-center ${
                      res?.pass ? 'text-emerald-400' : res ? 'text-rose-400' : 'text-slate-500'
                    }`}
                  >
                    {res?.pass ? '✓' : res ? '✗' : '○'}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-slate-100">
                      {c.task}
                      {c.category === 'tidiness' && (
                        <span className="ml-1 rounded bg-slate-700 px-1 text-xs uppercase text-slate-300">
                          {t('tablet.tidiness')}
                        </span>
                      )}
                    </p>
                    {res && !res.pass && res.why && (
                      <p className="text-xs text-rose-300">
                        {t('tablet.lastCheck')}: {t(`mission.why.${res.why}`)}
                      </p>
                    )}
                    {c.hints.slice(0, level).map((h, i) => (
                      <p
                        key={i}
                        className="mt-1 rounded bg-amber-900/30 px-2 py-1 text-xs text-amber-100"
                        data-testid={`hint-${c.id}-${i + 1}`}
                      >
                        {h}
                      </p>
                    ))}
                  </div>
                  {level < 3 && (
                    <button
                      type="button"
                      className="btn shrink-0 px-2 text-xs"
                      data-testid={`hint-btn-${c.id}`}
                      onClick={() => {
                        takeHint(c.id);
                      }}
                    >
                      {level === 0 ? t('tablet.hint') : t('tablet.nextHint')} (−
                      {hintCost(level + 1, scoring) - hintCost(level, scoring)})
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
        <p className="mt-2 text-xs text-slate-400">{t('tablet.hintCost', { costs })}</p>
      </div>
      {session.mentorLines.length > 0 && (
        <section data-testid="mentor-log">
          <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-400">
            {t('mentor.said', { name: castName('mentor') })}
          </h4>
          <ul className="space-y-1 text-slate-300">
            {session.mentorLines.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        </section>
      )}
      <button
        type="button"
        className="btn btn-primary w-full"
        data-testid="verify"
        onClick={verifyWork}
      >
        {t('tablet.verify')}
      </button>
      <p className="text-xs text-slate-400">{t('mission.verifyHint')}</p>
    </div>
  );
}

function Codex({ session }: { session: GameSession }) {
  const t = useT();
  const first = session.mission?.mission.codex ?? CODEX[0]?.meta.id ?? '';
  const [id, setId] = useState(first);
  const entry = CODEX.find((c) => c.meta.id === id);
  return (
    <div className="space-y-3">
      <label className="block text-xs text-slate-400">
        {t('tablet.codexPick')}
        <select
          className="field mt-1 w-full text-sm"
          value={id}
          data-testid="codex-pick"
          onChange={(e) => {
            setId(e.target.value);
          }}
        >
          {CODEX.map((c) => (
            <option key={c.meta.id} value={c.meta.id}>
              {c.meta.title}
            </option>
          ))}
        </select>
      </label>
      {entry && <CodexPage entry={entry} />}
    </div>
  );
}

function Dcim({ session }: { session: GameSession }) {
  const t = useT();
  useGame((s) => s.rev);
  const { engine, site } = session;
  const racks = Object.values(site.layout.racks).filter((r) => !session.isLocked(r.id));
  return (
    <div className="space-y-3 text-sm">
      <p className="text-xs text-slate-400">{t('tablet.dcimIntro')}</p>
      {racks.map((rack) => {
        const rows: { u: number; text: string }[] = [];
        for (const d of Object.values(engine.state.devices)) {
          const loc = d.location;
          if (loc.kind !== 'rack' || loc.rack !== rack.id) continue;
          const m = engine.catalogue.devices[d.model];
          const h = m?.heightU ?? 1;
          const span = h > 1 ? `U${loc.u}–${loc.u + h - 1}` : `U${loc.u}`;
          rows.push({
            u: loc.u,
            text: `${span}  ${d.hostname} · ${m?.name ?? d.model} (${t(`hud.${loc.side}`)})`,
          });
        }
        for (const r of Object.values(engine.state.rails)) {
          if (r.rack !== rack.id) continue;
          const used = rows.some((x) => x.u === r.u);
          if (!used)
            rows.push({
              u: r.u,
              text: `U${r.u}–${r.u + r.heightU - 1}  ${t('tablet.rails', {
                kit: engine.catalogue.railKits[r.kit]?.name ?? r.kit,
              })}`,
            });
        }
        rows.sort((a, b) => b.u - a.u);
        return (
          <section key={rack.id} data-testid={`dcim-${rack.id}`}>
            <h4 className="font-semibold text-white">{rack.id}</h4>
            <ul className="font-mono text-xs text-slate-300">
              {rows.map((r) => (
                <li key={`${r.u}-${r.text}`}>{r.text}</li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function SaveTab() {
  const t = useT();
  return (
    <div className="space-y-3 text-sm">
      <p className="text-slate-300">{t('tablet.exportNote')}</p>
      <button
        type="button"
        className="btn btn-primary w-full"
        data-testid="tablet-export"
        onClick={() => {
          void downloadSaveFile().then(() => {
            gameStore.getState().notify('ok', 'tablet.exported');
          });
        }}
      >
        {t('tablet.export')}
      </button>
    </div>
  );
}
