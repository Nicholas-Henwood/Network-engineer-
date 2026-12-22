/**
 * Scripted play with frame-time recording. Prints one JSON summary line per set-up:
 * fps (median and 5th percentile) while the camera moves between levels and while patching,
 * JS heap after 20 s of play, three.js geometry and texture counts, frames drawn while idle, and
 * the hall's floor-plan overlays (switching through them, then idle with the heat map on).
 */
import { expect, test, type Page } from '@playwright/test';
import {
  back,
  goToRack,
  hook,
  level,
  openCart,
  settle,
  tapControl,
  tapTarget,
} from '../e2e/helpers';

async function startRecording(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as { __rec?: { on: boolean; t: number[] } };
    // Each recording has its own loop, which ends when its own record is switched off.
    const rec = { on: true, t: [] as number[] };
    w.__rec = rec;
    const loop = (ts: number) => {
      if (!rec.on) return;
      rec.t.push(ts);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  });
}

async function stopRecording(page: Page): Promise<number[]> {
  return page.evaluate(() => {
    const w = window as unknown as { __rec?: { on: boolean; t: number[] } };
    const rec = w.__rec;
    if (!rec) return [];
    rec.on = false;
    return rec.t.slice(1).map((x, i) => x - (rec.t[i] ?? x));
  });
}

/** Main-thread time per drawn frame: median and 95th percentile in ms. */
function work(ms: number[]) {
  const s = [...ms].sort((a, b) => a - b);
  const q = (p: number) => s[Math.min(s.length - 1, Math.floor(p * s.length))] ?? 0;
  return {
    drawn: s.length,
    medianMs: Number(q(0.5).toFixed(2)),
    p95Ms: Number(q(0.95).toFixed(2)),
  };
}

function summary(deltas: number[]) {
  // Two callbacks can carry the same timestamp when one loop starts inside another frame.
  const s = deltas.filter((d) => d > 0.5).sort((a, b) => a - b);
  const q = (p: number) => s[Math.min(s.length - 1, Math.floor(p * s.length))] ?? 0;
  const median = q(0.5);
  const p95 = q(0.95);
  return {
    frames: s.length,
    medianMs: Number(median.toFixed(1)),
    p95Ms: Number(p95.toFixed(1)),
    fpsMedian: median ? Math.round(1000 / median) : 0,
    fps5th: p95 ? Math.round(1000 / p95) : 0,
  };
}

test('scripted play', async ({ page, context }, info) => {
  const meta = info.project.metadata as { preset: string; cpu: number };
  // Graphics preset through the settings screen.
  await page.goto('/');
  await tapControl(page, info, 'open-settings');
  await page.getByTestId('setting-graphics').selectOption(meta.preset);
  await tapControl(page, info, 'settings-done');
  if (meta.cpu > 1) {
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: meta.cpu });
  }
  await tapControl(page, info, 'free-play');
  await expect(page.getByTestId('game-screen')).toBeVisible();
  await settle(page);
  const t0 = Date.now();

  // Level changes: site → room → row → rack, flip, and back up.
  await hook(page, 'frameWork');
  await startRecording(page);
  await goToRack(page, info, 'A01', 'front');
  await tapControl(page, info, 'hud-flip');
  await settle(page);
  await back(page, info);
  await goToRack(page, info, 'A02', 'rear');
  const levels = {
    ...summary(await stopRecording(page)),
    work: work(await hook(page, 'frameWork')),
  };

  // Patching: take a lead, plug both ends.
  await startRecording(page);
  await openCart(page, info);
  await tapControl(page, info, 'bring-cart');
  await openCart(page, info);
  await tapControl(page, info, 'stock-cat6a-1m');
  await tapTarget(page, info, 'port:a02-pp1:P07');
  await tapTarget(page, info, 'port:a02-pp1:P08');
  const patching = {
    ...summary(await stopRecording(page)),
    work: work(await hook(page, 'frameWork')),
  };

  // Fill the rest of 20 s of play, then read memory.
  const left = 20_000 - (Date.now() - t0);
  if (left > 0) await page.waitForTimeout(left);
  const heapMb = await page.evaluate(() => {
    const m = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
    return m ? Math.round(m.usedJSHeapSize / 1e5) / 10 : null;
  });
  const gpu = await hook(page, 'gpu');

  // Idle: no input for 10 s. The 1 s game clock must not make the scene redraw.
  const f0 = await hook(page, 'frames');
  await page.waitForTimeout(10_000);
  const idleFramesPer10s = (await hook(page, 'frames')) - f0;

  // Overlays: up to the hall, then heat map, security zones and off again.
  while ((await level(page)) !== 'room') await back(page, info);
  await settle(page);
  await hook(page, 'frameWork');
  await startRecording(page);
  for (const legend of ['legend-air', 'legend-zones', null]) {
    await tapControl(page, info, 'hud-overlay');
    if (legend) await expect(page.getByTestId(legend)).toBeVisible();
    await settle(page);
  }
  const overlays = {
    ...summary(await stopRecording(page)),
    work: work(await hook(page, 'frameWork')),
  };
  // The heat map left on: it redraws once a game minute, not every frame.
  await tapControl(page, info, 'hud-overlay');
  await settle(page);
  const f1 = await hook(page, 'frames');
  await page.waitForTimeout(10_000);
  const idleOverlayFramesPer10s = (await hook(page, 'frames')) - f1;

  console.log(
    `PERF ${info.project.name} ${JSON.stringify({ preset: meta.preset, cpuThrottle: meta.cpu, levels, patching, heapMb, geometries: gpu.geometries, textures: gpu.textures, drawCalls: gpu.calls, idleFramesPer10s, overlays, idleOverlayFramesPer10s })}`,
  );
});
