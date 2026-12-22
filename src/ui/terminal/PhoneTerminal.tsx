/**
 * The phone terminal: output pane, command bar, completion chips, history and quick commands.
 * A whole command can be built from chips without opening the on-screen keyboard.
 */
import { useEffect, useRef, useState } from 'react';
import { useT } from '../../i18n';
import { gameStore, useDeviceEnv, useGame } from '../hooks';
import { complete, pickWord } from './line-editor';
import { connect, submit, useTerm, type TermLine } from './term-store';

const QUICK: Record<'switch' | 'linux', string[]> = {
  switch: ['enable', 'show interfaces status', 'show mac address-table', 'show interfaces '],
  linux: ['ip address', 'ip neighbour', 'ethtool -S eth0', 'ping -c 4 '],
};

const TONE: Record<TermLine['kind'], string> = {
  in: 'text-white',
  out: 'text-slate-200',
  err: 'text-rose-300',
  help: 'text-sky-200',
  note: 'text-slate-400 italic',
};

export function TermOutput({ device, className = '' }: { device: string; className?: string }) {
  const lines = useTerm((s) => s.logs[device] ?? []);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
  }, [lines.length]);
  return (
    <div
      className={`min-h-0 flex-1 overflow-auto rounded-lg bg-black/80 p-2 font-mono text-[12px] leading-snug ${className}`}
      data-testid="term-output"
      role="log"
      aria-live="polite"
    >
      {lines.map((l, i) => (
        <pre key={i} className={`whitespace-pre-wrap break-words ${TONE[l.kind]}`}>
          {l.text || ' '}
        </pre>
      ))}
      <div ref={end} />
    </div>
  );
}

export function PhoneTerminal({ device }: { device: string }) {
  const t = useT();
  const session = useGame((s) => s.session);
  useGame((s) => s.rev);
  const [line, setLine] = useState('');
  const [showHistory, setShowHistory] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const env = useDeviceEnv();
  if (!session) return null;
  // Held sideways a phone has room for a few lines only: put the output beside the controls.
  const side = env.width > env.height && env.height < 560;
  const prompt = session.terminalPrompt(device);
  const kind = session.state.terminals[device]?.kind ?? 'linux';
  const chips = prompt ? session.completeCommand(device, line).options.slice(0, 16) : [];
  const secret = session.terminalAsksSecret(device);
  const history = [...session.state.history].reverse();

  const run = () => {
    submit(device, line, t);
    setLine('');
    setShowHistory(false);
  };

  if (!prompt) {
    return (
      <div className="flex min-h-0 flex-1 flex-col gap-2">
        <TermOutput device={device} />
        <button
          type="button"
          className="btn btn-primary"
          data-testid="term-reconnect"
          onClick={() => connect(device, t)}
        >
          {t('terminal.connect')}
        </button>
      </div>
    );
  }

  const controls = (
    <>
      <form
        className="flex items-center gap-1"
        onSubmit={(e) => {
          e.preventDefault();
          run();
        }}
      >
        <span className="max-w-[50%] shrink-0 truncate font-mono text-xs text-emerald-300">
          {prompt}
        </span>
        <input
          ref={input}
          type={secret ? 'password' : 'text'}
          className="field min-w-0 flex-1 font-mono text-sm"
          value={line}
          data-testid="term-input"
          aria-label={t('terminal.command')}
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="send"
          onChange={(e) => {
            setLine(e.target.value);
          }}
        />
        <button type="submit" className="btn btn-primary px-3" data-testid="term-run">
          {t('terminal.run')}
        </button>
      </form>
      <div
        className="flex flex-wrap gap-1"
        aria-label={t('terminal.complete')}
        data-testid="term-chips"
      >
        {chips.map((c) => (
          <button
            key={c}
            type="button"
            className="btn min-h-9 px-2 font-mono text-xs"
            data-testid={`chip-${c}`}
            onClick={() => {
              setLine((l) => pickWord(l, c));
            }}
          >
            {c}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-1">
        <button
          type="button"
          className="btn px-2 text-xs"
          data-testid="term-tab"
          onClick={() => {
            const r = complete(line, session.completeCommand(device, line).options);
            setLine(r.buffer);
          }}
        >
          {t('terminal.complete')}
        </button>
        {kind === 'switch' && (
          <button
            type="button"
            className="btn px-2 text-xs"
            data-testid="term-help"
            onClick={() => {
              submit(device, `${line}?`, t);
            }}
          >
            {t('terminal.help')}
          </button>
        )}
        <button
          type="button"
          className="btn px-2 text-xs"
          data-testid="term-history"
          aria-expanded={showHistory}
          onClick={() => {
            setShowHistory((v) => !v);
          }}
        >
          {t('terminal.history')}
        </button>
        <button
          type="button"
          className="btn px-2 text-xs"
          onClick={() => {
            setLine('');
          }}
        >
          {t('terminal.clearInput')}
        </button>
      </div>
      {showHistory && (
        <ul
          className="max-h-32 overflow-y-auto rounded-lg bg-slate-800 p-1"
          data-testid="term-history-list"
        >
          {history.length === 0 && (
            <li className="p-1 text-xs text-slate-400">{t('terminal.noHistory')}</li>
          )}
          {history.map((h) => (
            <li key={h}>
              <button
                type="button"
                className="w-full rounded px-2 py-2 text-left font-mono text-xs hover:bg-slate-700"
                onClick={() => {
                  setLine(h);
                  setShowHistory(false);
                }}
              >
                {h}
              </button>
            </li>
          ))}
        </ul>
      )}
      <div>
        <p className="mb-1 text-xs uppercase tracking-wide text-slate-400">{t('terminal.quick')}</p>
        <div className="flex flex-wrap gap-1">
          {QUICK[kind].map((q) => (
            <button
              key={q}
              type="button"
              className="btn min-h-9 px-2 font-mono text-xs"
              data-testid={`quick-${q.trim().replace(/\s+/g, '-')}`}
              onClick={() => {
                setLine(q);
                if (gameStore.getState().settings.mode === 'computer') input.current?.focus();
              }}
            >
              {q.trim()}
            </button>
          ))}
        </div>
      </div>
    </>
  );
  const controlsBelow = (
    <>
      <div
        className="flex flex-wrap gap-1"
        aria-label={t('terminal.complete')}
        data-testid="term-chips"
      >
        {chips.map((c) => (
          <button
            key={c}
            type="button"
            className="btn min-h-9 px-2 font-mono text-xs"
            data-testid={`chip-${c}`}
            onClick={() => {
              setLine((l) => pickWord(l, c));
            }}
          >
            {c}
          </button>
        ))}
      </div>
      <form
        className="flex items-center gap-1"
        onSubmit={(e) => {
          e.preventDefault();
          run();
        }}
      >
        <span className="max-w-[50%] shrink-0 truncate font-mono text-xs text-emerald-300">
          {prompt}
        </span>
        <input
          ref={input}
          type={secret ? 'password' : 'text'}
          className="field min-w-0 flex-1 font-mono text-sm"
          value={line}
          data-testid="term-input"
          aria-label={t('terminal.command')}
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="send"
          onChange={(e) => {
            setLine(e.target.value);
          }}
        />
        <button type="submit" className="btn btn-primary px-3" data-testid="term-run">
          {t('terminal.run')}
        </button>
      </form>
      <div className="flex flex-wrap gap-1">
        <button
          type="button"
          className="btn px-2 text-xs"
          data-testid="term-tab"
          onClick={() => {
            const r = complete(line, session.completeCommand(device, line).options);
            setLine(r.buffer);
          }}
        >
          {t('terminal.complete')}
        </button>
        {kind === 'switch' && (
          <button
            type="button"
            className="btn px-2 text-xs"
            data-testid="term-help"
            onClick={() => {
              submit(device, `${line}?`, t);
            }}
          >
            {t('terminal.help')}
          </button>
        )}
        <button
          type="button"
          className="btn px-2 text-xs"
          data-testid="term-history"
          aria-expanded={showHistory}
          onClick={() => {
            setShowHistory((v) => !v);
          }}
        >
          {t('terminal.history')}
        </button>
        <button
          type="button"
          className="btn px-2 text-xs"
          onClick={() => {
            setLine('');
          }}
        >
          {t('terminal.clearInput')}
        </button>
      </div>
      {showHistory && (
        <ul
          className="max-h-32 overflow-y-auto rounded-lg bg-slate-800 p-1"
          data-testid="term-history-list"
        >
          {history.length === 0 && (
            <li className="p-1 text-xs text-slate-400">{t('terminal.noHistory')}</li>
          )}
          {history.map((h) => (
            <li key={h}>
              <button
                type="button"
                className="w-full rounded px-2 py-2 text-left font-mono text-xs hover:bg-slate-700"
                onClick={() => {
                  setLine(h);
                  setShowHistory(false);
                }}
              >
                {h}
              </button>
            </li>
          ))}
        </ul>
      )}
      <div>
        <p className="mb-1 text-xs uppercase tracking-wide text-slate-400">{t('terminal.quick')}</p>
        <div className="flex flex-wrap gap-1">
          {QUICK[kind].map((q) => (
            <button
              key={q}
              type="button"
              className="btn min-h-9 px-2 font-mono text-xs"
              data-testid={`quick-${q.trim().replace(/\s+/g, '-')}`}
              onClick={() => {
                setLine(q);
                if (gameStore.getState().settings.mode === 'computer') input.current?.focus();
              }}
            >
              {q.trim()}
            </button>
          ))}
        </div>
      </div>
    </>
  );

  return side ? (
    <div className="flex min-h-0 flex-1 gap-2">
      <TermOutput device={device} className="basis-1/2" />
      <div className="flex min-h-0 basis-1/2 flex-col gap-2 overflow-y-auto">{controls}</div>
    </div>
  ) : (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <TermOutput device={device} className="min-h-[9rem]" />
      {controlsBelow}
    </div>
  );
}
