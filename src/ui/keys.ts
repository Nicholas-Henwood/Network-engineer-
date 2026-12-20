/**
 * Keyboard shortcuts in the game. Remappable in settings (stored as action → key).
 */
import { useEffect } from 'react';
import { rig, worldUi } from '../world/ui-store';
import { goBack } from './history';
import { gameStore } from './hooks';

export type KeyAction = 'back' | 'flip' | 'zoomIn' | 'zoomOut' | 'drop';

export const DEFAULT_KEYS: Record<KeyAction, string> = {
  back: 'Escape',
  flip: 'f',
  zoomIn: '=',
  zoomOut: '-',
  drop: 'q',
};

export function keyFor(action: KeyAction, custom: Readonly<Record<string, string>>): string {
  return custom[action] ?? DEFAULT_KEYS[action];
}

function matches(e: KeyboardEvent, key: string): boolean {
  return e.key.toLowerCase() === key.toLowerCase() || (key === '=' && e.key === '+');
}

export function useGameKeys(): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = gameStore.getState();
      if (s.screen !== 'game' || e.ctrlKey || e.metaKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable))
        return;
      const keys = s.settings.keys;
      if (
        matches(e, keyFor('back', keys)) ||
        (e.key === 'Backspace' && keyFor('back', keys) === 'Escape')
      ) {
        e.preventDefault();
        if (s.mountPrompt) s.setMountPrompt(null);
        else if (worldUi.getState().info) worldUi.setState({ info: null });
        else if (worldUi.getState().tool) worldUi.setState({ tool: null });
        else goBack();
      } else if (matches(e, keyFor('flip', keys))) {
        s.flip();
      } else if (matches(e, keyFor('zoomIn', keys))) {
        rig.zoomBy(1.5);
      } else if (matches(e, keyFor('zoomOut', keys))) {
        rig.zoomBy(1 / 1.5);
      } else if (matches(e, keyFor('drop', keys))) {
        s.run((g) => g.drop(), 'ok.putDown');
      } else if (e.key === '0') {
        rig.reset();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, []);
}
