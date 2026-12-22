/**
 * The laptop: terminals to the switch and the servers over the management network. On a
 * computer it is a real terminal (xterm, loaded when first opened); on a phone it is an output
 * pane with a command bar, completion chips, history and quick commands.
 */
import { lazy, Suspense, useState } from 'react';
import { useT } from '../../i18n';
import { useGame, useMode } from '../hooks';
import { connect, disconnect, termUi, useTerm } from './term-store';
import { PhoneTerminal } from './PhoneTerminal';
import { hosts } from './hosts';
import { Tracer } from '../tools/Tracer';

const XtermView = lazy(() => import('./XtermView'));

export function Terminal() {
  const t = useT();
  const session = useGame((s) => s.session);
  useGame((s) => s.rev);
  const mode = useMode();
  const active = useTerm((s) => s.active);
  const [tracing, setTracing] = useState(false);
  if (!session) return null;
  const list = hosts(session);
  const open = active !== null && session.state.terminals[active] !== undefined;

  return (
    <div className="flex h-full min-h-0 flex-col gap-2" data-testid="terminal-panel">
      <div
        className="tool-strip flex shrink-0 items-center gap-1 overflow-x-auto pb-1"
        role="tablist"
        aria-label={t('terminal.pick')}
      >
        {list.map((h) => {
          const s = session.state.terminals[h.id];
          const isOpen = s !== undefined && !s.closed;
          return (
            <button
              key={h.id}
              type="button"
              role="tab"
              aria-selected={active === h.id}
              className={`btn shrink-0 px-2 text-xs ${active === h.id ? 'btn-primary' : ''}`}
              data-testid={`term-host-${h.id}`}
              title={t(`terminal.kind.${h.kind}`)}
              onClick={() => {
                setTracing(false);
                if (isOpen) termUi.setState({ active: h.id });
                else connect(h.id, t);
              }}
            >
              {isOpen ? '● ' : ''}
              {h.name}
            </button>
          );
        })}
        <button
          type="button"
          className={`btn shrink-0 px-2 text-xs ${tracing ? 'btn-primary' : ''}`}
          data-testid="term-tracer"
          aria-pressed={tracing}
          onClick={() => {
            setTracing(!tracing);
          }}
        >
          {t('tracer.title')}
        </button>
        {open && !tracing && (
          <button
            type="button"
            className="btn ml-auto shrink-0 px-2 text-xs"
            data-testid="term-disconnect"
            onClick={() => {
              disconnect(active);
            }}
          >
            {t('terminal.disconnect')}
          </button>
        )}
      </div>
      {tracing ? (
        <div className="min-h-0 flex-1 overflow-y-auto">
          <Tracer />
        </div>
      ) : open ? (
        mode === 'computer' ? (
          <Suspense fallback={<p className="text-sm text-slate-400">{t('app.loading')}</p>}>
            <XtermView key={active} device={active} />
          </Suspense>
        ) : (
          <PhoneTerminal key={active} device={active} />
        )
      ) : (
        <p className="text-sm text-slate-400">{t('terminal.pick')}…</p>
      )}
    </div>
  );
}
