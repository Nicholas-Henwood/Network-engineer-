/**
 * Browser history follows the navigation stack, so the back button, Esc and the Android back
 * gesture all go up one level. At the site map, back returns to the title screen.
 */
import { useEffect } from 'react';
import { gameStore } from './hooks';

interface HistState {
  ca: 'title' | 'game';
  depth?: number;
}

function state(): HistState | null {
  const s = window.history.state as unknown;
  return s && typeof s === 'object' && 'ca' in s ? (s as HistState) : null;
}

/** Go up one level (or to the title from the site map). */
export function goBack(): void {
  const s = state();
  if (s?.ca === 'game') window.history.back();
  else gameStore.getState().back();
}

/** Jump up to a depth (breadcrumbs). */
export function goBackTo(depth: number): void {
  const len = gameStore.getState().nav.length;
  if (depth >= len) return;
  if (state()?.ca === 'game') window.history.go(depth - len);
  else gameStore.getState().backTo(depth);
}

/** Leave the game for the title screen (progress is already saved). */
export function exitGame(): void {
  const s = state();
  if (s?.ca === 'game') window.history.go(-(s.depth ?? 1));
  else gameStore.getState().exitToTitle();
}

export function useHistorySync(): void {
  useEffect(() => {
    if (!state()) window.history.replaceState({ ca: 'title' } satisfies HistState, '');

    // `known` is the depth that browser history holds. While a popstate is handled, the store
    // changes in several steps (the session moves, then the stack shrinks); `popping` stops those
    // intermediate states from pushing entries back. `skipTo` marks a history move the game made
    // itself, whose popstate needs no further work.
    let known = 0;
    let popping = false;
    let skipTo: number | null = null;
    const push = (d: number) => {
      window.history.pushState({ ca: 'game', depth: d } satisfies HistState, '');
    };
    const sync = () => {
      if (popping) return;
      const s = gameStore.getState();
      if (s.screen !== 'game') {
        known = 0;
        return;
      }
      const depth = s.nav.length;
      if (known === 0) {
        // Entered the game: one history entry per level.
        if (state()?.ca === 'game') {
          // A stale game entry (e.g. after leaving through the menu): reuse it as depth 1.
          window.history.replaceState({ ca: 'game', depth: 1 } satisfies HistState, '');
          for (let d = 2; d <= depth; d++) push(d);
        } else {
          for (let d = 1; d <= depth; d++) push(d);
        }
        known = depth;
        return;
      }
      if (depth > known) {
        for (let d = known + 1; d <= depth; d++) push(d);
      } else if (depth < known && skipTo === null) {
        // The stack shrank without the browser (a mission reset, for example): drop the extra
        // entries so the back button stays in step.
        skipTo = depth;
        window.history.go(depth - known);
      }
      known = depth;
    };
    const unsub = gameStore.subscribe(sync);
    sync();

    const onPop = () => {
      const s = state();
      const g = gameStore.getState();
      if (skipTo !== null && s?.ca === 'game' && s.depth === skipTo) {
        skipTo = null;
        return;
      }
      skipTo = null;
      if (!s || s.ca === 'title') {
        popping = true;
        if (g.screen === 'game') g.exitToTitle();
        popping = false;
        known = 0;
        return;
      }
      if (g.screen !== 'game') {
        // Forward into an old game entry from the title: stay on the title.
        window.history.replaceState({ ca: 'title' } satisfies HistState, '');
        return;
      }
      const depth = s.depth ?? 1;
      const len = g.nav.length;
      if (depth < len) {
        popping = true;
        try {
          g.backTo(depth);
        } finally {
          popping = false;
        }
        known = gameStore.getState().nav.length;
      } else if (depth > len) {
        // Browser forward: the levels above are gone. Step history back to where the game is.
        skipTo = len;
        known = len;
        window.history.go(len - depth);
      }
    };
    window.addEventListener('popstate', onPop);
    return () => {
      unsub();
      window.removeEventListener('popstate', onPop);
    };
  }, []);
}
