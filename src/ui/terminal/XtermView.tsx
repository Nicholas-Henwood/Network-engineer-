/**
 * The desktop terminal: xterm with our own line editor (history, Tab completion, and `?` help
 * as soon as it is typed on the switch, as IOS-style shells do). Loaded only when first opened.
 */
import { useEffect, useRef } from 'react';
import { Terminal as XTerm } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';
import { useT } from '../../i18n';
import { gameStore } from '../hooks';
import { complete, edit, EMPTY_LINE, type EditorKey, type LineState } from './line-editor';
import { connect, submit, termUi, type TermLine } from './term-store';

const COLOUR: Record<TermLine['kind'], string> = {
  in: '\x1b[97m',
  out: '\x1b[0m',
  err: '\x1b[91m',
  help: '\x1b[96m',
  note: '\x1b[90m',
};

const KEYS: Record<string, EditorKey> = {
  '\x7f': { kind: 'backspace' },
  '\b': { kind: 'backspace' },
  '\x1b[3~': { kind: 'delete' },
  '\x1b[D': { kind: 'left' },
  '\x1b[C': { kind: 'right' },
  '\x1b[A': { kind: 'up' },
  '\x1b[B': { kind: 'down' },
  '\x1b[H': { kind: 'home' },
  '\x1bOH': { kind: 'home' },
  '\x01': { kind: 'home' },
  '\x1b[F': { kind: 'end' },
  '\x1bOF': { kind: 'end' },
  '\x05': { kind: 'end' },
  '\x15': { kind: 'kill' },
  '\x03': { kind: 'kill' },
};

export default function XtermView({ device }: { device: string }) {
  const t = useT();
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const term = new XTerm({
      fontFamily: 'ui-monospace, "Cascadia Mono", "SF Mono", Menlo, Consolas, monospace',
      fontSize: 13,
      cursorBlink: true,
      convertEol: true,
      scrollback: 2000,
      theme: { background: '#05080f' },
    });
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(el);
    fit.fit();
    // Tab completes commands here, so Escape is the way out for keyboard players: it moves focus
    // to this device's tab above the terminal, where Tab works again and a second Escape closes
    // the laptop.
    term.attachCustomKeyEventHandler((e) => {
      if (e.key !== 'Escape') return true;
      if (e.type === 'keydown') {
        e.preventDefault();
        const tab = el
          .closest('[data-testid="terminal-panel"]')
          ?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
        (tab ?? el).focus();
      }
      return false;
    });
    let line: LineState = EMPTY_LINE;

    const prompt = () => gameStore.getState().session?.terminalPrompt(device) ?? null;
    const history = () => gameStore.getState().session?.state.history ?? [];
    const write = (lines: readonly TermLine[]) => {
      for (const l of lines) term.writeln(`${COLOUR[l.kind]}${l.text}\x1b[0m`);
    };
    const redraw = () => {
      const p = prompt();
      if (p === null) return;
      const secret = gameStore.getState().session?.terminalAsksSecret(device) === true;
      // As on real equipment, a password shows nothing at all while it is typed.
      if (secret) {
        term.write(`\r\x1b[K${p}`);
        return;
      }
      term.write(`\r\x1b[K${p}${line.buffer}`);
      const back = line.buffer.length - line.cursor;
      if (back > 0) term.write(`\x1b[${back}D`);
    };
    /** Show what a submit added to the log, then a fresh prompt. */
    const runAndShow = (text: string) => {
      const before = termUi.getState().logs[device]?.length ?? 0;
      const o = submit(device, text, t);
      const after = termUi.getState().logs[device] ?? [];
      term.write('\r\n');
      if (o?.clear) term.clear();
      // The echo of the typed line is already on screen.
      write(after.slice(o?.clear ? 0 : before + 1));
    };

    write(termUi.getState().logs[device] ?? []);
    redraw();

    const sub = term.onData((data) => {
      const p = prompt();
      if (p === null) {
        if (data === '\r') {
          connect(device, t);
          term.write('\r\n');
          redraw();
        }
        return;
      }
      const kind = gameStore.getState().session?.state.terminals[device]?.kind;
      if (data === '\r') {
        const text = line.buffer;
        line = EMPTY_LINE;
        runAndShow(text);
        if (prompt() === null) term.writeln('\x1b[90m(Enter to reconnect)\x1b[0m');
        else redraw();
        return;
      }
      if (data === '\t') {
        const options =
          gameStore.getState().session?.completeCommand(device, line.buffer).options ?? [];
        const r = complete(line.buffer, options);
        line = { ...EMPTY_LINE, buffer: r.buffer, cursor: r.buffer.length };
        if (r.list) {
          term.write('\r\n');
          term.writeln(r.list.join('  '));
        }
        redraw();
        return;
      }
      const asking = gameStore.getState().session?.terminalAsksSecret(device) === true;
      if (data === '?' && kind === 'switch' && !asking) {
        const text = line.buffer;
        runAndShow(`${text}?`);
        line = { ...EMPTY_LINE, buffer: text, cursor: text.length };
        redraw();
        return;
      }
      const key = KEYS[data];
      if (key) line = edit(line, key, history());
      else if (!data.startsWith('\x1b')) line = edit(line, { kind: 'char', text: data }, history());
      redraw();
    });

    const ro = new ResizeObserver(() => {
      fit.fit();
    });
    ro.observe(el);
    term.focus();
    return () => {
      ro.disconnect();
      sub.dispose();
      term.dispose();
    };
  }, [device, t]);

  return (
    <>
      <div
        ref={host}
        tabIndex={-1}
        className="min-h-0 flex-1 overflow-hidden rounded-lg bg-[#05080f] p-1 outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
        data-testid="xterm"
      />
      <p className="text-xs text-slate-400">{t('terminal.escape')}</p>
    </>
  );
}
