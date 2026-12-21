// Load the game from a running container once, go offline, reload: the title screen, free play
// and Mission 1.1 must still start. Also checks the Phase 1 slice is there: missions 1.1–1.3,
// with 1.1 open. Usage: node tests/docker/offline-check.mjs http://127.0.0.1:8085
import { chromium } from '@playwright/test';

const url = process.argv[2] ?? 'http://127.0.0.1:8085';
const browser = await chromium.launch({
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const context = await browser.newContext({ serviceWorkers: 'allow' });
const page = await context.newPage();
const errors = [];
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});
await page.goto(url);
await page.getByTestId('title-screen').waitFor();
// The service worker has precached everything once it is active; the next load is served by it.
await page.evaluate(async () => {
  await navigator.serviceWorker.ready;
});
await context.setOffline(true);
await page.reload();
await page.getByTestId('title-screen').waitFor({ timeout: 10_000 });
for (const id of ['1.1', '1.2', '1.3']) await page.getByTestId(`mission-${id}`).waitFor();
const first = await page.getByTestId('mission-1.1').getAttribute('data-status');
if (first !== 'open') throw new Error(`Mission 1.1 should be open, but is ${first}`);
await page.getByTestId('free-play').click();
await page.getByTestId('game-screen').waitFor({ timeout: 15_000 });
console.log('offline reload OK; game screen opened offline');
await page.goto(url);
await page.getByTestId('mission-1.1').click();
// Free play left a save behind, so the game asks before replacing it.
await page
  .locator('[data-testid="replace-yes"], [data-testid="mission-briefing"]')
  .first()
  .waitFor({ timeout: 15_000 });
const replace = page.getByTestId('replace-yes');
if (await replace.isVisible()) await replace.click();
await page.getByTestId('mission-briefing').waitFor({ timeout: 15_000 });
console.log('Phase 1 slice OK: missions 1.1-1.3 listed; Mission 1.1 briefing opened offline');
if (errors.length) console.log('console errors:', errors);
await browser.close();
