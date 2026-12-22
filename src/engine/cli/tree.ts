/**
 * A declarative command tree: keywords, arguments, help keys and handlers. One walker drives
 * running a command, unique-prefix abbreviations (`sh int stat`), `?` help and completion.
 * The walker reports problems as data; each shell (switch, Linux) words them its own way.
 */
import type { CliContext, CliLine, CliResult, Completion } from './types';

export type ArgKind =
  | 'iface'
  | 'ip'
  | 'word'
  | 'text'
  | 'count'
  /** A VLAN number, a VLAN list such as `10,20-22`, and an address with its prefix. */
  | 'vlan'
  | 'vlans'
  | 'cidr'
  | 'mask'
  /** `user@address`. */
  | 'login'
  /** Never shown, logged or suggested. */
  | 'secret';

export interface CommandNode {
  /** Keyword, or the name of an argument such as `<ip>`. */
  word: string;
  /** i18n key of the description shown by `?`. */
  help: string;
  arg?: ArgKind;
  /** Match only when typed in full, case and all (Linux commands and flags). */
  exact?: boolean;
  /** Leave out of `?` help and completion (aliases such as `neighbor`). */
  hidden?: boolean;
  children?: CommandNode[];
  run?: (ctx: CliContext, args: Readonly<Record<string, string>>) => CliResult;
}

export interface ArgSupport {
  /** Canonical value for an argument token, or null if it isn't valid here. */
  accept(kind: ArgKind, token: string): string | null;
  /** Values to offer for an argument that start like `partial` (completion and chips). */
  suggest(kind: ArgKind, partial: string): string[];
}

export const MASK = '********';

interface Token {
  text: string;
  col: number;
}

function tokenize(input: string): Token[] {
  const out: Token[] = [];
  const re = /\S+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(input)) !== null) out.push({ text: m[0], col: m.index });
  return out;
}

const IFACE_WORD = /^(e|et|eth|ethe|ether|ethern|etherne|ethernet|m|mg|mgm|mgmt)$/i;

/** Interface names typed with a space (`ethernet 1/5`) become one token. */
function joinIfaceTokens(tokens: Token[]): Token[] {
  const out: Token[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i] as Token;
    const next = tokens[i + 1];
    if (next && IFACE_WORD.test(t.text) && /^\d+(\/\d+)?$/.test(next.text)) {
      out.push({ text: t.text + next.text, col: t.col });
      i++;
    } else out.push(t);
  }
  return out;
}

function keywordMatches(nodes: readonly CommandNode[], token: string): CommandNode[] {
  const lower = token.toLowerCase();
  const words = nodes.filter((n) => !n.arg);
  const full = words.filter((n) => (n.exact ? n.word === token : n.word.toLowerCase() === lower));
  if (full.length) return full;
  return words.filter((n) => !n.exact && n.word.toLowerCase().startsWith(lower));
}

/** The argument at this level that takes the token, or the first one if none does. */
function argFor(
  nodes: readonly CommandNode[],
  token: string,
  support: ArgSupport,
): CommandNode | undefined {
  const args = nodes.filter((n) => n.arg !== undefined);
  return args.find((n) => n.arg && support.accept(n.arg, token) !== null) ?? args[0];
}

function helpLines(nodes: readonly CommandNode[], prefix = ''): CliLine[] {
  const lower = prefix.toLowerCase();
  return nodes
    .filter((n) => !n.hidden && (n.arg !== undefined || n.word.toLowerCase().startsWith(lower)))
    .map((n) => ({ kind: 'help' as const, word: n.word, key: n.help }));
}

export type Parsed =
  | { kind: 'empty' }
  /** `path` is the command in full: keywords spelled out, argument values in canonical form. */
  | {
      kind: 'run';
      node: CommandNode;
      args: Record<string, string>;
      path: string[];
    }
  | { kind: 'help'; lines: CliLine[] }
  | { kind: 'ambiguous' }
  /** `index` is the token's position in the line, `col` its first character. */
  | { kind: 'invalid'; index: number; col: number; token: string }
  | { kind: 'incomplete'; node: CommandNode };

/** Walk the tree for one input line. A trailing `?` asks for help instead of running. */
export function parse(roots: readonly CommandNode[], input: string, support: ArgSupport): Parsed {
  const trimmed = input.trimEnd();
  const wantsHelp = trimmed.endsWith('?');
  const body = wantsHelp ? trimmed.slice(0, -1) : trimmed;
  const helpAfterSpace = wantsHelp && (body.trim() === '' || /\s$/.test(body));
  const tokens = joinIfaceTokens(tokenize(body));
  let level: readonly CommandNode[] = roots;
  let node: CommandNode | null = null;
  const args: Record<string, string> = {};
  const path: string[] = [];

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i] as Token;
    if (wantsHelp && i === tokens.length - 1 && !helpAfterSpace) {
      const lines = helpLines(level, tok.text);
      return lines.length
        ? { kind: 'help', lines }
        : { kind: 'invalid', index: i, col: tok.col, token: tok.text };
    }
    const kws = keywordMatches(level, tok.text);
    if (kws.length > 1) return { kind: 'ambiguous' };
    let next: CommandNode | undefined = kws[0];
    if (!next) {
      const argNode = argFor(level, tok.text, support);
      if (argNode?.arg === 'text') {
        args[argNode.word] = body.slice(tok.col).trim();
        path.push(args[argNode.word] ?? '');
        node = argNode;
        level = argNode.children ?? [];
        break;
      }
      const value = argNode?.arg ? support.accept(argNode.arg, tok.text) : null;
      if (!argNode || value === null)
        return { kind: 'invalid', index: i, col: tok.col, token: tok.text };
      args[argNode.word] = value;
      next = argNode;
    }
    path.push(next.arg === 'secret' ? MASK : next.arg ? (args[next.word] ?? '') : next.word);
    node = next;
    level = next.children ?? [];
  }

  if (wantsHelp) {
    const lines = helpLines(level);
    if (node?.run) lines.push({ kind: 'help', word: '<cr>', key: 'cli.help.cr' });
    return { kind: 'help', lines };
  }
  if (!node) return { kind: 'empty' };
  if (!node.run) return { kind: 'incomplete', node };
  return { kind: 'run', node, args, path };
}

/**
 * Words that can complete the input: keywords and suggested argument values. `partial` is the
 * last word exactly as typed, so the UI can replace it with an option.
 */
export function completeTree(
  roots: readonly CommandNode[],
  input: string,
  support: ArgSupport,
): Completion {
  const raw = tokenize(input);
  const endsWithSpace = input === '' || /\s$/.test(input);
  const last = endsWithSpace ? undefined : raw.pop();
  const partial = last?.text ?? '';
  let level: readonly CommandNode[] = roots;
  for (const tok of joinIfaceTokens(raw)) {
    const kws = keywordMatches(level, tok.text);
    let next: CommandNode | undefined = kws.length === 1 ? kws[0] : undefined;
    if (!next) {
      const argNode = argFor(level, tok.text, support);
      if (argNode?.arg && argNode.arg !== 'text' && support.accept(argNode.arg, tok.text) !== null)
        next = argNode;
    }
    if (!next) return { partial, options: [] };
    level = next.children ?? [];
  }
  const lower = partial.toLowerCase();
  const options: string[] = [];
  for (const n of level) {
    if (n.hidden) continue;
    if (n.arg) options.push(...support.suggest(n.arg, partial));
    else if (n.word.toLowerCase().startsWith(lower)) options.push(n.word);
  }
  return { partial, options };
}
