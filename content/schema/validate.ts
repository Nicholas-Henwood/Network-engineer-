/**
 * Cross-reference validation for all content. Returns a list of readable problems;
 * an empty list means the content is good. Run by content tests before every build.
 */
import type { Fault } from '../../src/engine/faults/faults';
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
  ReviewSchema,
  SiteSchema,
  type Cast,
  type Check,
  type Mission,
  type ObjectiveMap,
  type Point,
  type QuizItem,
  type Review,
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
  reviews?: unknown[];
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
  reviews: Review[];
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
  for (const op of ops) {
    if (op.op === 'cable' && op.id) cables.add(op.id);
    if (op.op === 'inject' && op.fault.kind === 'loop') cables.add(op.fault.cable);
  }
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

interface Scene {
  site: Site;
  catalogue: Catalogue;
  devices: Map<string, string>;
  cables: Set<string>;
  where: string;
  issues: string[];
}

function checkFault(f: Fault, s: Scene): void {
  const { devices, catalogue, cables, where, issues } = s;
  const port = (ref: string) => {
    checkPortRef(ref, devices, catalogue, where, issues);
  };
  if ('port' in f) port(f.port);
  if (f.kind === 'loop') {
    port(f.a);
    port(f.b);
    for (const d of f.stpOff)
      if (!devices.has(d)) issues.push(`${where}: fault on unknown device "${d}"`);
  } else if ('cable' in f && !cables.has(f.cable)) {
    issues.push(`${where}: fault on unknown cable "${f.cable}"`);
  }
  if ('device' in f && !devices.has(f.device))
    issues.push(`${where}: fault on unknown device "${f.device}"`);
}

function checkOps(ops: SetupOp[], s: Scene): void {
  const { site, catalogue, devices, cables, where, issues } = s;
  const port = (ref: string | undefined) => {
    if (ref !== undefined) checkPortRef(ref, devices, catalogue, where, issues);
  };
  const device = (id: string, what: string) => {
    if (!devices.has(id)) issues.push(`${where}: ${what} unknown device "${id}"`);
  };
  const cable = (id: string, what: string) => {
    if (!cables.has(id)) issues.push(`${where}: ${what} unknown cable "${id}"`);
  };
  const place = (loc: { kind: string; rack?: string }) => {
    if (loc.rack !== undefined && !site.layout.racks[loc.rack])
      issues.push(`${where}: unknown rack "${loc.rack}"`);
  };
  for (const op of ops) {
    switch (op.op) {
      case 'device':
        if (!catalogue.devices[op.model]) issues.push(`${where}: unknown model "${op.model}"`);
        place(op.location);
        break;
      case 'rails':
        if (!catalogue.railKits[op.kit]) issues.push(`${where}: unknown rail kit "${op.kit}"`);
        if (!site.layout.racks[op.rack]) issues.push(`${where}: unknown rack "${op.rack}"`);
        break;
      case 'cable':
        if (!catalogue.cables[op.model]) issues.push(`${where}: unknown cable model "${op.model}"`);
        port(op.a);
        port(op.b);
        break;
      case 'permanentLink':
      case 'fibreTrunk':
        port(op.a);
        port(op.b);
        break;
      case 'move':
        device(op.device, 'move of');
        place(op.location);
        break;
      case 'removeCable':
        cable(op.cable, 'removal of');
        break;
      case 'fault':
        cable(op.cable, 'fault on');
        break;
      case 'address':
      case 'configure':
      case 'bond':
        device(op.device, `${op.op} of`);
        if (op.op === 'bond') for (const m of op.members) port(`${op.device}:${m}`);
        break;
      case 'optic':
        if (!catalogue.optics?.[op.model])
          issues.push(`${where}: unknown transceiver "${op.model}"`);
        port(op.port);
        break;
      case 'inject':
        checkFault(op.fault, s);
        break;
      case 'label':
        if (op.on.kind === 'device') device(op.on.device, 'label on');
        else cable(op.on.cable, 'label on');
        break;
    }
  }
}

function checkPatterns(patterns: string[], where: string, issues: string[]): void {
  for (const pattern of patterns) {
    try {
      new RegExp(pattern);
    } catch {
      issues.push(`${where}: bad pattern "${pattern}"`);
    }
  }
}

function checkPoints(points: Point[], s: Scene): void {
  const { site, where, issues } = s;
  const options = new Map(points.map((p) => [p.id, new Set(p.options.map((o) => o.id))]));
  if (options.size !== points.length) issues.push(`${where}: duplicate point id`);
  for (const p of points) {
    const pw = `${where} point ${p.id}`;
    const room = site.rooms.find((r) => r.id === p.room);
    if (!room) issues.push(`${pw}: unknown room "${p.room}"`);
    else if (
      Math.abs(p.x - room.x) + p.w / 2 > room.w / 2 ||
      Math.abs(p.z - room.z) + p.d / 2 > room.d / 2
    )
      issues.push(`${pw}: outside its room`);
    if (options.get(p.id)?.size !== p.options.length) issues.push(`${pw}: duplicate option id`);
    if (!p.options.some((o) => o.right)) issues.push(`${pw}: no right answer`);
    for (const o of p.options)
      for (const n of o.needs)
        if (!options.get(n.point)?.has(n.option))
          issues.push(`${pw}: needs unknown answer "${n.point} ${n.option}"`);
  }
}

function checkChecks(checks: Check[], points: Point[], s: Scene): void {
  const { site, catalogue: cat, devices, where, issues } = s;
  const known = (id: string, cw: string) => {
    if (!devices.has(id)) issues.push(`${cw}: unknown device "${id}"`);
  };
  const point = (id: string) => points.find((p) => p.id === id);
  const checkIds = new Set<string>();
  for (const c of checks) {
    if (checkIds.has(c.id)) issues.push(`${where}: duplicate check id "${c.id}"`);
    checkIds.add(c.id);
    const cw = `${where} check ${c.id}`;
    if ('device' in c && c.device !== undefined) known(c.device, cw);
    if ('rack' in c && !site.layout.racks[c.rack]) issues.push(`${cw}: unknown rack "${c.rack}"`);
    for (const key of ['port', 'a', 'b'] as const) {
      if (key in c)
        checkPortRef((c as Record<string, unknown>)[key] as string, devices, cat, cw, issues);
    }
    switch (c.type) {
      case 'pingSucceeds':
      case 'pingFails':
        known(c.from, cw);
        if (!/^\d+\.\d+\.\d+\.\d+$/.test(c.to) && !devices.has(c.to))
          issues.push(`${cw}: unknown ping target "${c.to}"`);
        break;
      case 'sshWorks':
        known(c.from, cw);
        known(c.to, cw);
        break;
      case 'stpOn':
        for (const d of c.devices) known(d, cw);
        break;
      case 'methodBefore':
        checkPatterns([...c.evidence, c.before], cw, issues);
        break;
      case 'happened':
        checkPatterns(c.evidence, cw, issues);
        break;
      case 'faultCleared':
        checkFault(c.fault, { ...s, where: cw });
        break;
      case 'answered':
        if (!point(c.point)?.options.some((o) => o.id === c.option))
          issues.push(`${cw}: unknown answer "${c.point} ${c.option}"`);
        break;
      case 'firstTry':
        for (const id of c.points) if (!point(id)) issues.push(`${cw}: unknown point "${id}"`);
        break;
      default:
        break;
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
  const reviews: Review[] = [];
  (bundle.reviews ?? []).forEach((r, i) => {
    const p = ReviewSchema.safeParse(r);
    if (p.success) reviews.push(p.data);
    else issues.push(...issuesOf(`review[${i}]`, p.error));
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
    const where = `site ${site.id}`;
    checkOps(site.base, {
      site,
      catalogue: cat,
      devices: scenarioDevices(site.base),
      cables: scenarioCables(site.base),
      where,
      issues,
    });
    for (const m of site.stock)
      if (!cat.cables[m] && !cat.optics?.[m]) issues.push(`${where}: unknown stock item "${m}"`);
    for (const r of site.lockedRacks)
      if (!site.layout.racks[r]) issues.push(`${where}: unknown locked rack "${r}"`);
    for (const x of [...(site.plant ?? []), ...(site.zones ?? [])])
      if (x.room !== null && !site.rooms.some((r) => r.id === x.room))
        issues.push(`${where}: "${x.name}" is in unknown room "${x.room}"`);
  }

  /** The parts missions and review shifts share. */
  const checkJob = (m: Mission | Review, where: string): void => {
    for (const o of m.objectives)
      if (!objectiveIds.has(o)) issues.push(`${where}: unknown objective ${o}`);
    if (!codexIds.has(m.codex)) issues.push(`${where}: unknown codex page "${m.codex}"`);
    if (!castIds.has(m.briefing.from))
      issues.push(`${where}: unknown cast member "${m.briefing.from}"`);
    if (!castIds.has(m.briefing.customer))
      issues.push(`${where}: unknown customer "${m.briefing.customer}"`);
    const site = sites.find((s) => s.id === m.scenario.site);
    if (!site) {
      issues.push(`${where}: unknown site "${m.scenario.site}"`);
      return;
    }
    const ops = [...site.base, ...m.scenario.setup];
    const scene: Scene = {
      site,
      catalogue: cat,
      devices: scenarioDevices(ops),
      cables: scenarioCables(ops),
      where,
      issues,
    };
    checkOps(m.scenario.setup, scene);
    checkPoints(m.scenario.points, scene);
    checkPatterns(
      m.scenario.mentor.map((l) => l.on),
      where,
      issues,
    );
    checkChecks(m.checks, m.scenario.points, scene);
  };

  const missionIds = new Set<string>();
  for (const m of missions) {
    const where = `mission ${m.id}`;
    if (missionIds.has(m.id)) issues.push(`${where}: duplicate id`);
    missionIds.add(m.id);
    for (const q of m.quiz) if (!quizIds.has(q)) issues.push(`${where}: unknown quiz item "${q}"`);
    if (m.quiz.length < m.quizShown)
      issues.push(`${where}: needs at least ${m.quizShown} quiz items`);
    checkJob(m, where);
  }
  const reviewIds = new Set<string>();
  for (const r of reviews) {
    const where = `review ${r.id}`;
    if (reviewIds.has(r.id)) issues.push(`${where}: duplicate id`);
    reviewIds.add(r.id);
    if (!missionIds.has(r.after)) issues.push(`${where}: after unknown mission ${r.after}`);
    checkJob(r, where);
  }

  return {
    issues,
    content: {
      objectives: objectives.data,
      catalogue: cat,
      sites,
      cast: cast.data,
      missions,
      reviews,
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
