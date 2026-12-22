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
  kind: z.enum(['rj45', 'c13-outlet', 'c14-inlet', 'sfp-cage', 'lc-duplex', 'console', 'decor']),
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

const FibreTypeSchema = z.enum(['om3', 'om4', 'os2']);
const PlugSchema = z.enum(['rj45', 'c13', 'c14', 'lc']);

export const CableModelSchema = z.strictObject({
  id: z.string(),
  name: z.string(),
  kind: z.enum(['patch', 'power']),
  category: z.enum(['cat5e', 'cat6', 'cat6a']).optional(),
  fibre: FibreTypeSchema.optional(),
  plugs: z.tuple([PlugSchema, PlugSchema]),
  lengthM: z.number().positive(),
  colour: z.string(),
});

export const OpticModelSchema = z.strictObject({
  id: z.string(),
  name: z.string(),
  short: z.string().optional(),
  fibre: z.enum(['multimode', 'singlemode']),
  wavelengthNm: z.number().positive(),
  speed: z.union([z.literal(100), z.literal(1000), z.literal(10000)]),
  reachM: z.partialRecord(FibreTypeSchema, z.number().positive()),
  txDbm: z.number(),
  txMinDbm: z.number(),
  rxMinDbm: z.number(),
  colour: z.string(),
});

export const CatalogueSchema = z.strictObject({
  devices: z.record(z.string(), DeviceModelSchema),
  cables: z.record(z.string(), CableModelSchema),
  railKits: z.record(
    z.string(),
    z.strictObject({ id: z.string(), name: z.string(), heightU: z.number().int().positive() }),
  ),
  optics: z.record(z.string(), OpticModelSchema).optional(),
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

const FaceSchema = z.enum(['clean', 'dust', 'oil', 'damaged']);
const VlanSchema = z.number().int().min(1).max(4094);

/** Mirrors the engine's `Fault`. */
export const FaultSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('split-pair'), cable: z.string() }),
  z.strictObject({
    kind: z.literal('dirty-end'),
    cable: z.string(),
    end: z.enum(['a', 'b']),
    soil: z.enum(['dust', 'oil', 'damaged']),
  }),
  z.strictObject({ kind: z.literal('polarity'), cable: z.string(), port: PortRefSchema }),
  z.strictObject({
    kind: z.literal('failing-optic'),
    port: PortRefSchema,
    fadedDb: z.number().positive(),
    fadeDbPerHour: z.number().min(0).exactOptional(),
  }),
  z.strictObject({
    kind: z.literal('wrong-vlan'),
    port: PortRefSchema,
    vlan: VlanSchema,
    right: VlanSchema,
  }),
  z.strictObject({
    kind: z.literal('loop'),
    cable: z.string(),
    model: z.string(),
    a: PortRefSchema,
    b: PortRefSchema,
    stpOff: z.array(z.string()),
  }),
  z.strictObject({ kind: z.literal('failed-psu'), device: z.string(), psu: z.number().int() }),
  z.strictObject({ kind: z.literal('missing-blank'), device: z.string(), place: z.string() }),
  z.strictObject({ kind: z.literal('backwards'), device: z.string() }),
]);

/** Mirrors the engine's `ConfigChange`. */
export const ConfigChangeSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('vlan'),
    vlan: VlanSchema,
    name: z.string().exactOptional(),
  }),
  z.strictObject({
    kind: z.literal('switchport'),
    port: z.string(),
    set: z.strictObject({
      mode: z.enum(['access', 'trunk']).exactOptional(),
      access: VlanSchema.exactOptional(),
      native: VlanSchema.exactOptional(),
      allowed: z.array(VlanSchema).nullable().exactOptional(),
      group: z.number().int().nullable().exactOptional(),
    }),
  }),
  z.strictObject({
    kind: z.literal('stp'),
    enabled: z.boolean().exactOptional(),
    priority: z.number().int().exactOptional(),
  }),
  z.strictObject({
    kind: z.literal('address'),
    vlan: VlanSchema,
    addr: z.string(),
    prefix: z.number().int(),
  }),
  z.strictObject({ kind: z.literal('user'), name: z.string(), secret: z.string() }),
  z.strictObject({ kind: z.literal('keys') }),
  z.strictObject({ kind: z.literal('ssh'), on: z.boolean() }),
]);
export type ConfigChange = z.infer<typeof ConfigChangeSchema>;

const FacilitySpecSchema = z.strictObject({
  baseLoadW: z.number().min(0),
  confirmMs: z.number().positive(),
  startMs: z.number().positive(),
  returnMs: z.number().positive(),
  cooldownMs: z.number().positive(),
  generators: z.array(z.string()).min(1),
  ups: z.strictObject({ capacityWh: z.number().positive(), rechargeW: z.number().positive() }),
});

const EnvSpecSchema = z.strictObject({
  supplyC: z.number(),
  openUPerKwC: z.number().min(0),
  maxRecirculationC: z.number().min(0),
  reversedPerKwC: z.number().min(0),
  maxReversedC: z.number().min(0),
  exhaustPerKwC: z.number().min(0),
  settleMs: z.number().positive(),
});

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
    /** A switch out of the box: nothing saved, so it starts with factory settings. */
    factory: z.boolean().optional(),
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
    faces: z.strictObject({ a: FaceSchema, b: FaceSchema }).optional(),
    flipped: z.boolean().optional(),
  }),
  z.strictObject({ op: z.literal('removeCable'), cable: z.string() }),
  z.strictObject({
    op: z.literal('address'),
    device: z.string(),
    ip: z
      .strictObject({ iface: z.string(), addr: z.string(), prefix: z.number().int() })
      .nullable(),
  }),
  z.strictObject({
    op: z.literal('fibreTrunk'),
    a: PortRefSchema,
    b: PortRefSchema,
    lengthM: z.number().positive(),
    fibre: FibreTypeSchema,
    splices: z.number().int().min(0).optional(),
    straight: z.boolean().optional(),
  }),
  z.strictObject({
    op: z.literal('optic'),
    id: z.string().optional(),
    model: z.string(),
    port: PortRefSchema,
  }),
  z.strictObject({
    op: z.literal('configure'),
    device: z.string(),
    changes: z.array(ConfigChangeSchema),
  }),
  z.strictObject({
    op: z.literal('bond'),
    device: z.string(),
    name: z.string(),
    members: z.array(z.string()).min(2),
  }),
  /** Put in a fault from the fault library. */
  z.strictObject({ op: z.literal('inject'), fault: FaultSchema }),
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
      cart: z
        .strictObject({
          id: z.string(),
          parked: z.strictObject({ x: z.number(), z: z.number() }),
        })
        .optional(),
      shelf: z.strictObject({ x: z.number(), z: z.number() }).optional(),
      door: z.strictObject({ x: z.number(), z: z.number() }),
      /** Furniture and fixtures, drawn as plain blocks. */
      props: z
        .array(
          Rect.extend({
            h: z.number().positive(),
            colour: z.string(),
            label: z.string().optional(),
          }),
        )
        .optional(),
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
  /** Cable and transceiver models available on the stock shelf. */
  stock: z.array(z.string()),
  /** The building's power chain, and the air model of the racks. */
  facility: FacilitySpecSchema.optional(),
  environment: EnvSpecSchema.optional(),
  /** Equipment in the plant room, in the order the power flows through it. */
  plant: z
    .array(
      Rect.extend({
        id: z.string(),
        room: z.string(),
        name: z.string(),
        kind: z.enum(['utility', 'generator', 'ats', 'ups', 'distribution']),
        /** Generator id, or the feed of a UPS or distribution board. */
        unit: z.string().optional(),
        h: z.number().positive(),
        about: z.string().min(20),
      }),
    )
    .optional(),
  /** Security zones, for the floor-plan overlay. `room` is null on the site map. */
  zones: z
    .array(
      Rect.extend({
        room: z.string().nullable(),
        level: z.enum(['public', 'controlled', 'white-space']),
        name: z.string(),
      }),
    )
    .optional(),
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
  /** The latest answer at a point is this one. */
  z.strictObject({
    ...checkBase,
    type: z.literal('answered'),
    point: z.string(),
    option: z.string(),
  }),
  /** Every one of these points was answered rightly at the first try. */
  z.strictObject({ ...checkBase, type: z.literal('firstTry'), points: z.array(z.string()).min(1) }),
  /** The evidence log has entries matching each expression, in this order. */
  z.strictObject({
    ...checkBase,
    type: z.literal('happened'),
    evidence: z.array(z.string()).min(1),
  }),
  z.strictObject({ ...checkBase, type: z.literal('faultCleared'), fault: FaultSchema }),
  z.strictObject({
    ...checkBase,
    type: z.literal('inletBelow'),
    rack: z.string(),
    maxC: z.number(),
  }),
  /** The hall is back on the utility supply, with nothing running on battery. */
  z.strictObject({ ...checkBase, type: z.literal('onUtility') }),
  /** Every lead end on the channel has a passing scope test since it was last touched. */
  z.strictObject({ ...checkBase, type: z.literal('endsInspected'), port: PortRefSchema }),
  /** The latest light test on this channel's fibre passed. */
  z.strictObject({
    ...checkBase,
    type: z.literal('fibreTested'),
    port: PortRefSchema,
    test: z.enum(['loss', 'vfl']),
  }),
  z.strictObject({ ...checkBase, type: z.literal('opticHealthy'), port: PortRefSchema }),
  z.strictObject({
    ...checkBase,
    type: z.literal('accessVlan'),
    port: PortRefSchema,
    vlan: VlanSchema,
  }),
  z.strictObject({
    ...checkBase,
    type: z.literal('trunkCarries'),
    port: PortRefSchema,
    vlans: z.array(VlanSchema).min(1),
    /** Nothing else may be allowed on it. */
    only: z.boolean().default(false),
  }),
  z.strictObject({
    ...checkBase,
    type: z.literal('pingFails'),
    from: z.string(),
    to: z.string(),
  }),
  z.strictObject({
    ...checkBase,
    type: z.literal('stpOn'),
    devices: z.array(z.string()).min(1),
  }),
  z.strictObject({ ...checkBase, type: z.literal('noStorm') }),
  /** This server's bond is one link on this many working members. */
  z.strictObject({
    ...checkBase,
    type: z.literal('bondUp'),
    device: z.string(),
    members: z.number().int().min(1),
  }),
  z.strictObject({ ...checkBase, type: z.literal('configSaved'), device: z.string() }),
  z.strictObject({
    ...checkBase,
    type: z.literal('hostnameIs'),
    device: z.string(),
    hostname: z.string(),
  }),
  z.strictObject({
    ...checkBase,
    type: z.literal('managementIp'),
    device: z.string(),
    vlan: VlanSchema,
    addr: z.string(),
  }),
  /** An SSH session from one device to the other opens, and the other has a local user. */
  z.strictObject({
    ...checkBase,
    type: z.literal('sshWorks'),
    from: z.string(),
    to: z.string(),
  }),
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

// ---------------------------------------------------------------------------
// Points: places to stop and decide something, and the mentor's lines
// ---------------------------------------------------------------------------

/**
 * A place on a floor plan where the player answers a question or does something that isn't
 * hands-on engine work: signing a log, opening a door, reporting a hazard, naming a space.
 */
export const PointSchema = Rect.extend({
  id: z.string().regex(/^[a-z0-9-]+$/),
  room: z.string(),
  /** Name of the place, on the floor plan and in the target's label. */
  name: z.string().min(2),
  /** Hide the name until it is answered rightly (naming the spaces). */
  hidden: z.boolean().default(false),
  /** Block drawn at the point; a marked area on the floor without one. */
  h: z.number().positive().optional(),
  colour: z.string().default('#c98a2b'),
  prompt: z.string().min(10),
  options: z
    .array(
      z.strictObject({
        id: z.string().regex(/^[a-z0-9-]+$/),
        text: z.string().min(2),
        /** What happens, or why it was right or wrong. */
        reply: z.string().min(5),
        right: z.boolean().default(false),
        /** Not possible until the latest answer at another point is this one. */
        needs: z
          .array(
            z.strictObject({ point: z.string(), option: z.string(), otherwise: z.string().min(5) }),
          )
          .default([]),
        effect: z.enum(['utility-fails', 'utility-returns']).optional(),
      }),
    )
    .min(2)
    .max(6),
});
export type Point = z.infer<typeof PointSchema>;

export const ToolSchema = z.enum([
  'tablet',
  'laptop',
  'certifier',
  'label-maker',
  'esd-strap',
  'scope',
  'cleaner',
  'light-meter',
  'console-cable',
]);

const ScenarioSchema = z.strictObject({
  site: z.string(),
  seed: z.number().int(),
  setup: z.array(SetupOpSchema),
  /** Rail kits waiting on the cart. */
  cartRails: z.array(z.string()).default([]),
  /** Tools on the belt at the start. */
  belt: z.array(ToolSchema).max(6).default(['tablet', 'laptop', 'certifier', 'label-maker']),
  points: z.array(PointSchema).default([]),
  /**
   * What the mentor says, once each, when a log entry matches: `<kind> <what>`, as in method
   * checks (`^note generatorRunning`).
   */
  mentor: z.array(z.strictObject({ on: z.string(), say: z.string().min(10) })).default([]),
});

const BriefingSchema = z.strictObject({
  ticket: z.string(),
  from: z.string(),
  customer: z.string(),
  context: z.string().min(20),
  task: z.string().min(20),
});

export const MissionSchema = z.strictObject({
  id: z.string().regex(/^\d+\.\d+$/),
  act: z.number().int().min(0).max(9),
  title: z.string().min(3),
  summary: z.string().min(10),
  objectives: z.array(ObjectiveIdSchema).min(1),
  codex: z.string(),
  briefing: BriefingSchema,
  scenario: ScenarioSchema,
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
// Review shifts: short incidents that bring back an earlier skill
// ---------------------------------------------------------------------------

export const ReviewSchema = z.strictObject({
  id: z.string().regex(/^review-[a-z0-9-]+$/),
  /** The mission that taught this skill. The review opens once it is finished. */
  after: z.string().regex(/^\d+\.\d+$/),
  title: z.string().min(3),
  summary: z.string().min(10),
  objectives: z.array(ObjectiveIdSchema).min(1),
  codex: z.string(),
  briefing: BriefingSchema,
  scenario: ScenarioSchema,
  /** Time box, in minutes of game time. */
  minutes: z.number().int().min(2).max(30),
  checks: z.array(CheckSchema).min(1),
  debrief: z.strictObject({ realWorld: z.string().min(20) }),
  sources,
});
export type Review = z.infer<typeof ReviewSchema>;
export type ReviewInput = z.input<typeof ReviewSchema>;

export function defineReview(r: ReviewInput): ReviewInput {
  return r;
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
