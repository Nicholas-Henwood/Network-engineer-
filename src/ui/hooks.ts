/**
 * React bindings for the game store, plus the app-wide store instance.
 */
import { useStore } from 'zustand';
import { useEffect, useState } from 'react';
import { createGameStore, type GameStore } from '../game/store';
import { effectiveMode, minTargetPx, uiScaleFactor, type DeviceEnv, type Mode } from '../game/mode';
import { idbStorage } from '../save/storage';
import { requestPersistentStorage } from '../save/persistence';

export const gameStore = createGameStore({
  storage: idbStorage(),
  win: typeof window !== 'undefined' ? window : undefined,
  doc: typeof document !== 'undefined' ? document : undefined,
  // After the first finished mission, ask the browser not to clear our storage.
  requestPersist: () =>
    requestPersistentStorage(typeof navigator !== 'undefined' ? navigator.storage : undefined),
});

export function useGame<T>(selector: (s: GameStore) => T): T {
  return useStore(gameStore, selector);
}

function readEnv(): DeviceEnv {
  return {
    coarse: window.matchMedia('(pointer: coarse)').matches,
    width: window.innerWidth,
    height: window.innerHeight,
  };
}

export function useDeviceEnv(): DeviceEnv {
  const [env, setEnv] = useState(readEnv);
  useEffect(() => {
    const update = () => {
      setEnv(readEnv());
    };
    window.addEventListener('resize', update);
    const mq = window.matchMedia('(pointer: coarse)');
    mq.addEventListener('change', update);
    return () => {
      window.removeEventListener('resize', update);
      mq.removeEventListener('change', update);
    };
  }, []);
  return env;
}

export function useMode(): Mode {
  const settings = useGame((s) => s.settings);
  return effectiveMode(settings, useDeviceEnv());
}

/** Interface scale: the size setting, boosted on phones. */
export function useUiScale(): number {
  const uiScale = useGame((s) => s.settings.uiScale);
  return uiScaleFactor(uiScale, useMode());
}

export function useMinTarget(): number {
  return minTargetPx(useMode(), useUiScale());
}

export function useSystemReducedMotion(): boolean {
  const [v, setV] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const on = () => {
      setV(mq.matches);
    };
    mq.addEventListener('change', on);
    return () => {
      mq.removeEventListener('change', on);
    };
  }, []);
  return v;
}
