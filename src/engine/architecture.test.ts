/**
 * Architecture guard: the engine is pure TypeScript. It must not import rendering,
 * UI, state-store or storage code, or anything outside src/engine.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

const ENGINE_DIR = resolve(__dirname);
const FORBIDDEN_PACKAGES = [
  /^react/,
  /^three/,
  /^@react-three\//,
  /^zustand/,
  /^idb-keyval/,
  /^@xterm\//,
  /^i18next/,
];

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : full.endsWith('.ts') ? [full] : [];
  });
}

function importsOf(source: string): string[] {
  const specs: string[] = [];
  const re = /(?:import|export)\s[^'"]*?from\s+['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(source)) !== null) specs.push((m[1] ?? m[2]) as string);
  return specs;
}

describe('engine architecture', () => {
  const files = walk(ENGINE_DIR).filter((f) => !f.endsWith('.test.ts'));

  it('finds engine source files', () => {
    expect(files.length).toBeGreaterThan(3);
  });

  for (const file of files) {
    const rel = relative(ENGINE_DIR, file);
    it(`${rel} only imports engine code`, () => {
      for (const spec of importsOf(readFileSync(file, 'utf8'))) {
        if (spec.startsWith('.')) {
          const target = resolve(file, '..', spec);
          expect(
            target.startsWith(ENGINE_DIR + sep) || target === ENGINE_DIR,
            `${rel} imports ${spec}`,
          ).toBe(true);
        } else {
          expect(
            FORBIDDEN_PACKAGES.some((re) => re.test(spec)),
            `${rel} imports ${spec}`,
          ).toBe(false);
          expect(spec.startsWith('node:'), `${rel} imports ${spec}`).toBe(false);
          // The engine has no npm dependencies at all.
          expect(false, `${rel} imports package ${spec}`).toBe(true);
        }
      }
    });
  }
});
