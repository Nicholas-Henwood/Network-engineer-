/**
 * CLI types. Sessions are plain data so the terminal can be saved and restored.
 * Device output is English, as on real equipment; help descriptions are i18n keys that the
 * UI translates (`cli.help.*`).
 */
import type { Engine } from '../engine';

export type CliKind = 'switch' | 'linux';
export type SwitchMode = 'user' | 'exec' | 'config' | 'config-if';

export interface CliSession {
  device: string;
  kind: CliKind;
  mode: SwitchMode;
  /** Interface being configured in config-if mode. */
  iface: string | null;
  /** True once `exit` has closed the session. */
  closed: boolean;
}

export type CliLine =
  | { kind: 'out'; text: string }
  | { kind: 'err'; text: string }
  /** One entry of `?` help: the word and the i18n key of its description. */
  | { kind: 'help'; word: string; key: string };

export interface CliResult {
  lines: CliLine[];
  /** The UI should clear the screen (Linux `clear`). */
  clear?: boolean;
}

export interface Completion {
  /** The partial word being completed (empty after a space). */
  partial: string;
  /** Words that can come next, best first. */
  options: string[];
}

export interface CliContext {
  engine: Engine;
  session: CliSession;
}

export const out = (text: string): CliLine => ({ kind: 'out', text });
export const fail = (text: string): CliLine => ({ kind: 'err', text });

/** What running one line produced. */
export interface RunOutcome extends CliResult {
  /** The session after the line ran (mode changes, closed). */
  session: CliSession;
  /**
   * The command that ran, spelled out in full with canonical arguments (`sh int e1/1` gives
   * `show interfaces Ethernet1/1`), for the evidence log and mission checks. Null when nothing ran.
   */
  command: string | null;
}
