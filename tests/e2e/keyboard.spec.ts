/**
 * One mission from each of Acts 0, 2 and 3 with the keyboard alone (Act 1's is in
 * phase-1.spec.ts): Tab and Enter for controls, arrow keys and Enter for the game view, I for an
 * info card, F to flip, Esc to leave the terminal, close a tool or go up a level.
 */
import { expect, test, type Page } from '@playwright/test';
import { act0Quiz } from '../../content/quiz/act-0';
import { act2Quiz } from '../../content/quiz/act-2';
import { act3Quiz } from '../../content/quiz/act-3';
import type { QuizItem } from '../../content/schema';
import { hook, isTouch, navTop, settle } from './helpers';
import { arrowTo, importProgress, phaseShot, tabTo } from './mission-helpers';

test.beforeEach(({ page: _page }, info) => {
  test.skip(isTouch(info), 'Keyboard runs use the desktop set-up.');
});

/** Start a mission from the title screen. */
async function start(page: Page, id: string) {
  await tabTo(page, `mission-${id}`);
  await expect(page.getByTestId('mission-briefing')).toBeVisible();
  while ((await hook(page, 'phase')) !== 'do') {
    await tabTo(page, 'mission-next');
    await page.waitForTimeout(100);
  }
  await settle(page);
}

/** Close the mentor's line if one is showing. */
async function hearMentor(page: Page) {
  if (await page.getByTestId('mentor-ok').isVisible()) {
    await tabTo(page, 'mentor-ok');
    await expect(page.getByTestId('mentor')).toBeHidden();
  }
}

/** Go up with Esc until the view is at this level. */
async function upTo(page: Page, level: string) {
  for (let i = 0; i < 6 && (await navTop(page))['level'] !== level; i++) {
    await page.keyboard.press('Escape');
    await settle(page);
  }
  expect((await navTop(page))['level']).toBe(level);
}

/** From anywhere, to a rack in row A of hall A, facing this side. */
async function toRack(page: Page, rack: string, side: 'front' | 'rear') {
  const top = await navTop(page);
  if (top['level'] !== 'rack' || top['rack'] !== rack) {
    if (top['level'] === 'site' || top['level'] === 'room') {
      if (top['level'] === 'site') {
        await arrowTo(page, 'building:hall-a');
        await page.keyboard.press('Enter');
      }
      await arrowTo(page, 'row:A');
      await page.keyboard.press('Enter');
    } else await upTo(page, 'row');
    await arrowTo(page, `rack:${rack}`);
    await page.keyboard.press('Enter');
    await settle(page);
  }
  if ((await navTop(page))['side'] !== side) {
    await page.keyboard.press('f');
    await settle(page);
  }
  expect(await navTop(page)).toMatchObject({ level: 'rack', rack, side });
}

/** Enter on a target in the game view: what a tap does. */
async function press(page: Page, id: string) {
  await arrowTo(page, id);
  await page.keyboard.press('Enter');
  await settle(page);
}

/** I on a target opens its card; Tab to an action and press Enter. */
async function cardAction(page: Page, id: string, action: string) {
  await arrowTo(page, id);
  await page.keyboard.press('i');
  await expect(page.getByTestId('info-card')).toBeVisible();
  for (let i = 0; i < 20; i++) {
    const on = await page.evaluate(
      () => (document.activeElement as HTMLElement | null)?.dataset['action'] ?? null,
    );
    if (on === action) break;
    await page.keyboard.press('Tab');
  }
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('info-card')).toBeHidden();
}

/** Open a tool, press its controls in turn, close it with Esc. */
async function useTool(page: Page, tool: string, ...controls: string[]) {
  await tabTo(page, `tool-${tool}`);
  for (const c of controls) await tabTo(page, c);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('tool-close')).toBeHidden();
}

/** Type lines into a device's terminal; Esc goes back to its tab, a second Esc shuts the laptop. */
async function terminal(page: Page, device: string, ...lines: string[]) {
  const before = (await hook(page, 'commands')).length;
  await tabTo(page, 'tool-laptop');
  // The laptop reopens on the last terminal, with the typing focus in it: Esc steps out to its
  // tab, then Tab or Shift+Tab along the device tabs.
  await page.waitForTimeout(300);
  if (await page.evaluate(() => document.activeElement?.closest('[data-testid="xterm"]') != null)) {
    await page.keyboard.press('Escape');
    const want = `term-host-${device}`;
    for (let i = 0; i < 20; i++) {
      const [at, to] = await page.evaluate((id) => {
        const tabs = [...document.querySelectorAll<HTMLElement>('[role="tab"]')];
        return [
          tabs.indexOf(document.activeElement as HTMLElement),
          tabs.findIndex((t) => t.dataset['testid'] === id),
        ];
      }, want);
      if (at === to) break;
      await page.keyboard.press(to > at ? 'Tab' : 'Shift+Tab');
    }
    await expect(page.getByTestId(want)).toBeFocused();
    await page.keyboard.press('Enter');
  } else await tabTo(page, `term-host-${device}`);
  await expect(page.getByTestId('xterm')).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          document.activeElement?.closest('[data-testid="xterm"]') !== null &&
          document.activeElement?.tagName === 'TEXTAREA',
      ),
    )
    .toBe(true);
  for (const line of lines) {
    await page.keyboard.type(line);
    await page.keyboard.press('Enter');
  }
  await expect
    .poll(async () => (await hook(page, 'commands')).length)
    .toBeGreaterThanOrEqual(before + lines.length);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId(`term-host-${device}`)).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('xterm')).toBeHidden();
}

/** Scope an end of the lead in hand, cleaning it until it passes. */
async function inspect(page: Page, end: 'a' | 'b') {
  for (let i = 0; i < 4; i++) {
    await tabTo(page, 'tool-scope');
    await tabTo(page, `scope-${end}`);
    await expect(page.getByTestId(`scope-result-${end}`)).toBeVisible();
    const pass =
      (await page.getByTestId(`scope-result-${end}`).getAttribute('data-pass')) === 'true';
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('tool-close')).toBeHidden();
    if (pass) return;
    await useTool(page, 'cleaner', `clean-${end}`);
  }
  throw new Error(`End ${end} never came clean`);
}

/** Check the work, answer the quiz and reach the debrief. */
async function finish(page: Page, quiz: readonly QuizItem[]) {
  await tabTo(page, 'tool-tablet');
  await tabTo(page, 'tablet-tab-job');
  await tabTo(page, 'verify');
  await expect(page.getByTestId('mission-verify')).toBeVisible();
  const failing = ((await hook(page, 'run'))?.results ?? []).filter((r) => !r.pass);
  expect(failing.map((r) => r.id)).toEqual([]);
  await tabTo(page, 'to-quiz');
  await expect(page.getByTestId('mission-quiz')).toBeVisible();
  for (const item of (await hook(page, 'run'))?.quiz.items ?? []) {
    const q = quiz.find((x) => x.id === item);
    await tabTo(page, `quiz-${item}-${q?.answer ?? 'a'}`);
  }
  await tabTo(page, 'quiz-finish');
  await expect(page.getByTestId('mission-debrief')).toBeVisible();
  return (await hook(page, 'run'))?.score?.total;
}

test.describe('Keyboard only', () => {
  test('Mission 0.1, Badge in', async ({ page }, info) => {
    test.setTimeout(240_000);
    await page.goto('/');
    await expect(page.getByTestId('title-screen')).toBeVisible();
    await start(page, '0.1');
    await arrowTo(page, 'building:security');
    await page.keyboard.press('Enter');
    await settle(page);
    for (const [point, option] of [
      ['badge-desk', 'own-id'],
      ['visitor-log', 'full'],
      ['courier', 'report'],
      ['mantrap', 'one-at-a-time'],
      ['escort', 'stay-together'],
    ] as const) {
      await hearMentor(page);
      await press(page, `point:${point}`);
      await expect(page.getByTestId('point-panel')).toBeVisible();
      await tabTo(page, `point-opt-${option}`);
      await expect(page.getByTestId('point-reply')).toBeVisible();
      await tabTo(page, 'point-close');
      await expect(page.getByTestId('point-panel')).toBeHidden();
      await page.waitForTimeout(100);
    }
    await hearMentor(page);
    expect(await finish(page, act0Quiz)).toBe(100);
    await phaseShot(page, info, '0.1-keyboard-debrief');
  });

  test('Mission 2.3, Crossed wires', async ({ page }, info) => {
    test.setTimeout(420_000);
    await page.goto('/');
    await expect(page.getByTestId('title-screen')).toBeVisible();
    await importProgress(page, ['2.2']);
    await start(page, '2.3');
    await terminal(page, 'a01-sw1', 'show interfaces transceiver');
    // Take the A01 lead out, clean and inspect both ends, put it back.
    await toRack(page, 'A01', 'rear');
    await cardAction(page, 'port:a01-sw1:Ethernet1/50', 'unplug');
    await press(page, 'port:a01-fp1:F02');
    expect((await hook(page, 'hand'))?.kind).toBe('lead');
    await inspect(page, 'a');
    await inspect(page, 'b');
    await press(page, 'port:a01-sw1:Ethernet1/50');
    await press(page, 'port:a01-fp1:F02');
    expect(await hook(page, 'hand')).toBeNull();
    // Red light in at A01-SW1, look for it at A02-SW1.
    await cardAction(page, 'port:a01-sw1:Ethernet1/50', 'unplug');
    await useTool(page, 'light-meter', 'light-source-a');
    await toRack(page, 'A02', 'rear');
    await cardAction(page, 'port:a02-sw1:Ethernet1/50', 'unplug');
    await useTool(page, 'light-meter', 'light-meter-a', 'test-vfl');
    // It comes out of the wrong fibre: turn the clip at the panel over.
    await cardAction(page, 'port:a02-fp1:F02', 'unplug');
    await inspect(page, 'b');
    await useTool(page, 'light-meter', 'flip-b');
    await press(page, 'port:a02-fp1:F02');
    await useTool(page, 'light-meter', 'test-vfl', 'light-collect-meter');
    await press(page, 'port:a02-sw1:Ethernet1/50');
    await toRack(page, 'A01', 'rear');
    await useTool(page, 'light-meter', 'light-collect-source');
    await press(page, 'port:a01-sw1:Ethernet1/50');
    // The switch end at A02 went straight into the meter: inspect it too.
    await toRack(page, 'A02', 'rear');
    await cardAction(page, 'port:a02-sw1:Ethernet1/50', 'unplug');
    await inspect(page, 'a');
    await press(page, 'port:a02-sw1:Ethernet1/50');
    expect(await hook(page, 'hand')).toBeNull();
    expect(await finish(page, act2Quiz)).toBe(100);
    await phaseShot(page, info, '2.3-keyboard-debrief');
  });

  test('Mission 3.2, Three tenants', async ({ page }, info) => {
    test.setTimeout(300_000);
    await page.goto('/');
    await expect(page.getByTestId('title-screen')).toBeVisible();
    await importProgress(page, ['3.1']);
    await start(page, '3.2');
    const vlans = ['vlan 20', 'name SUNVELD', 'vlan 30', 'name MARULA', 'vlan 40', 'name TOLBOS'];
    const trunk = ['interface ethernet 1/49', 'switchport trunk allowed vlan 20,30,40,99'];
    await terminal(
      page,
      'a01-sw1',
      'enable',
      'configure terminal',
      ...vlans,
      'interface ethernet 1/1',
      'switchport access vlan 20',
      'interface ethernet 1/10',
      'switchport access vlan 30',
      ...trunk,
      'end',
      'write memory',
    );
    await terminal(
      page,
      'a02-sw1',
      'enable',
      'configure terminal',
      ...vlans,
      'interface ethernet 1/5',
      'switchport access vlan 20',
      'interface ethernet 1/10',
      'switchport access vlan 30',
      'interface ethernet 1/20',
      'switchport access vlan 40',
      ...trunk,
      'end',
      'write memory',
    );
    await terminal(page, 'srv-01', 'ping -c 4 10.20.0.12');
    await terminal(page, 'led-01', 'ping -c 4 10.30.0.12');
    expect(await finish(page, act3Quiz)).toBe(100);
    await phaseShot(page, info, '3.2-keyboard-debrief');
  });
});
