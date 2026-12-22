/**
 * The CLI emulator: sessions on switches and Linux hosts. Everything here is plain data in and
 * out, so the desktop terminal and the phone command bar share it, and tests drive it directly.
 *
 * The UI echoes each line as the prompt followed straight away by the input (a space after a
 * Linux prompt); the `^` marker under invalid switch input is lined up on that basis.
 *
 * `ssh` opens a session inside a session: the outcome's session is then the inner one, with the
 * outer one kept as its parent. A line can also be the answer to a question (`session.ask`):
 * a password, a user name, or yes/no before a reload.
 */
import type { Engine } from '../engine';
import { err, ok, type Result } from '../core/result';
import { accessOf } from '../l2/apply';
import { LINUX_TREE, linuxPrompt, linuxProblem, linuxSupport } from './linux';
import { switchPrompt, switchSupport, switchTree } from './switch';
import { completeTree, MASK, parse, type ArgSupport, type CommandNode } from './tree';
import type { CliResult, CliSession, Completion, RunOutcome } from './types';
import { fail, out } from './types';

const LOGIN_TRIES = 3;

export interface OpenOptions {
  /** Through the console port: a switch can ask for a login there. */
  console?: boolean;
}

function newSession(engine: Engine, deviceId: string): CliSession {
  return {
    device: deviceId,
    kind: engine.model(deviceId)?.kind === 'switch' ? 'switch' : 'linux',
    mode: 'user',
    iface: null,
    closed: false,
  };
}

export function openSession(
  engine: Engine,
  deviceId: string,
  opts: OpenOptions = {},
): Result<CliSession> {
  const d = engine.device(deviceId);
  if (!d) return err('unknown-device');
  const kind = engine.model(deviceId)?.kind;
  if (kind !== 'switch' && kind !== 'server') return err('not-a-host');
  if (!d.powered) return err('device-not-powered');
  const s = newSession(engine, deviceId);
  if (opts.console && accessOf(d).consoleLogin) s.ask = { kind: 'login', user: null, tries: 0 };
  return ok(s);
}

export function prompt(engine: Engine, session: CliSession): string {
  const { ask } = session;
  if (ask?.kind === 'ssh') return `${ask.user}@${ask.ip}'s password: `;
  if (ask?.kind === 'login') return ask.user === null ? 'Username: ' : 'Password: ';
  if (ask?.kind === 'reload') return 'Reload now? [yes/no]: ';
  const host = engine.device(session.device)?.hostname ?? session.device;
  return session.kind === 'switch' ? switchPrompt(host, session.mode) : linuxPrompt(host);
}

/** Is the next line a password, which must not be shown as it is typed? */
export function asksSecret(session: CliSession): boolean {
  const { ask } = session;
  return ask?.kind === 'ssh' || (ask?.kind === 'login' && ask.user !== null);
}

function treeFor(session: CliSession): CommandNode[] {
  return session.kind === 'switch' ? switchTree(session) : LINUX_TREE;
}

function supportFor(engine: Engine, session: CliSession): ArgSupport {
  return session.kind === 'switch'
    ? switchSupport(engine, session.device)
    : linuxSupport(engine, session.device);
}

/** Answer the question the session is waiting on. Returns the session to carry on with. */
function answer(engine: Engine, s: CliSession, input: string): [CliSession, CliResult, string?] {
  const ask = s.ask;
  const text = input.trim();
  delete s.ask;
  switch (ask?.kind) {
    case 'ssh': {
      if (engine.checkLogin(ask.device, ask.user, text)) {
        const inner: CliSession = { ...newSession(engine, ask.device), ssh: ask.ip, parent: s };
        return [inner, { lines: [out(`Connected to ${ask.ip}.`)] }, `ssh ${ask.user}@${ask.ip}`];
      }
      if (ask.tries + 1 >= LOGIN_TRIES)
        return [s, { lines: [fail(`${ask.user}@${ask.ip}: Permission denied.`)] }];
      s.ask = { ...ask, tries: ask.tries + 1 };
      return [s, { lines: [fail('Permission denied, please try again.')] }];
    }
    case 'login': {
      if (ask.user === null) {
        s.ask = text ? { ...ask, user: text } : ask;
        return [s, { lines: [] }];
      }
      if (engine.checkLogin(s.device, ask.user, text)) return [s, { lines: [] }, 'login'];
      if (ask.tries + 1 >= LOGIN_TRIES) s.closed = true;
      else s.ask = { kind: 'login', user: null, tries: ask.tries + 1 };
      return [s, { lines: [fail('% Login failed.')] }];
    }
    case 'reload': {
      if (!'yes'.startsWith(text.toLowerCase()) || !text)
        return [s, { lines: [out('Reload cancelled.')] }];
      engine.reload(s.device);
      s.mode = 'user';
      s.iface = null;
      const lines = [out('Restarting...'), out('Loading startup configuration... done.')];
      return [s, { lines }, 'reload'];
    }
    case undefined:
      return [s, { lines: [] }];
  }
}

/** A command may close the session it runs in. */
const isClosed = (s: CliSession): boolean => s.closed;

/** The session after leaving `s`: the one `ssh` was typed in, or `s` itself, closed. */
function leave(s: CliSession): CliSession {
  return s.parent ?? { ...s, closed: true };
}

/** Run one line of input. The session passed in is not changed; the outcome has the new one. */
export function runLine(engine: Engine, session: CliSession, input: string): RunOutcome {
  let s = JSON.parse(JSON.stringify(session)) as CliSession;
  const device = s.device;
  let shown = input;
  const done = (r: CliResult, command: string | null = null): RunOutcome => ({
    ...r,
    session: s,
    command,
    device,
    shown,
  });
  if (s.closed) return done({ lines: [fail('Session closed.')] });
  const d = engine.device(s.device);
  if (!d?.powered) {
    s = leave(s);
    return done({ lines: [fail(`Connection to ${d?.hostname ?? device} lost.`)] });
  }
  // A change that cuts the path (a wrong VLAN on the uplink) cuts the session too.
  if (s.ssh && s.parent && !engine.sshTo(s.parent.device, s.ssh).ok) {
    const lost = s.ssh;
    s = leave(s);
    return done({ lines: [fail(`Connection to ${lost} timed out.`)] });
  }
  if (s.ask) {
    if (asksSecret(s)) shown = input ? MASK : '';
    const [next, r, command] = answer(engine, s, input);
    s = next;
    return done(r, command ?? null);
  }
  const promptText = prompt(engine, s);
  const parsed = parse(treeFor(s), input, supportFor(engine, s));
  // A mistyped `username ... secret` line must not leave the password behind either.
  shown = input.replace(/^(\s*us\w*\s+\S+\s+\S+\s+)\S.*$/i, `$1${MASK}`);
  switch (parsed.kind) {
    case 'empty':
      return done({ lines: [] });
    case 'help':
      return done({ lines: parsed.lines });
    case 'run': {
      const r = parsed.node.run?.({ engine, session: s }, parsed.args) ?? { lines: [] };
      if (isClosed(s)) s = leave(s);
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
  if (session.ask)
    return { partial: input, options: session.ask.kind === 'reload' ? ['yes', 'no'] : [] };
  return completeTree(treeFor(session), input, supportFor(engine, session));
}

export type {
  CliAsk,
  CliKind,
  CliLine,
  CliResult,
  CliSession,
  Completion,
  RunOutcome,
  SwitchMode,
} from './types';
export { normaliseSwitchIface, hasUnsavedChanges, HOSTNAME_RE, DESCRIPTION_MAX } from './switch';
