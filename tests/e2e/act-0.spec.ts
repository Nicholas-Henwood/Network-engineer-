/** Act 0 played start to finish in 2.5D with real input, at the desktop and phone set-ups. */
import { expect, test } from '@playwright/test';
import { goToRack, hook, isTouch, openCart, settle, tapControl, tapTarget } from './helpers';
import {
  answerPoint,
  closeTool,
  goToRoom,
  hearMentor,
  importProgress,
  infoAction,
  openInfo,
  openTool,
  phaseShot,
  portAction,
  quizAndDebrief,
  resetView,
  startMission,
  verify,
} from './mission-helpers';

test.describe('Act 0', () => {
  test('Mission 0.1, Badge in', async ({ page }, info) => {
    await page.goto('/');
    await phaseShot(page, info, '0.0-title');
    await startMission(page, info, '0.1');
    await phaseShot(page, info, '0.1-3-site');
    await goToRoom(page, info, 'security');
    await phaseShot(page, info, '0.1-4-security');
    await answerPoint(page, info, 'badge-desk', 'own-id', '0.1-5-badge');
    await answerPoint(page, info, 'visitor-log', 'full');
    await answerPoint(page, info, 'courier', 'report');
    await answerPoint(page, info, 'mantrap', 'one-at-a-time');
    await hearMentor(page, info);
    await answerPoint(page, info, 'escort', 'stay-together');
    await phaseShot(page, info, '0.1-6-done');
    expect(await verify(page, info)).toEqual({});
    expect(await quizAndDebrief(page, info, '0.1')).toBe(100);
  });

  test('Mission 0.2, Safe hands', async ({ page }, info) => {
    await page.goto('/');
    await importProgress(page, ['0.1']);
    await startMission(page, info, '0.2');
    await openTool(page, info, 'esd-strap');
    await phaseShot(page, info, '0.2-3-strap');
    await tapControl(page, info, 'strap-toggle');
    await closeTool(page, info);
    await hearMentor(page, info);
    await goToRoom(page, info, 'hall-a');
    await phaseShot(page, info, '0.2-4-hall');
    await answerPoint(page, info, 'chassis', 'two-people', '0.2-5-chassis');
    await answerPoint(page, info, 'fire-panel', 'leave');
    await answerPoint(page, info, 'coffee', 'remove');
    await goToRack(page, info, 'A01', 'rear');
    await portAction(page, info, 'srv-01:PSU2', 'unplug');
    await phaseShot(page, info, '0.2-6-psu-out');
    await portAction(page, info, 'srv-01:PSU2', 'swap-psu');
    await hearMentor(page, info);
    await resetView(page, info);
    await tapTarget(page, info, 'port:srv-01:PSU2');
    await expect.poll(() => hook(page, 'hand')).toBeNull();
    expect(await verify(page, info)).toEqual({});
    expect(await quizAndDebrief(page, info, '0.2')).toBe(100);
  });

  test('Mission 0.3, The tour', async ({ page }, info) => {
    await page.goto('/');
    await importProgress(page, ['0.2']);
    await startMission(page, info, '0.3');
    await goToRoom(page, info, 'hall-a');
    await tapControl(page, info, 'hud-overlay');
    await tapControl(page, info, 'hud-overlay');
    await expect(page.getByTestId('legend-zones')).toBeVisible();
    await hearMentor(page, info);
    await phaseShot(page, info, '0.3-3-zones');
    for (const id of ['entrance', 'mda', 'hda', 'eda']) await answerPoint(page, info, id, id);
    await hearMentor(page, info);
    await phaseShot(page, info, '0.3-4-named');
    await goToRoom(page, info, 'noc');
    await phaseShot(page, info, '0.3-5-noc');
    await answerPoint(page, info, 'noc', 'noc');
    expect(await verify(page, info)).toEqual({});
    expect(await quizAndDebrief(page, info, '0.3')).toBe(100);
  });

  test('Mission 0.4, Hot and cold', async ({ page }, info) => {
    await page.goto('/');
    await importProgress(page, ['0.3']);
    await startMission(page, info, '0.4');
    await goToRoom(page, info, 'hall-a');
    await tapControl(page, info, 'hud-overlay');
    await expect(page.getByTestId('legend-air')).toBeVisible();
    await hearMentor(page, info);
    await phaseShot(page, info, '0.4-3-warm');
    await answerPoint(page, info, 'cold-aisle', 'backwards');
    await goToRack(page, info, 'A02', 'front');
    await phaseShot(page, info, '0.4-4-front');
    await openCart(page, info);
    await tapControl(page, info, 'bring-cart');
    // The open tray covers the bottom of the rack on a phone, where the PDU outlets are.
    if (isTouch(info)) await tapControl(page, info, 'cart-toggle');

    // Cords out: the server's end at the front, the PDU's end at the rear.
    for (const [psu, outlet] of [
      ['PSU1', 'a02-pdu-a:OUT06'],
      ['PSU2', 'a02-pdu-b:OUT06'],
    ] as const) {
      await portAction(page, info, `lab-01:${psu}`, 'unplug');
      await tapControl(page, info, 'hud-flip');
      await settle(page);
      await resetView(page, info);
      await tapTarget(page, info, `port:${outlet}`);
      await expect.poll(async () => (await hook(page, 'hand'))?.kind).toBe('lead');
      await tapControl(page, info, 'put-back');
      await expect.poll(() => hook(page, 'hand')).toBeNull();
      await tapControl(page, info, 'hud-flip');
      await settle(page);
    }
    await resetView(page, info);
    await openInfo(page, info, 'device:lab-01');
    await infoAction(page, info, 'remove');
    await hearMentor(page, info);
    await resetView(page, info);
    await tapTarget(page, info, 'slot:A02:20');
    await tapControl(page, info, 'mount-front');
    await hearMentor(page, info);
    await openCart(page, info);
    await tapControl(page, info, 'take-d:spare-blank');
    await tapTarget(page, info, 'slot:A02:22');
    await expect.poll(() => hook(page, 'hand')).toBeNull();
    await phaseShot(page, info, '0.4-5-closed');

    await tapControl(page, info, 'hud-flip');
    await settle(page);
    for (const [psu, outlet] of [
      ['PSU1', 'a02-pdu-a:OUT06'],
      ['PSU2', 'a02-pdu-b:OUT06'],
    ] as const) {
      await openCart(page, info);
      await tapControl(page, info, 'stock-power-1m');
      await resetView(page, info);
      await tapTarget(page, info, `port:lab-01:${psu}`);
      await resetView(page, info);
      await tapTarget(page, info, `port:${outlet}`);
      await expect.poll(() => hook(page, 'hand')).toBeNull();
    }
    expect(await verify(page, info)).toEqual({});
    expect(await quizAndDebrief(page, info, '0.4')).toBe(100);
  });

  test('Mission 0.5, Lights flicker', async ({ page }, info) => {
    await page.goto('/');
    await importProgress(page, ['0.4']);
    await startMission(page, info, '0.5');
    await goToRoom(page, info, 'plant');
    await phaseShot(page, info, '0.5-3-plant');
    await answerPoint(page, info, 'panel', 'watch');
    await expect(page.getByTestId('mentor')).toBeVisible();
    await phaseShot(page, info, '0.5-4-battery');
    await hearMentor(page, info);
    await answerPoint(page, info, 'who-carried', 'ups');
    await hearMentor(page, info);
    await answerPoint(page, info, 'ats-job', 'ats');
    await expect(page.getByTestId('mentor')).toContainText('ATS', { timeout: 40_000 });
    await phaseShot(page, info, '0.5-5-generator');
    await hearMentor(page, info);
    await answerPoint(page, info, 'board', 'report');
    await answerPoint(page, info, 'allowed', 'rack-pdu');
    await answerPoint(page, info, 'radio', 'wait-then-back');
    await hearMentor(page, info);
    expect(await verify(page, info)).toEqual({});
    expect(await quizAndDebrief(page, info, '0.5')).toBe(100);
  });
});
