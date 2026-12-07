/**
 * Info card: hover (mouse) or long-press (touch) on a port, device or button shows its name,
 * label and live engine state, with the actions that make sense right now.
 */
import { useT } from '../../i18n';
import { findPortModel, splitPortRef } from '../../game/geometry';
import { gameStore, useGame } from '../../ui/hooks';
import { rig, useWorldUi, worldUi } from '../ui-store';
import { buildTargetsForState } from '../targets/current';

const CARD_W = 260;

export function InfoCard() {
  const t = useT();
  const info = useWorldUi((s) => s.info);
  const session = useGame((s) => s.session);
  useGame((s) => s.rev);
  if (!info || !session) return null;
  const target = buildTargetsForState(gameStore.getState()).find((x) => x.id === info.id);
  if (!target) return null;
  const { engine } = session;
  const hand = session.hand;
  const close = () => {
    worldUi.setState({ info: null });
  };

  const rows: string[] = [];
  const actions: { key: string; label: string; run: () => void }[] = [];
  let title = t(target.label.key, target.label.params);

  if (target.action.type === 'port') {
    const ref = target.action.port;
    const { device, port } = splitPortRef(ref);
    const dev = engine.device(device);
    const model = dev ? engine.catalogue.devices[dev.model] : undefined;
    const pm = model ? findPortModel(model, port) : undefined;
    const ps = engine.port(ref);
    title = `${port} · ${dev?.hostname ?? device}`;
    if (pm) rows.push(t(`info.kind.${pm.kind}`));
    if (ps?.plug) {
      const cable = engine.state.cables[ps.plug.cable];
      const cm = cable ? engine.catalogue.cables[cable.model] : undefined;
      rows.push(t('info.plugged', { cable: cm?.name ?? ps.plug.cable }));
      const far = engine.farEnd(ref);
      rows.push(far ? t('info.connectsTo', { port: far }) : t('info.otherEndLoose'));
      const labels = engine.labelsOn({ kind: 'cable-end', cable: ps.plug.cable, end: ps.plug.end });
      rows.push(labels[0] ? t('info.label', { text: labels[0] }) : t('info.noLabel'));
      const link = engine.state.links[ref];
      if (link?.up && link.speed)
        rows.push(
          `Link up, ${link.speed >= 1000 ? `${link.speed / 1000} Gb/s` : `${link.speed} Mb/s`}`,
        );
      const c = ps.counters;
      if (c.rxFrames || c.crc) rows.push(`RX ${c.rxFrames} · CRC ${c.crc}`);
      const holdsOtherEnd = hand?.kind === 'cable-end' && hand.cable === ps.plug.cable;
      if (!hand || holdsOtherEnd) {
        actions.push({
          key: 'unplug',
          label: t('info.unplug'),
          run: () => {
            gameStore.getState().run((s) => s.unplug(ref), 'ok.unplugged');
            close();
          },
        });
      }
    } else {
      rows.push(t('info.empty'));
      if (hand?.kind === 'lead' || hand?.kind === 'cable-end') {
        actions.push({
          key: 'plug',
          label: t('info.plugHere'),
          run: () => {
            gameStore
              .getState()
              .run(
                (s) => s.plug(ref),
                hand.kind === 'lead' ? 'ok.pluggedFirst' : 'ok.pluggedSecond',
              );
            close();
          },
        });
      }
    }
  } else if (target.action.type === 'device' || target.action.type === 'button') {
    const id = target.action.device;
    const dev = engine.device(id);
    const model = dev ? engine.catalogue.devices[dev.model] : undefined;
    title = dev?.hostname ?? id;
    if (model) rows.push(model.name);
    if (dev && model?.kind !== 'patch-panel' && model?.kind !== 'pdu')
      rows.push(dev.powered ? t('info.powerOn') : t('info.powerOff'));
    const labels = engine.labelsOn({ kind: 'device', device: id });
    rows.push(labels[0] ? t('info.label', { text: labels[0] }) : t('info.noLabel'));
    if (target.action.type === 'button') {
      actions.push({
        key: 'press',
        label: t('info.press'),
        run: () => {
          const r = gameStore.getState().run((s) => s.pressPower(id));
          if (r.ok) gameStore.getState().notify('ok', r.value ? 'ok.powerOn' : 'ok.powerOff');
          close();
        },
      });
    } else if (dev?.location.kind === 'rack' && !hand && model?.mounting === 'rails') {
      actions.push({
        key: 'remove',
        label: t('info.remove'),
        run: () => {
          gameStore.getState().run((s) => s.unmount(id), 'ok.pickedUp');
          close();
        },
      });
    }
  }

  const x = Math.max(8, Math.min(info.x + 14, rig.vp.w - CARD_W - 8));
  const y = Math.max(rig.vp.insetTop + 8, Math.min(info.y + 14, rig.vp.h - 220));

  return (
    <div
      role="dialog"
      aria-label={title}
      data-testid="info-card"
      className="absolute z-20 rounded-xl border border-white/15 bg-slate-900/95 p-3 text-sm text-slate-100 shadow-xl"
      style={{ left: x, top: y, width: CARD_W }}
      onPointerDown={(e) => {
        e.stopPropagation();
      }}
      onPointerUp={(e) => {
        e.stopPropagation();
      }}
    >
      <div className="mb-1 font-semibold">{title}</div>
      <ul className="space-y-0.5 text-slate-300">
        {rows.map((r, i) => (
          <li key={i}>{r}</li>
        ))}
      </ul>
      <div className="mt-2 flex flex-wrap gap-2">
        {actions.map((a) => (
          <button
            key={a.key}
            type="button"
            className="btn btn-primary"
            onClick={a.run}
            data-action={a.key}
          >
            {a.label}
          </button>
        ))}
        <button type="button" className="btn" onClick={close}>
          {t('info.close')}
        </button>
      </div>
    </div>
  );
}
