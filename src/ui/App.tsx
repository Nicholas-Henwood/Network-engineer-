import { lazy, Suspense, useEffect } from 'react';
import { useT } from '../i18n';
import { useStore } from 'zustand';
import { pwaState } from '../pwa/register';
import { useHistorySync } from './history';
import { useGame } from './hooks';
import { useGameKeys } from './keys';
import { SettingsScreen } from './screens/SettingsScreen';
import { TitleScreen } from './screens/TitleScreen';

// The 3D world (three.js) loads only when the game starts, so the title screen is quick.
const GameScreen = lazy(() => import('./screens/GameScreen'));

function Loading() {
  const t = useT();
  return (
    <div className="flex h-full items-center justify-center text-slate-300" data-testid="loading">
      {t('app.loading')}
    </div>
  );
}

function UpdatePrompt() {
  const t = useT();
  const need = useStore(pwaState, (s) => s.needRefresh);
  const update = useStore(pwaState, (s) => s.update);
  if (!need) return null;
  return (
    <div
      className="panel fixed bottom-3 left-1/2 z-[60] flex -translate-x-1/2 items-center gap-3 text-sm"
      role="status"
    >
      <span>{t('pwa.update')}</span>
      <button type="button" className="btn btn-primary" onClick={() => update?.()}>
        {t('pwa.reload')}
      </button>
      <button
        type="button"
        className="btn"
        onClick={() => {
          pwaState.setState({ needRefresh: false });
        }}
      >
        {t('pwa.later')}
      </button>
    </div>
  );
}

export function App() {
  const ready = useGame((s) => s.ready);
  const screen = useGame((s) => s.screen);
  const settingsFrom = useGame((s) => s.settingsFrom);
  const uiScale = useGame((s) => s.settings.uiScale);
  useHistorySync();
  useGameKeys();

  useEffect(() => {
    document.documentElement.style.fontSize = `${16 * uiScale}px`;
  }, [uiScale]);

  if (!ready) return <Loading />;
  const showGame = screen === 'game' || (screen === 'settings' && settingsFrom === 'game');
  return (
    <>
      {showGame && (
        <Suspense fallback={<Loading />}>
          <GameScreen />
        </Suspense>
      )}
      {screen === 'title' && <TitleScreen />}
      {screen === 'settings' && (
        <div className="fixed inset-0 z-[70] overflow-y-auto bg-[#0b1220]">
          <SettingsScreen />
        </div>
      )}
      <UpdatePrompt />
    </>
  );
}
