/**
 * The terminal's command line, as plain data: typing, the cursor, history and completion.
 * The desktop terminal (xterm) and the phone command bar both use it.
 */
export interface LineState {
  buffer: string;
  cursor: number;
  /** Position in the history while browsing it with the arrow keys, or null. */
  histIndex: number | null;
  /** What was typed before browsing the history started. */
  draft: string;
}

export type EditorKey =
  | { kind: 'char'; text: string }
  | { kind: 'backspace' }
  | { kind: 'delete' }
  | { kind: 'left' }
  | { kind: 'right' }
  | { kind: 'home' }
  | { kind: 'end' }
  | { kind: 'up' }
  | { kind: 'down' }
  | { kind: 'kill' };

export const EMPTY_LINE: LineState = { buffer: '', cursor: 0, histIndex: null, draft: '' };

export function lineOf(text: string): LineState {
  return { buffer: text, cursor: text.length, histIndex: null, draft: '' };
}

/** Apply one key to the line. `history` is oldest first. */
export function edit(s: LineState, key: EditorKey, history: readonly string[]): LineState {
  const { buffer, cursor } = s;
  switch (key.kind) {
    case 'char': {
      const text = key.text.replace(/[\r\n\t]/g, '');
      if (!text) return s;
      return {
        ...s,
        buffer: buffer.slice(0, cursor) + text + buffer.slice(cursor),
        cursor: cursor + text.length,
        histIndex: null,
      };
    }
    case 'backspace':
      if (cursor === 0) return s;
      return {
        ...s,
        buffer: buffer.slice(0, cursor - 1) + buffer.slice(cursor),
        cursor: cursor - 1,
        histIndex: null,
      };
    case 'delete':
      if (cursor >= buffer.length) return s;
      return { ...s, buffer: buffer.slice(0, cursor) + buffer.slice(cursor + 1), histIndex: null };
    case 'left':
      return { ...s, cursor: Math.max(0, cursor - 1) };
    case 'right':
      return { ...s, cursor: Math.min(buffer.length, cursor + 1) };
    case 'home':
      return { ...s, cursor: 0 };
    case 'end':
      return { ...s, cursor: buffer.length };
    case 'kill':
      return { ...EMPTY_LINE };
    case 'up': {
      if (history.length === 0) return s;
      const i = s.histIndex === null ? history.length - 1 : Math.max(0, s.histIndex - 1);
      const text = history[i] ?? '';
      return {
        buffer: text,
        cursor: text.length,
        histIndex: i,
        draft: s.histIndex === null ? buffer : s.draft,
      };
    }
    case 'down': {
      if (s.histIndex === null) return s;
      const i = s.histIndex + 1;
      if (i >= history.length) return { ...lineOf(s.draft) };
      const text = history[i] ?? '';
      return { ...s, buffer: text, cursor: text.length, histIndex: i };
    }
  }
}

function commonPrefix(words: readonly string[]): string {
  const first = words[0] ?? '';
  let n = first.length;
  for (const w of words) {
    let i = 0;
    while (i < n && i < w.length && w[i]?.toLowerCase() === first[i]?.toLowerCase()) i++;
    n = i;
  }
  return first.slice(0, n);
}

/**
 * Complete the last word of a line. One match fills it in (with a space after it); several
 * fill in what they share and are listed.
 */
export function complete(
  buffer: string,
  options: readonly string[],
): { buffer: string; list: string[] | null } {
  if (options.length === 0) return { buffer, list: null };
  const cut = buffer.length - (/\S*$/.exec(buffer)?.[0].length ?? 0);
  const head = buffer.slice(0, cut);
  const partial = buffer.slice(cut);
  if (options.length === 1) return { buffer: `${head}${options[0] ?? ''} `, list: null };
  const shared = commonPrefix(options);
  return {
    buffer: shared.length > partial.length ? head + shared : buffer,
    list: [...options],
  };
}

/** Put a word in place of the last (partly typed) word, as tapping a chip does. */
export function pickWord(buffer: string, word: string): string {
  const cut = buffer.length - (/\S*$/.exec(buffer)?.[0].length ?? 0);
  return `${buffer.slice(0, cut)}${word} `;
}
