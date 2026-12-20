/**
 * The world clock: game time moves on one second per second while the game screen is showing
 * and the page is visible. Traffic, counters and table ageing all run on it.
 */
import { useEffect } from 'react';
import { gameStore } from './hooks';

export const TICK_MS = 1000;

export function useGameClock(): void {
  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') gameStore.getState().tick(TICK_MS);
    }, TICK_MS);
    return () => {
      window.clearInterval(id);
    };
  }, []);
}
