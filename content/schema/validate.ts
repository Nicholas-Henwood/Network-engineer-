/**
 * Cross-reference validation for all content. Returns a list of readable problems;
 * an empty list means the content is good. Run by content tests before every build.
 */
import type { Catalogue } from '../../src/engine/types';
import {
  CastSchema,
  CatalogueSchema,
  CodexFrontMatterSchema,
  CODEX_MAX_WORDS,
  MissionSchema,
  ObjectiveMapSchema,
  QuizItemSchema,
  ScoringSchema,
  SiteSchema,
  type Cast,
  type Mission,
  type ObjectiveMap,
  type QuizItem,
  type SetupOp,
  type Site,
} from './index';
import type { z } from 'zod';

export interface CompiledCodex {
  path: string;
  frontMatter: unknown;
  wordCount: number;
  text: string;
  html: string;
}

export interface ContentBundle {
  objectives: unknown;
  catalogue: unknown;
  sites: unknown[];
  cast: unknown;
  scoring: unknown;
  missions: unknown[];
  quiz: unknown[];
  codex: CompiledCodex[];
  /** Names of the codex diagram files (`channel` for diagrams/channel.svg). */
  diagrams?: readonly string[];
}

export interface ValidatedContent {
  objectives: ObjectiveMap;
  catalogue: Catalogue;
  sites: Site[];
  cast: Cast;
  missions: Mission[];
  quiz: QuizItem[];
  codex: { path: string; frontMatter: z.infer<typeof CodexFrontMatterSchema>; wordCount: number }[];
}

function issuesOf(label: string, error: z.ZodError): string[] {
  return error.issues.map((i) => `${label}: ${i.path.join('.') || '(root)'} ${i.message}`);
}

/** Collect device ids, their models and rack ids that exist once the ops have run. */
function scenarioDevices(ops: SetupOp[]): Map<string, string> {
  const devices = new Map<string, string>();
  for (const op of ops) if (op.op === 'device') devices.set(op.id, op.model);
  return devices;
}

function scenarioCables(ops: SetupOp[]): Set<string> {
  const cables = new Set<string>();
  for (const op of ops) if (op.op === 'cable' && op.id) cables.add(op.id);
  return cables;
}

function checkPortRef(
  ref: string,
  devices: Map<string, string>,
  catalogue: Catalogue,
  where: string,
  issues: string[],
): void {
  const i = ref.indexOf(':');
  const dev = ref.slice(0, i);
  const port = ref.slice(i + 1);
  const model = devices.get(dev);
  if (!model) {
    issues.push(`${where}: unknown device "${dev}" in ${ref}`);
    return;
  }
  const m = catalogue.devices[model];
  if (!m?.ports.some((p) => p.name === port))
    issues.push(`${where}: device "${dev}" has no port "${port}"`);
}

function checkOps(
  ops: SetupOp[],
  site: Site,
  catalogue: Catalogue,
  devices: Map<string, string>,
  cables: Set<string>,
  where: string,
  issues: string[],
): void {
  for (const op of ops) {
    if (op.op === 'device') {
      if (!catalogue.devices[op.model]) issues.push(`${where}: unknown model "${op.model}"`);
      if (op.location.kind !== 'store' && !site.layout.racks[op.location.rack]) {
        issues.push(`${where}: unknown rack "${op.location.rack}"`);
      }
    } else if (op.op === 'rails') {
      if (!catalogue.railKits[op.kit]) issues.push(`${where}: unknown rail kit "${op.kit}"`);
      if (!site.layout.racks[op.rack]) issues.push(`${where}: unknown rack "${op.rack}"`);
    } else if (op.op === 'cable') {
      if (!catalogue.cables[op.model]) issues.push(`${where}: unknown cable model "${op.model}"`);
      if (op.a) checkPortRef(op.a, devices, catalogue, where, issues);
      if (op.b) checkPortRef(op.b, devices, catalogue, where, issues);
    } else if (op.op === 'permanentLink') {
      checkPortRef(op.a, devices, catalogue, where, issues);
      checkPortRef(op.b, devices, catalogue, where, issues);
    } else if (op.op === 'move') {
      if (!devices.has(op.device)) issues.push(`${where}: move of unknown device "${op.device}"`);
      if (op.location.kind !== 'store' && !site.layout.racks[op.location.rack]) {
        issues.push(`${where}: unknown rack "${op.location.rack}"`);
      }
    } else if (op.op === 'fault') {
      if (!cables.has(op.cable)) issues.push(`${where}: fault on unknown cable "${op.cable}"`);
    } else if (op.on.kind === 'device' && !devices.has(op.on.device)) {
      issues.push(`${where}: label on unknown device "${op.on.device}"`);
    } else if (op.on.kind === 'cable-end' && !cables.has(op.on.cable)) {
      issues.push(`${where}: label on unknown cable "${op.on.cable}"`);
    }
  }
}

export function validateContent(bundle: ContentBundle): {
  issues: string[];
  content: ValidatedContent | null;
} {
  const issues: string[] = [];

  const objectives = ObjectiveMapSchema.safeParse(bundle.objectives);
  if (!objectives.success) issues.push(...issuesOf('objectives', objectives.error));
  const catalogue = CatalogueSchema.safeParse(bundle.catalogue);
  if (!catalogue.success) issues.push(...issuesOf('catalogue', catalogue.error));
  const cast = CastSchema.safeParse(bundle.cast);
  if (!cast.success) issues.push(...issuesOf('cast', cast.error));
  const scoring = ScoringSchema.safeParse(bundle.scoring);
  if (!scoring.success) issues.push(...issuesOf('scoring', scoring.error));

  const sites: Site[] = [];
  bundle.sites.forEach((s, i) => {
    const r = SiteSchema.safeParse(s);
    if (r.success) sites.push(r.data);
    else issues.push(...issuesOf(`site[${i}]`, r.error));
  });
  const missions: Mission[] = [];
  bundle.missions.forEach((m, i) => {
    const r = MissionSchema.safeParse(m);
    if (r.success) missions.push(r.data);
    else issues.push(...issuesOf(`mission[${i}]`, r.error));
  });
  const quiz: QuizItem[] = [];
  bundle.quiz.forEach((q, i) => {
    const r = QuizItemSchema.safeParse(q);
    if (r.success) quiz.push(r.data);
    else issues.push(...issuesOf(`quiz[${i}]`, r.error));
  });
  const codex: ValidatedContent['codex'] = [];
  for (const page of bundle.codex) {
    const r = CodexFrontMatterSchema.safeParse(page.frontMatter);
    if (!r.success) {
      issues.push(...issuesOf(`codex ${page.path}`, r.error));
      continue;
    }
    if (page.wordCount > CODEX_MAX_WORDS) {
      issues.push(
        `codex ${page.path}: ${page.wordCount} words, over the ${CODEX_MAX_WORDS}-word limit`,
      );
    }
    codex.push({ path: page.path, frontMatter: r.data, wordCount: page.wordCount });
  }

  if (!objectives.success || !catalogue.success || !cast.success) return { issues, content: null };

  const cat = catalogue.data as Catalogue;
  const objectiveIds = new Set(objectives.data.objectives.map((o) => o.id));
  const castIds = new Set(cast.data.map((c) => c.id));
  const codexIds = new Set<string>();
  for (const c of codex) {
    if (codexIds.has(c.frontMatter.id)) issues.push(`codex: duplicate id "${c.frontMatter.id}"`);
    codexIds.add(c.frontMatter.id);
    for (const o of c.frontMatter.objectives) {
      if (!objectiveIds.has(o)) issues.push(`codex ${c.frontMatter.id}: unknown objective ${o}`);
    }
    const diagram = c.frontMatter.diagram;
    if (diagram !== undefined && bundle.diagrams && !bundle.diagrams.includes(diagram))
      issues.push(`codex ${c.frontMatter.id}: unknown diagram "${diagram}"`);
  }
  const quizIds = new Set<string>();
  for (const q of quiz) {
    if (quizIds.has(q.id)) issues.push(`quiz: duplicate id "${q.id}"`);
    quizIds.add(q.id);
    for (const o of q.objectives)
      if (!objectiveIds.has(o)) issues.push(`${q.id}: unknown objective ${o}`);
  }

  for (const site of sites) {
    const devices = scenarioDevices(site.base);
    checkOps(site.base, site, cat, devices, scenarioCables(site.base), `site ${site.id}`, issues);
    for (const m of site.stock)
      if (!cat.cables[m]) issues.push(`site ${site.id}: unknown stock item "${m}"`);
    for (const r of site.lockedRacks)
      if (!site.layout.racks[r]) issues.push(`site ${site.id}: unknown locked rack "${r}"`);
  }

  const missionIds = new Set<string>();
  for (const m of missions) {
    const where = `mission ${m.id}`;
    if (missionIds.has(m.id)) issues.push(`${where}: duplicate id`);
    missionIds.add(m.id);
    for (const o of m.objectives)
      if (!objectiveIds.has(o)) issues.push(`${where}: unknown objective ${o}`);
    if (!codexIds.has(m.codex)) issues.push(`${where}: unknown codex page "${m.codex}"`);
    for (const q of m.quiz) if (!quizIds.has(q)) issues.push(`${where}: unknown quiz item "${q}"`);
    if (m.quiz.length < m.quizShown)
      issues.push(`${where}: needs at least ${m.quizShown} quiz items`);
    if (!castIds.has(m.briefing.from))
      issues.push(`${where}: unknown cast member "${m.briefing.from}"`);
    if (!castIds.has(m.briefing.customer))
      issues.push(`${where}: unknown customer "${m.briefing.customer}"`);
    const site = sites.find((s) => s.id === m.scenario.site);
    if (!site) {
      issues.push(`${where}: unknown site "${m.scenario.site}"`);
      continue;
    }
    const ops = [...site.base, ...m.scenario.setup];
    const devices = scenarioDevices(ops);
    checkOps(m.scenario.setup, site, cat, devices, scenarioCables(ops), where, issues);
    const checkIds = new Set<string>();
    for (const c of m.checks) {
      if (checkIds.has(c.id)) issues.push(`${where}: duplicate check id "${c.id}"`);
      checkIds.add(c.id);
      const cw = `${where} check ${c.id}`;
      if ('device' in c && c.device !== undefined && !devices.has(c.device))
        issues.push(`${cw}: unknown device "${c.device}"`);
      if ('rack' in c && !site.layout.racks[c.rack]) issues.push(`${cw}: unknown rack "${c.rack}"`);
      for (const key of ['port', 'a', 'b'] as const) {
        if (key in c)
          checkPortRef((c as Record<string, unknown>)[key] as string, devices, cat, cw, issues);
      }
      if (c.type === 'pingSucceeds') {
        if (!devices.has(c.from)) issues.push(`${cw}: unknown device "${c.from}"`);
        if (!/^\d+\.\d+\.\d+\.\d+$/.test(c.to) && !devices.has(c.to))
          issues.push(`${cw}: unknown ping target "${c.to}"`);
      }
      if (c.type === 'methodBefore') {
        for (const pattern of [...c.evidence, c.before]) {
          try {
            new RegExp(pattern);
          } catch {
            issues.push(`${cw}: bad pattern "${pattern}"`);
          }
        }
      }
    }
  }

  return {
    issues,
    content: {
      objectives: objectives.data,
      catalogue: cat,
      sites,
      cast: cast.data,
      missions,
      quiz,
      codex,
    },
  };
}

export interface CoverageRow {
  id: string;
  title: string;
  missions: string[];
  codex: string[];
  quiz: number;
}

export function objectiveCoverage(content: ValidatedContent): CoverageRow[] {
  return content.objectives.objectives.map((o) => ({
    id: o.id,
    title: o.title,
    missions: content.missions.filter((m) => m.objectives.includes(o.id)).map((m) => m.id),
    codex: content.codex
      .filter((c) => c.frontMatter.objectives.includes(o.id))
      .map((c) => c.frontMatter.id),
    quiz: content.quiz.filter((q) => q.objectives.includes(o.id)).length,
  }));
}
