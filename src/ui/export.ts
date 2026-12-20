/** Download the save file (progress, settings, the attempt in progress and its evidence log). */
import { gameStore } from './hooks';

export async function downloadSaveFile(): Promise<void> {
  const file = await gameStore
    .getState()
    .exportFile(__E2E__ ? `${__APP_VERSION__}-e2e` : __APP_VERSION__);
  const blob = new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `cold-aisle-${new Date().toISOString().slice(0, 10)}.coldaisle.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}
