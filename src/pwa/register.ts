/**
 * Service worker registration with an update prompt. The game never reloads by itself:
 * the player chooses when (so a mission is never interrupted).
 */
import { registerSW } from 'virtual:pwa-register';
import { createStore } from 'zustand/vanilla';

export const pwaState = createStore<{
  needRefresh: boolean;
  offlineReady: boolean;
  update: (() => void) | null;
}>()(() => ({
  needRefresh: false,
  offlineReady: false,
  update: null,
}));

export function registerServiceWorker(): void {
  if (!('serviceWorker' in navigator)) return;
  // In the Android app the files are already on the phone, and updates come with a new APK.
  if (import.meta.env.MODE === 'android') return;
  const updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      pwaState.setState({ needRefresh: true });
    },
    onOfflineReady() {
      pwaState.setState({ offlineReady: true });
    },
  });
  pwaState.setState({
    update: () => {
      void updateSW(true);
    },
  });
}
