/**
 * End-to-end helpers. Tests observe state through the read-only test hook and act only with
 * real input: taps on phones, mouse clicks on desktop, aimed at the rectangles the target
 * layer reports.
 */
import { expect, type Page, type TestInfo } from '@playwright/test';

export interface HookTarget {
  id: string;
  kind: string;
  active: boolean;
  onScreen: boolean;
  disabled: boolean;
  rect: { x: number; y: number; w: number; h: number };
}

interface Hook {
  screen(): string;
  nav(): { level: string; [k: string]: unknown }[];
  at(): unknown;
  hand(): { kind: string; [k: string]: unknown } | null;
  rev(): number;
  saved(): unknown;
  animating(): boolean;
  zoom(): number;
  vp(): {
    w: number;
    h: number;
    insetTop: number;
    insetBottom: number;
    insetLeft: number;
    insetRight: number;
  };
  frames(): number;
  gpu(): { frames: number; geometries: number; textures: number; calls: number };
  frameWork(): number[];
  targets(): HookTarget[];
  device(
    id: string,
  ): { location: { kind: string; [k: string]: unknown }; powerButton: boolean } | undefined;
  port(ref: string): { plug: { cable: string; end: string } | null } | undefined;
  cartAt(): string | null;
  info(): unknown;
  phase(): string | null;
  run(): {
    phase: string;
    results: { id: string; pass: boolean; why?: string }[] | null;
    quiz: { items: string[]; answers: Record<string, string> };
    score: { total: number; mastered: boolean } | null;
  } | null;
  certifier(): { main: string | null; remote: string | null } | null;
  labelsOn(kind: 'device' | 'cable-end', id: string, end?: 'a' | 'b'): string[];
  cableAt(ref: string): string | null;
  progress(): { missions: Record<string, { completed: boolean; best: number }> };
  commands(): string[];
  tests(): { kind: string; pass: boolean; reason: string }[];
}

declare global {
  interface Window {
    __coldAisle: Hook;
  }
}

export function isTouch(info: TestInfo): boolean {
  return info.project.use.hasTouch === true;
}

export async function hook<K extends keyof Hook>(
  page: Page,
  key: K,
  ...args: Parameters<Hook[K]>
): Promise<ReturnType<Hook[K]>> {
  return page.evaluate(
    ([k, a]) => {
      const h = window.__coldAisle as unknown as Record<string, (...x: unknown[]) => unknown>;
      return h[k as string]!(...(a as unknown[]));
    },
    [key, args] as const,
  ) as Promise<ReturnType<Hook[K]>>;
}

/** Wait until the camera has stopped and the target layer is laid out. */
export async function settle(page: Page): Promise<void> {
  await page.waitForFunction(
    () =>
      window.__coldAisle &&
      !window.__coldAisle.animating() &&
      window.__coldAisle.targets().length > 0,
    undefined,
    {
      timeout: 20_000,
    },
  );
  // Two animation frames so the canvas has drawn the final pose.
  await page.evaluate(
    () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
  );
}

export async function targets(page: Page): Promise<HookTarget[]> {
  return hook(page, 'targets');
}

export async function findTarget(page: Page, id: string): Promise<HookTarget> {
  const t = (await targets(page)).find((x) => x.id === id);
  if (!t) throw new Error(`No target ${id} on this level`);
  return t;
}

/** Tap (phone) or click (desktop) at a point in the world. */
export async function press(page: Page, info: TestInfo, x: number, y: number): Promise<void> {
  const box = await page.getByTestId('input-surface').boundingBox();
  const ox = box?.x ?? 0;
  const oy = box?.y ?? 0;
  if (isTouch(info)) await page.touchscreen.tap(ox + x, oy + y);
  else await page.mouse.click(ox + x, oy + y);
}

type Vp = Awaited<ReturnType<Hook['vp']>>;

/** The part of a target inside the area the HUD leaves free (where a player can see and tap it). */
function visibleCentre(t: HookTarget, vp: Vp): { x: number; y: number } {
  const x0 = Math.max(t.rect.x, vp.insetLeft);
  const x1 = Math.min(t.rect.x + t.rect.w, vp.w - vp.insetRight);
  const y0 = Math.max(t.rect.y, vp.insetTop);
  const y1 = Math.min(t.rect.y + t.rect.h, vp.h - vp.insetBottom);
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2 };
}

/** Is the point on the game view itself, not under a HUD panel? */
async function uncovered(page: Page, x: number, y: number): Promise<boolean> {
  const box = await page.getByTestId('input-surface').boundingBox();
  const ox = box?.x ?? 0;
  const oy = box?.y ?? 0;
  return page.evaluate(
    ([px, py]) => !!document.elementFromPoint(px, py)?.closest('[data-testid="input-surface"]'),
    [ox + x, oy + y] as const,
  );
}

/**
 * Drag the view so a target sits in the middle of the free area, as a player would. The drag
 * starts on a spot where it pans rather than patching.
 */
async function panIntoView(page: Page, info: TestInfo, t: HookTarget): Promise<void> {
  await panPointToCentre(page, info, centreOf(t), t.id);
}

async function panPointToCentre(
  page: Page,
  info: TestInfo,
  c: { x: number; y: number },
  what: string,
): Promise<void> {
  const vp = await hook(page, 'vp');
  const to = {
    x: (vp.insetLeft + vp.w - vp.insetRight) / 2,
    y: (vp.insetTop + vp.h - vp.insetBottom) / 2,
  };
  const dx = to.x - c.x;
  const dy = to.y - c.y;
  const all = await targets(page);
  const holdingLead = (await hook(page, 'hand'))?.kind === 'lead';
  const blocked = (x: number, y: number) =>
    holdingLead &&
    all.some(
      (o) =>
        o.active &&
        o.kind === 'port' &&
        x >= o.rect.x &&
        x <= o.rect.x + o.rect.w &&
        y >= o.rect.y &&
        y <= o.rect.y + o.rect.h,
    );
  // Start where the whole drag stays inside the free area.
  const xs = [to.x, to.x - dx / 2, vp.insetLeft + 20, vp.w - vp.insetRight - 20];
  const ys = [to.y, to.y - dy / 2, vp.insetTop + 20, vp.h - vp.insetBottom - 20];
  for (const sx of xs) {
    for (const sy of ys) {
      const ex = sx + dx;
      const ey = sy + dy;
      if (blocked(sx, sy)) continue;
      if (!(await uncovered(page, sx, sy))) continue;
      await drag(
        page,
        info,
        { x: sx, y: sy },
        { x: Math.max(1, Math.min(vp.w - 1, ex)), y: Math.max(1, Math.min(vp.h - 1, ey)) },
      );
      return;
    }
  }
  throw new Error(`Nowhere to start a pan towards ${what}`);
}

/**
 * Tap a target. If it is too small to tap at this zoom, tap it anyway: the game zooms
 * towards it, as it does for a player. If it is off to the side or under a HUD panel, drag the
 * view first. Repeat until it becomes a real target.
 */
export async function tapTarget(page: Page, info: TestInfo, id: string): Promise<void> {
  for (let i = 0; i < 10; i++) {
    await settle(page);
    const t = await findTarget(page, id);
    const vp = await hook(page, 'vp');
    const c = visibleCentre(t, vp);
    if (!t.onScreen || !(await uncovered(page, c.x, c.y))) {
      // A player reads the mentor's line and closes it before reaching past it.
      const mentor = page.getByTestId('mentor-ok');
      if (await mentor.isVisible().catch(() => false)) {
        await tapControl(page, info, 'mentor-ok');
        await mentor.waitFor({ state: 'hidden' });
        continue;
      }
      await panIntoView(page, info, t);
      continue;
    }
    await press(page, info, c.x, c.y);
    if (t.active) return;
    await page.waitForTimeout(80);
  }
  throw new Error(`Target ${id} never became big enough to tap`);
}

/** Tap a DOM control (HUD button) the way the device would. */
/** Whether the mentor's card is on top of the middle of a control. */
async function coveredByMentor(page: Page, testId: string): Promise<boolean> {
  return page.evaluate((id) => {
    const mentor = document.querySelector('[data-testid="mentor"]');
    const el = document.querySelector(`[data-testid="${id}"]`);
    if (!mentor || !el || mentor.contains(el)) return false;
    const r = el.getBoundingClientRect();
    const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return top !== null && mentor.contains(top);
  }, testId);
}

export async function tapControl(page: Page, info: TestInfo, testId: string): Promise<void> {
  const el = page.getByTestId(testId);
  await expect(el).toBeVisible();
  if (testId !== 'mentor-ok' && (await coveredByMentor(page, testId))) {
    // A player closes the mentor's line before reaching the control under it.
    await tapControl(page, info, 'mentor-ok');
    await page.getByTestId('mentor').waitFor({ state: 'hidden' });
  }
  if (isTouch(info)) await el.tap();
  else await el.click();
}

export async function startFreePlay(page: Page, info: TestInfo): Promise<void> {
  await page.goto('/');
  await expect(page.getByTestId('title-screen')).toBeVisible();
  await tapControl(page, info, 'free-play');
  await expect(page.getByTestId('game-screen')).toBeVisible();
  await settle(page);
}

export async function level(page: Page): Promise<string> {
  const nav = await hook(page, 'nav');
  return nav[nav.length - 1]?.level ?? '';
}

export async function navTop(page: Page): Promise<Record<string, unknown>> {
  const nav = await hook(page, 'nav');
  return nav[nav.length - 1] ?? {};
}

export async function shot(
  page: Page,
  info: TestInfo,
  name: string,
  dir = 'phase-0',
): Promise<void> {
  await settle(page).catch(() => undefined);
  await page.screenshot({
    path: `docs/screenshots/${dir}/${info.project.name}-${name}.png`,
    scale: 'css',
  });
}

async function surfaceOrigin(page: Page) {
  const box = await page.getByTestId('input-surface').boundingBox();
  return { ox: box?.x ?? 0, oy: box?.y ?? 0 };
}

/**
 * Drag from one point to another with real input: touch events through the Chrome DevTools
 * protocol on phones (Chromium), the mouse on desktop.
 */
export async function drag(
  page: Page,
  info: TestInfo,
  from: { x: number; y: number },
  to: { x: number; y: number },
  steps = 12,
): Promise<void> {
  const { ox, oy } = await surfaceOrigin(page);
  if (isTouch(info) && info.project.use.browserName !== 'webkit') {
    const cdp = await page.context().newCDPSession(page);
    const point = (x: number, y: number) => [
      { x: ox + x, y: oy + y, id: 1, radiusX: 4, radiusY: 4, force: 1 },
    ];
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: point(from.x, from.y),
    });
    for (let i = 1; i <= steps; i++) {
      const x = from.x + ((to.x - from.x) * i) / steps;
      const y = from.y + ((to.y - from.y) * i) / steps;
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: point(x, y) });
    }
    // A finger rests on the target for a moment before lifting.
    for (let i = 0; i < 3; i++) {
      await page.waitForTimeout(40);
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: point(to.x, to.y),
      });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await cdp.detach();
    return;
  }
  await page.mouse.move(ox + from.x, oy + from.y);
  await page.mouse.down();
  await page.mouse.move(ox + to.x, oy + to.y, { steps });
  await page.mouse.up();
}

/** Long-press with a real touch (Chromium phones only). */
export async function longPress(page: Page, x: number, y: number): Promise<void> {
  const { ox, oy } = await surfaceOrigin(page);
  const cdp = await page.context().newCDPSession(page);
  const pts = [{ x: ox + x, y: oy + y, id: 1, radiusX: 4, radiusY: 4, force: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts });
  await page.waitForTimeout(700);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
}

/** Two-finger pinch around a point (Chromium phones only). factor > 1 zooms in. */
export async function pinch(page: Page, x: number, y: number, factor: number): Promise<void> {
  const { ox, oy } = await surfaceOrigin(page);
  const cdp = await page.context().newCDPSession(page);
  const d0 = 40;
  const d1 = d0 * factor;
  const pts = (d: number) => [
    { x: ox + x - d, y: oy + y, id: 1 },
    { x: ox + x + d, y: oy + y, id: 2 },
  ];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts(d0) });
  for (let i = 1; i <= 8; i++) {
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: pts(d0 + ((d1 - d0) * i) / 8),
    });
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
}

export function centreOf(t: HookTarget): { x: number; y: number } {
  return { x: t.rect.x + t.rect.w / 2, y: t.rect.y + t.rect.h / 2 };
}

/** Make a target big enough to tap (zooming towards it), without activating it. */
export async function zoomUntilActive(page: Page, info: TestInfo, id: string): Promise<HookTarget> {
  for (let i = 0; i < 10; i++) {
    await settle(page);
    const t = await findTarget(page, id);
    const vp = await hook(page, 'vp');
    // Callers aim at the centre, so the whole centre must be clear of the HUD.
    const c = centreOf(t);
    const inside =
      c.x > vp.insetLeft &&
      c.x < vp.w - vp.insetRight &&
      c.y > vp.insetTop &&
      c.y < vp.h - vp.insetBottom;
    if (!t.onScreen || !inside || !(await uncovered(page, c.x, c.y))) {
      await panIntoView(page, info, t);
      continue;
    }
    if (t.active) return t;
    await press(page, info, c.x, c.y);
    await page.waitForTimeout(80);
  }
  throw new Error(`Target ${id} never became big enough to tap`);
}

/** Take the navigation stack from wherever it is to a rack, the way a player would. */
export async function goToRack(
  page: Page,
  info: TestInfo,
  rack: string,
  side: 'front' | 'rear' = 'front',
): Promise<void> {
  await settle(page);
  if ((await level(page)) === 'site') {
    await tapTarget(page, info, 'building:hall-a');
    await settle(page);
  }
  if ((await level(page)) === 'room') {
    await tapTarget(page, info, 'row:A');
    await settle(page);
  }
  if ((await level(page)) === 'rack') await back(page, info);
  const top = await navTop(page);
  if (top['level'] === 'row' && top['side'] !== side) {
    await tapControl(page, info, 'hud-flip');
    await settle(page);
  }
  await tapTarget(page, info, `rack:${rack}`);
  await settle(page);
}

/** Go up one level and wait until the game has moved (history navigation is asynchronous). */
export async function back(
  page: Page,
  info: TestInfo,
  via: 'button' | 'browser' | 'key' = 'button',
): Promise<void> {
  const before = (await hook(page, 'nav')).length;
  if (via === 'button') await tapControl(page, info, 'hud-back');
  else if (via === 'browser') await page.goBack();
  else await page.keyboard.press('Escape');
  if (before > 1) {
    await page.waitForFunction((n) => window.__coldAisle.nav().length === n - 1, before);
    await settle(page);
  }
}

/** Open the cart tray at a rack if it is closed (it starts closed on phones). */
export async function openCart(page: Page, info: TestInfo): Promise<void> {
  if (await page.getByTestId('cart-tray').isVisible()) return;
  await tapControl(page, info, 'cart-toggle');
  await expect(page.getByTestId('cart-tray')).toBeVisible();
}

/**
 * Get two ports ready for a drag from one to the other: both big enough, and both well inside
 * the free area (away from the edges, where a drag pans the view).
 */
export async function readyPair(
  page: Page,
  info: TestInfo,
  idA: string,
  idB: string,
): Promise<[HookTarget, HookTarget]> {
  await zoomUntilActive(page, info, idA);
  for (let i = 0; i < 4; i++) {
    await settle(page);
    const a = await findTarget(page, idA);
    const b = await findTarget(page, idB);
    const vp = await hook(page, 'vp');
    const m = 36;
    const inside = (t: HookTarget) => {
      const c = centreOf(t);
      return (
        t.active &&
        c.x > vp.insetLeft + m &&
        c.x < vp.w - vp.insetRight - m &&
        c.y > vp.insetTop + m &&
        c.y < vp.h - vp.insetBottom - m
      );
    };
    if (
      inside(a) &&
      inside(b) &&
      (await uncovered(page, centreOf(a).x, centreOf(a).y)) &&
      (await uncovered(page, centreOf(b).x, centreOf(b).y))
    ) {
      return [a, b];
    }
    const ca = centreOf(a);
    const cb = centreOf(b);
    await panPointToCentre(
      page,
      info,
      { x: (ca.x + cb.x) / 2, y: (ca.y + cb.y) / 2 },
      `${idA} and ${idB}`,
    );
  }
  throw new Error(`Could not get ${idA} and ${idB} on screen together`);
}
