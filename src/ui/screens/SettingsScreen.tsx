import { useEffect, useState, type ReactNode } from 'react';
import { useT } from '../../i18n';
import type { Settings } from '../../save/schema';
import { DEFAULT_KEYS, keyFor, type KeyAction } from '../keys';
import { gameStore, useGame } from '../hooks';

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
      <span className="text-sm text-slate-300">{label}</span>
      {children}
    </label>
  );
}

type EnumKey = 'mode' | 'graphics' | 'reducedMotion';

function Select<K extends EnumKey>(props: {
  k: K;
  options: { value: Settings[K]; label: string }[];
  testid: string;
}) {
  const value = useGame((s) => s.settings[props.k]);
  return (
    <select
      className="field"
      data-testid={props.testid}
      value={value}
      onChange={(e) => {
        const opt = props.options.find((o) => o.value === e.target.value);
        if (opt) gameStore.getState().updateSettings({ [props.k]: opt.value });
      }}
    >
      {props.options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

function Toggle({ k, testid }: { k: 'dataSaver' | 'toggleNotHold' | 'sound'; testid: string }) {
  const value = useGame((s) => s.settings[k]);
  return (
    <input
      type="checkbox"
      className="h-6 w-6"
      data-testid={testid}
      checked={value}
      onChange={(e) => {
        gameStore.getState().updateSettings({ [k]: e.target.checked });
      }}
    />
  );
}

function KeyRow({ action }: { action: KeyAction }) {
  const t = useT();
  const keys = useGame((s) => s.settings.keys);
  const [listening, setListening] = useState(false);
  useEffect(() => {
    if (!listening) return;
    const on = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      gameStore
        .getState()
        .updateSettings({ keys: { ...gameStore.getState().settings.keys, [action]: e.key } });
      setListening(false);
    };
    window.addEventListener('keydown', on, { capture: true, once: true });
    return () => {
      window.removeEventListener('keydown', on, { capture: true });
    };
  }, [listening, action]);
  return (
    <Row label={t(`settings.action.${action}`)}>
      <button
        type="button"
        className="btn min-w-24 font-mono"
        onClick={() => {
          setListening(true);
        }}
      >
        {listening ? t('settings.keyPress') : keyFor(action, keys)}
      </button>
    </Row>
  );
}

export function SettingsScreen() {
  const t = useT();
  const uiScale = useGame((s) => s.settings.uiScale);
  const [code, setCode] = useState<string | null>(null);
  const [codeInput, setCodeInput] = useState('');
  const [message, setMessage] = useState<string | null>(null);

  const exportSave = async () => {
    const file = await gameStore
      .getState()
      .exportFile(__E2E__ ? `${__APP_VERSION__}-e2e` : __APP_VERSION__);
    const blob = new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `cold-aisle-${new Date().toISOString().slice(0, 10)}.coldaisle.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <main className="screen min-h-full p-4" data-testid="settings-screen">
      <div className="mx-auto max-w-xl space-y-5">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">{t('settings.title')}</h1>
          <button
            type="button"
            className="btn btn-primary"
            data-testid="settings-done"
            onClick={() => {
              gameStore.getState().closeSettings();
            }}
          >
            {t('settings.done')}
          </button>
        </div>
        <section className="panel space-y-3">
          <Row label={t('settings.mode')}>
            <Select
              k="mode"
              testid="setting-mode"
              options={[
                { value: 'auto', label: t('settings.modeAuto') },
                { value: 'computer', label: t('settings.modeComputer') },
                { value: 'phone', label: t('settings.modePhone') },
              ]}
            />
          </Row>
          <Row label={t('settings.graphics')}>
            <Select
              k="graphics"
              testid="setting-graphics"
              options={[
                { value: 'auto', label: t('settings.graphicsAuto') },
                { value: 'low', label: t('settings.graphicsLow') },
                { value: 'medium', label: t('settings.graphicsMedium') },
                { value: 'high', label: t('settings.graphicsHigh') },
              ]}
            />
          </Row>
          <Row label={t('settings.reducedMotion')}>
            <Select
              k="reducedMotion"
              testid="setting-motion"
              options={[
                { value: 'system', label: t('settings.motionSystem') },
                { value: 'on', label: t('settings.motionOn') },
                { value: 'off', label: t('settings.motionOff') },
              ]}
            />
          </Row>
          <Row label={`${t('settings.uiScale')} (${Math.round(uiScale * 100)}%)`}>
            <input
              type="range"
              min={0.8}
              max={1.6}
              step={0.1}
              value={uiScale}
              data-testid="setting-scale"
              onChange={(e) => {
                gameStore.getState().updateSettings({ uiScale: Number(e.target.value) });
              }}
            />
          </Row>
          <Row label={t('settings.dataSaver')}>
            <Toggle k="dataSaver" testid="setting-datasaver" />
          </Row>
          <Row label={t('settings.toggleNotHold')}>
            <Toggle k="toggleNotHold" testid="setting-toggle" />
          </Row>
          <Row label={t('settings.sound')}>
            <Toggle k="sound" testid="setting-sound" />
          </Row>
        </section>
        <section className="panel space-y-3">
          <h2 className="font-semibold">{t('settings.keys')}</h2>
          {(Object.keys(DEFAULT_KEYS) as KeyAction[]).map((a) => (
            <KeyRow key={a} action={a} />
          ))}
          <button
            type="button"
            className="btn"
            onClick={() => {
              gameStore.getState().updateSettings({ keys: {} });
            }}
          >
            {t('settings.keysReset')}
          </button>
        </section>
        <section className="panel space-y-3">
          <h2 className="font-semibold">{t('settings.save')}</h2>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn" onClick={() => void exportSave()}>
              {t('settings.export')}
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => {
                void gameStore.getState().saveCode().then(setCode);
              }}
            >
              {t('settings.saveCode')}
            </button>
          </div>
          {code && (
            <textarea
              readOnly
              className="field h-24 w-full font-mono text-xs"
              value={code}
              aria-label={t('settings.saveCode')}
            />
          )}
          <div className="flex gap-2">
            <input
              className="field flex-1 font-mono text-xs"
              placeholder="CA1-…"
              value={codeInput}
              aria-label={t('settings.loadCode')}
              onChange={(e) => {
                setCodeInput(e.target.value);
              }}
            />
            <button
              type="button"
              className="btn"
              onClick={() => {
                gameStore
                  .getState()
                  .loadSaveCode(codeInput)
                  .then(
                    () => {
                      setMessage(t('settings.codeLoaded'));
                    },
                    () => {
                      setMessage(t('settings.codeBad'));
                    },
                  );
              }}
            >
              {t('settings.loadCode')}
            </button>
          </div>
          <p className="text-xs text-slate-400">{t('settings.codeHint')}</p>
          {message && <p className="text-sm">{message}</p>}
        </section>
      </div>
    </main>
  );
}
