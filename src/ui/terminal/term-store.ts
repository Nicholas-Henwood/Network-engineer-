/**
 * What each terminal has shown this visit (the scrollback), and which one is in front. View
 * state only: the sessions themselves are saved with the game, and the evidence log keeps
 * every command and its output.
 */
import { createStore } from 'zustand/vanilla';
import { useStore } from 'zustand';
import type { CliLine, RunOutcome } from '../../engine';
import type { Translate } from '../../i18n';
import { gameStore } from '../hooks';

export interface TermLine {
  kind: 'in' | 'out' | 'err' | 'help' | 'note';
  text: string;
}

interface TermUi {
  active: string | null;
  logs: Record<string, TermLine[]>;
}

const MAX_LINES = 400;

export const termUi = createStore<TermUi>()(() => ({ active: null, logs: {} }));

export function useTerm<T>(sel: (s: TermUi) => T): T {
  return useStore(termUi, sel);
}

export function append(device: string, lines: TermLine[]): void {
  termUi.setState((s) => ({
    logs: { ...s.logs, [device]: [...(s.logs[device] ?? []), ...lines].slice(-MAX_LINES) },
  }));
}

export function clearLog(device: string): void {
  termUi.setState((s) => ({ logs: { ...s.logs, [device]: [] } }));
}

/** Help lines line up in two columns, IOS style. */
export function formatLines(lines: readonly CliLine[], t: Translate): TermLine[] {
  const helps = lines.filter((l) => l.kind === 'help');
  const w = Math.max(0, ...helps.map((l) => l.word.length));
  return lines.map((l) =>
    l.kind === 'help'
      ? { kind: 'help', text: `  ${l.word.padEnd(w)}  ${t(l.key)}` }
      : { kind: l.kind, text: l.text },
  );
}

/** Open (or bring to the front) a terminal on a device. */
export function connect(device: string, t: Translate): boolean {
  const r = gameStore.getState().run((s) => s.openTerminal(device));
  if (!r.ok) return false;
  const fresh = !termUi.getState().logs[device]?.length;
  termUi.setState({ active: device });
  if (fresh) append(device, [{ kind: 'note', text: t('terminal.connected', { device: r.value }) }]);
  return true;
}

export function disconnect(device: string): void {
  gameStore.getState().run((s) => s.closeTerminal(device));
  termUi.setState((s) => {
    const logs = { ...s.logs };
    delete logs[device];
    return { logs, active: s.active === device ? null : s.active };
  });
}

/**
 * Run a line: echo it after its prompt, run it, show what came back. Returns the outcome, or
 * null if the terminal was closed.
 */
export function submit(device: string, line: string, t: Translate): RunOutcome | null {
  const session = gameStore.getState().session;
  const prompt = session?.terminalPrompt(device);
  if (!session || prompt === null || prompt === undefined) return null;
  const r = gameStore.getState().run((s) => s.runCommand(device, line));
  if (!r.ok) return null;
  if (r.value.clear) clearLog(device);
  else append(device, [{ kind: 'in', text: `${prompt}${r.value.shown}` }]);
  append(device, formatLines(r.value.lines, t));
  if (r.value.session.closed) append(device, [{ kind: 'note', text: t('terminal.closed') }]);
  return r.value;
}
