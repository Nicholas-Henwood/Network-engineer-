import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './i18n';
import './index.css';
import { App } from './ui/App';
import { gameStore } from './ui/hooks';
import { registerServiceWorker } from './pwa/register';

if (__E2E__) {
  void import('./ui/test-hook').then((m) => {
    m.installTestHook();
  });
}

void gameStore.getState().boot();
registerServiceWorker();

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
