/**
 * Collect the player-facing text in /content into content/locales/en.json, keyed by where it
 * lives (ids are used as path segments where items have them). Translations later sit beside it
 * with the same keys (zu.json, xh.json, af.json, st.json). Codex pages are Markdown files and
 * are translated as whole files, so they are not listed here. Run: npm run strings:extract
 *
 * Content uses Vite features (import.meta.glob, the codex plugin), so it is loaded through
 * Vite's own module loader rather than plain Node.
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { createServer } from 'vite';

/** Fields that hold text a player reads. */
const TEXT_KEYS = new Set([
  'title',
  'name',
  'short',
  'summary',
  'description',
  'brief',
  'body',
  'text',
  'prompt',
  'question',
  'options',
  'choices',
  'answer',
  'explanation',
  'hint',
  'hints',
  'debrief',
  'success',
  'failure',
  'label',
]);

type Strings = Record<string, string>;

function segment(value: unknown, index: number): string {
  if (value && typeof value === 'object' && 'id' in value && typeof value.id === 'string')
    return value.id;
  return String(index);
}

function walk(value: unknown, path: string[], out: Strings, inText: boolean): void {
  if (typeof value === 'string') {
    if (inText && value.trim()) out[path.join('.')] = value;
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((v, i) => {
      walk(v, [...path, segment(v, i)], out, inText);
    });
    return;
  }
  if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      walk(v, [...path, k], out, TEXT_KEYS.has(k));
    }
  }
}

const root = resolve(import.meta.dirname, '..');
const server = await createServer({
  root,
  configFile: resolve(root, 'vite.config.ts'),
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'error',
});
try {
  const mod = (await server.ssrLoadModule('/content/index.ts')) as {
    content: Record<string, unknown>;
  };
  const { codex: _codex, ...rest } = mod.content;
  const out: Strings = {};
  walk(rest, [], out, false);
  const sorted = Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
  mkdirSync(resolve(root, 'content/locales'), { recursive: true });
  writeFileSync(resolve(root, 'content/locales/en.json'), `${JSON.stringify(sorted, null, 2)}\n`);
  console.log(`wrote content/locales/en.json (${Object.keys(sorted).length} strings)`);
} finally {
  await server.close();
}
