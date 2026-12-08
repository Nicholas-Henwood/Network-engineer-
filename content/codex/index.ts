import type { CompiledCodex } from '../schema/validate';

interface CompiledModule {
  default: { frontMatter: unknown; html: string; text: string; wordCount: number };
}

const modules = import.meta.glob<CompiledModule>('./**/*.md', { eager: true });

export const codexPages: CompiledCodex[] = Object.entries(modules)
  .map(([path, mod]) => ({ path, ...mod.default }))
  .sort((a, b) => a.path.localeCompare(b.path));

const diagramModules = import.meta.glob<string>('./diagrams/*.svg', {
  query: '?raw',
  import: 'default',
  eager: true,
});

/** Codex diagrams (our own SVG files), by name: `diagrams/channel.svg` is `channel`. */
export const codexDiagrams: Record<string, string> = Object.fromEntries(
  Object.entries(diagramModules).map(([path, svg]) => [
    path.replace(/^.*\//, '').replace(/\.svg$/, ''),
    svg,
  ]),
);
