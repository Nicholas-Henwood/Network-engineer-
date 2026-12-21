/**
 * Content registry: every piece of learning content the game ships, in one place.
 * Codex pages are Markdown files compiled at build time (see build/vite-plugin-codex.ts).
 */
import { n10009 } from './objectives/n10-009';
import { catalogue } from './catalogue';
import { jnb1 } from './sites/jnb1';
import { cast } from './cast/names';
import { scoring } from './scoring';
import { codexDiagrams, codexPages } from './codex';
import { missions } from './missions';
import { quizItems } from './quiz';
import { reviews } from './reviews';

export const content = {
  objectives: n10009,
  catalogue,
  sites: [jnb1],
  cast,
  scoring,
  missions,
  reviews,
  quiz: quizItems,
  codex: codexPages,
  diagrams: Object.keys(codexDiagrams),
};

export { n10009, catalogue, jnb1, cast, scoring, codexPages, codexDiagrams, missions, quizItems };
