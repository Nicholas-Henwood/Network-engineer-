import { describe, expect, it } from 'vitest';
import type { Target } from '../targets/build';
import type { ScreenTarget } from '../targets/layout';
import { Gestures, LONG_PRESS_MS, type GestureHandlers } from './gestures';

function st(id: string, x: number, y: number, size = 50): ScreenTarget {
  const target: Target = {
    id,
    action: { type: 'port', port: `dev:${id}` },
    label: { key: 'x' },
    center: { x: 0, y: 0, z: 0 },
    w: 1,
    h: 1,
    layer: 3,
  };
  return { target, rect: { x, y, w: size, h: size }, active: true, onScreen: true };
}

function setup(opts: { dragFrom?: boolean } = {}) {
  const targets = [st('p1', 0, 0), st('p2', 200, 0)];
  const log: string[] = [];
  let t = 0;
  const timers: { fn: () => void; at: number }[] = [];
  const h: GestureHandlers = {
    hitTest: (x, y) =>
      targets.find(
        (s) => x >= s.rect.x && x <= s.rect.x + 50 && y >= s.rect.y && y <= s.rect.y + 50,
      ) ?? null,
    canDragFrom: () => opts.dragFrom ?? false,
    onTap: (s) => log.push(`tap:${s?.target.id ?? 'empty'}`),
    onDoubleTap: () => log.push('double'),
    onLongPress: (s) => log.push(`long:${s.target.id}`),
    onHover: (s) => log.push(`hover:${s?.target.id ?? 'none'}`),
    onPan: (dx, dy) => log.push(`pan:${dx},${dy}`),
    onPinch: (f) => log.push(`pinch:${f.toFixed(2)}`),
    onDragStart: (s) => log.push(`dragStart:${s.target.id}`),
    onDragMove: () => log.push('dragMove'),
    onDragEnd: (s) => log.push(`dragEnd:${s?.target.id ?? 'none'}`),
  };
  const g = new Gestures(h, {
    now: () => t,
    setTimer: (fn, ms) => {
      const timer = { fn, at: t + ms };
      timers.push(timer);
      return timer;
    },
    clearTimer: (id) => {
      const i = timers.indexOf(id as (typeof timers)[number]);
      if (i >= 0) timers.splice(i, 1);
    },
  });
  const advance = (ms: number) => {
    t += ms;
    for (const timer of [...timers]) {
      if (timer.at <= t) {
        timers.splice(timers.indexOf(timer), 1);
        timer.fn();
      }
    }
  };
  const p = (id: number, x: number, y: number, kind = 'touch') => ({
    id,
    x,
    y,
    kind,
    buttons: kind === 'mouse' ? 1 : 0,
  });
  return { g, log, advance, p };
}

describe('gestures', () => {
  it('taps a target', () => {
    const { g, log, p } = setup();
    g.down(p(1, 10, 10));
    g.up(p(1, 12, 11));
    expect(log).toEqual(['tap:p1']);
  });

  it('pans when a press moves beyond the slop', () => {
    const { g, log, p } = setup();
    g.down(p(1, 10, 10));
    g.move(p(1, 30, 10));
    g.move(p(1, 40, 15));
    g.up(p(1, 40, 15));
    expect(log).toEqual(['pan:20,0', 'pan:10,5']);
  });

  it('long-presses on touch, without a tap afterwards', () => {
    const { g, log, advance, p } = setup();
    g.down(p(1, 10, 10));
    advance(LONG_PRESS_MS + 1);
    g.up(p(1, 10, 10));
    expect(log).toEqual(['long:p1']);
  });

  it('drags from one port to another when a lead is in hand', () => {
    const { g, log, p } = setup({ dragFrom: true });
    g.down(p(1, 10, 10));
    g.move(p(1, 100, 10));
    g.move(p(1, 210, 10));
    g.up(p(1, 210, 10));
    expect(log).toEqual(['dragStart:p1', 'dragMove', 'dragMove', 'dragEnd:p2']);
  });

  it('pinches with two fingers', () => {
    const { g, log, p } = setup();
    g.down(p(1, 100, 100));
    g.down(p(2, 200, 100));
    g.move(p(2, 300, 100));
    g.up(p(1, 100, 100));
    g.up(p(2, 300, 100));
    expect(log[0]).toBe('pinch:2.00');
    expect(log.filter((l) => l.startsWith('tap'))).toEqual([]);
  });

  it('double-taps empty space', () => {
    const { g, log, advance, p } = setup();
    g.down(p(1, 400, 300));
    g.up(p(1, 400, 300));
    advance(100);
    g.down(p(1, 402, 301));
    g.up(p(1, 402, 301));
    expect(log).toEqual(['tap:empty', 'double']);
  });

  it('reports mouse hover', () => {
    const { g, log } = setup();
    g.move({ id: 1, x: 210, y: 10, kind: 'mouse', buttons: 0 });
    expect(log).toEqual(['hover:p2']);
  });
});
