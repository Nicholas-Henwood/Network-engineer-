/** The ESD strap and the console cable. */
import { useT } from '../../i18n';
import { isSwitch } from '../../engine';
import { worldUi } from '../../world/ui-store';
import { gameStore, useGame } from '../hooks';
import { connect } from '../terminal/term-store';

export function EsdStrap() {
  const t = useT();
  const on = useGame((s) => s.session?.state.strap ?? false);
  useGame((s) => s.rev);
  return (
    <div className="space-y-3 text-sm" data-testid="strap-panel">
      <p className="text-slate-300">{t('strap.intro')}</p>
      <p className="font-medium" data-testid="strap-state" data-on={String(on)}>
        {t(on ? 'strap.on' : 'strap.off')}
      </p>
      <button
        type="button"
        className={`btn w-full ${on ? '' : 'btn-primary'}`}
        data-testid="strap-toggle"
        aria-pressed={on}
        onClick={() =>
          gameStore.getState().run((s) => s.wearStrap(!on), on ? 'ok.strapOff' : 'ok.strapOn')
        }
      >
        {t(on ? 'strap.takeOff' : 'strap.putOn')}
      </button>
    </div>
  );
}

export function ConsoleCable() {
  const t = useT();
  const session = useGame((s) => s.session);
  useGame((s) => s.rev);
  if (!session) return null;
  const { console: at, at: place } = session.state;
  const { engine } = session;
  const here =
    place.kind === 'rack'
      ? Object.values(engine.state.devices).filter(
          (d) => isSwitch(d) && session.rackOfDevice(d.id) === place.rack,
        )
      : [];
  return (
    <div className="space-y-3 text-sm" data-testid="console-panel">
      <p className="text-slate-300">{t('console.intro')}</p>
      {at ? (
        <>
          <p className="font-medium" data-testid="console-at">
            {t('console.at', { device: engine.device(at)?.hostname ?? at })}
          </p>
          <button
            type="button"
            className="btn btn-primary w-full"
            data-testid="console-open"
            onClick={() => {
              if (connect(at, t)) worldUi.setState({ tool: 'laptop' });
            }}
          >
            {t('console.open')}
          </button>
          <button
            type="button"
            className="btn w-full"
            data-testid="console-off"
            onClick={() => gameStore.getState().run((s) => s.disconnectConsole(), 'ok.consoleOff')}
          >
            {t('console.unplug')}
          </button>
        </>
      ) : here.length > 0 ? (
        here.map((d) => (
          <button
            key={d.id}
            type="button"
            className="btn btn-primary w-full"
            data-testid={`console-on-${d.id}`}
            onClick={() =>
              gameStore
                .getState()
                .run((s) => s.connectConsole(d.id), 'ok.consoleOn', { device: d.hostname })
            }
          >
            {t('console.plug', { device: d.hostname })}
          </button>
        ))
      ) : (
        <p className="rounded-lg bg-slate-800/60 p-2 text-slate-300">{t('console.goToRack')}</p>
      )}
    </div>
  );
}
