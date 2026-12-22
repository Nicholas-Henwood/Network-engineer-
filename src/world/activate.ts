/**
 * What happens when a target is tapped, clicked or activated from the keyboard. Every path
 * ends in a game-store navigation call or an action-layer call.
 */
import type { GameStoreApi } from '../game/store';
import type { NavLevel } from '../game/nav';
import { findPortModel, splitPortRef } from '../game/geometry';
import { rig, worldUi } from './ui-store';
import type { Target } from './targets/build';
import { zoomToFit } from './targets/layout';
import { buildTargetsForState } from './targets/current';

export interface ActivateEnv {
  store: GameStoreApi;
  minPx: number;
  /** Screen point to anchor an info card at. */
  at: { x: number; y: number };
}

function top(nav: readonly NavLevel[]): NavLevel | undefined {
  return nav[nav.length - 1];
}

/** Zoom so the smallest port on a device face reaches the minimum size. */
function zoomIntoDevice(env: ActivateEnv, t: Target): void {
  if (t.action.type !== 'device') return;
  const device = t.action.device;
  const all = buildTargetsForState(env.store.getState());
  const ports = all.filter(
    (x) =>
      (x.action.type === 'port' && x.action.port.startsWith(`${device}:`)) ||
      (x.action.type === 'button' && x.action.device === device),
  );
  const need =
    ports.length > 0
      ? Math.max(...ports.map((p) => zoomToFit(p, env.minPx)))
      : zoomToFit(t, env.minPx);
  rig.focus(t.center, Math.max(rig.cam.zoom, need));
}

export function activate(t: Target, env: ActivateEnv): void {
  const { store } = env;
  const s = store.getState();
  const level = top(s.nav);
  if (!level) return;
  const a = t.action;
  const session = s.session;
  worldUi.setState({ info: null });
  switch (a.type) {
    case 'building':
      if (a.room) store.getState().goTo({ level: 'room', room: a.room });
      else store.getState().notify('info', 'target.locked', { act: a.opensInAct ?? 0 });
      return;
    case 'row':
      store.getState().goTo({ level: 'row', row: a.row, side: 'front' });
      return;
    case 'rack': {
      if (a.locked) {
        store.getState().notify('error', 'reason.rack-locked', { rack: a.rack });
        return;
      }
      const side = level.level === 'row' ? level.side : 'front';
      if (level.level === 'room') {
        store.getState().goTo([
          { level: 'row', row: a.row, side },
          { level: 'rack', rack: a.rack, side },
        ]);
      } else {
        store.getState().goTo({ level: 'rack', rack: a.rack, side });
      }
      return;
    }
    case 'cart':
      worldUi.setState({ panel: 'cart' });
      return;
    case 'shelf':
      worldUi.setState({ panel: 'shelf' });
      return;
    case 'point':
      worldUi.setState({ point: a.point });
      return;
    case 'plant':
      session?.inspect(a.unit);
      worldUi.setState({ info: { id: t.id, x: env.at.x, y: env.at.y } });
      return;
    case 'tray':
      store.getState().notify('info', 'info.trayInfo');
      return;
    case 'device':
      zoomIntoDevice(env, t);
      return;
    case 'button': {
      const r = store.getState().run((g) => g.pressPower(a.device));
      if (r.ok) store.getState().notify('ok', r.value ? 'ok.powerOn' : 'ok.powerOff');
      return;
    }
    case 'slot': {
      const hand = s.session?.hand;
      if (hand?.kind === 'rails')
        store.getState().run((g) => g.installRails(a.rack, a.u), 'ok.railsFitted', { u: a.u });
      else if (hand?.kind === 'device') {
        // A blanking panel only makes sense on the cold side, so there is nothing to ask.
        if (s.session?.engine.model(hand.device)?.kind === 'blank')
          store.getState().run((g) => g.mount(a.rack, a.u, 'front'), 'ok.mounted', { u: a.u });
        else store.getState().setMountPrompt({ rack: a.rack, u: a.u });
      }
      return;
    }
    case 'port': {
      if (!session) return;
      const hand = session.hand;
      const { device, port } = splitPortRef(a.port);
      const model = session.engine.model(device);
      const pm = model ? findPortModel(model, port) : undefined;
      const kind = pm?.kind;
      const psuFailed =
        pm?.psu !== undefined && session.engine.device(device)?.badPsus?.includes(pm.psu);
      if (hand?.kind === 'optic' && kind === 'sfp-cage' && !session.engine.opticAt(a.port)) {
        store.getState().run((g) => g.fitOptic(a.port), 'ok.opticFitted');
      } else if (kind === 'console' || (psuFailed && !session.engine.port(a.port)?.plug)) {
        // A failed power supply with its cord out: offer the swap before taking a cord back.
        worldUi.setState({ info: { id: t.id, x: env.at.x, y: env.at.y } });
      } else if (hand?.kind === 'lead') {
        store.getState().run((g) => g.plug(a.port), 'ok.pluggedFirst');
      } else if (
        hand?.kind === 'cable-end' &&
        session.engine.port(a.port)?.plug?.cable === hand.cable
      ) {
        // The other end of the lead in hand: pull it out too, so the whole lead is free.
        store.getState().run((g) => g.unplug(a.port), 'ok.leadFree');
      } else if (hand?.kind === 'cable-end') {
        store.getState().run((g) => g.plug(a.port), 'ok.pluggedSecond');
      } else {
        session.inspect(a.port);
        worldUi.setState({ info: { id: t.id, x: env.at.x, y: env.at.y } });
      }
      return;
    }
  }
}
