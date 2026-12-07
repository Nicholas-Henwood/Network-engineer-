/**
 * Report the download size of a production build and fail if it breaks the budget in the spec
 * (initial download under 15 MB). Counts every file the service worker precaches, which is what
 * a learner downloads before the game works offline. Run after `vite build`: npm run size
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { gzipSync } from 'node:zlib';

const BUDGET_BYTES = 15 * 1024 * 1024;
/** Same patterns as workbox.globPatterns in vite.config.ts. */
const PRECACHED = /\.(js|css|html|svg|png|webmanifest|json)$/;

const dist = resolve(import.meta.dirname, '..', process.argv[2] ?? 'dist');

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? files(p) : [p];
  });
}

const rows = files(dist)
  .filter((f) => PRECACHED.test(f))
  .map((f) => {
    const buf = readFileSync(f);
    return {
      file: relative(dist, f).split(sep).join('/'),
      raw: buf.length,
      gz: gzipSync(buf, { level: 9 }).length,
    };
  })
  .sort((a, b) => b.raw - a.raw);

const kb = (n: number) => `${(n / 1024).toFixed(1).padStart(8)} kB`;
const total = rows.reduce((s, r) => s + r.raw, 0);
const totalGz = rows.reduce((s, r) => s + r.gz, 0);

console.log(`${'file'.padEnd(48)}${'raw'.padStart(11)}${'gzip'.padStart(11)}`);
for (const r of rows) console.log(`${r.file.padEnd(48)}${kb(r.raw)}${kb(r.gz)}`);
console.log('-'.repeat(70));
console.log(`${`total (${rows.length} files)`.padEnd(48)}${kb(total)}${kb(totalGz)}`);
console.log(
  `budget ${(BUDGET_BYTES / 1024 / 1024).toFixed(0)} MB: ${((total / BUDGET_BYTES) * 100).toFixed(1)}% used`,
);

if (total > BUDGET_BYTES) {
  console.error(`Over budget by ${kb(total - BUDGET_BYTES).trim()}.`);
  process.exit(1);
}
