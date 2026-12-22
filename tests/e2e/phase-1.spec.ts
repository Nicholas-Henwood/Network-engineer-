/**
 * Phase 1 acceptance: Missions 1.1–1.3 played start to finish in 2.5D with real input, at the
 * desktop and phone set-ups.
 */
import { expect, test } from '@playwright/test';
import { act1Quiz } from '../../content/quiz/act-1';
import {
  goToRack,
  hook,
  isTouch,
  navTop,
  openCart,
  settle,
  tapControl,
  tapTarget,
} from './helpers';
import {
  choose,
  closeTool,
  command,
  importProgress,
  patch,
  portAction,
  printLeadLabel,
  resetView,
  infoAction,
  openInfo,
  openTool,
  phaseShot,
  quizAndDebrief,
  startMission,
  arrowTo,
  tabTo,
  verify,
} from './mission-helpers';

test.describe('Phase 1', () => {
  test('Mission 1.1, Rack and stack, start to finish', async ({ page }, info) => {
    await page.goto('/');
    await importProgress(page, ['0.5']);
    await startMission(page, info, '1.1');

    // Rails, then the server, at A02 U20, front to the cold aisle.
    await goToRack(page, info, 'A02', 'front');
    await openCart(page, info);
    await tapControl(page, info, 'bring-cart');
    await openCart(page, info);
    await tapControl(page, info, 'take-r:kx-rails-2u:0');
    await tapTarget(page, info, 'slot:A02:20');
    await expect.poll(() => hook(page, 'hand')).toBeNull();
    await openCart(page, info);
    await tapControl(page, info, 'take-d:srv-02');
    await tapTarget(page, info, 'slot:A02:20');
    await tapControl(page, info, 'mount-front');
    await expect
      .poll(async () => (await hook(page, 'device', 'srv-02'))?.location)
      .toMatchObject({ kind: 'rack', rack: 'A02', u: 20, side: 'front' });
    await phaseShot(page, info, '1.1-3-mounted');

    // Power: PSU1 to PDU A, PSU2 to PDU B, at the rear.
    await tapControl(page, info, 'hud-flip');
    await settle(page);
    for (const [psu, outlet] of [
      ['PSU1', 'a02-pdu-a:OUT06'],
      ['PSU2', 'a02-pdu-b:OUT06'],
    ] as const) {
      await openCart(page, info);
      await tapControl(page, info, 'stock-power-1m');
      await tapTarget(page, info, `port:srv-02:${psu}`);
      await tapTarget(page, info, `port:${outlet}`);
      await expect.poll(() => hook(page, 'hand')).toBeNull();
    }
    await phaseShot(page, info, '1.1-4-corded');

    // Power on at the front.
    await tapControl(page, info, 'hud-flip');
    await settle(page);
    await tapTarget(page, info, 'button:srv-02');
    await expect.poll(async () => (await hook(page, 'device', 'srv-02'))?.powerButton).toBe(true);

    // Label: compose it on the label maker, print, stick it on the server.
    await openTool(page, info, 'label-maker');
    await tapControl(page, info, 'label-mode-device');
    await choose(page, 'label-device-rack', 'A02');
    await choose(page, 'label-device-device', 'srv-02');
    await expect(page.getByTestId('label-text')).toHaveValue('A02-U20 SRV-02');
    await expect(page.getByTestId('label-flag')).toBeHidden();
    await tapControl(page, info, 'label-print');
    await phaseShot(page, info, '1.1-5-label-maker');
    await closeTool(page, info);
    await openInfo(page, info, 'device:srv-02');
    await infoAction(page, info, 'stick-0');
    expect(await hook(page, 'labelsOn', 'device', 'srv-02')).toEqual(['A02-U20 SRV-02']);
    await phaseShot(page, info, '1.1-6-labelled');

    // Check the work, take the quiz, read the debrief.
    expect(await verify(page, info)).toEqual({});
    const total = await quizAndDebrief(page, info, '1.1');
    expect(total).toBe(100);
    await tapControl(page, info, 'debrief-title');
    await expect(page.getByTestId('title-screen')).toBeVisible();
    await expect(page.getByTestId('mission-1.1')).toHaveAttribute('data-status', 'mastered');
    await expect(page.getByTestId('mission-1.2')).toHaveAttribute('data-status', 'open');
  });

  test('Mission 1.2, Patch it through, start to finish', async ({ page }, info) => {
    test.setTimeout(240_000);
    await page.goto('/');
    await importProgress(page, ['1.1']);
    await startMission(page, info, '1.2');

    // Certify the permanent link: main unit in A02-PP1 P05, remote in A01-PP1 P05.
    await goToRack(page, info, 'A02', 'rear');
    await portAction(page, info, 'a02-pp1:P05', 'place-main');
    await goToRack(page, info, 'A01', 'rear');
    await portAction(page, info, 'a01-pp1:P05', 'place-remote');
    await openTool(page, info, 'certifier');
    await tapControl(page, info, 'certifier-test-link');
    await expect(page.getByTestId('certifier-results').locator('li').first()).toHaveAttribute(
      'data-pass',
      'true',
    );
    await phaseShot(page, info, '1.2-3-certified');
    await tapControl(page, info, 'certifier-collect-remote');
    await closeTool(page, info);
    await goToRack(page, info, 'A02', 'rear');
    await portAction(page, info, 'a02-pp1:P05', 'collect');
    expect(await hook(page, 'certifier')).toEqual({ main: null, remote: null });

    // Patch: srv-02 to the panel in A02, then the panel to the switch in A01.
    await patch(page, info, 'cat6a-2m', 'srv-02:eth0', 'a02-pp1:P05');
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
    await goToRack(page, info, 'A01', 'rear');
    await patch(page, info, 'cat6a-0_5m', 'a01-pp1:P05', 'a01-sw1:Ethernet1/5');
    await printLeadLabel(
      page,
      info,
      [
        { rack: 'A01', device: 'a01-pp1', port: 'P05' },
        { rack: 'A01', device: 'a01-sw1', port: 'Ethernet1/5' },
      ],
      'A01-U41-P05 / A01-U42-ETH1-5',
    );
    await portAction(page, info, 'a01-pp1:P05', 'stick-0');
    await portAction(page, info, 'a01-sw1:Ethernet1/5', 'stick-0');
    await phaseShot(page, info, '1.2-4-patched');

    // Test from the server, then check the switch.
    await command(page, info, 'srv-02', 'ping -c 4 10.20.0.11', ['ping', '10.20.0.11']);
    await phaseShot(page, info, '1.2-5-ping');
    await command(page, info, 'a01-sw1', 'show interfaces status');
    await command(page, info, 'a01-sw1', 'show mac address-table');
    await phaseShot(page, info, '1.2-6-switch');
    await closeTool(page, info);

    expect(await verify(page, info)).toEqual({});
    expect(await quizAndDebrief(page, info, '1.2')).toBe(100);
  });

  test('Mission 1.3, Up but slow, start to finish', async ({ page }, info) => {
    test.setTimeout(240_000);
    await page.goto('/');
    await importProgress(page, ['1.1', '1.2']);
    await startMission(page, info, '1.3');

    // Evidence first: the switch port's counters, then a close look at the port.
    await command(page, info, 'a01-sw1', 'show interfaces Ethernet1/1');
    await phaseShot(page, info, '1.3-3-crc');
    await closeTool(page, info);
    await goToRack(page, info, 'A01', 'rear');
    await portAction(page, info, 'a01-sw1:Ethernet1/1', 'close');

    // Take the suspect lead out (both ends), test it, bin it.
    await portAction(page, info, 'srv-01:eth0', 'unplug');
    await resetView(page, info);
    await tapTarget(page, info, 'port:a01-sw1:Ethernet1/1');
    await expect.poll(async () => (await hook(page, 'hand'))?.kind).toBe('lead');
    await openTool(page, info, 'certifier');
    await tapControl(page, info, 'certifier-test-lead');
    await expect
      .poll(async () => (await hook(page, 'tests')).at(-1))
      .toMatchObject({
        pass: false,
        reason: 'split-pair',
      });
    await phaseShot(page, info, '1.3-4-split-pair');
    await closeTool(page, info);
    await tapControl(page, info, 'bin-lead');
    await expect.poll(() => hook(page, 'hand')).toBeNull();

    // A tested replacement, labelled at both ends.
    await patch(page, info, 'cat6a-2m', 'srv-01:eth0', 'a01-sw1:Ethernet1/1', true);
    await printLeadLabel(
      page,
      info,
      [
        { rack: 'A01', device: 'srv-01', port: 'eth0' },
        { rack: 'A01', device: 'a01-sw1', port: 'Ethernet1/1' },
      ],
      'A01-U20-ETH0 / A01-U42-ETH1-1',
    );
    await portAction(page, info, 'srv-01:eth0', 'stick-0');
    await portAction(page, info, 'a01-sw1:Ethernet1/1', 'stick-0');

    // Clear the counters so any new errors stand out.
    await command(page, info, 'a01-sw1', 'enable');
    await command(page, info, 'a01-sw1', 'clear counters Ethernet1/1');
    await phaseShot(page, info, '1.3-5-cleared');
    await closeTool(page, info);

    expect(await verify(page, info)).toEqual({});
    expect(await quizAndDebrief(page, info, '1.3')).toBe(100);
  });

  test('power cut mid-mission: the attempt resumes within one action', async ({
    page,
    context,
    browser,
  }, info) => {
    await page.goto('/');
    await importProgress(page, ['0.5']);
    await startMission(page, info, '1.1');
    await goToRack(page, info, 'A02', 'front');
    await openCart(page, info);
    await tapControl(page, info, 'bring-cart');
    await openCart(page, info);
    await tapControl(page, info, 'take-r:kx-rails-2u:0');
    await tapTarget(page, info, 'slot:A02:20');
    await openCart(page, info);
    await tapControl(page, info, 'take-d:srv-02');
    // The last action before the cut: the server is in hand. Give the 300 ms autosave a moment,
    // then kill the tab outright (no unload, no pagehide, no chance to save).
    await page.waitForTimeout(600);
    // What is on disk at this instant is all that survives: no unload or pagehide runs.
    const state = await context.storageState({ indexedDB: true });
    const u = info.project.use;
    const fresh = await browser.newContext({
      storageState: state,
      ...(u.viewport ? { viewport: u.viewport } : {}),
      ...(u.userAgent ? { userAgent: u.userAgent } : {}),
      hasTouch: u.hasTouch ?? false,
      isMobile: u.isMobile ?? false,
      deviceScaleFactor: u.deviceScaleFactor ?? 1,
      baseURL: u.baseURL ?? 'http://127.0.0.1:4174',
    });
    const again = await fresh.newPage();
    await again.goto('/');
    await expect(again.getByTestId('continue')).toContainText('Rack and stack');
    await tapControl(again, info, 'continue');
    await settle(again);
    expect(await hook(again, 'phase')).toBe('do');
    expect(await navTop(again)).toEqual({ level: 'rack', rack: 'A02', side: 'front' });
    expect(await hook(again, 'hand')).toEqual({ kind: 'device', device: 'srv-02' });
    expect(await hook(again, 'cartAt')).toBe('A02');
    await phaseShot(again, info, 'power-cut-resumed');
    await fresh.close();
  });

  test('Mission 1.1 with the keyboard only (desktop)', async ({ page }, info) => {
    test.skip(isTouch(info), 'Keyboard route runs on the desktop set-up.');
    // Tabbing passes every mission before 1.1 and every item of the cart's stock: it takes time.
    test.setTimeout(240_000);
    await page.goto('/');
    await expect(page.getByTestId('title-screen')).toBeVisible();
    await importProgress(page, ['0.5']);
    await tabTo(page, 'mission-1.1');
    await expect(page.getByTestId('mission-briefing')).toBeVisible();
    await tabTo(page, 'mission-next');
    await expect(page.getByTestId('mission-learn')).toBeVisible();
    await tabTo(page, 'mission-next');
    await expect.poll(() => hook(page, 'phase')).toBe('do');
    await settle(page);

    await arrowTo(page, 'building:hall-a');
    await page.keyboard.press('Enter');
    await arrowTo(page, 'row:A');
    await page.keyboard.press('Enter');
    await arrowTo(page, 'rack:A02');
    await page.keyboard.press('Enter');
    await settle(page);
    expect(await navTop(page)).toEqual({ level: 'rack', rack: 'A02', side: 'front' });

    await tabTo(page, 'bring-cart');
    await tabTo(page, 'take-r:kx-rails-2u:0');
    await arrowTo(page, 'slot:A02:20');
    await page.keyboard.press('Enter');
    await expect.poll(() => hook(page, 'hand')).toBeNull();
    await tabTo(page, 'take-d:srv-02');
    await arrowTo(page, 'slot:A02:20');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('mount-front')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect
      .poll(async () => (await hook(page, 'device', 'srv-02'))?.location)
      .toMatchObject({ kind: 'rack', u: 20, side: 'front' });

    await page.keyboard.press('f');
    await settle(page);
    for (const [psu, outlet] of [
      ['PSU1', 'a02-pdu-a:OUT06'],
      ['PSU2', 'a02-pdu-b:OUT06'],
    ] as const) {
      await tabTo(page, 'stock-power-1m');
      await arrowTo(page, `port:srv-02:${psu}`);
      await page.keyboard.press('Enter');
      await arrowTo(page, `port:${outlet}`);
      await page.keyboard.press('Enter');
      await expect.poll(() => hook(page, 'hand')).toBeNull();
    }
    await page.keyboard.press('f');
    await settle(page);
    await arrowTo(page, 'button:srv-02');
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await hook(page, 'device', 'srv-02'))?.powerButton).toBe(true);

    await tabTo(page, 'tool-label-maker');
    await tabTo(page, 'label-mode-device');
    await tabTo(page, 'label-device-rack', false);
    await page.keyboard.type('A02');
    await tabTo(page, 'label-device-device', false);
    await page.keyboard.type('U20');
    await expect(page.getByTestId('label-text')).toHaveValue('A02-U20 SRV-02');
    await tabTo(page, 'label-print');
    await tabTo(page, 'tool-close');
    await arrowTo(page, 'device:srv-02');
    await page.keyboard.press('i');
    await expect(page.getByTestId('info-card')).toBeVisible();
    await expect(page.getByTestId('info-card').locator('[data-action="stick-0"]')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect.poll(() => hook(page, 'labelsOn', 'device', 'srv-02')).toEqual(['A02-U20 SRV-02']);

    await tabTo(page, 'tool-tablet');
    await tabTo(page, 'verify');
    await expect(page.getByTestId('mission-verify')).toBeVisible();
    expect((await hook(page, 'run'))?.results?.every((r) => r.pass)).toBe(true);
    await tabTo(page, 'to-quiz');
    await expect(page.getByTestId('mission-quiz')).toBeVisible();
    for (const item of (await hook(page, 'run'))?.quiz.items ?? []) {
      const q = act1Quiz.find((x) => x.id === item);
      await tabTo(page, `quiz-${item}-${q?.answer ?? 'a'}`);
    }
    await tabTo(page, 'quiz-finish');
    await expect(page.getByTestId('mission-debrief')).toBeVisible();
    expect((await hook(page, 'run'))?.score?.total).toBe(100);
    await phaseShot(page, info, '1.1-keyboard-debrief');
  });
});
