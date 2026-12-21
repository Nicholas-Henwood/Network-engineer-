/**
 * Zod schemas for all learning content. Content files are TypeScript data; these schemas
 * check the values (and the cross-references, in content.test.ts) before every build.
 */
import { z } from 'zod';

// ---------------------------------------------------------------------------
// Sources: every factual claim carries at least one.
// ---------------------------------------------------------------------------

export const SourceSchema = z.strictObject({
  kind: z.enum(['standard', 'rfc', 'url', 'objectives', 'game']),
  ref: z.string().min(2),
  url: z.url().optional(),
  note: z.string().optional(),
  /** True when a figure from this source still needs a human check (listed in docs/VERIFY.md). */
  verify: z.boolean().optional(),
});
export type Source = z.infer<typeof SourceSchema>;

const sources = z.array(SourceSchema).min(1);

// ---------------------------------------------------------------------------
// Objectives
// ---------------------------------------------------------------------------

export const ObjectiveIdSchema = z.string().regex(/^[1-5]\.[1-9]$/);

export const ObjectiveMapSchema = z.strictObject({
  exam: z.string(),
  checkedOn: z.string(),
  domains: z
    .array(
      z.strictObject({ id: z.number().int().min(1).max(5), title: z.string(), weight: z.number() }),
    )
    .length(5),
  objectives: z
    .array(
      z.strictObject({
        id: ObjectiveIdSchema,
        domain: z.number().int(),
        title: z.string().min(10),
      }),
    )
    .min(20),
});
export type ObjectiveMap = z.infer<typeof ObjectiveMapSchema>;

// ---------------------------------------------------------------------------
// Catalogue (mirrors engine types)
// ---------------------------------------------------------------------------

const PortModelSchema = z.strictObject({
  name: z.string().min(1),
  label: z.string().regex(/^[A-Z0-9-]+$/),
  kind: z.enum(['rj45', 'c13-outlet', 'c14-inlet', 'sfp-cage', 'console', 'decor']),
  role: z.enum(['network', 'passive', 'power-in', 'power-out', 'mgmt', 'decor']),
  face: z.enum(['front', 'back']),
  xMm: z.number().min(0),
  yMm: z.number().min(0),
  wMm: z.number().positive(),
  hMm: z.number().positive(),
  speeds: z.array(z.union([z.literal(100), z.literal(1000), z.literal(10000)])).optional(),
  psu: z.number().int().positive().optional(),
});

export const DeviceModelSchema = z
  .strictObject({
    id: z.string(),
    name: z.string(),
    kind: z.enum(['switch', 'server', 'patch-panel', 'pdu', 'blank']),
    heightU: z.number().int().min(0).max(8),
    heightMm: z.number().positive().optional(),
    widthMm: z.number().positive(),
    depthMm: z.number().positive(),
    mounting: z.enum(['rails', 'ears', 'zero-u']),
    railKit: z.string().optional(),
    airflow: z.enum(['front-to-back', 'back-to-front']).optional(),
    powerW: z.number().min(0).optional(),
    breakerA: z.number().positive().optional(),
    voltageV: z.number().positive().optional(),
    colour: z.string(),
    ports: z.array(PortModelSchema),
    button: z
      .strictObject({ face: z.enum(['front', 'back']), xMm: z.number(), yMm: z.number() })
      .optional(),
  })
  .superRefine((m, ctx) => {
    const names = new Set<string>();
    for (const p of m.ports) {
      if (names.has(p.name))
        ctx.addIssue({ code: 'custom', message: `duplicate port ${p.name} on ${m.id}` });
      names.add(p.name);
      if (p.xMm > m.widthMm)
        ctx.addIssue({ code: 'custom', message: `${m.id}:${p.name} is outside the face` });
      const faceHeightMm = m.heightU > 0 ? m.heightU * 44.45 : (m.heightMm ?? 0);
      if (p.yMm > faceHeightMm)
        ctx.addIssue({ code: 'custom', message: `${m.id}:${p.name} is above the face` });
    }
    if (m.mounting === 'rails' && !m.railKit)
      ctx.addIssue({ code: 'custom', message: `${m.id} needs a rail kit` });
    if (m.mounting === 'zero-u' && m.heightU !== 0)
      ctx.addIssue({ code: 'custom', message: `${m.id} is zero-U` });
  });

export const CableModelSchema = z.strictObject({
  id: z.string(),
  name: z.string(),
  kind: z.enum(['patch', 'power']),
  category: z.enum(['cat5e', 'cat6', 'cat6a']).optional(),
  plugs: z.tuple([z.enum(['rj45', 'c13', 'c14']), z.enum(['rj45', 'c13', 'c14'])]),
  lengthM: z.number().positive(),
  colour: z.string(),
});

export const CatalogueSchema = z.strictObject({
  devices: z.record(z.string(), DeviceModelSchema),
  cables: z.record(z.string(), CableModelSchema),
  railKits: z.record(
    z.string(),
    z.strictObject({ id: z.string(), name: z.string(), heightU: z.number().int().positive() }),
  ),
});

// ---------------------------------------------------------------------------
// Sites, layout and scenario set-up
// ---------------------------------------------------------------------------

const PortRefSchema = z.string().regex(/^[^:]+:.+$/);

const DeviceLocationSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('rack'),
    rack: z.string(),
    u: z.number().int().min(1),
    side: z.enum(['front', 'rear']),
  }),
  z.strictObject({
    kind: z.literal('zero-u'),
    rack: z.string(),
    position: z.enum(['left', 'right']),
  }),
  z.strictObject({ kind: z.literal('store'), place: z.string() }),
]);

export const SetupOpSchema = z.discriminatedUnion('op', [
  z.strictObject({
    op: z.literal('device'),
    id: z.string(),
    model: z.string(),
    hostname: z.string().optional(),
    location: DeviceLocationSchema,
    powerButton: z.boolean().optional(),
    ips: z
      .array(z.strictObject({ iface: z.string(), addr: z.string(), prefix: z.number().int() }))
      .optional(),
    feed: z.enum(['A', 'B']).optional(),
    trafficFps: z.number().min(0).optional(),
  }),
  z.strictObject({
    op: z.literal('rails'),
    rack: z.string(),
    u: z.number().int(),
    kit: z.string(),
  }),
  z.strictObject({
    op: z.literal('cable'),
    id: z.string().optional(),
    model: z.string(),
    a: PortRefSchema.optional(),
    b: PortRefSchema.optional(),
    fault: z.strictObject({ kind: z.literal('split-pair') }).optional(),
  }),
  z.strictObject({
    op: z.literal('permanentLink'),
    a: PortRefSchema,
    b: PortRefSchema,
    lengthM: z.number().positive(),
    category: z.enum(['cat6', 'cat6a']),
  }),
  z.strictObject({
    /** Move a device defined earlier (in the site's base state) somewhere else. */
    op: z.literal('move'),
    device: z.string(),
    location: DeviceLocationSchema,
    powerButton: z.boolean().optional(),
  }),
  z.strictObject({
    /** Put a fault on a cable defined earlier. */
    op: z.literal('fault'),
    cable: z.string(),
    fault: z.strictObject({ kind: z.literal('split-pair') }),
  }),
  z.strictObject({
    op: z.literal('label'),
    text: z.string(),
    on: z.discriminatedUnion('kind', [
      z.strictObject({ kind: z.literal('cable-end'), cable: z.string(), end: z.enum(['a', 'b']) }),
      z.strictObject({ kind: z.literal('device'), device: z.string() }),
    ]),
  }),
]);
export type SetupOp = z.infer<typeof SetupOpSchema>;

const Rect = z.strictObject({
  x: z.number(),
  z: z.number(),
  w: z.number().positive(),
  d: z.number().positive(),
});

export const SiteSchema = z.strictObject({
  id: z.string(),
  name: z.string(),
  campus: z.strictObject({
    width: z.number().positive(),
    depth: z.number().positive(),
    buildings: z.array(
      Rect.extend({
        id: z.string(),
        name: z.string(),
        kind: z.enum(['data-hall', 'plant', 'noc', 'security', 'loading', 'office']),
        height: z.number().positive(),
        /** Room id this building opens into, if playable. */
        room: z.string().optional(),
        /** Act in which it opens, for locked buildings. */
        opensInAct: z.number().int().optional(),
      }),
    ),
  }),
  rooms: z.array(
    Rect.extend({
      id: z.string(),
      name: z.string(),
      building: z.string(),
      coldAisles: z.array(Rect),
      hotAisles: z.array(Rect),
      cart: z.strictObject({
        id: z.string(),
        parked: z.strictObject({ x: z.number(), z: z.number() }),
      }),
      shelf: z.strictObject({ x: z.number(), z: z.number() }),
      door: z.strictObject({ x: z.number(), z: z.number() }),
    }),
  ),
  layout: z.strictObject({
    racks: z.record(
      z.string(),
      z.strictObject({
        id: z.string(),
        row: z.string(),
        x: z.number(),
        z: z.number(),
        widthM: z.number().positive(),
        depthM: z.number().positive(),
        heightU: z.number().int().positive(),
        baseM: z.number().min(0),
      }),
    ),
    rows: z.record(
      z.string(),
      z.strictObject({
        id: z.string(),
        room: z.string(),
        racks: z.array(z.string()),
        trayM: z.number().positive(),
      }),
    ),
  }),
  /** Racks that belong to other customers: drawn closed and locked. */
  lockedRacks: z.array(z.string()),
  /** Starting state shared by every mission at this site. */
  base: z.array(SetupOpSchema),
  /** Cable models available on the stock shelf. */
  stock: z.array(z.string()),
});
export type Site = z.infer<typeof SiteSchema>;

// ---------------------------------------------------------------------------
// Codex
// ---------------------------------------------------------------------------

export const CodexFrontMatterSchema = z.strictObject({
  id: z.string().regex(/^[a-z0-9-]+$/),
  title: z.string().min(3),
  objectives: z.array(ObjectiveIdSchema),
  sources,
  diagram: z.string().optional(),
  furtherStudy: z.array(z.strictObject({ title: z.string(), url: z.url() })).optional(),
});
export type CodexFrontMatter = z.infer<typeof CodexFrontMatterSchema>;

export const CODEX_MAX_WORDS = 400;

// ---------------------------------------------------------------------------
// Quiz
// ---------------------------------------------------------------------------

export const QuizItemSchema = z
  .strictObject({
    id: z.string().regex(/^q\.[a-z0-9.-]+$/),
    objectives: z.array(ObjectiveIdSchema).min(1),
    difficulty: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    prompt: z.string().min(10),
    options: z
      .array(z.strictObject({ id: z.string(), text: z.string().min(1) }))
      .min(2)
      .max(5),
    answer: z.string(),
    explanation: z.string().min(10),
    sources,
  })
  .superRefine((q, ctx) => {
    if (!q.options.some((o) => o.id === q.answer)) {
      ctx.addIssue({ code: 'custom', message: `${q.id}: answer ${q.answer} is not an option` });
    }
    if (new Set(q.options.map((o) => o.id)).size !== q.options.length) {
      ctx.addIssue({ code: 'custom', message: `${q.id}: duplicate option ids` });
    }
  });
export type QuizItem = z.infer<typeof QuizItemSchema>;

// ---------------------------------------------------------------------------
// Missions and checks
// ---------------------------------------------------------------------------

const checkBase = {
  id: z.string().regex(/^[a-z0-9-]+$/),
  weight: z.number().positive(),
  /** core checks make up most of the score; tidiness checks are scored separately. */
  category: z.enum(['core', 'tidiness']).default('core'),
  /** Shown on the tablet checklist. */
  task: z.string().min(5),
  hints: z.tuple([z.string().min(5), z.string().min(5), z.string().min(5)]),
  debrief: z.strictObject({ pass: z.string().min(5), fail: z.string().min(5) }),
};

export const CheckSchema = z.discriminatedUnion('type', [
  z.strictObject({
    ...checkBase,
    type: z.literal('railsInstalled'),
    rack: z.string(),
    u: z.number().int(),
  }),
  z.strictObject({
    ...checkBase,
    type: z.literal('deviceMounted'),
    device: z.string(),
    rack: z.string(),
    u: z.number().int(),
  }),
  z.strictObject({
    ...checkBase,
    type: z.literal('deviceFacing'),
    device: z.string(),
    side: z.enum(['front', 'rear']),
  }),
  z.strictObject({ ...checkBase, type: z.literal('psusOnDistinctFeeds'), device: z.string() }),
  z.strictObject({
    ...checkBase,
    type: z.literal('devicePowered'),
    device: z.string(),
    allPsus: z.boolean().default(true),
  }),
  z.strictObject({ ...checkBase, type: z.literal('deviceLabelled'), device: z.string() }),
  z.strictObject({
    ...checkBase,
    type: z.literal('linkUp'),
    port: PortRefSchema,
    minSpeed: z.number().int().optional(),
  }),
  z.strictObject({
    ...checkBase,
    type: z.literal('channelComplete'),
    a: PortRefSchema,
    b: PortRefSchema,
  }),
  z.strictObject({
    ...checkBase,
    type: z.literal('linkCertified'),
    a: PortRefSchema,
    b: PortRefSchema,
  }),
  z.strictObject({ ...checkBase, type: z.literal('channelLeadsCertified'), port: PortRefSchema }),
  z.strictObject({ ...checkBase, type: z.literal('channelLabelled'), port: PortRefSchema }),
  z.strictObject({
    ...checkBase,
    type: z.literal('channelTidy'),
    port: PortRefSchema,
    maxSlackM: z.number().positive(),
  }),
  z.strictObject({
    ...checkBase,
    type: z.literal('pingSucceeds'),
    /** Device id to ping from. */
    from: z.string(),
    /** Device id or IPv4 address to ping. */
    to: z.string(),
    /** Probes to send (defaults to minReplies). */
    count: z.number().int().min(1).max(100).optional(),
    minReplies: z.number().int().min(1),
  }),
  z.strictObject({
    ...checkBase,
    type: z.literal('commandRun'),
    /** Device the command must run on; any device if left out. */
    device: z.string().optional(),
    /** Start of the command in full, as the CLI records it (`show interfaces`). */
    command: z.string().min(2),
  }),
  z.strictObject({
    ...checkBase,
    type: z.literal('countersClean'),
    port: PortRefSchema,
    forMs: z.number().int().positive(),
  }),
  z.strictObject({ ...checkBase, type: z.literal('cableOutOfService'), cable: z.string() }),
  z.strictObject({
    ...checkBase,
    type: z.literal('methodBefore'),
    /**
     * Regular expressions matched against `<kind> <what>` of each evidence-log entry, such as
     * `^command a01-sw1 show interfaces`. At least one must match an entry...
     */
    evidence: z.array(z.string()).min(1),
    /** ...that comes before the first entry matching this expression. */
    before: z.string(),
  }),
]);
export type Check = z.infer<typeof CheckSchema>;
export type CheckInput = z.input<typeof CheckSchema>;

export const MissionSchema = z.strictObject({
  id: z.string().regex(/^\d+\.\d+$/),
  act: z.number().int().min(0).max(9),
  title: z.string().min(3),
  summary: z.string().min(10),
  objectives: z.array(ObjectiveIdSchema).min(1),
  codex: z.string(),
  briefing: z.strictObject({
    ticket: z.string(),
    from: z.string(),
    customer: z.string(),
    context: z.string().min(20),
    task: z.string().min(20),
  }),
  scenario: z.strictObject({
    site: z.string(),
    seed: z.number().int(),
    setup: z.array(SetupOpSchema),
    /** Rail kits waiting on the cart. */
    cartRails: z.array(z.string()).default([]),
    /** Tools on the belt at the start. */
    belt: z
      .array(z.enum(['tablet', 'laptop', 'certifier', 'label-maker']))
      .max(6)
      .default(['tablet', 'laptop', 'certifier', 'label-maker']),
  }),
  checks: z.array(CheckSchema).min(1),
  quiz: z.array(z.string()).min(2),
  quizShown: z.number().int().min(2).max(3).default(3),
  debrief: z.strictObject({ realWorld: z.string().min(20) }),
  sources,
});
export type Mission = z.infer<typeof MissionSchema>;
export type MissionInput = z.input<typeof MissionSchema>;

/** Typed helper for mission files. Validation happens in content tests and at build. */
export function defineMission(m: MissionInput): MissionInput {
  return m;
}

// ---------------------------------------------------------------------------
// Scoring and cast
// ---------------------------------------------------------------------------

export const ScoringSchema = z
  .strictObject({
    weights: z.strictObject({ core: z.number(), quiz: z.number(), tidiness: z.number() }),
    hintPenalty: z.tuple([z.number(), z.number(), z.number()]),
    mastery: z.number().min(0).max(100),
  })
  .refine(
    (s) => s.weights.core + s.weights.quiz + s.weights.tidiness === 100,
    'weights must add up to 100',
  );
export type Scoring = z.infer<typeof ScoringSchema>;

export const CastSchema = z.array(
  z.strictObject({
    id: z.string(),
    kind: z.enum(['person', 'company', 'campus']),
    name: z.string(),
    role: z.string(),
  }),
);
export type Cast = z.infer<typeof CastSchema>;
