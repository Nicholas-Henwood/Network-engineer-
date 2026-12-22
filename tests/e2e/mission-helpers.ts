/**
 * Mission helpers for the Phase 1 end-to-end runs: start a mission from the title screen, work
 * the tools, check the work and take the quiz, all with real taps, clicks and keys.
 */
import { expect, type Page, type TestInfo } from '@playwright/test';
import { quizItems } from '../../content/quiz';
import {
  back,
  centreOf,
  hook,
  isTouch,
  level,
  longPress,
  navTop,
  openCart,
  settle,
  shot,
  tapControl,
  tapTarget,
  zoomUntilActive,
} from './helpers';

/** Screenshots go to the folder of the phase the mission was built in. */
export async function phaseShot(page: Page, info: TestInfo, name: string): Promise<void> {
  await shot(page, info, name, /^1\.[123]-/.test(name) ? 'phase-1' : 'phase-2');
}

/** From the title screen into the hands-on part of a mission. */
export async function startMission(page: Page, info: TestInfo, id: string): Promise<void> {
  await expect(page.getByTestId('title-screen')).toBeVisible();
  await tapControl(page, info, `mission-${id}`);
  if (
    await page
      .getByTestId('replace-warning')
      .isVisible()
      .catch(() => false)
  )
    await tapControl(page, info, 'replace-yes');
  await expect(page.getByTestId('mission-briefing')).toBeVisible();
  await phaseShot(page, info, `${id}-1-briefing`);
  await tapControl(page, info, 'mission-next');
  await expect(page.getByTestId('mission-learn')).toBeVisible();
  await phaseShot(page, info, `${id}-2-learn`);
  await tapControl(page, info, 'mission-next');
  await expect.poll(() => hook(page, 'phase')).toBe('do');
  await settle(page);
}

export async function openTool(page: Page, info: TestInfo, tool: string): Promise<void> {
  if (!(await page.getByTestId(`panel-${tool}`).isVisible()))
    await tapControl(page, info, `tool-${tool}`);
  await expect(page.getByTestId(`panel-${tool}`)).toBeVisible();
}

export async function closeTool(page: Page, info: TestInfo): Promise<void> {
  if (await page.getByTestId('tool-close').isVisible()) await tapControl(page, info, 'tool-close');
}

/** Open a target's info card: hover with a mouse, long-press on a phone. */
export async function openInfo(page: Page, info: TestInfo, id: string): Promise<void> {
  for (let i = 0; i < 3; i++) {
    const t = await zoomUntilActive(page, info, id);
    const c = centreOf(t);
    const box = await page.getByTestId('input-surface').boundingBox();
    if (isTouch(info)) await longPress(page, c.x, c.y);
    else {
      // Hover stays quiet on a target just clicked until the pointer leaves it.
      const away = c.y + 80 < (box?.height ?? 0) ? c.y + 80 : c.y - 80;
      await page.mouse.move((box?.x ?? 0) + c.x, (box?.y ?? 0) + away);
      await page.mouse.move((box?.x ?? 0) + c.x + 3, (box?.y ?? 0) + c.y + 3);
      await page.mouse.move((box?.x ?? 0) + c.x, (box?.y ?? 0) + c.y);
    }
    const ok = await page
      .getByTestId('info-card')
      .waitFor({ state: 'visible', timeout: 3000 })
      .then(() => true)
      .catch(() => false);
    if (ok) return;
  }
  throw new Error(`No info card for ${id}`);
}

/** Press an action on the open info card. */
export async function infoAction(page: Page, info: TestInfo, action: string): Promise<void> {
  const el = page.getByTestId('info-card').locator(`[data-action="${action}"]`);
  await expect(el).toBeVisible();
  if (isTouch(info)) await el.tap();
  else await el.click();
  await expect(page.getByTestId('info-card')).toBeHidden();
}

/** Choose an option in a <select> the way the device would (it is a native control). */
export async function choose(page: Page, testId: string, value: string): Promise<void> {
  await page.getByTestId(testId).selectOption(value);
}

/** Tablet → Check my work. Returns the failing checks. */
export async function verify(page: Page, info: TestInfo): Promise<Record<string, string>> {
  await openTool(page, info, 'tablet');
  await tapControl(page, info, 'tablet-tab-job');
  await tapControl(page, info, 'verify');
  await expect(page.getByTestId('mission-verify')).toBeVisible();
  const run = await hook(page, 'run');
  const out: Record<string, string> = {};
  for (const r of run?.results ?? []) if (!r.pass) out[r.id] = r.why ?? '?';
  return out;
}

/** From the results screen: the quiz, answered correctly, then the debrief. */
export async function quizAndDebrief(page: Page, info: TestInfo, id: string): Promise<number> {
  await phaseShot(page, info, `${id}-7-verified`);
  await tapControl(page, info, 'to-quiz');
  await expect(page.getByTestId('mission-quiz')).toBeVisible();
  const run = await hook(page, 'run');
  for (const item of run?.quiz.items ?? []) {
    const q = quizItems.find((x) => x.id === item);
    if (!q) throw new Error(`unknown quiz item ${item}`);
    const opt = page.getByTestId(`quiz-${item}-${q.answer}`);
    await opt.scrollIntoViewIfNeeded();
    if (isTouch(info)) await opt.tap();
    else await opt.click();
    await expect(page.getByTestId(`quiz-${item}-feedback`)).toBeVisible();
  }
  await phaseShot(page, info, `${id}-8-quiz`);
  const finish = page.getByTestId('quiz-finish');
  await finish.scrollIntoViewIfNeeded();
  if (isTouch(info)) await finish.tap();
  else await finish.click();
  await expect(page.getByTestId('mission-debrief')).toBeVisible();
  if (
    await page
      .getByTestId('export-reminder')
      .isVisible()
      .catch(() => false)
  )
    await tapControl(page, info, 'export-later');
  await phaseShot(page, info, `${id}-9-debrief`);
  return (await hook(page, 'run'))?.score?.total ?? -1;
}

/** Import a save file through the title screen that marks missions as finished. */
export async function importProgress(page: Page, done: string[]): Promise<void> {
  const missions = Object.fromEntries(
    done.map((id) => [id, { best: 90, mastered: true, completed: true, attempts: 1 }]),
  );
  const file = {
    format: 'cold-aisle-save',
    formatVersion: 1,
    exportedAt: new Date().toISOString(),
    game: { name: 'Cold Aisle', build: 'e2e' },
    save: {
      schemaVersion: 1,
      savedAt: Date.now(),
      settings: {},
      progress: { missions, persistRequested: true, exportRemindedActs: [] },
      active: null,
    },
    evidence: {},
  };
  await page.getByTestId('import-file').setInputFiles({
    name: 'progress.coldaisle.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(file)),
  });
  for (const id of done) {
    await expect(page.getByTestId(`mission-${id}`)).toHaveAttribute('data-status', 'mastered');
  }
}

/** Back out to the whole rack (the reset-view button), as a player does before moving on. */
export async function resetView(page: Page, info: TestInfo): Promise<void> {
  await tapControl(page, info, 'hud-reset');
  await settle(page);
}

/** Tap a port with empty hands (opens its card), then press an action on the card. */
export async function portAction(
  page: Page,
  info: TestInfo,
  port: string,
  action: string,
): Promise<void> {
  await resetView(page, info);
  await tapTarget(page, info, `port:${port}`);
  await expect(page.getByTestId('info-card')).toBeVisible();
  await infoAction(page, info, action);
}

/** Plug a fresh lead from the cart's stock between two ports (tap, tap). */
export async function patch(
  page: Page,
  info: TestInfo,
  model: string,
  a: string,
  b: string,
  certify = false,
): Promise<void> {
  await openCart(page, info);
  if (await page.getByTestId('bring-cart').isVisible()) {
    await tapControl(page, info, 'bring-cart');
    await openCart(page, info);
  }
  await tapControl(page, info, `stock-${model}`);
  if (certify) {
    // Test the new lead before it goes in.
    await openTool(page, info, 'certifier');
    await tapControl(page, info, 'certifier-test-lead');
    await expect.poll(async () => (await hook(page, 'tests')).at(-1)?.pass).toBe(true);
    await closeTool(page, info);
  }
  await resetView(page, info);
  await tapTarget(page, info, `port:${a}`);
  await resetView(page, info);
  await tapTarget(page, info, `port:${b}`);
  await expect.poll(() => hook(page, 'hand')).toBeNull();
}

/** Print a lead label for two ports, `copies` times. */
export async function printLeadLabel(
  page: Page,
  info: TestInfo,
  ends: [
    { rack: string; device: string; port: string },
    { rack: string; device: string; port: string },
  ],
  expected: string,
  copies = 2,
): Promise<void> {
  await openTool(page, info, 'label-maker');
  await tapControl(page, info, 'label-mode-lead');
  for (const [i, e] of ends.entries()) {
    await choose(page, `label-end${i + 1}-rack`, e.rack);
    await choose(page, `label-end${i + 1}-device`, e.device);
    await choose(page, `label-end${i + 1}-port`, e.port);
  }
  await expect(page.getByTestId('label-text')).toHaveValue(expected);
  for (let c = 0; c < copies; c++) await tapControl(page, info, 'label-print');
  await closeTool(page, info);
}

/**
 * Run a command in the laptop's terminal. Desktop: typed into xterm. Phones: built from the
 * quick buttons and chips where possible, so the on-screen keyboard isn't needed.
 */
export async function command(
  page: Page,
  info: TestInfo,
  device: string,
  line: string,
  chips?: string[],
): Promise<void> {
  const before = (await hook(page, 'commands')).length;
  await openTool(page, info, 'laptop');
  await tapControl(page, info, `term-host-${device}`);
  if (!isTouch(info)) {
    const term = page.getByTestId('xterm');
    await expect(term).toBeVisible();
    await term.click();
    await page.keyboard.type(line);
    await page.keyboard.press('Enter');
  } else {
    await expect(page.getByTestId('term-input')).toBeVisible();
    if (chips) {
      for (const c of chips) await tapControl(page, info, `chip-${c}`);
    } else {
      await page.getByTestId('term-input').fill(line);
    }
    await tapControl(page, info, 'term-run');
  }
  await expect.poll(async () => (await hook(page, 'commands')).length).toBeGreaterThan(before);
}

/** Keyboard only: press Tab until the control with this test id has focus, then Enter. */
export async function tabTo(page: Page, testId: string, press = true): Promise<void> {
  for (let i = 0; i < 120; i++) {
    const on = await page.evaluate(
      (id) => (document.activeElement as HTMLElement | null)?.dataset['testid'] === id,
      testId,
    );
    if (on) {
      if (press) await page.keyboard.press('Enter');
      return;
    }
    await page.keyboard.press('Tab');
  }
  throw new Error(`Tab never reached ${testId}`);
}

const focusedTarget = (page: Page) =>
  page.evaluate(() => (document.activeElement as HTMLElement | null)?.dataset['target'] ?? null);

/** Keyboard only: Tab into the game view, then use the arrow keys to reach a target. */
export async function arrowTo(page: Page, id: string): Promise<void> {
  for (let i = 0; i < 120 && (await focusedTarget(page)) === null; i++)
    await page.keyboard.press('Tab');
  const seen = new Map<string, number>();
  for (let i = 0; i < 80; i++) {
    await settle(page);
    const cur = await focusedTarget(page);
    if (cur === id) return;
    const all = await hook(page, 'targets');
    const a = all.find((t) => t.id === cur);
    const b = all.find((t) => t.id === id);
    if (!a || !b) throw new Error(`arrowTo: no target ${b ? (cur ?? '?') : id}`);
    const dx = b.rect.x + b.rect.w / 2 - (a.rect.x + a.rect.w / 2);
    const dy = b.rect.y + b.rect.h / 2 - (a.rect.y + a.rect.h / 2);
    // Prefer the bigger gap; if that direction got stuck here before, try the other one.
    const n = seen.get(cur ?? '') ?? 0;
    seen.set(cur ?? '', n + 1);
    const horiz = Math.abs(dx) > Math.abs(dy) !== n % 2 > 0;
    const key = horiz ? (dx > 0 ? 'ArrowRight' : 'ArrowLeft') : dy > 0 ? 'ArrowDown' : 'ArrowUp';
    await page.keyboard.press(key);
  }
  throw new Error(`Arrow keys never reached ${id}`);
}

/** From wherever the view is, up to the site map and into a building's room. */
export async function goToRoom(page: Page, info: TestInfo, room: string): Promise<void> {
  await settle(page);
  const top = await navTop(page);
  if (top['level'] === 'room' && top['room'] === room) return;
  while ((await level(page)) !== 'site') await back(page, info);
  await tapTarget(page, info, `building:${room}`);
  await expect.poll(async () => (await navTop(page))['room']).toBe(room);
  await settle(page);
}

/** Answer the question at a point of the open room, read the reply and close the panel. */
export async function answerPoint(
  page: Page,
  info: TestInfo,
  point: string,
  option: string,
  picture?: string,
): Promise<void> {
  await hearMentor(page, info);
  await resetView(page, info);
  await tapTarget(page, info, `point:${point}`);
  await expect(page.getByTestId('point-panel')).toBeVisible();
  const opt = page.getByTestId(`point-opt-${option}`);
  await opt.scrollIntoViewIfNeeded();
  await tapControl(page, info, `point-opt-${option}`);
  await expect(page.getByTestId('point-reply')).toBeVisible();
  if (picture) await phaseShot(page, info, picture);
  await tapControl(page, info, 'point-close');
  await expect(page.getByTestId('point-panel')).toBeHidden();
  // A reply can bring a line from the mentor, which covers part of the room on a small screen.
  await page.waitForTimeout(100);
  await hearMentor(page, info);
}

/** Close the mentor's line if there is one on the screen. */
export async function hearMentor(page: Page, info: TestInfo): Promise<void> {
  if (
    await page
      .getByTestId('mentor-ok')
      .isVisible()
      .catch(() => false)
  )
    await tapControl(page, info, 'mentor-ok');
}
