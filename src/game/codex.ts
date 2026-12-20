/**
 * Codex pages for the reader: front matter checked, in reading order (by act folder, then
 * file name). The HTML is compiled at build time from our own Markdown.
 */
import { codexDiagrams, codexPages } from '../../content';
import { CodexFrontMatterSchema, type CodexFrontMatter } from '../../content/schema';

export interface CodexEntry {
  meta: CodexFrontMatter;
  html: string;
  /** Our own SVG, if the page has a diagram. */
  diagram: string | null;
}

export const CODEX: readonly CodexEntry[] = codexPages.map((p) => {
  const meta = CodexFrontMatterSchema.parse(p.frontMatter);
  return {
    meta,
    html: p.html,
    diagram: meta.diagram ? (codexDiagrams[meta.diagram] ?? null) : null,
  };
});

export function codexEntry(id: string): CodexEntry | null {
  return CODEX.find((c) => c.meta.id === id) ?? null;
}
