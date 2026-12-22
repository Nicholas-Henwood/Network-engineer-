/**
 * Info card: hover (mouse) or long-press (touch) on a port, device or button shows its name,
 * label and live engine state, with the actions that make sense right now.
 */
import { useEffect, useRef } from 'react';
import { useT } from '../../i18n';
import { findPortModel, splitPortRef } from '../../game/geometry';
import { gameStore, useGame } from '../../ui/hooks';
import { rig, useWorldUi, worldUi } from '../ui-store';
import { buildTargetsForState } from '../targets/current';
import { opticName } from '../../ui/labels';
import { plantState } from '../plant';

const CARD_W = 260;

/** Opened from the keyboard: focus the card's first button, and give focus back on close. */
function useKeyboardFocus(card: React.RefObject<HTMLDivElement | null>) {
  const info = useWorldUi((s) => s.info);
  const id = info?.keyboard ? info.id : null;
  useEffect(() => {
    if (!id) return;
    card.current?.querySelector<HTMLButtonElement>('button')?.focus();
    return () => {
      document.querySelector<HTMLButtonElement>(`[data-target="${CSS.escape(id)}"]`)?.focus();
    };
  }, [id, card]);
}

export function InfoCard() {
  const t = useT();
  const cardRef = useRef<HTMLDivElement>(null);
  useKeyboardFocus(cardRef);
  const info = useWorldUi((s) => s.info);
  const session = useGame((s) => s.session);
  useGame((s) => s.rev);
  useGame((s) => s.clock);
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
    if (pm && pm.role !== 'decor') rows.push(t('info.portLabel', { label: pm.label }));
    const act = (key: string, label: string, run: () => void) => {
      actions.push({
        key,
        label,
        run: () => {
          run();
          close();
        },
      });
    };
    const store = gameStore.getState();
    // What is behind a fibre panel port, as printed on the panel.
    const trunk =
      pm?.kind === 'lc-duplex'
        ? engine.state.permanentLinks.find((l) => l.a === ref || l.b === ref)
        : undefined;
    if (trunk?.fibre)
      rows.push(
        t('info.trunk', {
          fibre: trunk.fibre.toUpperCase(),
          m: trunk.lengthM,
          port: trunk.a === ref ? trunk.b : trunk.a,
        }),
      );
    if (pm?.kind === 'sfp-cage') {
      const optic = engine.opticAt(ref);
      rows.push(
        optic ? t('info.optic', { name: opticName(session, optic.id) }) : t('info.noOptic'),
      );
      if (!optic && hand?.kind === 'optic')
        act('fit-optic', t('info.fitOptic'), () => {
          store.run((s) => s.fitOptic(ref), 'ok.opticFitted');
        });
      if (optic && !ps?.plug && (!hand || hand.kind === 'cable-end'))
        act('remove-optic', t('info.removeOptic'), () => {
          store.run((s) => s.removeOptic(ref), 'ok.opticRemoved');
        });
    }
    if (pm?.kind === 'console' && dev) {
      const here = session.state.console === device;
      rows.push(t(here ? 'console.here' : 'console.free'));
      if (session.state.belt.includes('console-cable')) {
        if (here)
          act('console-off', t('console.unplug'), () => {
            store.run((s) => s.disconnectConsole(), 'ok.consoleOff');
          });
        else
          act('console-on', t('console.plug', { device: dev.hostname }), () => {
            store.run((s) => s.connectConsole(device), 'ok.consoleOn', { device: dev.hostname });
          });
      }
    }
    if (pm?.psu !== undefined && dev?.badPsus?.includes(pm.psu)) {
      const psu = pm.psu;
      rows.push(t('info.psuFault'));
      if (!ps?.plug)
        act('swap-psu', t('info.swapPsu', { n: psu }), () => {
          store.run((s) => s.swapPsu(device, psu), 'ok.psuSwapped');
        });
    }
    const light = session.lightAt(ref);
    if (light) {
      rows.push(t('info.lightHere', { unit: t(`fibre.${light}`) }));
      act('collect-light', t('info.collectLight', { unit: t(`fibre.${light}`) }), () => {
        store.run((s) => s.collectLight(light), 'ok.lightCollected');
      });
    }
    const unit = session.certifierAt(ref);
    if (unit) {
      const unitName = t(unit === 'main' ? 'info.unitMain' : 'info.unitRemote');
      rows.push(t('info.certifierHere', { unit: unitName }));
      actions.push({
        key: 'collect',
        label: t('info.collectUnit', { unit: unitName }),
        run: () => {
          gameStore.getState().run((s) => s.collectCertifier(unit), 'ok.certifierCollected');
          close();
        },
      });
    } else if (ps?.plug) {
      const cable = engine.state.cables[ps.plug.cable];
      const cm = cable ? engine.catalogue.cables[cable.model] : undefined;
      rows.push(t('info.plugged', { cable: cm?.name ?? ps.plug.cable }));
      const far = engine.farEnd(ref);
      rows.push(far ? t('info.connectsTo', { port: far }) : t('info.otherEndLoose'));
      const labels = engine.labelsOn({ kind: 'cable-end', cable: ps.plug.cable, end: ps.plug.end });
      rows.push(labels[0] ? t('info.label', { text: labels[0] }) : t('info.noLabel'));
      const link = engine.state.links[ref];
      if (pm?.role === 'network' || pm?.role === 'mgmt') {
        rows.push(
          link?.up && link.speed
            ? t('info.linkUp', {
                speed: link.speed >= 1000 ? `${link.speed / 1000} Gb/s` : `${link.speed} Mb/s`,
              })
            : t('info.linkDown'),
        );
        const c = ps.counters;
        rows.push(t('info.counters', { rx: c.rxFrames, tx: c.txFrames, crc: c.crc }));
      }
      const plug = ps.plug;
      session.state.labels.slice(0, 4).forEach((text, i) => {
        actions.push({
          key: `stick-${i}`,
          label: t('labels.stickOnEnd', { text }),
          run: () => {
            gameStore
              .getState()
              .run(
                (s) => s.applyLabel(i, { kind: 'cable-end', cable: plug.cable, end: plug.end }),
                'ok.labelStuck',
              );
            close();
          },
        });
      });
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
    } else if (!light && pm?.kind !== 'console') {
      rows.push(t('info.empty'));
      if (pm?.kind === 'lc-duplex' && session.state.belt.includes('light-meter')) {
        for (const u of ['source', 'meter'] as const) {
          if (session.state.light[u]) continue;
          act(`place-${u}`, t('info.placeLight', { unit: t(`fibre.${u}`) }), () => {
            store.run((s) => s.lightOnPort(u, ref), 'ok.lightPlaced');
          });
        }
      }
      if (
        !hand &&
        pm?.kind === 'rj45' &&
        pm.role === 'passive' &&
        session.state.belt.includes('certifier')
      ) {
        for (const u of ['main', 'remote'] as const) {
          actions.push({
            key: `place-${u}`,
            label: t(u === 'main' ? 'info.placeMain' : 'info.placeRemote'),
            run: () => {
              gameStore.getState().run((s) => s.placeCertifier(u, ref), 'ok.certifierPlaced');
              close();
            },
          });
        }
      }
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
    if (dev && (model?.kind === 'server' || model?.kind === 'switch'))
      rows.push(dev.powered ? t('info.powerOn') : t('info.powerOff'));
    if (dev?.location.kind === 'rack' && model) {
      const top = model.heightU > 1 ? `–U${dev.location.u + model.heightU - 1}` : '';
      rows.push(t('info.placedAt', { u: dev.location.u, top }));
    }
    const labels = engine.labelsOn({ kind: 'device', device: id });
    rows.push(labels[0] ? t('info.label', { text: labels[0] }) : t('info.noLabel'));
    session.state.labels.slice(0, 4).forEach((text, i) => {
      actions.push({
        key: `stick-${i}`,
        label: t('labels.stickOnDevice', { text, device: dev?.hostname ?? id }),
        run: () => {
          gameStore
            .getState()
            .run((s) => s.applyLabel(i, { kind: 'device', device: id }), 'ok.labelStuck');
          close();
        },
      });
    });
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
    } else if (
      dev?.location.kind === 'rack' &&
      !hand &&
      (model?.mounting === 'rails' || model?.kind === 'blank')
    ) {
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

  if (target.action.type === 'plant') {
    const id = target.action.unit;
    const unit = session.site.plant?.find((u) => u.id === id);
    if (unit) {
      const state = plantState(session, unit);
      rows.push(t(`plant.state.${state.key}`, state.params), unit.about, t('plant.electrician'));
    }
  }

  const x = Math.max(8, Math.min(info.x + 14, rig.vp.w - CARD_W - 8));
  const y = Math.max(rig.vp.insetTop + 8, Math.min(info.y + 14, rig.vp.h - 220));

  return (
    <div
      ref={cardRef}
      role="dialog"
      aria-label={title}
      data-testid="info-card"
      className="absolute z-20 overflow-y-auto rounded-xl border border-white/15 bg-slate-900/95 p-3 text-sm text-slate-100 shadow-xl"
      style={{
        left: x,
        top: y,
        width: CARD_W,
        maxHeight: Math.max(160, rig.vp.h - rig.vp.insetBottom - y - 4),
      }}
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
      <div className="mt-2 flex flex-col gap-1.5">
        {actions.map((a) => (
          <button
            key={a.key}
            type="button"
            className="btn btn-primary justify-start text-left"
            onClick={a.run}
            data-action={a.key}
          >
            {a.label}
          </button>
        ))}
        <button type="button" className="btn" data-action="close" onClick={close}>
          {t('info.close')}
        </button>
      </div>
    </div>
  );
}
