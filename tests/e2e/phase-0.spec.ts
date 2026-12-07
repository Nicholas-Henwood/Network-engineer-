/**
 * Phase 0 acceptance: the navigation stack (site map → rack view) on desktop and phone,
 * zoom-gated targets, the info card, the three ways of patching, Continue, and offline play.
 */
import { expect, test } from '@playwright/test';
import {
  back,
  centreOf,
  drag,
  findTarget,
  goToRack,
  hook,
  isTouch,
  level,
  longPress,
  navTop,
  openCart,
  pinch,
  press,
  readyPair,
  settle,
  shot,
  startFreePlay,
  tapControl,
  tapTarget,
  targets,
  zoomUntilActive,
} from './helpers';

const webkit = (name: string) => name === 'iphone-webkit';

test.describe('Phase 0', () => {
  test('navigation stack: site map to rack, flip, and back up both ways', async ({
    page,
  }, info) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });

    await startFreePlay(page, info);
    await shot(page, info, '1-site-map');
    expect(await level(page)).toBe('site');

    await tapTarget(page, info, 'building:hall-a');
    await settle(page);
    expect(await navTop(page)).toEqual({ level: 'room', room: 'hall-a' });
    await shot(page, info, '2-floor-plan');

    // A rack straight from the floor plan: the game zooms in until the rack is big enough.
    await tapTarget(page, info, 'rack:A02');
    await settle(page);
    expect(await hook(page, 'nav')).toEqual([
      { level: 'site' },
      { level: 'room', room: 'hall-a' },
      { level: 'row', row: 'A', side: 'front' },
      { level: 'rack', rack: 'A02', side: 'front' },
    ]);
    expect(await hook(page, 'at')).toEqual({ kind: 'rack', rack: 'A02' });
    await shot(page, info, '4-rack-front');

    await tapControl(page, info, 'hud-flip');
    await settle(page);
    expect(await navTop(page)).toEqual({ level: 'rack', rack: 'A02', side: 'rear' });
    await shot(page, info, '5-rack-rear');

    // Up with the on-screen back button.
    await back(page, info);
    expect(await navTop(page)).toMatchObject({ level: 'row', row: 'A' });
    await shot(page, info, '3-row');
    await back(page, info);
    await back(page, info);
    expect(await level(page)).toBe('site');
    expect(await hook(page, 'at')).toEqual({ kind: 'site' });

    // Down again, then up with the browser's back (the Android back gesture does the same).
    await goToRack(page, info, 'A02');
    expect(await level(page)).toBe('rack');
    for (let i = 0; i < 3; i++) await back(page, info, 'browser');
    expect(await hook(page, 'nav')).toEqual([{ level: 'site' }]);
    // Back from the site map leaves the game for the title screen.
    await page.goBack();
    await expect(page.getByTestId('title-screen')).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('every tappable target meets the minimum size', async ({ page }, info) => {
    const min = isTouch(info) ? 44 : 24;
    await startFreePlay(page, info);
    // On a phone the whole rack is too small to tap device by device: tapping zooms in first.
    const check = async (needSome = true) => {
      await settle(page);
      const active = (await targets(page)).filter((t) => t.active);
      if (needSome) expect(active.length).toBeGreaterThan(0);
      for (const t of active)
        expect(Math.min(t.rect.w, t.rect.h), t.id).toBeGreaterThanOrEqual(min - 0.5);
    };
    await check();
    await tapTarget(page, info, 'building:hall-a');
    await check();
    await tapTarget(page, info, 'row:A');
    await check();
    await tapTarget(page, info, 'rack:A01');
    await check(!isTouch(info));
    await tapControl(page, info, 'hud-flip');
    await check(!isTouch(info));
    // Ports only become targets once they are big enough.
    const before = await findTarget(page, 'port:a01-sw1:Ethernet1/5');
    expect(before.active).toBe(false);
    await zoomUntilActive(page, info, 'port:a01-sw1:Ethernet1/5');
    await check();
    await shot(page, info, '6-ports-zoomed');
  });

  test('info card on hover (mouse) or long-press (touch)', async ({ page }, info) => {
    test.skip(
      webkit(info.project.name),
      'Long-press needs touch input from the DevTools protocol (Chromium only).',
    );
    await startFreePlay(page, info);
    await goToRack(page, info, 'A01', 'rear');
    const port = await zoomUntilActive(page, info, 'port:a01-sw1:Ethernet1/5');
    const c = centreOf(port);
    if (isTouch(info)) {
      await longPress(page, c.x, c.y);
    } else {
      const box = await page.getByTestId('input-surface').boundingBox();
      await page.mouse.move((box?.x ?? 0) + c.x, (box?.y ?? 0) + c.y);
    }
    await expect(page.getByTestId('info-card')).toBeVisible();
    await expect(page.getByTestId('info-card')).toContainText('Ethernet1/5');
    await shot(page, info, '7-info-card');
  });

  test('patching: tap-tap, drag, and carrying a cable end between racks', async ({
    page,
  }, info) => {
    await startFreePlay(page, info);
    await goToRack(page, info, 'A01', 'rear');
    await openCart(page, info);
    await tapControl(page, info, 'bring-cart');
    expect(await hook(page, 'cartAt')).toBe('A01');

    // 1. Tap-tap: tap the first port, then the second. On a phone the cart tray closes itself
    // once something is in hand, to free the view.
    await tapControl(page, info, 'stock-cat6a-1m');
    if (isTouch(info)) await expect(page.getByTestId('cart-tray')).toBeHidden();
    expect((await hook(page, 'hand'))?.kind).toBe('lead');
    await tapTarget(page, info, 'port:a01-sw1:Ethernet1/5');
    expect((await hook(page, 'hand'))?.kind).toBe('cable-end');
    await tapTarget(page, info, 'port:a01-pp1:P05');
    expect(await hook(page, 'hand')).toBeNull();
    expect((await hook(page, 'port', 'a01-sw1:Ethernet1/5'))?.plug).not.toBeNull();
    expect((await hook(page, 'port', 'a01-pp1:P05'))?.plug).not.toBeNull();
    await shot(page, info, '8-patched-tap-tap');

    // 2. Drag from one port to the other.
    if (!webkit(info.project.name)) {
      await openCart(page, info);
      await tapControl(page, info, 'stock-cat6a-1m');
      const [a, b] = await readyPair(page, info, 'port:a01-sw1:Ethernet1/6', 'port:a01-pp1:P06');
      await drag(page, info, centreOf(a), centreOf(b));
      await settle(page);
      expect(await hook(page, 'hand')).toBeNull();
      expect((await hook(page, 'port', 'a01-pp1:P06'))?.plug).not.toBeNull();
      await shot(page, info, '9-patched-drag');
    }

    // 3. Carry: plug one end in A01, walk to A02 with the other end in hand, plug it there.
    await openCart(page, info);
    await tapControl(page, info, 'stock-cat6a-3m');
    await tapTarget(page, info, 'port:a01-sw1:Ethernet1/7');
    expect((await hook(page, 'hand'))?.kind).toBe('cable-end');
    await goToRack(page, info, 'A02', 'rear');
    expect(await hook(page, 'at')).toEqual({ kind: 'rack', rack: 'A02' });
    await expect(page.getByTestId('hand-item')).toContainText('Loose end');
    await tapTarget(page, info, 'port:a02-pp1:P07');
    expect(await hook(page, 'hand')).toBeNull();
    expect((await hook(page, 'port', 'a02-pp1:P07'))?.plug).not.toBeNull();
    // The lead runs up into the overhead tray: visible in the row view.
    await back(page, info);
    await shot(page, info, '10-carried-through-tray');
  });

  test('zoom with pinch (phone) or wheel (desktop)', async ({ page }, info) => {
    test.skip(
      webkit(info.project.name),
      'Pinch needs touch input from the DevTools protocol (Chromium only).',
    );
    await startFreePlay(page, info);
    await goToRack(page, info, 'A01', 'rear');
    const before = await hook(page, 'zoom');
    const box = await page.getByTestId('input-surface').boundingBox();
    const cx = (box?.width ?? 800) / 2;
    const cy = (box?.height ?? 400) / 2;
    if (isTouch(info)) {
      await pinch(page, cx, cy, 2.5);
    } else {
      await page.mouse.move((box?.x ?? 0) + cx, (box?.y ?? 0) + cy);
      await page.mouse.wheel(0, -600);
    }
    await settle(page);
    expect(await hook(page, 'zoom')).toBeGreaterThan(before * 1.5);
    await tapControl(page, info, 'hud-reset');
    await settle(page);
    expect(Math.abs((await hook(page, 'zoom')) - before)).toBeLessThan(1);
  });

  test('Continue after a reload returns to the same view and the same cable in hand', async ({
    page,
  }, info) => {
    await startFreePlay(page, info);
    await goToRack(page, info, 'A02', 'front');
    await openCart(page, info);
    await tapControl(page, info, 'bring-cart');
    await tapControl(page, info, 'stock-cat6a-2m');
    expect((await hook(page, 'hand'))?.kind).toBe('lead');
    // Let the 300 ms autosave land.
    await page.waitForTimeout(800);
    await page.reload();
    await expect(page.getByTestId('continue')).toBeVisible();
    await tapControl(page, info, 'continue');
    await settle(page);
    expect(await navTop(page)).toEqual({ level: 'rack', rack: 'A02', side: 'front' });
    expect((await hook(page, 'hand'))?.kind).toBe('lead');
    // Back still works after resuming.
    await back(page, info);
    expect(await level(page)).toBe('row');
  });

  test('starts offline after the first load', async ({ page, context }, info) => {
    test.skip(webkit(info.project.name), 'Playwright WebKit does not run service workers.');
    await page.goto('/');
    await expect(page.getByTestId('title-screen')).toBeVisible();
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await page.waitForFunction(
      () => navigator.serviceWorker.controller !== null || caches.keys().then((k) => k.length > 0),
    );
    await context.setOffline(true);
    await page.reload();
    await expect(page.getByTestId('title-screen')).toBeVisible();
    await tapControl(page, info, 'free-play');
    await expect(page.getByTestId('game-screen')).toBeVisible();
    await settle(page);
    await tapTarget(page, info, 'building:hall-a');
    await settle(page);
    expect(await level(page)).toBe('room');
    await context.setOffline(false);
  });

  test('keyboard only (desktop)', async ({ page }, info) => {
    test.skip(isTouch(info), 'Keyboard route runs on the desktop set-up.');
    await page.goto('/');
    await expect(page.getByTestId('title-screen')).toBeVisible();
    // Tab to "Free play" and press Enter.
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press('Tab');
      if (await page.getByTestId('free-play').evaluate((el) => el === document.activeElement))
        break;
    }
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('game-screen')).toBeVisible();
    await settle(page);
    const focused = () =>
      page.evaluate(
        () => (document.activeElement as HTMLElement | null)?.dataset['target'] ?? null,
      );
    // Tab into the target layer.
    for (let i = 0; i < 12 && (await focused()) === null; i++) await page.keyboard.press('Tab');
    expect(await focused()).toBe('building:hall-a');
    await page.keyboard.press('Enter');
    await settle(page);
    expect(await level(page)).toBe('room');
    expect(await focused()).toBe('row:A');
    await page.keyboard.press('Enter');
    await settle(page);
    expect(await level(page)).toBe('row');
    expect(await focused()).toBe('rack:A01');
    await page.keyboard.press('ArrowRight');
    expect(await focused()).toBe('rack:A02');
    await page.keyboard.press('Enter');
    await settle(page);
    expect(await navTop(page)).toEqual({ level: 'rack', rack: 'A02', side: 'front' });
    await page.keyboard.press('f');
    await settle(page);
    expect(await navTop(page)).toEqual({ level: 'rack', rack: 'A02', side: 'rear' });
    // Arrow keys reach small targets too: the view zooms so the focused one is big enough.
    await page.keyboard.press('ArrowDown');
    await settle(page);
    const id = await focused();
    expect(id).not.toBeNull();
    const t = await findTarget(page, id ?? '');
    expect(t.active).toBe(true);
    for (let i = 0; i < 3; i++) await back(page, info, 'key');
    expect(await level(page)).toBe('site');
    await press(page, info, 1, 1);
  });
});
