/**
 * Projecting targets to the screen, deciding which are big enough to take pointer input,
 * and finding the target under a point.
 */
import { project, type Cam, type Viewport } from '../camera/math';
import type { Target } from './build';

export interface ScreenRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ScreenTarget {
  target: Target;
  rect: ScreenRect;
  /** On screen and at least the minimum size: takes taps and clicks. */
  active: boolean;
  onScreen: boolean;
}

export function layoutTargets(
  targets: readonly Target[],
  cam: Cam,
  vp: Viewport,
  minPx: number,
): ScreenTarget[] {
  return targets.map((target) => {
    const c = project(cam, target.center, vp);
    const least = target.grow ? minPx : 0;
    const w = Math.max(least, target.w * cam.zoom);
    const h = Math.max(least, target.h * cam.zoom);
    const rect = { x: c.x - w / 2, y: c.y - h / 2, w, h };
    // At least half of it must be inside the area the HUD leaves free.
    const visW = Math.min(rect.x + w, vp.w - vp.insetRight) - Math.max(rect.x, vp.insetLeft);
    const visH = Math.min(rect.y + h, vp.h - vp.insetBottom) - Math.max(rect.y, vp.insetTop);
    const onScreen = visW >= Math.min(w, minPx) / 2 && visH >= Math.min(h, minPx) / 2;
    const bigEnough = Math.min(w, h) >= minPx - 0.5;
    return { target, rect, onScreen, active: onScreen && bigEnough && !target.disabled };
  });
}

function contains(r: ScreenRect, x: number, y: number): boolean {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

/**
 * The target under a point: the highest layer wins, then the smallest.
 * With `includeInactive`, small and disabled targets count too (used to zoom towards them).
 */
export function hitTest(
  list: readonly ScreenTarget[],
  x: number,
  y: number,
  includeInactive = false,
): ScreenTarget | null {
  let best: ScreenTarget | null = null;
  for (const st of list) {
    if (!(st.active || (includeInactive && st.onScreen))) continue;
    if (!contains(st.rect, x, y)) continue;
    if (
      !best ||
      st.target.layer > best.target.layer ||
      (st.target.layer === best.target.layer && st.rect.w * st.rect.h < best.rect.w * best.rect.h)
    ) {
      best = st;
    }
  }
  return best;
}

/** Zoom needed for a target to reach the minimum size. */
export function zoomToFit(target: Target, minPx: number): number {
  return (minPx * 1.15) / Math.min(target.w, target.h);
}

/** Nearest target in an arrow-key direction, for keyboard navigation. */
export function nextInDirection(
  list: readonly ScreenTarget[],
  from: ScreenTarget | null,
  dir: 'left' | 'right' | 'up' | 'down',
): ScreenTarget | null {
  const candidates = list;
  if (!from) return candidates[0] ?? null;
  const fx = from.rect.x + from.rect.w / 2;
  const fy = from.rect.y + from.rect.h / 2;
  let best: ScreenTarget | null = null;
  let bestScore = Infinity;
  for (const t of candidates) {
    if (t === from) continue;
    const dx = t.rect.x + t.rect.w / 2 - fx;
    const dy = t.rect.y + t.rect.h / 2 - fy;
    const along = dir === 'left' ? -dx : dir === 'right' ? dx : dir === 'up' ? -dy : dy;
    const across = dir === 'left' || dir === 'right' ? Math.abs(dy) : Math.abs(dx);
    if (along <= 0.5) continue;
    const score = along + across * 2;
    if (score < bestScore) {
      bestScore = score;
      best = t;
    }
  }
  return best;
}
