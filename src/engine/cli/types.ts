/**
 * CLI types. Sessions are plain data so the terminal can be saved and restored.
 * Device output is English, as on real equipment; help descriptions are i18n keys that the
 * UI translates (`cli.help.*`).
 */
import type { Engine } from '../engine';

export type CliKind = 'switch' | 'linux';
export type SwitchMode = 'user' | 'exec' | 'config' | 'config-if' | 'config-vlan' | 'config-line';

/** A question the shell is waiting on; the next line is the answer, not a command. */
export type CliAsk =
  /** Password for `ssh user@address`. */
  | { kind: 'ssh'; device: string; user: string; ip: string; tries: number }
  /** User name, then password, at a switch's console. */
  | { kind: 'login'; user: string | null; tries: number }
  /** Restart, and lose what isn't saved? */
  | { kind: 'reload' };

export interface CliSession {
  device: string;
  kind: CliKind;
  mode: SwitchMode;
  /** Interface being configured in config-if mode. */
  iface: string | null;
  /** VLAN being configured in config-vlan mode. */
  vlan?: number;
  ask?: CliAsk;
  /** The address this session reached its device on, when it was opened with `ssh`. */
  ssh?: string;
  /** The session `ssh` was typed in, to go back to. */
  parent?: CliSession;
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
  /** The device the line ran on: not the terminal's own device inside `ssh`. */
  device: string;
  /** The line as it may be shown and stored: passwords are masked. */
  shown: string;
}
