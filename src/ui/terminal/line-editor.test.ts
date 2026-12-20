import { describe, expect, it } from 'vitest';
import {
  complete,
  edit,
  EMPTY_LINE,
  lineOf,
  pickWord,
  type EditorKey,
  type LineState,
} from './line-editor';

function keys(start: LineState, list: EditorKey[], history: string[] = []): LineState {
  return list.reduce((s, k) => edit(s, k, history), start);
}
const ch = (text: string): EditorKey => ({ kind: 'char', text });

describe('terminal line editor', () => {
  it('types, moves the cursor and deletes', () => {
    let s = keys(EMPTY_LINE, [ch('sh'), ch(' int')]);
    expect(s).toMatchObject({ buffer: 'sh int', cursor: 6 });
    s = keys(s, [{ kind: 'home' }, { kind: 'right' }, { kind: 'right' }, ch('ow')]);
    expect(s).toMatchObject({ buffer: 'show int', cursor: 4 });
    s = keys(s, [{ kind: 'backspace' }, { kind: 'delete' }]);
    expect(s).toMatchObject({ buffer: 'shoint', cursor: 3 });
    s = keys(s, [{ kind: 'end' }, { kind: 'left' }, { kind: 'left' }, { kind: 'left' }]);
    expect(s.cursor).toBe(3);
    expect(
      keys(lineOf('x'), [{ kind: 'home' }, { kind: 'backspace' }, { kind: 'left' }]),
    ).toMatchObject({
      buffer: 'x',
      cursor: 0,
    });
    expect(keys(lineOf('x'), [{ kind: 'delete' }, { kind: 'right' }])).toMatchObject({ cursor: 1 });
    expect(keys(lineOf('abc'), [{ kind: 'kill' }])).toEqual(EMPTY_LINE);
    // Pasted line breaks and tabs are dropped.
    expect(keys(EMPTY_LINE, [ch('ping\n'), ch('\t')]).buffer).toBe('ping');
  });

  it('walks the history and comes back to what was typed', () => {
    const history = ['en', 'sh ver', 'sh int status'];
    let s = keys(lineOf('ping'), [{ kind: 'up' }], history);
    expect(s.buffer).toBe('sh int status');
    s = keys(s, [{ kind: 'up' }, { kind: 'up' }, { kind: 'up' }], history);
    expect(s).toMatchObject({ buffer: 'en', histIndex: 0 });
    s = keys(s, [{ kind: 'down' }], history);
    expect(s.buffer).toBe('sh ver');
    s = keys(s, [{ kind: 'down' }, { kind: 'down' }], history);
    expect(s).toMatchObject({ buffer: 'ping', histIndex: null });
    expect(keys(EMPTY_LINE, [{ kind: 'up' }, { kind: 'down' }], [])).toEqual(EMPTY_LINE);
  });

  it('completes one match, and lists several after filling in what they share', () => {
    expect(complete('sh', ['show'])).toEqual({ buffer: 'show ', list: null });
    expect(complete('show int e', ['Ethernet1/1', 'Ethernet1/2'])).toEqual({
      buffer: 'show int Ethernet1/',
      list: ['Ethernet1/1', 'Ethernet1/2'],
    });
    expect(complete('c', ['clear', 'configure', 'copy'])).toEqual({
      buffer: 'c',
      list: ['clear', 'configure', 'copy'],
    });
    expect(complete('xyz', [])).toEqual({ buffer: 'xyz', list: null });
    expect(complete('show ', ['interfaces', 'version'])).toMatchObject({ buffer: 'show ' });
  });

  it('puts a tapped chip in place of the word being typed', () => {
    expect(pickWord('sh int sta', 'status')).toBe('sh int status ');
    expect(pickWord('show ', 'version')).toBe('show version ');
    expect(pickWord('', 'enable')).toBe('enable ');
  });
});
