import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './i18n';
import './index.css';
import { App } from './ui/App';
import { gameStore } from './ui/hooks';
import { registerServiceWorker } from './pwa/register';
import { requestPersistentStorage } from './save/persistence';

if (__E2E__) {
  void import('./ui/test-hook').then((m) => {
    m.installTestHook();
  });
}

void gameStore.getState().boot();
registerServiceWorker();

// Ask the browser to keep saves once the player has finished a mission.
gameStore.subscribe((s, prev) => {
  const done = Object.values(s.progress.missions).some((m) => m.completed);
  const before = Object.values(prev.progress.missions).some((m) => m.completed);
  if (done && !before && !s.progress.persistRequested) {
    void requestPersistentStorage(navigator.storage).then(() => {
      gameStore.setState((st) => ({ progress: { ...st.progress, persistRequested: true } }));
    });
  }
});

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
