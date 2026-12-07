/**
 * Render the app icons (PNG) from public/favicon.svg with headless Chromium, so the icons need
 * no image tools beyond what the end-to-end tests already install. Run: npm run icons
 *
 *   public/icons/icon-192.png           192 × 192
 *   public/icons/icon-512.png           512 × 512
 *   public/icons/icon-maskable-512.png  512 × 512, artwork inside the maskable safe zone
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';

const root = resolve(import.meta.dirname, '..');
const svg = readFileSync(resolve(root, 'public/favicon.svg'), 'utf8');
const outDir = resolve(root, 'public/icons');
mkdirSync(outDir, { recursive: true });

const BACKGROUND = '#0b1220';

interface Icon {
  file: string;
  size: number;
  /** Share of the square the artwork fills (maskable icons keep to the central 80 % circle). */
  art: number;
}

const icons: Icon[] = [
  { file: 'icon-192.png', size: 192, art: 1 },
  { file: 'icon-512.png', size: 512, art: 1 },
  { file: 'icon-maskable-512.png', size: 512, art: 0.7 },
];

const browser = await chromium.launch();
try {
  for (const icon of icons) {
    const page = await browser.newPage({
      viewport: { width: icon.size, height: icon.size },
      deviceScaleFactor: 1,
    });
    const art = Math.round(icon.size * icon.art);
    const html = `<!DOCTYPE html><html><body style="margin:0;width:${icon.size}px;height:${icon.size}px;display:grid;place-items:center;background:${
      icon.art < 1 ? BACKGROUND : 'transparent'
    }"><div style="width:${art}px;height:${art}px">${svg.replace('<svg ', `<svg width="${art}" height="${art}" `)}</div></body></html>`;
    await page.setContent(html);
    await page.screenshot({ path: resolve(outDir, icon.file), omitBackground: icon.art === 1 });
    await page.close();
    console.log(`wrote public/icons/${icon.file}`);
  }
} finally {
  await browser.close();
}
