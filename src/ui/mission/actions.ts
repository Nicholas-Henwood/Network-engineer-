/** Mission steps the tablet and the results screen share. */
import { createStore } from 'zustand/vanilla';
import { worldUi } from '../../world/ui-store';
import { gameStore } from '../hooks';

export const missionUi = createStore<{ waitedMs: number }>()(() => ({ waitedMs: 0 }));

/** Run every check ("check my work"). Game time may pass while counters are watched. */
export function verifyWork(): void {
  const r = gameStore.getState().run((s) => s.verify());
  if (r.ok) {
    missionUi.setState({ waitedMs: r.value.waitedMs });
    worldUi.setState({ tool: null, info: null });
  }
}
