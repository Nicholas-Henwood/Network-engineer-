/**
 * Read-only test hook for the end-to-end build only (`vite build --mode e2e`). Tests use it to
 * observe state; every interaction goes through real taps, clicks and keys. Not in the normal
 * build: the import is behind `__E2E__`, which Vite replaces with false.
 */
import { rig, worldUi } from '../world/ui-store';
import { frameStats, takeFrameWork } from '../world/frame-stats';
import { gameStore } from './hooks';

function clone<T>(v: T): T {
  return v === undefined ? v : (JSON.parse(JSON.stringify(v)) as T);
}

export function installTestHook(): void {
  const hook = Object.freeze({
    screen: () => gameStore.getState().screen,
    nav: () => clone(gameStore.getState().nav),
    at: () => clone(gameStore.getState().session?.at),
    hand: () => clone(gameStore.getState().session?.hand ?? null),
    rev: () => gameStore.getState().rev,
    saved: () => clone(gameStore.getState().saved),
    animating: () => rig.animating,
    zoom: () => rig.cam.zoom,
    vp: () => clone(rig.vp),
    frames: () => frameStats.frames,
    gpu: () => ({ ...frameStats }),
    frameWork: () => takeFrameWork(),
    targets: () =>
      worldUi.getState().laid.map((l) => ({
        id: l.target.id,
        kind: l.target.action.type,
        active: l.active,
        onScreen: l.onScreen,
        disabled: !!l.target.disabled,
        rect: { x: l.rect.x, y: l.rect.y, w: l.rect.w, h: l.rect.h },
      })),
    device: (id: string) => clone(gameStore.getState().session?.engine.device(id)),
    port: (ref: string) => clone(gameStore.getState().session?.engine.port(ref)),
    cartAt: () => gameStore.getState().session?.state.cart.at ?? null,
    info: () => clone(worldUi.getState().info),
    phase: () => gameStore.getState().session?.phase ?? null,
    run: () => clone(gameStore.getState().session?.run ?? null),
    certifier: () => clone(gameStore.getState().session?.state.certifier ?? null),
    labelsOn: (kind: 'device' | 'cable-end', id: string, end?: 'a' | 'b') =>
      clone(
        gameStore
          .getState()
          .session?.engine.labelsOn(
            kind === 'device' ? { kind, device: id } : { kind, cable: id, end: end ?? 'a' },
          ) ?? [],
      ),
    cableAt: (ref: string) => gameStore.getState().session?.engine.port(ref)?.plug?.cable ?? null,
    progress: () => clone(gameStore.getState().progress),
    commands: () =>
      gameStore
        .getState()
        .session?.evidence.filter((e) => e.kind === 'command')
        .map((e) => e.what) ?? [],
    tests: () =>
      clone(
        gameStore.getState().session?.engine.state.tests.map((t) => ({
          kind: t.kind,
          pass: t.pass,
          reason: t.reason,
        })) ?? [],
      ),
  });
  Object.defineProperty(window, '__coldAisle', {
    value: hook,
    writable: false,
    configurable: false,
  });
}
