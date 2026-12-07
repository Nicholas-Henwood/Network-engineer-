/**
 * Gesture recognition for the 2.5D views: tap, double-tap, long-press, hover, pan, pinch and
 * drag (from one port to another). Pure TypeScript fed with pointer data, so it can be tested
 * without a browser. Mouse wheel zoom is handled by the input surface directly.
 */
import type { ScreenTarget } from '../targets/layout';

export interface PointerInput {
  id: number;
  x: number;
  y: number;
  /** 'mouse' | 'touch' | 'pen' */
  kind: string;
  /** Mouse buttons held (0 when hovering). */
  buttons: number;
}

export interface GestureHandlers {
  hitTest(x: number, y: number): ScreenTarget | null;
  /** May a drag that starts on this target patch a lead? */
  canDragFrom(t: ScreenTarget): boolean;
  onTap(t: ScreenTarget | null, x: number, y: number): void;
  onDoubleTap(x: number, y: number): void;
  onLongPress(t: ScreenTarget, x: number, y: number): void;
  onHover(t: ScreenTarget | null, x: number, y: number): void;
  onPan(dx: number, dy: number): void;
  onPinch(factor: number, cx: number, cy: number): void;
  onDragStart(t: ScreenTarget, x: number, y: number): void;
  onDragMove(x: number, y: number): void;
  onDragEnd(t: ScreenTarget | null, x: number, y: number): void;
  onGestureEnd?(): void;
}

export interface GestureTiming {
  now: () => number;
  setTimer: (fn: () => void, ms: number) => unknown;
  clearTimer: (id: unknown) => void;
}

interface Track {
  x: number;
  y: number;
  sx: number;
  sy: number;
  kind: string;
  target: ScreenTarget | null;
}

type Mode = 'idle' | 'press' | 'pan' | 'drag' | 'pinch';

export const LONG_PRESS_MS = 500;
const DOUBLE_TAP_MS = 320;

export class Gestures {
  private readonly pointers = new Map<number, Track>();
  private mode: Mode = 'idle';
  private longTimer: unknown = null;
  private longFired = false;
  private pinchDist = 0;
  private pinchMid = { x: 0, y: 0 };
  private lastTap: { t: number; x: number; y: number } | null = null;

  constructor(
    private readonly h: GestureHandlers,
    private readonly timing: GestureTiming,
  ) {}

  private slop(kind: string): number {
    return kind === 'mouse' ? 5 : 10;
  }

  private cancelLong(): void {
    if (this.longTimer !== null) this.timing.clearTimer(this.longTimer);
    this.longTimer = null;
  }

  down(p: PointerInput): void {
    const target = this.h.hitTest(p.x, p.y);
    this.pointers.set(p.id, { x: p.x, y: p.y, sx: p.x, sy: p.y, kind: p.kind, target });
    if (this.pointers.size === 1) {
      this.mode = 'press';
      this.longFired = false;
      if (p.kind !== 'mouse' && target) {
        this.longTimer = this.timing.setTimer(() => {
          this.longTimer = null;
          if (this.mode === 'press') {
            this.longFired = true;
            this.h.onLongPress(target, p.x, p.y);
          }
        }, LONG_PRESS_MS);
      }
    } else if (this.pointers.size === 2) {
      this.cancelLong();
      if (this.mode === 'drag') this.h.onDragEnd(null, p.x, p.y);
      this.mode = 'pinch';
      const [a, b] = [...this.pointers.values()];
      if (a && b) {
        this.pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
        this.pinchMid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      }
    }
  }

  move(p: PointerInput): void {
    const tr = this.pointers.get(p.id);
    if (!tr) {
      if (p.kind === 'mouse' && p.buttons === 0) this.h.onHover(this.h.hitTest(p.x, p.y), p.x, p.y);
      return;
    }
    const dx = p.x - tr.x;
    const dy = p.y - tr.y;
    tr.x = p.x;
    tr.y = p.y;
    if (this.mode === 'pinch') {
      const [a, b] = [...this.pointers.values()];
      if (!a || !b) return;
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      if (this.pinchDist > 0 && dist > 0) this.h.onPinch(dist / this.pinchDist, mid.x, mid.y);
      this.h.onPan(mid.x - this.pinchMid.x, mid.y - this.pinchMid.y);
      this.pinchDist = dist;
      this.pinchMid = mid;
      return;
    }
    if (this.mode === 'press') {
      if (Math.hypot(p.x - tr.sx, p.y - tr.sy) < this.slop(tr.kind)) return;
      this.cancelLong();
      if (this.longFired) {
        this.mode = 'pan';
      } else if (tr.target && this.h.canDragFrom(tr.target)) {
        this.mode = 'drag';
        this.h.onDragStart(tr.target, tr.sx, tr.sy);
      } else {
        this.mode = 'pan';
        this.h.onPan(p.x - tr.sx, p.y - tr.sy);
        return;
      }
    }
    if (this.mode === 'pan') this.h.onPan(dx, dy);
    else if (this.mode === 'drag') this.h.onDragMove(p.x, p.y);
  }

  up(p: PointerInput): void {
    const tr = this.pointers.get(p.id);
    if (!tr) return;
    this.pointers.delete(p.id);
    this.cancelLong();
    const mode = this.mode;
    if (mode === 'pinch') {
      // Lifting one finger ends the pinch; the other finger does nothing until lifted.
      this.mode = this.pointers.size > 0 ? 'pinch' : 'idle';
      if (this.pointers.size === 0) this.h.onGestureEnd?.();
      return;
    }
    this.mode = 'idle';
    if (mode === 'drag') {
      this.h.onDragEnd(this.h.hitTest(p.x, p.y), p.x, p.y);
    } else if (mode === 'press' && !this.longFired) {
      const t = this.timing.now();
      const last = this.lastTap;
      const target = this.h.hitTest(p.x, p.y);
      if (
        !target &&
        last &&
        t - last.t < DOUBLE_TAP_MS &&
        Math.hypot(p.x - last.x, p.y - last.y) < 30
      ) {
        this.lastTap = null;
        this.h.onDoubleTap(p.x, p.y);
      } else {
        this.lastTap = target ? null : { t, x: p.x, y: p.y };
        this.h.onTap(target, p.x, p.y);
      }
    }
    this.h.onGestureEnd?.();
  }

  cancel(p: PointerInput): void {
    this.pointers.delete(p.id);
    this.cancelLong();
    if (this.mode === 'drag') this.h.onDragEnd(null, p.x, p.y);
    if (this.pointers.size === 0) this.mode = 'idle';
  }

  get dragging(): boolean {
    return this.mode === 'drag';
  }
}
