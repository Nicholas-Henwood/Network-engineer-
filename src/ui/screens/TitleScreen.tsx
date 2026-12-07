import { useEffect, useRef, useState } from 'react';
import { useT } from '../../i18n';
import { looksLikePrivateWindow } from '../../save/persistence';
import { gameStore, useGame } from '../hooks';
import { useInstallPrompt } from '../../pwa/install';

function isIos(): boolean {
  return (
    /iPhone|iPad|iPod/.test(navigator.userAgent) &&
    !(navigator as Navigator & { standalone?: boolean }).standalone
  );
}

export function TitleScreen() {
  const t = useT();
  const saved = useGame((s) => s.saved);
  const bootError = useGame((s) => s.bootError);
  const [privateWin, setPrivateWin] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const install = useInstallPrompt();

  useEffect(() => {
    void looksLikePrivateWindow(navigator.storage).then(setPrivateWin);
  }, []);

  const onImport = async (f: File | undefined) => {
    if (!f) return;
    try {
      await gameStore.getState().importFile(await f.text());
      setMessage(t('settings.imported'));
    } catch {
      setMessage(t('settings.importBad'));
    }
  };

  return (
    <main
      className="screen flex min-h-full items-center justify-center p-4"
      data-testid="title-screen"
    >
      <div className="w-full max-w-md space-y-5">
        <header className="space-y-2 text-center">
          <h1 className="text-4xl font-bold tracking-tight text-white">{t('app.name')}</h1>
          <p className="text-slate-300">{t('app.tagline')}</p>
        </header>
        <div className="flex flex-col gap-2">
          {saved && (
            <button
              type="button"
              className="btn btn-primary btn-lg"
              data-testid="continue"
              onClick={() => {
                void gameStore.getState().continueGame();
              }}
            >
              {t('title.continueWhat', {
                what: t(`title.missionName.${saved.missionId}`, { defaultValue: saved.missionId }),
              })}
            </button>
          )}
          <button
            type="button"
            className={`btn btn-lg ${saved ? '' : 'btn-primary'}`}
            data-testid="free-play"
            onClick={() => {
              gameStore.getState().startFreePlay();
            }}
          >
            {t('title.freePlay')}
          </button>
          <button
            type="button"
            className="btn btn-lg"
            onClick={() => {
              file.current?.click();
            }}
          >
            {t('title.import')}
          </button>
          <input
            ref={file}
            type="file"
            accept=".json,application/json"
            className="hidden"
            data-testid="import-file"
            onChange={(e) => {
              void onImport(e.target.files?.[0]);
            }}
          />
          <button
            type="button"
            className="btn btn-lg"
            data-testid="open-settings"
            onClick={() => {
              gameStore.getState().openSettings();
            }}
          >
            {t('title.settings')}
          </button>
          {install && (
            <button type="button" className="btn btn-lg" onClick={install}>
              {t('title.install')}
            </button>
          )}
        </div>
        <p className="text-center text-sm text-slate-400">{t('title.phaseNote')}</p>
        {message && <p className="rounded-lg bg-slate-800 p-3 text-sm text-slate-100">{message}</p>}
        {bootError && (
          <p className="rounded-lg bg-rose-900/60 p-3 text-sm text-rose-100">
            {t('title.saveError', { error: bootError })}
          </p>
        )}
        {privateWin && (
          <p
            className="rounded-lg bg-amber-900/50 p-3 text-sm text-amber-100"
            data-testid="private-warning"
          >
            {t('title.privateWindow')}
          </p>
        )}
        {isIos() && <p className="text-center text-xs text-slate-400">{t('title.installIos')}</p>}
      </div>
    </main>
  );
}
