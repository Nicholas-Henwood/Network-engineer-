/**
 * The CLI emulator: sessions on switches and Linux hosts. Everything here is plain data in and
 * out, so the desktop terminal and the phone command bar share it, and tests drive it directly.
 *
 * The UI echoes each line as the prompt followed straight away by the input (a space after a
 * Linux prompt); the `^` marker under invalid switch input is lined up on that basis.
 */
import type { Engine } from '../engine';
import { err, ok, type Result } from '../core/result';
import { LINUX_TREE, linuxPrompt, linuxProblem, linuxSupport } from './linux';
import { SWITCH_TREES, switchPrompt, switchSupport } from './switch';
import { completeTree, parse, type ArgSupport, type CommandNode } from './tree';
import type { CliSession, Completion, RunOutcome } from './types';
import { fail } from './types';

export function openSession(engine: Engine, deviceId: string): Result<CliSession> {
  const d = engine.device(deviceId);
  if (!d) return err('unknown-device');
  const kind = engine.model(deviceId)?.kind;
  if (kind !== 'switch' && kind !== 'server') return err('not-a-host');
  if (!d.powered) return err('device-not-powered');
  return ok({
    device: deviceId,
    kind: kind === 'switch' ? 'switch' : 'linux',
    mode: 'user',
    iface: null,
    closed: false,
  });
}

export function prompt(engine: Engine, session: CliSession): string {
  const host = engine.device(session.device)?.hostname ?? session.device;
  return session.kind === 'switch' ? switchPrompt(host, session.mode) : linuxPrompt(host);
}

function treeFor(session: CliSession): CommandNode[] {
  return session.kind === 'switch' ? SWITCH_TREES[session.mode] : LINUX_TREE;
}

function supportFor(engine: Engine, session: CliSession): ArgSupport {
  return session.kind === 'switch'
    ? switchSupport(engine, session.device)
    : linuxSupport(engine, session.device);
}

/** Run one line of input. The session passed in is not changed; the outcome has the new one. */
export function runLine(engine: Engine, session: CliSession, input: string): RunOutcome {
  const s: CliSession = { ...session };
  const done = (o: Omit<RunOutcome, 'session' | 'command'>, command: string | null = null) => ({
    ...o,
    session: s,
    command,
  });
  if (s.closed) return done({ lines: [fail('Session closed.')] });
  const d = engine.device(s.device);
  if (!d?.powered) {
    s.closed = true;
    return done({ lines: [fail(`Connection to ${d?.hostname ?? s.device} lost.`)] });
  }
  const promptText = prompt(engine, s);
  const parsed = parse(treeFor(s), input, supportFor(engine, s));
  switch (parsed.kind) {
    case 'empty':
      return done({ lines: [] });
    case 'help':
      return done({ lines: parsed.lines });
    case 'run': {
      const r = parsed.node.run?.({ engine, session: s }, parsed.args) ?? { lines: [] };
      const words = parsed.path[0] === 'do' ? parsed.path.slice(1) : parsed.path;
      return done(r, words.join(' '));
    }
    default:
      break;
  }
  if (s.kind === 'linux') return done(linuxProblem(input, parsed));
  switch (parsed.kind) {
    case 'ambiguous':
      return done({ lines: [fail(`% Ambiguous command: "${input.trim()}"`)] });
    case 'incomplete':
      return done({ lines: [fail('% Incomplete command.')] });
    case 'invalid':
      return done({
        lines: [
          fail(`${' '.repeat(promptText.length + parsed.col)}^`),
          fail("% Invalid input detected at '^' marker."),
        ],
      });
  }
}

/** Words that could come next, for tab completion and the phone's chips. */
export function complete(engine: Engine, session: CliSession, input: string): Completion {
  if (session.closed) return { partial: '', options: [] };
  return completeTree(treeFor(session), input, supportFor(engine, session));
}

export type {
  CliKind,
  CliLine,
  CliResult,
  CliSession,
  Completion,
  RunOutcome,
  SwitchMode,
} from './types';
export { normaliseSwitchIface, HOSTNAME_RE, DESCRIPTION_MAX } from './switch';
