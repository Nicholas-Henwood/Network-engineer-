/**
 * Floor-plan extras: the question at a point, the mentor's lines, and the overlay's legend.
 */
import { useEffect, useState } from 'react';
import { useT } from '../../i18n';
import { castName } from '../../../content/cast/names';
import { useWorldUi, worldUi } from '../../world/ui-store';
import {
  overlaysFor,
  rackTemps,
  tempColour,
  ZONE_COLOUR,
  type Overlay,
} from '../../world/overlays';
import { gameStore, useGame } from '../hooks';

export function PointPanel() {
  const t = useT();
  const id = useWorldUi((s) => s.point);
  const session = useGame((s) => s.session);
  useGame((s) => s.rev);
  const point = session?.points.find((p) => p.id === id);
  if (!session || !point) return null;
  return <Question key={point.id} pointId={point.id} title={t('point.title')} />;
}

function Question({ pointId, title }: { pointId: string; title: string }) {
  const t = useT();
  const session = useGame((s) => s.session);
  const [reply, setReply] = useState<{ option: string; right: boolean; text: string } | null>(null);
  const point = session?.points.find((p) => p.id === pointId);
  if (!session || !point) return null;
  const done = session.pointDone(point);
  const close = () => {
    worldUi.setState({ point: null });
  };
  return (
    <div
      className="sheet-backdrop pointer-events-auto absolute inset-0 z-40 flex items-end justify-center sm:items-center"
      onClick={close}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={point.hidden && !done ? title : point.name}
        className="panel m-2 max-h-[88vh] w-full max-w-lg overflow-y-auto"
        data-testid="point-panel"
        data-point={point.id}
        onClick={(e) => {
          e.stopPropagation();
        }}
      >
        <h2 className="mb-1 font-semibold text-white">
          {point.hidden && !done ? title : point.name}
        </h2>
        <p className="mb-3 text-slate-200">{point.prompt}</p>
        <div className="flex flex-col gap-1.5" role="group" aria-label={point.prompt}>
          {point.options.map((o, i) => {
            const chosen = reply?.option === o.id;
            return (
              <button
                key={o.id}
                type="button"
                autoFocus={i === 0}
                className={`btn h-auto justify-start py-2 text-left ${
                  chosen
                    ? reply.right
                      ? 'border-emerald-400/60 bg-emerald-900/50'
                      : 'border-rose-400/60 bg-rose-900/50'
                    : ''
                }`}
                aria-pressed={chosen}
                data-testid={`point-opt-${o.id}`}
                onClick={() => {
                  const r = gameStore.getState().run((s) => s.answerPoint(point.id, o.id));
                  if (r.ok) setReply({ option: o.id, right: r.value.right, text: r.value.reply });
                }}
              >
                {o.text}
              </button>
            );
          })}
        </div>
        <div aria-live="polite">
          {reply && (
            <p
              className={`mt-3 rounded-lg p-2 text-sm ${
                reply.right ? 'bg-emerald-900/40 text-emerald-100' : 'bg-rose-900/40 text-rose-100'
              }`}
              data-testid="point-reply"
              data-right={String(reply.right)}
            >
              {reply.text}
            </p>
          )}
        </div>
        <button
          type="button"
          className={`btn mt-3 w-full ${reply?.right ? 'btn-primary' : ''}`}
          data-testid="point-close"
          onClick={close}
        >
          {t('info.close')}
        </button>
      </div>
    </div>
  );
}

/** What the mentor has just said. Older lines stay on the tablet's job page. */
export function Mentor() {
  const t = useT();
  const session = useGame((s) => s.session);
  useGame((s) => s.rev);
  const lines = session?.mentorLines ?? [];
  const attempt = useGame((s) => s.active?.attemptId ?? '');
  const [read, setRead] = useState({ attempt, count: 0 });
  const seen = read.attempt === attempt ? read.count : 0;
  if (!session || session.phase !== 'do' || lines.length <= seen) return null;
  return (
    <div
      className="panel pointer-events-auto absolute bottom-[4.25rem] left-[4.25rem] right-2 z-[35] max-w-md space-y-2 border-sky-400/40 text-sm"
      style={{ marginBottom: 'env(safe-area-inset-bottom)' }}
      role="status"
      data-testid="mentor"
    >
      <p className="text-xs font-semibold text-sky-200">{castName('mentor')}</p>
      <p className="max-h-[30vh] overflow-y-auto text-slate-100">{lines[lines.length - 1]}</p>
      <button
        type="button"
        className="btn w-full"
        data-testid="mentor-ok"
        onClick={() => {
          setRead({ attempt, count: lines.length });
        }}
      >
        {t('mentor.ok')}
      </button>
    </div>
  );
}

/** The next overlay the button turns on, going round through "none". */
function nextOverlay(now: Overlay, list: readonly Overlay[]): Overlay {
  const i = list.indexOf(now);
  return list[i + 1] ?? 'none';
}

export function OverlayButton() {
  const t = useT();
  const session = useGame((s) => s.session);
  const level = useGame((s) => s.nav[s.nav.length - 1]);
  const overlay = useWorldUi((s) => s.overlay);
  const list = session && level ? overlaysFor(level, session.site) : [];
  const usable = overlay === 'none' || list.includes(overlay);
  useEffect(() => {
    // Leaving the floor plan turns off an overlay that has nothing to show there.
    if (!usable) worldUi.setState({ overlay: 'none' });
  }, [usable]);
  if (list.length === 0) return null;
  const next = nextOverlay(usable ? overlay : 'none', list);
  return (
    <button
      type="button"
      className={`btn btn-icon ${overlay === 'none' ? '' : 'btn-primary'}`}
      data-testid="hud-overlay"
      data-overlay={overlay}
      aria-label={t(`overlay.show.${next}`)}
      title={t(`overlay.show.${next}`)}
      onClick={() => {
        if (next !== 'none') gameStore.getState().run((s) => s.viewOverlay(next));
        worldUi.setState({ overlay: next });
      }}
    >
      <span aria-hidden="true">◫</span>
    </button>
  );
}

function Swatch({ colour }: { colour: string }) {
  return (
    <span
      aria-hidden="true"
      className="inline-block h-3.5 w-3.5 shrink-0 rounded"
      style={{ background: colour }}
    />
  );
}

export function OverlayLegend() {
  const t = useT();
  const session = useGame((s) => s.session);
  const level = useGame((s) => s.nav[s.nav.length - 1]);
  const overlay = useWorldUi((s) => s.overlay);
  useGame((s) => (overlay === 'air' ? s.clock : 0));
  useGame((s) => s.rev);
  if (!session || !level || overlay === 'none') return null;
  if (!overlaysFor(level, session.site).includes(overlay)) return null;
  const room = level.level === 'room' ? level.room : null;
  return (
    <div
      className="panel pointer-events-auto absolute right-2 top-[3.75rem] z-20 max-w-[15rem] text-sm max-[519px]:top-[6rem]"
      data-testid={`legend-${overlay}`}
    >
      <h2 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-400">
        {t(`overlay.${overlay}`)}
      </h2>
      <ul className="space-y-1">
        {overlay === 'air'
          ? rackTemps(session).map((r) => (
              <li key={r.rack} className="flex items-center gap-2" data-testid={`temp-${r.rack}`}>
                <Swatch colour={tempColour(r.inlet)} />
                {t('overlay.rackTemp', { rack: r.rack, inlet: r.inlet, exhaust: r.exhaust })}
              </li>
            ))
          : (session.site.zones ?? [])
              .filter((z) => z.room === room)
              .map((z) => (
                <li key={z.name} className="flex items-center gap-2">
                  <Swatch colour={ZONE_COLOUR[z.level]} />
                  <span>
                    {z.name}: {t(`overlay.zone.${z.level}`)}
                  </span>
                </li>
              ))}
      </ul>
    </div>
  );
}
