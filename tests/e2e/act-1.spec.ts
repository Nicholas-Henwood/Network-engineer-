/**
 * Missions 1.4–1.6 played start to finish in the browser, at every set-up. (1.1–1.3 are in
 * phase-1.spec.ts.)
 */
import { expect, test } from '@playwright/test';
import { goToRack, hook, tapControl, tapTarget } from './helpers';
import {
  answerPoint,
  closeTool,
  command,
  goToRoom,
  importProgress,
  patch,
  phaseShot,
  portAction,
  printLeadLabel,
  quizAndDebrief,
  resetView,
  startMission,
  verify,
} from './mission-helpers';

test.describe('Act 1, missions 1.4–1.6', () => {
  test('Mission 1.4, Layer by layer', async ({ page }, info) => {
    await page.goto('/');
    await importProgress(page, ['1.3']);
    await startMission(page, info, '1.4');
    await goToRoom(page, info, 'noc');
    await phaseShot(page, info, '1.4-3-whiteboard');
    const right = [
      ['no-light', 'l1'],
      ['crc', 'l2'],
      ['mac', 'l2'],
      ['ping', 'l3'],
      ['port', 'l4'],
      ['page', 'l7'],
    ] as const;
    for (const [point, option] of right)
      await answerPoint(page, info, point, option, point === 'crc' ? '1.4-4-crc' : undefined);
    await answerPoint(page, info, 'tcpip', 'application');
    expect(await verify(page, info)).toEqual({});
    expect(await quizAndDebrief(page, info, '1.4')).toBe(100);
  });

  test('Mission 1.5, Cable audit', async ({ page }, info) => {
    await page.goto('/');
    await importProgress(page, ['1.4']);
    await startMission(page, info, '1.5');
    await goToRoom(page, info, 'hall-a');
    await answerPoint(page, info, 'notice', 'tell', '1.5-3-notice');

    // The lead to nowhere in A01.
    await goToRack(page, info, 'A01', 'rear');
    await phaseShot(page, info, '1.5-4-orphan');
    await portAction(page, info, 'a01-sw1:Ethernet1/12', 'unplug');
    await expect.poll(async () => (await hook(page, 'hand'))?.kind).toBe('lead');
    await tapControl(page, info, 'bin-lead');
    await expect.poll(() => hook(page, 'hand')).toBeNull();

    // srv-02's long, unlabelled lead in A02: out, and a tested 2 m lead in its place.
    await goToRack(page, info, 'A02', 'rear');
    await portAction(page, info, 'srv-02:eth0', 'unplug');
    await resetView(page, info);
    await tapTarget(page, info, 'port:a02-pp1:P05');
    await expect.poll(async () => (await hook(page, 'hand'))?.kind).toBe('lead');
    await tapControl(page, info, 'bin-lead');
    await patch(page, info, 'cat6a-2m', 'srv-02:eth0', 'a02-pp1:P05', true);
    await printLeadLabel(
      page,
      info,
      [
        { rack: 'A02', device: 'srv-02', port: 'eth0' },
        { rack: 'A02', device: 'a02-pp1', port: 'P05' },
      ],
      'A02-U20-ETH0 / A02-U42-P05',
    );
    await portAction(page, info, 'srv-02:eth0', 'stick-0');
    await portAction(page, info, 'a02-pp1:P05', 'stick-0');
    await phaseShot(page, info, '1.5-5-relabelled');
    await command(page, info, 'srv-02', 'ping -c 4 10.20.0.11', ['ping', '10.20.0.11']);
    await closeTool(page, info);
    expect(await verify(page, info)).toEqual({});
    expect(await quizAndDebrief(page, info, '1.5')).toBe(100);
  });

  test('Mission 1.6, Two languages', async ({ page }, info) => {
    await page.goto('/');
    await importProgress(page, ['1.5']);
    await startMission(page, info, '1.6');
    await goToRoom(page, info, 'hall-a');
    await phaseShot(page, info, '1.6-3-hall');
    const right = [
      ['eni', 'entrance'],
      ['md', 'mda'],
      ['zd', 'hda'],
      ['eo', 'eda'],
      ['class', 'cat6a'],
      ['pl', 'same'],
    ] as const;
    for (const [point, option] of right)
      await answerPoint(page, info, point, option, point === 'class' ? '1.6-4-class' : undefined);
    expect(await verify(page, info)).toEqual({});
    expect(await quizAndDebrief(page, info, '1.6')).toBe(100);
  });
});
