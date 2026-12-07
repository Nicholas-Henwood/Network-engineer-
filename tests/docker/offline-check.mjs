// Load the game from a running container once, go offline, reload: the title screen and the
// game must still start. Usage: node tests/docker/offline-check.mjs http://127.0.0.1:8085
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
await page.getByTestId('free-play').click();
await page.getByTestId('game-screen').waitFor({ timeout: 15_000 });
console.log('offline reload OK; game screen opened offline');
if (errors.length) console.log('console errors:', errors);
await browser.close();
