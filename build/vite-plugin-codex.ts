/**
 * Compiles codex Markdown pages (with YAML front matter) to plain JSON modules at build time,
 * so the game never ships a Markdown parser. Validation happens in content tests with zod.
 */
import { marked } from 'marked';
import { parse as parseYaml } from 'yaml';
import type { Plugin } from 'vite';

export interface CompiledCodexPage {
  frontMatter: unknown;
  html: string;
  /** Plain-text body, for word counts and string extraction. */
  text: string;
  wordCount: number;
}

const FRONT_MATTER = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/;

export function compileCodex(source: string): CompiledCodexPage {
  const m = FRONT_MATTER.exec(source);
  const fmText = m?.[1] ?? '';
  const body = (m?.[2] ?? source).trim();
  const frontMatter: unknown = fmText ? parseYaml(fmText) : {};
  // Raw HTML is not allowed in codex pages: escape it before rendering.
  const safe = body.replace(/</g, '&lt;');
  const html = marked.parse(safe, { async: false, gfm: true });
  const text = body
    .replace(/`([^`]*)`/g, '$1')
    .replace(/[#*_>|[\]()-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const wordCount = text ? text.split(' ').filter((w) => /[A-Za-z0-9]/.test(w)).length : 0;
  return { frontMatter, html, text, wordCount };
}

export function codexPlugin(): Plugin {
  return {
    name: 'cold-aisle-codex',
    enforce: 'pre',
    transform(code, id) {
      if (!id.endsWith('.md') || !id.replace(/\\/g, '/').includes('/content/codex/')) return null;
      return { code: `export default ${JSON.stringify(compileCodex(code))};`, map: null };
    },
  };
}
