/** Act 2 (fibre) played start to finish in the browser, at every set-up. */
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { goToRack, hook, openCart, tapControl, tapTarget } from './helpers';
import {
  closeTool,
  command,
  importProgress,
  infoAction,
  openInfo,
  openTool,
  patch,
  phaseShot,
  portAction,
  printLeadLabel,
  quizAndDebrief,
  resetView,
  startMission,
  verify,
} from './mission-helpers';

const rackOf = (port: string) => (port.startsWith('a01') ? 'A01' : 'A02');

/** Take a transceiver from the cart and fit it in a cage. */
async function fitOptic(page: Page, info: TestInfo, port: string, model = 'kx-10g-sr') {
  await goToRack(page, info, rackOf(port), 'rear');
  await openCart(page, info);
  if (await page.getByTestId('bring-cart').isVisible()) {
    await tapControl(page, info, 'bring-cart');
    await openCart(page, info);
  }
  await tapControl(page, info, `stock-${model}`);
  await resetView(page, info);
  await tapTarget(page, info, `port:${port}`);
  await expect.poll(() => hook(page, 'hand')).toBeNull();
}

/** Unplug a lead at both ends, so the whole lead is in hand. */
async function holdLead(page: Page, info: TestInfo, a: string, b: string) {
  await goToRack(page, info, rackOf(a), 'rear');
  await portAction(page, info, a, 'unplug');
  await resetView(page, info);
  await tapTarget(page, info, `port:${b}`);
  await expect.poll(async () => (await hook(page, 'hand'))?.kind).toBe('lead');
}

/** Scope both ends of the lead in hand, cleaning until each one passes. */
async function inspectAndClean(page: Page, info: TestInfo, picture?: string) {
  for (const end of ['a', 'b']) {
    for (let i = 0; i < 4; i++) {
      await openTool(page, info, 'scope');
      await tapControl(page, info, `scope-${end}`);
      const result = page.getByTestId(`scope-result-${end}`);
      await expect(result).toBeVisible();
      if (picture && end === 'a' && i === 0) await phaseShot(page, info, picture);
      if ((await result.getAttribute('data-pass')) === 'true') break;
      await closeTool(page, info);
      await openTool(page, info, 'cleaner');
      await tapControl(page, info, `clean-${end}`);
      await closeTool(page, info);
    }
    await closeTool(page, info);
  }
}

/** Scope one end of the lead in hand; it must already be clean. */
async function scopeClean(page: Page, info: TestInfo, end: 'a' | 'b') {
  await openTool(page, info, 'scope');
  await tapControl(page, info, `scope-${end}`);
  await expect(page.getByTestId(`scope-result-${end}`)).toHaveAttribute('data-pass', 'true');
  await closeTool(page, info);
}

/** Take a lead out at both ends, clean and inspect it, and plug it back. */
async function service(page: Page, info: TestInfo, a: string, b: string) {
  await holdLead(page, info, a, b);
  await inspectAndClean(page, info);
  await plugBack(page, info, a, b);
}

/** Put a port back in: tap it with its loose end in hand. */
async function plugIn(page: Page, info: TestInfo, port: string) {
  await resetView(page, info);
  await tapTarget(page, info, `port:${port}`);
  await expect.poll(() => hook(page, 'hand')).toBeNull();
}

/** Plug the lead in hand back in: first end, then the second. */
async function plugBack(page: Page, info: TestInfo, a: string, b: string) {
  await resetView(page, info);
  await tapTarget(page, info, `port:${a}`);
  await resetView(page, info);
  await tapTarget(page, info, `port:${b}`);
  await expect.poll(() => hook(page, 'hand')).toBeNull();
}

test.describe('Act 2: fibre', () => {
  test('Mission 2.1, Light match', async ({ page }, info) => {
    test.setTimeout(240_000);
    await page.goto('/');
    await importProgress(page, ['1.6']);
    await startMission(page, info, '2.1');
    await fitOptic(page, info, 'a01-sw1:Ethernet1/49');
    await phaseShot(page, info, '2.1-3-optic');
    await patch(page, info, 'om4-1m', 'a01-sw1:Ethernet1/49', 'a01-fp1:F01');
    await printLeadLabel(
      page,
      info,
      [
        { rack: 'A01', device: 'a01-sw1', port: 'Ethernet1/49' },
        { rack: 'A01', device: 'a01-fp1', port: 'F01' },
      ],
      'A01-U42-ETH1-49 / A01-U40-F01',
    );
    await portAction(page, info, 'a01-sw1:Ethernet1/49', 'stick-0');
    await portAction(page, info, 'a01-fp1:F01', 'stick-0');
    await fitOptic(page, info, 'a02-sw1:Ethernet1/49');
    await patch(page, info, 'om4-1m', 'a02-sw1:Ethernet1/49', 'a02-fp1:F01');
    await printLeadLabel(
      page,
      info,
      [
        { rack: 'A02', device: 'a02-sw1', port: 'Ethernet1/49' },
        { rack: 'A02', device: 'a02-fp1', port: 'F01' },
      ],
      'A02-U41-ETH1-49 / A02-U40-F01',
    );
    await portAction(page, info, 'a02-sw1:Ethernet1/49', 'stick-0');
    await portAction(page, info, 'a02-fp1:F01', 'stick-0');
    await phaseShot(page, info, '2.1-4-patched');
    await command(page, info, 'a01-sw1', 'show interfaces transceiver');
    await phaseShot(page, info, '2.1-5-levels');
    await closeTool(page, info);
    expect(await verify(page, info)).toEqual({});
    expect(await quizAndDebrief(page, info, '2.1')).toBe(100);
  });

  test('Mission 2.2, Clean, inspect, prove it', async ({ page }, info) => {
    test.setTimeout(300_000);
    await page.goto('/');
    await importProgress(page, ['2.1']);
    await startMission(page, info, '2.2');
    await command(page, info, 'a01-sw1', 'show interfaces transceiver');
    await closeTool(page, info);
    const leads = [
      ['a01-sw1:Ethernet1/49', 'a01-fp1:F01'],
      ['a02-sw1:Ethernet1/49', 'a02-fp1:F01'],
    ] as const;
    for (const [i, [a, b]] of leads.entries()) {
      await holdLead(page, info, a, b);
      await inspectAndClean(page, info, i === 0 ? '2.2-3-scope' : undefined);
      await plugBack(page, info, a, b);
    }
    // Loss test: source at A01-SW1's end, meter at A02-SW1's.
    await goToRack(page, info, 'A01', 'rear');
    await portAction(page, info, 'a01-sw1:Ethernet1/49', 'unplug');
    await openTool(page, info, 'light-meter');
    await tapControl(page, info, 'light-source-a');
    await closeTool(page, info);
    await goToRack(page, info, 'A02', 'rear');
    await portAction(page, info, 'a02-sw1:Ethernet1/49', 'unplug');
    await openTool(page, info, 'light-meter');
    await tapControl(page, info, 'light-meter-a');
    await tapControl(page, info, 'test-loss');
    await expect(page.getByTestId('light-results')).toBeVisible();
    await phaseShot(page, info, '2.2-4-loss');
    await tapControl(page, info, 'light-collect-meter');
    await closeTool(page, info);
    await resetView(page, info);
    await tapTarget(page, info, 'port:a02-sw1:Ethernet1/49');
    await goToRack(page, info, 'A01', 'rear');
    await openTool(page, info, 'light-meter');
    await tapControl(page, info, 'light-collect-source');
    await closeTool(page, info);
    await resetView(page, info);
    await tapTarget(page, info, 'port:a01-sw1:Ethernet1/49');
    await expect.poll(() => hook(page, 'hand')).toBeNull();
    await command(page, info, 'a01-sw1', 'enable');
    await command(page, info, 'a01-sw1', 'clear counters ethernet 1/49');
    await closeTool(page, info);
    expect(await verify(page, info)).toEqual({});
    expect(await quizAndDebrief(page, info, '2.2')).toBe(100);
  });

  test('Mission 2.3, Crossed wires', async ({ page }, info) => {
    test.setTimeout(300_000);
    await page.goto('/');
    await importProgress(page, ['2.2']);
    await startMission(page, info, '2.3');
    await command(page, info, 'a01-sw1', 'show interfaces transceiver');
    await closeTool(page, info);
    await service(page, info, 'a01-sw1:Ethernet1/50', 'a01-fp1:F02');
    // Red light in at A01-SW1's end of the run, out at A02-SW1's.
    await goToRack(page, info, 'A01', 'rear');
    await portAction(page, info, 'a01-sw1:Ethernet1/50', 'unplug');
    await openTool(page, info, 'light-meter');
    await tapControl(page, info, 'light-source-a');
    await closeTool(page, info);
    await goToRack(page, info, 'A02', 'rear');
    await portAction(page, info, 'a02-sw1:Ethernet1/50', 'unplug');
    await openTool(page, info, 'light-meter');
    await tapControl(page, info, 'light-meter-a');
    await tapControl(page, info, 'test-vfl');
    await expect(page.getByTestId('light-results')).toBeVisible();
    await phaseShot(page, info, '2.3-3-red-light');
    await closeTool(page, info);
    // The light comes out of the wrong fibre: turn the clip on the panel end over.
    await portAction(page, info, 'a02-fp1:F02', 'unplug');
    await scopeClean(page, info, 'b');
    await openTool(page, info, 'light-meter');
    await tapControl(page, info, 'flip-b');
    await closeTool(page, info);
    await plugIn(page, info, 'a02-fp1:F02');
    await openTool(page, info, 'light-meter');
    await tapControl(page, info, 'test-vfl');
    await phaseShot(page, info, '2.3-4-crossed');
    await tapControl(page, info, 'light-collect-meter');
    await closeTool(page, info);
    await plugIn(page, info, 'a02-sw1:Ethernet1/50');
    await goToRack(page, info, 'A01', 'rear');
    await openTool(page, info, 'light-meter');
    await tapControl(page, info, 'light-collect-source');
    await closeTool(page, info);
    await plugIn(page, info, 'a01-sw1:Ethernet1/50');
    // The switch end at A02 went straight into the meter: inspect it too.
    await goToRack(page, info, 'A02', 'rear');
    await portAction(page, info, 'a02-sw1:Ethernet1/50', 'unplug');
    await scopeClean(page, info, 'a');
    await plugIn(page, info, 'a02-sw1:Ethernet1/50');
    expect(await verify(page, info)).toEqual({});
    expect(await quizAndDebrief(page, info, '2.3')).toBe(100);
  });

  test('Mission 2.4, Dying optic', async ({ page }, info) => {
    test.setTimeout(300_000);
    await page.goto('/');
    await importProgress(page, ['2.3']);
    await startMission(page, info, '2.4');
    await command(page, info, 'a02-sw1', 'show interfaces transceiver');
    await phaseShot(page, info, '2.4-3-tx-low');
    await closeTool(page, info);
    const B = 'a02-sw1:Ethernet1/49';
    await goToRack(page, info, 'A02', 'rear');
    await portAction(page, info, B, 'unplug');
    // The loose end is still in hand, so a tap would plug it back: hover or long-press instead.
    await resetView(page, info);
    await openInfo(page, info, `port:${B}`);
    await infoAction(page, info, 'remove-optic');
    await expect.poll(async () => (await hook(page, 'hand'))?.kind).toBe('optic');
    await tapControl(page, info, 'bin-lead');
    await fitOptic(page, info, B);
    // The lead hung from the panel: take it from there, inspect it and plug it back.
    await portAction(page, info, 'a02-fp1:F01', 'unplug');
    await expect.poll(async () => (await hook(page, 'hand'))?.kind).toBe('lead');
    await inspectAndClean(page, info);
    await plugBack(page, info, B, 'a02-fp1:F01');
    await service(page, info, 'a01-sw1:Ethernet1/49', 'a01-fp1:F01');
    await command(page, info, 'a01-sw1', 'enable');
    await command(page, info, 'a01-sw1', 'clear counters ethernet 1/49');
    await closeTool(page, info);
    expect(await verify(page, info)).toEqual({});
    expect(await quizAndDebrief(page, info, '2.4')).toBe(100);
  });
});
