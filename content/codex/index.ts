import type { CompiledCodex } from '../schema/validate';

interface CompiledModule {
  default: { frontMatter: unknown; html: string; text: string; wordCount: number };
}

const modules = import.meta.glob<CompiledModule>('./**/*.md', { eager: true });

export const codexPages: CompiledCodex[] = Object.entries(modules)
  .map(([path, mod]) => ({ path, ...mod.default }))
  .sort((a, b) => a.path.localeCompare(b.path));
