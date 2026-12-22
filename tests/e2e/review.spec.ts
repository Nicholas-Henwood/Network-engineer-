/** A review shift, played from the title screen to its score, at every set-up. */
import { expect, test } from '@playwright/test';
import { goToRack, hook, settle, tapControl, tapTarget } from './helpers';
import {
  closeTool,
  hearMentor,
  importProgress,
  openTool,
  phaseShot,
  portAction,
  resetView,
  verify,
} from './mission-helpers';

const ACTS_0_AND_1 = ['0.1', '0.2', '0.3', '0.4', '0.5', '1.1', '1.2', '1.3', '1.4', '1.5', '1.6'];

test('Review shift: a failed power supply, hot-swapped', async ({ page }, info) => {
  test.setTimeout(180_000);
  await page.goto('/');
  await importProgress(page, ACTS_0_AND_1);
  await expect(page.getByTestId('review-shift')).toBeVisible();
  await phaseShot(page, info, 'review-1-title');
  await tapControl(page, info, 'start-review');
  await expect(page.getByTestId('mission-briefing')).toBeVisible();
  await phaseShot(page, info, 'review-2-briefing');
  while ((await hook(page, 'phase')) !== 'do') {
    await tapControl(page, info, 'mission-next');
    await page.waitForTimeout(100);
  }
  await settle(page);
  await openTool(page, info, 'esd-strap');
  await tapControl(page, info, 'strap-toggle');
  await closeTool(page, info);
  await hearMentor(page, info);
  await goToRack(page, info, 'A02', 'rear');
  await portAction(page, info, 'srv-02:PSU1', 'unplug');
  await portAction(page, info, 'srv-02:PSU1', 'swap-psu');
  await hearMentor(page, info);
  await resetView(page, info);
  await tapTarget(page, info, 'port:srv-02:PSU1');
  await expect.poll(() => hook(page, 'hand')).toBeNull();
  expect(await verify(page, info)).toEqual({});
  await tapControl(page, info, 'review-finish');
  await expect(page.getByTestId('score-total')).toBeVisible();
  await phaseShot(page, info, 'review-3-score');
  expect(await page.getByTestId('score-total').textContent()).toContain('100');
});
