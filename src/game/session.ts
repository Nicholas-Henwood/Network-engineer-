/**
 * GameSession: one playthrough of a mission (or free play) — the engine plus the player.
 *
 * This is the action layer. Every way of playing (mouse, keyboard, touch, the headless
 * mission tests and, from Phase 4, the walking controller) calls these same methods.
 * Each action:
 *   1. checks the player's own preconditions (is the item in hand? is the player at this rack?),
 *   2. calls the engine,
 *   3. writes an evidence-log entry,
 *   4. schedules an autosave (through `onChange`),
 *   5. returns a Result that the UI turns into feedback.
 */
import {
  Engine,
  asksSecret,
  cliPrompt,
  completeCommand,
  findPortModel,
  openSession,
  runLine,
  splitPortRef,
  type Catalogue,
  type Completion,
  type EngineEvent,
  type Trace,
  type EngineState,
  type FibreTestRecord,
  type LabelTarget,
  type PortRef,
  type RackSide,
  type ReasonCode,
  type RunOutcome,
  type TestRecord,
} from '../engine';
import { buildEngine } from '../curriculum/scenario';
import {
  advance,
  answer,
  backToWork,
  finish,
  newRun,
  takeHint,
  toQuiz,
  verify,
  type CheckOutcome,
  type Phase,
  type RunError,
  type RunState,
  type Score,
} from '../curriculum/runner';
import type { Mission, Point, QuizItem, Scoring, SetupOp, Site } from '../../content/schema';
import type { EvidenceEntry } from '../save/schema';
import { anchorOfStack, ROOT, type Anchor, type NavLevel } from './nav';
import { GameStateSchema, type GameState, type Held, type ToolId } from './state';

export type GameReason =
  | ReasonCode
  | 'not-here'
  | 'hands-full'
  | 'hands-empty'
  | 'wrong-item'
  | 'out-of-reach'
  | 'rack-locked'
  | 'unknown-place'
  | 'end-in-hand'
  | 'no-label'
  | 'label-empty'
  | 'not-in-stock'
  | 'no-laptop'
  | 'no-certifier'
  | 'terminal-closed'
  | 'certifier-not-placed'
  | 'no-mission'
  | 'no-tool'
  | 'needs-console'
  | 'tester-busy'
  | 'tester-not-placed'
  | 'unknown-point'
  | RunError;

export type ActionResult<T = undefined> =
  | { ok: true; value: T }
  | { ok: false; reason: GameReason; detail?: Readonly<Record<string, string | number>> };

function fail(reason: GameReason, detail?: Record<string, string | number>): ActionResult<never> {
  return detail === undefined ? { ok: false, reason } : { ok: false, reason, detail };
}
function done(): ActionResult;
function done<T>(value: T): ActionResult<T>;
function done<T>(value?: T): ActionResult<T | undefined> {
  return { ok: true, value };
}

export interface SessionDeps {
  /** Wall-clock time for evidence timestamps. */
  now: () => number;
  /** Called after every change: the store bumps its revision and schedules an autosave. */
  onChange?: () => void;
}

export interface SessionSnapshot {
  engine: EngineState;
  game: GameState;
}

/** The mission (or review shift) being played, with the content the runner needs. */
export interface MissionContext {
  mission: Mission;
  /** A review shift: no reading or quiz, and a time box in game time. */
  review?: { minutes: number };
  quiz: readonly QuizItem[];
  scoring: Scoring;
}

export interface RestoreOptions {
  mission?: MissionContext;
  /** The attempt's evidence log so far (method checks read it). */
  evidence?: readonly EvidenceEntry[];
}

export interface StartOptions {
  seed: number;
  mission?: MissionContext;
  /** Varies the quiz items between attempts. */
  attemptSeed?: number;
  setup?: readonly SetupOp[];
  /** Rail kits waiting on the cart. */
  cartRails?: readonly string[];
  belt?: readonly ToolId[];
  nav?: readonly NavLevel[];
}

export type PickUpItem =
  | { kind: 'device'; device: string }
  | { kind: 'rails'; kit: string }
  | { kind: 'lead'; cable: string }
  | { kind: 'optic'; optic: string }
  | { kind: 'stock'; model: string };

const HAND = 'hand';

export type LightUnit = 'source' | 'meter';
const LIGHT_UNITS: readonly LightUnit[] = ['source', 'meter'];

const other = (end: 'a' | 'b'): 'a' | 'b' => (end === 'a' ? 'b' : 'a');

/** The room with the cart and the stock shelf. */
export function hallOf(site: Site): Site['rooms'][number] | undefined {
  return site.rooms.find((r) => r.cart !== undefined);
}

/** The evidence-log line for something that happened by itself, or null if it needs none. */
function noteOf(e: EngineEvent): string | null {
  switch (e.type) {
    case 'breakerTripped':
      return `${e.type} ${e.device}`;
    case 'stormStarted':
    case 'stormStopped':
    case 'utilityLost':
    case 'utilityRestored':
      return e.type;
    case 'generatorStarting':
    case 'generatorRunning':
    case 'generatorFailed':
    case 'generatorStopped':
      return `${e.type} ${e.generator}`;
    case 'atsTransferred':
      return `${e.type} ${e.to}`;
    case 'upsMode':
      return `${e.type} ${e.feed} ${e.mode}`;
    case 'feedChanged':
      return `${e.type} ${e.feed} ${e.live ? 'live' : 'dead'}`;
    default:
      return null;
  }
}

export class GameSession {
  readonly engine: Engine;
  readonly site: Site;
  private g: GameState;
  private pending: EvidenceEntry[] = [];
  /** Every entry of this attempt, for method checks. */
  private readonly trail: EvidenceEntry[];
  private readonly deps: SessionDeps;
  readonly mission: MissionContext | null;

  private constructor(
    site: Site,
    engine: Engine,
    game: GameState,
    deps: SessionDeps,
    mission: MissionContext | null,
    trail: readonly EvidenceEntry[],
  ) {
    this.site = site;
    this.engine = engine;
    this.g = game;
    this.deps = deps;
    this.mission = mission;
    this.trail = [...trail];
    engine.subscribe((events) => {
      this.noteEvents(events);
    });
  }

  static start(
    site: Site,
    catalogue: Catalogue,
    opts: StartOptions,
    deps: SessionDeps,
  ): GameSession {
    const engine = buildEngine(site, catalogue, opts.setup ?? [], opts.seed);
    const room = hallOf(site);
    const nav = opts.nav && opts.nav.length > 0 ? [...opts.nav] : [ROOT];
    const game: GameState = {
      v: 1,
      at: anchorOfStack(nav),
      hand: null,
      cart: {
        id: room?.cart?.id ?? 'cart-1',
        at: null,
        rails: [...(opts.cartRails ?? [])],
        leads: [],
      },
      belt: [...(opts.belt ?? [])],
      labels: [],
      nav,
      evidenceWritten: 0,
      run: opts.mission
        ? newRun(opts.mission.mission, opts.attemptSeed ?? opts.seed, !!opts.mission.review)
        : null,
      terminals: {},
      history: [],
      certifier: { main: null, remote: null },
      light: { source: null, meter: null },
      console: null,
      strap: false,
      points: {},
      said: [],
    };
    const session = new GameSession(site, engine, game, deps, opts.mission ?? null, []);
    if (opts.mission) session.log('phase', `start ${opts.mission.mission.id}`, true);
    return session;
  }

  static restore(
    site: Site,
    catalogue: Catalogue,
    snap: SessionSnapshot,
    deps: SessionDeps,
    opts: RestoreOptions = {},
  ): GameSession {
    const game = GameStateSchema.parse(snap.game);
    const engine = Engine.restore({ catalogue, layout: site.layout }, snap.engine);
    return new GameSession(site, engine, game, deps, opts.mission ?? null, opts.evidence ?? []);
  }

  // -------------------------------------------------------------------------
  // Reading state
  // -------------------------------------------------------------------------

  get state(): Readonly<GameState> {
    return this.g;
  }

  get hand(): Held | null {
    return this.g.hand;
  }

  get at(): Anchor {
    return this.g.at;
  }

  snapshot(): SessionSnapshot {
    return { engine: this.engine.snapshot(), game: structuredClone(this.g) };
  }

  /** Devices standing on the cart. */
  cartDevices(): string[] {
    return Object.values(this.engine.state.devices)
      .filter((d) => d.location.kind === 'store' && d.location.place === this.g.cart.id)
      .map((d) => d.id);
  }

  /** Transceivers lying on the cart. */
  cartOptics(): string[] {
    return Object.values(this.engine.state.optics ?? {})
      .filter((o) => o.location.kind === 'store' && o.location.place === this.g.cart.id)
      .map((o) => o.id);
  }

  /** The points of this mission. */
  get points(): readonly Point[] {
    return this.mission?.mission.scenario.points ?? [];
  }

  /** The mentor's lines so far, oldest first. */
  get mentorLines(): string[] {
    const all = this.mission?.mission.scenario.mentor ?? [];
    return this.g.said.flatMap((i) => all[i]?.say ?? []);
  }

  /** The rack a device is fitted in (rack-mounted or zero-U), or null. */
  rackOfDevice(deviceId: string): string | null {
    const loc = this.engine.device(deviceId)?.location;
    if (!loc || loc.kind === 'store') return null;
    return loc.rack;
  }

  rackOfPort(ref: PortRef): string | null {
    return this.rackOfDevice(splitPortRef(ref).device);
  }

  isLocked(rack: string): boolean {
    return this.site.lockedRacks.includes(rack);
  }

  /** Can the player reach the cart from where they are? */
  cartReachable(): boolean {
    const { at } = this.g;
    if (this.g.cart.at !== null) return at.kind === 'rack' && at.rack === this.g.cart.at;
    return this.inHall();
  }

  /** On the floor plan of the hall that has the cart and the stock shelf. */
  private inHall(): boolean {
    const { at } = this.g;
    return at.kind === 'room' && at.room === hallOf(this.site)?.id;
  }

  /** Stock leads come from the shelf (on the floor plan) or the lead bin on the cart. */
  stockReachable(): boolean {
    return this.inHall() || this.cartReachable();
  }

  /** Is the player standing in the room that holds this rack? */
  private inRoomOf(rack: string): boolean {
    const r = this.site.layout.racks[rack];
    const row = r ? this.site.layout.rows[r.row] : undefined;
    if (!row) return false;
    const { at } = this.g;
    if (at.kind === 'room') return at.room === row.room;
    if (at.kind === 'row') return this.site.layout.rows[at.row]?.room === row.room;
    if (at.kind === 'rack') {
      const ar = this.site.layout.racks[at.rack];
      return ar !== undefined && this.site.layout.rows[ar.row]?.room === row.room;
    }
    return false;
  }

  private atRack(rack: string | null): boolean {
    return rack !== null && this.g.at.kind === 'rack' && this.g.at.rack === rack;
  }

  // -------------------------------------------------------------------------
  // Evidence and change notification
  // -------------------------------------------------------------------------

  log(
    kind: EvidenceEntry['kind'],
    what: string,
    ok?: boolean,
    data?: Record<string, unknown>,
  ): void {
    const entry: EvidenceEntry = {
      t: this.deps.now(),
      clock: this.engine.state.clockMs,
      kind,
      what,
    };
    if (ok !== undefined) entry.ok = ok;
    if (data !== undefined) entry.data = data;
    this.pending.push(entry);
    this.trail.push(entry);
    this.mentorListens(entry);
  }

  /** The mentor speaks up, once per line, when the log shows what the line is about. */
  private mentorListens(entry: EvidenceEntry): void {
    if (entry.ok === false) return;
    (this.mission?.mission.scenario.mentor ?? []).forEach((l, i) => {
      if (this.g.said.includes(i)) return;
      if (new RegExp(l.on).test(`${entry.kind} ${entry.what}`)) this.g.said.push(i);
    });
  }

  /** Something was logged while the clock ran by itself, so the views must redraw. */
  private noted = false;

  /** Things the building does by itself belong in the log too. */
  private noteEvents(events: readonly EngineEvent[]): void {
    for (const e of events) {
      const what = noteOf(e);
      if (what === null) continue;
      this.log('note', what);
      this.noted = true;
    }
  }

  /** The whole evidence log of this attempt so far. */
  get evidence(): readonly EvidenceEntry[] {
    return this.trail;
  }

  /** Entries not yet written to storage, with the index the first one belongs at. */
  takeEvidence(): { start: number; entries: EvidenceEntry[] } {
    const entries = this.pending;
    const start = this.g.evidenceWritten;
    this.pending = [];
    this.g.evidenceWritten += entries.length;
    return { start, entries };
  }

  /** Entries logged since the last takeEvidence (for tests and the live checklist). */
  get pendingEvidence(): readonly EvidenceEntry[] {
    return this.pending;
  }

  private changed(): void {
    this.deps.onChange?.();
  }

  private act<T>(what: string, run: () => ActionResult<T>): ActionResult<T> {
    const r = run();
    this.log('action', what, r.ok, r.ok ? undefined : { reason: r.reason, ...(r.detail ?? {}) });
    this.changed();
    return r;
  }

  /** Save the current view so Continue can return to it. Not an action: no evidence. */
  setView(nav: readonly NavLevel[]): void {
    this.g.nav = nav.length > 0 ? [...nav] : [ROOT];
    this.changed();
  }

  // -------------------------------------------------------------------------
  // Actions
  // -------------------------------------------------------------------------

  moveTo(anchor: Anchor): ActionResult {
    const what = `moveTo ${anchor.kind}${'room' in anchor ? `:${anchor.room}` : ''}${'row' in anchor ? `:${anchor.row}` : ''}${'rack' in anchor ? `:${anchor.rack}` : ''}`;
    return this.act(what, () => {
      switch (anchor.kind) {
        case 'site':
          break;
        case 'room':
          if (!this.site.rooms.some((r) => r.id === anchor.room)) return fail('unknown-place');
          break;
        case 'row':
          if (!this.site.layout.rows[anchor.row]) return fail('unknown-place');
          break;
        case 'rack':
          if (!this.site.layout.racks[anchor.rack]) return fail('unknown-rack');
          if (this.isLocked(anchor.rack)) return fail('rack-locked', { rack: anchor.rack });
          break;
      }
      this.g.at = anchor;
      return done();
    });
  }

  /** Wheel the cart to a rack (or back to its parking spot with null). */
  moveCart(rack: string | null): ActionResult {
    return this.act(`moveCart ${rack ?? 'parked'}`, () => {
      if (rack !== null) {
        if (!this.site.layout.racks[rack]) return fail('unknown-rack');
        if (this.isLocked(rack)) return fail('rack-locked', { rack });
        if (!this.inRoomOf(rack)) return fail('not-here');
      } else if (this.g.at.kind === 'site') {
        return fail('not-here');
      }
      this.g.cart.at = rack;
      return done();
    });
  }

  pickUp(item: PickUpItem): ActionResult {
    const what = `pickUp ${item.kind}:${'device' in item ? item.device : 'kit' in item ? item.kit : 'cable' in item ? item.cable : 'optic' in item ? item.optic : item.model}`;
    return this.act(what, () => {
      if (this.g.hand) return fail('hands-full');
      switch (item.kind) {
        case 'device': {
          const loc = this.engine.device(item.device)?.location;
          if (!loc) return fail('unknown-device');
          if (loc.kind !== 'store' || loc.place !== this.g.cart.id) return fail('out-of-reach');
          if (!this.cartReachable()) return fail('out-of-reach');
          const r = this.engine.moveStored(item.device, HAND);
          if (!r.ok) return r;
          this.g.hand = { kind: 'device', device: item.device };
          return done();
        }
        case 'rails': {
          const i = this.g.cart.rails.indexOf(item.kit);
          if (i < 0 || !this.cartReachable()) return fail('out-of-reach');
          this.g.cart.rails.splice(i, 1);
          this.g.hand = { kind: 'rails', kit: item.kit };
          return done();
        }
        case 'lead': {
          const i = this.g.cart.leads.indexOf(item.cable);
          if (i < 0 || !this.cartReachable()) return fail('out-of-reach');
          this.g.cart.leads.splice(i, 1);
          this.g.hand = { kind: 'lead', cable: item.cable };
          return done();
        }
        case 'optic': {
          if (!this.cartOptics().includes(item.optic) || !this.cartReachable())
            return fail('out-of-reach');
          const r = this.engine.moveOptic(item.optic, HAND);
          if (!r.ok) return r;
          this.g.hand = { kind: 'optic', optic: item.optic };
          return done();
        }
        case 'stock': {
          if (!this.site.stock.includes(item.model)) return fail('not-in-stock');
          if (!this.stockReachable()) return fail('out-of-reach');
          if (this.engine.catalogue.optics?.[item.model]) {
            const o = this.engine.createOptic(item.model, HAND);
            if (!o.ok) return o;
            this.g.hand = { kind: 'optic', optic: o.value };
            return done();
          }
          const r = this.engine.createCable(item.model);
          if (!r.ok) return r;
          this.g.hand = { kind: 'lead', cable: r.value };
          return done();
        }
      }
    });
  }

  /** Put the held item on the cart. */
  drop(): ActionResult {
    const h = this.g.hand;
    return this.act(`drop ${h ? h.kind : 'nothing'}`, () => {
      if (!h) return fail('hands-empty');
      if (h.kind === 'cable-end') return fail('end-in-hand');
      if (!this.cartReachable()) return fail('out-of-reach');
      if (h.kind === 'device') {
        const r = this.engine.moveStored(h.device, this.g.cart.id);
        if (!r.ok) return r;
      } else if (h.kind === 'optic') {
        const r = this.engine.moveOptic(h.optic, this.g.cart.id);
        if (!r.ok) return r;
      } else if (h.kind === 'rails') {
        this.g.cart.rails.push(h.kit);
      } else {
        this.g.cart.leads.push(h.cable);
      }
      this.g.hand = null;
      return done();
    });
  }

  installRails(rack: string, u: number): ActionResult {
    return this.act(`installRails ${rack} U${u}`, () => {
      const h = this.g.hand;
      if (h?.kind !== 'rails') return fail(h ? 'wrong-item' : 'hands-empty');
      if (!this.atRack(rack)) return fail('not-here');
      const r = this.engine.installRails(rack, u, h.kit);
      if (!r.ok) return r;
      this.g.hand = null;
      return done();
    });
  }

  mount(rack: string, u: number, side: RackSide): ActionResult {
    const h = this.g.hand;
    return this.act(`mount ${h?.kind === 'device' ? h.device : '?'} ${rack} U${u} ${side}`, () => {
      if (h?.kind !== 'device') return fail(h ? 'wrong-item' : 'hands-empty');
      if (!this.atRack(rack)) return fail('not-here');
      const r = this.engine.mount(h.device, rack, u, side);
      if (!r.ok) return r;
      this.g.hand = null;
      return done();
    });
  }

  unmount(device: string): ActionResult {
    return this.act(`unmount ${device}`, () => {
      if (this.g.hand) return fail('hands-full');
      if (!this.atRack(this.rackOfDevice(device))) return fail('not-here');
      const r = this.engine.unmount(device, HAND);
      if (!r.ok) return r;
      this.g.hand = { kind: 'device', device };
      return done();
    });
  }

  /** Plug the held lead (or held cable end) into a port. */
  plug(port: PortRef): ActionResult {
    return this.act(`plug ${port}`, () => {
      const h = this.g.hand;
      if (!h) return fail('hands-empty');
      if (h.kind !== 'lead' && h.kind !== 'cable-end') return fail('wrong-item');
      if (!this.atRack(this.rackOfPort(port))) return fail('not-here');
      if (this.testerAt(port)) return fail('port-occupied');
      const end = h.kind === 'lead' ? 'a' : h.end;
      const r = this.engine.plug(h.cable, end, port);
      if (!r.ok) return r;
      this.g.hand = h.kind === 'lead' ? { kind: 'cable-end', cable: h.cable, end: 'b' } : null;
      return done();
    });
  }

  /** Plug both ends of the held lead in one go (drag from one port to another). */
  connect(a: PortRef, b: PortRef): ActionResult {
    return this.act(`connect ${a} ${b}`, () => {
      const h = this.g.hand;
      if (!h) return fail('hands-empty');
      if (h.kind !== 'lead') return fail('wrong-item');
      if (!this.atRack(this.rackOfPort(a)) || !this.atRack(this.rackOfPort(b)))
        return fail('not-here');
      if (this.testerAt(a) || this.testerAt(b)) return fail('port-occupied');
      const first = this.engine.plug(h.cable, 'a', a);
      if (!first.ok) return first;
      const second = this.engine.plug(h.cable, 'b', b);
      if (!second.ok) {
        this.engine.unplug(h.cable, 'a');
        return second;
      }
      this.g.hand = null;
      return done();
    });
  }

  /** Pull a plug out of a port. The end comes into your hand. */
  unplug(port: PortRef): ActionResult {
    return this.act(`unplug ${port}`, () => {
      if (!this.atRack(this.rackOfPort(port))) return fail('not-here');
      const plug = this.engine.port(port)?.plug;
      if (!plug) return fail('port-empty');
      const h = this.g.hand;
      const holdingOtherEnd = h?.kind === 'cable-end' && h.cable === plug.cable;
      if (h && !holdingOtherEnd) return fail('hands-full');
      const r = this.engine.unplug(plug.cable, plug.end);
      if (!r.ok) return r;
      // The far end may be sitting in a light tester, so it isn't loose.
      if (this.lightUnitOn(plug.cable, other(plug.end))) {
        this.g.hand = { kind: 'cable-end', cable: plug.cable, end: plug.end };
        return done();
      }
      const cable = this.engine.state.cables[plug.cable];
      const otherEnd = plug.end === 'a' ? cable?.ends.b : cable?.ends.a;
      this.g.hand = otherEnd
        ? { kind: 'cable-end', cable: plug.cable, end: plug.end }
        : { kind: 'lead', cable: plug.cable };
      return done();
    });
  }

  pressPower(device: string): ActionResult<boolean> {
    return this.act(`pressPower ${device}`, () => {
      if (!this.atRack(this.rackOfDevice(device))) return fail('not-here');
      return this.engine.pressPower(device);
    });
  }

  printLabel(text: string): ActionResult {
    const clean = text.trim();
    return this.act(`printLabel ${clean}`, () => {
      if (!clean) return fail('label-empty');
      this.g.labels.push(clean);
      return done();
    });
  }

  /** Stick a printed label (by its index in the printed list) on a device or cable end. */
  applyLabel(index: number, on: LabelTarget): ActionResult {
    const text = this.g.labels[index];
    const where = on.kind === 'device' ? on.device : `${on.cable}.${on.end}`;
    return this.act(`applyLabel ${text ?? '?'} ${where}`, () => {
      if (text === undefined) return fail('no-label');
      if (on.kind === 'device') {
        if (!this.atRack(this.rackOfDevice(on.device))) return fail('not-here');
      } else {
        const cable = this.engine.state.cables[on.cable];
        if (!cable) return fail('unknown-cable');
        const ref = cable.ends[on.end];
        const inHand =
          this.g.hand !== null && 'cable' in this.g.hand && this.g.hand.cable === on.cable;
        if (!inHand && !(ref && this.atRack(this.rackOfPort(ref)))) return fail('not-here');
      }
      const r = this.engine.applyLabel(text, on);
      if (!r.ok) return r;
      this.g.labels.splice(index, 1);
      return done();
    });
  }

  /** Put the loose lead or transceiver in your hand in the faulty-items bin. It leaves play. */
  discard(): ActionResult {
    const h = this.g.hand;
    const what = h && 'cable' in h ? h.cable : h?.kind === 'optic' ? h.optic : 'nothing';
    return this.act(`discard ${what}`, () => {
      if (!h) return fail('hands-empty');
      if (h.kind === 'cable-end') return fail('end-in-hand');
      if (h.kind === 'optic') {
        const r = this.engine.moveOptic(h.optic, 'bin');
        if (!r.ok) return r;
      } else if (h.kind !== 'lead') return fail('wrong-item');
      this.g.hand = null;
      return done();
    });
  }

  /** Look closely at something (an info card, a port's counters). Recorded for method checks. */
  inspect(target: string): ActionResult {
    return this.act(`inspect ${target}`, () => done());
  }

  /**
   * Let game time pass (the world clock). Not an action: no evidence, and no autosave of its
   * own; the caller redraws, and the next save picks up the clock. True if something the scene
   * draws has changed by itself.
   */
  tick(ms: number): boolean {
    if (ms <= 0) return false;
    this.noted = false;
    this.engine.advance(ms);
    return this.noted;
  }

  // -------------------------------------------------------------------------
  // Points: decisions and small jobs on the floor plan
  // -------------------------------------------------------------------------

  /** Answer the question at a point. The reply says what happened, or why it isn't possible. */
  answerPoint(pointId: string, optionId: string): ActionResult<{ right: boolean; reply: string }> {
    const what = `answer ${pointId} ${optionId}`;
    const point = this.points.find((p) => p.id === pointId);
    const option = point?.options.find((o) => o.id === optionId);
    if (!point || !option) return this.act(what, () => fail('unknown-point'));
    const { at } = this.g;
    if (at.kind !== 'room' || at.room !== point.room) return this.act(what, () => fail('not-here'));
    const block = option.needs.find((n) => this.g.points[n.point]?.now !== n.option);
    if (block) {
      // Not possible yet. It isn't an answer, so it doesn't count as the first try.
      this.log('action', what, false, { reason: 'blocked' });
      this.changed();
      return done({ right: false, reply: block.otherwise });
    }
    return this.act(what, () => {
      this.g.points[pointId] = {
        first: this.g.points[pointId]?.first ?? optionId,
        now: optionId,
      };
      if (option.effect) {
        const r = this.engine.setUtility(option.effect === 'utility-returns');
        if (!r.ok) return r;
      }
      return done({ right: option.right, reply: option.reply });
    });
  }

  /** Has this point been answered rightly (its latest answer)? */
  pointDone(p: Point): boolean {
    const now = this.g.points[p.id]?.now;
    return p.options.some((o) => o.right && o.id === now);
  }

  /** Put on the ESD strap and clip it to earth, or take it off. */
  wearStrap(on: boolean): ActionResult {
    return this.act(`strap ${on ? 'on' : 'off'}`, () => {
      if (!this.g.belt.includes('esd-strap')) return fail('no-tool');
      this.g.strap = on;
      return done();
    });
  }

  /** Look at a floor-plan overlay. Recorded, because reading before touching is a method. */
  viewOverlay(name: string): ActionResult {
    return this.act(`overlay ${name}`, () => done());
  }

  /** The packet tracer: what every device does with a ping between two devices. */
  tracePacket(from: string, to: string): ActionResult<Trace> {
    return this.act(`trace ${from} ${to}`, () => {
      const ip = this.engine.device(to)?.ips[0]?.addr;
      if (!ip) return fail('no-ip-address');
      const r = this.engine.trace(from, ip);
      return r ? done(r) : fail('device-not-powered');
    });
  }

  /** Swap a failed power supply for the spare. */
  swapPsu(device: string, psu: number): ActionResult {
    return this.act(`swapPsu ${device} ${psu}`, () => {
      if (!this.atRack(this.rackOfDevice(device))) return fail('not-here');
      // A cord you have just pulled out can hang while you work.
      if (this.g.hand && this.g.hand.kind !== 'cable-end') return fail('hands-full');
      return this.engine.swapPsu(device, psu);
    });
  }

  // -------------------------------------------------------------------------
  // Fibre: transceivers, scope, cleaner, light tester
  // -------------------------------------------------------------------------

  fitOptic(port: PortRef): ActionResult {
    return this.act(`fitOptic ${port}`, () => {
      const h = this.g.hand;
      if (h?.kind !== 'optic') return fail(h ? 'wrong-item' : 'hands-empty');
      if (!this.atRack(this.rackOfPort(port))) return fail('not-here');
      const r = this.engine.fitOptic(h.optic, port);
      if (!r.ok) return r;
      this.g.hand = null;
      return done();
    });
  }

  /**
   * Take a transceiver out. A lead end you have just unplugged can hang from its panel while
   * you do: unplug it there to pick the lead up again.
   */
  removeOptic(port: PortRef): ActionResult {
    return this.act(`removeOptic ${port}`, () => {
      if (this.g.hand && this.g.hand.kind !== 'cable-end') return fail('hands-full');
      if (!this.atRack(this.rackOfPort(port))) return fail('not-here');
      const r = this.engine.removeOptic(port, HAND);
      if (!r.ok) return r;
      this.g.hand = { kind: 'optic', optic: r.value };
      return done();
    });
  }

  /** The loose lead ends in your hand: both ends of a loose lead, or the one you hold. */
  heldEnds(): { cable: string; end: 'a' | 'b' }[] {
    const h = this.g.hand;
    if (h?.kind === 'cable-end') return [{ cable: h.cable, end: h.end }];
    if (h?.kind !== 'lead') return [];
    return (['a', 'b'] as const).map((end) => ({ cable: h.cable, end }));
  }

  /** Work on a lead end in your hand, with a tool from the belt (or just your fingers). */
  private onHeldEnd<T>(
    what: string,
    tool: ToolId | null,
    end: 'a' | 'b',
    f: (cable: string) => ActionResult<T>,
  ): ActionResult<T> {
    const held = this.heldEnds().find((e) => e.end === end);
    return this.act(`${what} ${held?.cable ?? '?'} ${end}`, () => {
      if (tool && !this.g.belt.includes(tool)) return fail('no-tool');
      return held ? f(held.cable) : fail(this.g.hand ? 'wrong-item' : 'hands-empty');
    });
  }

  /** Look at a lead end in your hand through the inspection scope. */
  scopeEnd(end: 'a' | 'b'): ActionResult<FibreTestRecord> {
    return this.onHeldEnd('scope', 'scope', end, (c) => this.engine.inspectEnd(c, end));
  }

  cleanEnd(end: 'a' | 'b'): ActionResult {
    return this.onHeldEnd('clean', 'cleaner', end, (c) => this.engine.cleanEnd(c, end));
  }

  /** Swap the two fibres in the duplex clip of the lead end in your hand. */
  flipLead(end: 'a' | 'b'): ActionResult {
    return this.onHeldEnd('flipLead', null, end, (c) => this.engine.flipLead(c, end));
  }

  private lightUnitOn(cable: string, end: 'a' | 'b'): LightUnit | null {
    return (
      LIGHT_UNITS.find((u) => {
        const at = this.g.light[u];
        return at?.kind === 'lead' && at.cable === cable && at.end === end;
      }) ?? null
    );
  }

  /** Which light-tester unit, if any, is plugged into this panel port. */
  lightAt(port: PortRef): LightUnit | null {
    return (
      LIGHT_UNITS.find((u) => {
        const at = this.g.light[u];
        return at?.kind === 'port' && at.port === port;
      }) ?? null
    );
  }

  private testerAt(port: PortRef): boolean {
    return this.certifierAt(port) !== null || this.lightAt(port) !== null;
  }

  /** Connect the light source or the power meter to the lead end in your hand. */
  lightOnLead(unit: LightUnit, end: 'a' | 'b'): ActionResult {
    return this.onHeldEnd(`light ${unit}`, 'light-meter', end, (c) => {
      if (this.g.light[unit]) return fail('tester-busy');
      const model = this.engine.state.cables[c]?.model ?? '';
      if (!this.engine.catalogue.cables[model]?.fibre) return fail('not-fibre');
      this.g.light[unit] = { kind: 'lead', cable: c, end };
      // A loose lead stays in your hand by its other end.
      this.g.hand =
        this.g.hand?.kind === 'lead' ? { kind: 'cable-end', cable: c, end: other(end) } : null;
      return done();
    });
  }

  /** Plug the light source or the power meter into an empty fibre panel port. */
  lightOnPort(unit: LightUnit, port: PortRef): ActionResult {
    return this.act(`light ${unit} ${port}`, () => {
      if (!this.g.belt.includes('light-meter')) return fail('no-tool');
      if (this.g.light[unit]) return fail('tester-busy');
      if (!this.atRack(this.rackOfPort(port))) return fail('not-here');
      const { device, port: name } = splitPortRef(port);
      const model = this.engine.model(device);
      if (!model || findPortModel(model, name)?.kind !== 'lc-duplex') return fail('not-fibre');
      if (this.engine.port(port)?.plug || this.testerAt(port)) return fail('port-occupied');
      this.g.light[unit] = { kind: 'port', port };
      return done();
    });
  }

  /** Where a tester unit is: the rack of its port, or of the lead's plugged end. */
  lightRack(unit: LightUnit): string | null {
    const at = this.g.light[unit];
    if (!at) return null;
    if (at.kind === 'port') return this.rackOfPort(at.port);
    const far = this.engine.state.cables[at.cable]?.ends[other(at.end)];
    return far ? this.rackOfPort(far) : null;
  }

  /** Take a tester unit back. A lead end that was in it comes into your hand. */
  collectLight(unit: LightUnit): ActionResult {
    return this.act(`collectLight ${unit}`, () => {
      const at = this.g.light[unit];
      if (!at) return fail('tester-not-placed');
      const rack = this.lightRack(unit);
      if (rack !== null && !this.atRack(rack)) return fail('not-here');
      if (at.kind === 'lead') {
        const h = this.g.hand;
        const holdsOther = h?.kind === 'cable-end' && h.cable === at.cable;
        if (h && !holdsOther) return fail('hands-full');
        const farEnd = other(at.end);
        const farFixed =
          this.engine.state.cables[at.cable]?.ends[farEnd] || this.lightUnitOn(at.cable, farEnd);
        this.g.hand = farFixed
          ? { kind: 'cable-end', cable: at.cable, end: at.end }
          : { kind: 'lead', cable: at.cable };
      }
      this.g.light[unit] = null;
      return done();
    });
  }

  /** Run the light tester: loss against the budget, or red light to find which fibre glows. */
  testLight(kind: 'loss' | 'vfl'): ActionResult<FibreTestRecord> {
    const { source, meter } = this.g.light;
    return this.act(`testLight ${kind}`, () => {
      if (!this.g.belt.includes('light-meter')) return fail('no-tool');
      if (!source || !meter) return fail('tester-not-placed');
      return kind === 'loss'
        ? this.engine.testLoss(source, meter)
        : this.engine.testPolarity(source, meter);
    });
  }

  // -------------------------------------------------------------------------
  // Certifier
  // -------------------------------------------------------------------------

  /** Which certifier unit, if any, is plugged into this port. */
  certifierAt(port: PortRef): 'main' | 'remote' | null {
    if (this.g.certifier.main === port) return 'main';
    if (this.g.certifier.remote === port) return 'remote';
    return null;
  }

  /** Plug the certifier's main or remote unit into an empty patch-panel port. */
  placeCertifier(unit: 'main' | 'remote', port: PortRef): ActionResult {
    return this.act(`placeCertifier ${unit} ${port}`, () => {
      if (!this.g.belt.includes('certifier')) return fail('no-certifier');
      if (!this.atRack(this.rackOfPort(port))) return fail('not-here');
      const { device, port: name } = splitPortRef(port);
      const model = this.engine.model(device);
      const pm = model ? findPortModel(model, name) : undefined;
      if (!pm) return fail('unknown-port');
      if (pm.role !== 'passive') return fail('not-a-panel-port');
      if (this.engine.port(port)?.plug) return fail('port-occupied');
      const other = unit === 'main' ? this.g.certifier.remote : this.g.certifier.main;
      if (other === port) return fail('same-port');
      this.g.certifier[unit] = port;
      return done();
    });
  }

  /** Unplug a certifier unit and put it back on the belt. */
  collectCertifier(unit: 'main' | 'remote'): ActionResult {
    return this.act(`collectCertifier ${unit}`, () => {
      const port = this.g.certifier[unit];
      if (!port) return fail('certifier-not-placed');
      if (!this.atRack(this.rackOfPort(port))) return fail('not-here');
      this.g.certifier[unit] = null;
      return done();
    });
  }

  private logTest(what: string, r: ActionResult<TestRecord>): ActionResult<TestRecord> {
    this.log(
      'action',
      what,
      r.ok,
      r.ok
        ? { pass: r.value.pass, reason: r.value.reason, lengthM: r.value.lengthM }
        : { reason: r.reason },
    );
    this.changed();
    return r;
  }

  /** Test the permanent link between the two placed units. */
  testLink(): ActionResult<TestRecord> {
    const { main, remote } = this.g.certifier;
    const what = `testLink ${main ?? '?'} ${remote ?? '?'}`;
    if (!this.g.belt.includes('certifier')) return this.logTest(what, fail('no-certifier'));
    if (!main || !remote) return this.logTest(what, fail('certifier-not-placed'));
    return this.logTest(what, this.engine.certifyLink(main, remote));
  }

  /** Test the loose lead in your hand (both ends go into the certifier). */
  testLead(): ActionResult<TestRecord> {
    const h = this.g.hand;
    const what = `testLead ${h && 'cable' in h ? h.cable : '?'}`;
    if (!this.g.belt.includes('certifier')) return this.logTest(what, fail('no-certifier'));
    if (!h) return this.logTest(what, fail('hands-empty'));
    if (h.kind !== 'lead') return this.logTest(what, fail('wrong-item'));
    return this.logTest(what, this.engine.certifyLead(h.cable));
  }

  // -------------------------------------------------------------------------
  // Terminal (the laptop)
  // -------------------------------------------------------------------------

  openTerminal(device: string): ActionResult<string> {
    return this.act(`openTerminal ${device}`, () => {
      if (!this.g.belt.includes('laptop')) return fail('no-laptop');
      const open = this.g.terminals[device];
      if (open && !open.closed) return done(cliPrompt(this.engine, open));
      const byConsole = this.g.console === device;
      if (!byConsole && !this.managed(device)) return fail('needs-console');
      const r = openSession(this.engine, device, { console: byConsole });
      if (!r.ok) return r;
      this.g.terminals[device] = r.value;
      return done(cliPrompt(this.engine, r.value));
    });
  }

  /** Can the laptop reach it over the network? A switch without an address can't be. */
  managed(device: string): boolean {
    const d = this.engine.device(device);
    return this.engine.model(device)?.kind !== 'switch' || (d?.ips.length ?? 0) > 0;
  }

  /** Plug the console cable from the laptop into a switch's console port. */
  connectConsole(device: string): ActionResult {
    return this.act(`console ${device}`, () => {
      if (!this.g.belt.includes('console-cable')) return fail('no-tool');
      if (this.engine.model(device)?.kind !== 'switch') return fail('not-a-switch');
      if (!this.atRack(this.rackOfDevice(device))) return fail('not-here');
      this.g.console = device;
      delete this.g.terminals[device];
      return done();
    });
  }

  disconnectConsole(): ActionResult {
    return this.act('console off', () => {
      const d = this.g.console;
      if (!d) return fail('port-empty');
      this.g.console = null;
      delete this.g.terminals[d];
      return done();
    });
  }

  closeTerminal(device: string): ActionResult {
    return this.act(`closeTerminal ${device}`, () => {
      if (!this.g.terminals[device]) return fail('terminal-closed');
      delete this.g.terminals[device];
      return done();
    });
  }

  terminalPrompt(device: string): string | null {
    const t = this.g.terminals[device];
    return t && !t.closed ? cliPrompt(this.engine, t) : null;
  }

  /** Is the terminal waiting for a password? The UI must not show what is typed. */
  terminalAsksSecret(device: string): boolean {
    const t = this.g.terminals[device];
    return t !== undefined && !t.closed && asksSecret(t);
  }

  completeCommand(device: string, input: string): Completion {
    const t = this.g.terminals[device];
    return t ? completeCommand(this.engine, t, input) : { partial: '', options: [] };
  }

  /**
   * Run one line in a device's terminal. The evidence log keeps the command in full
   * (`a01-sw1 show interfaces Ethernet1/1`) with what was typed and the output.
   */
  runCommand(device: string, line: string): ActionResult<RunOutcome> {
    const t = this.g.terminals[device];
    if (!t || t.closed) return fail('terminal-closed');
    const o = runLine(this.engine, t, line);
    this.g.terminals[device] = o.session;
    // Passwords are masked before anything is stored, and answers don't go in the history.
    const typed = o.shown.trim();
    if (typed) {
      if (!t.ask) this.g.history = [...this.g.history.filter((h) => h !== typed), typed].slice(-50);
      this.log(
        'command',
        o.command ? `${o.device} ${o.command}` : `${o.device} ! ${typed}`,
        o.command !== null,
        {
          input: o.shown,
          output: o.lines.map((l) => (l.kind === 'help' ? `${l.word}  ${l.key}` : l.text)),
        },
      );
    }
    // A login over SSH from this terminal: an attempt that timed out or was refused isn't one.
    if (!t.ssh && o.session.ssh) this.log('note', `sshLogin ${device} ${o.session.device}`);
    this.changed();
    return done(o);
  }

  // -------------------------------------------------------------------------
  // Mission steps
  // -------------------------------------------------------------------------

  get run(): RunState | null {
    return this.g.run;
  }

  private step<T>(
    f: (
      run: RunState,
      m: MissionContext,
    ) => { ok: true; value: T } | { ok: false; reason: RunError },
    next: (v: T) => RunState,
    record: (v: T, run: RunState) => void,
  ): ActionResult<T> {
    const run = this.g.run;
    const m = this.mission;
    if (!run || !m) return fail('no-mission');
    const r = f(run, m);
    if (!r.ok) return fail(r.reason);
    this.g.run = next(r.value);
    record(r.value, this.g.run);
    this.changed();
    return done(r.value);
  }

  /** Briefing → learn → do. */
  advancePhase(): ActionResult<RunState> {
    return this.step(
      (run) => advance(run),
      (v) => v,
      (_, run) => this.log('phase', `phase ${run.phase}`, true),
    );
  }

  /** Show the next hint on a check (costs points). */
  hint(checkId: string): ActionResult<{ level: 1 | 2 | 3; text: string }> {
    const r = this.step(
      (run, m) => takeHint(run, m.mission, checkId),
      (v) => v.run,
      (v) => this.log('hint', `hint ${checkId} ${v.level}`, true),
    );
    if (!r.ok) return r;
    const check = this.mission?.mission.checks.find((c) => c.id === checkId);
    return done({ level: r.value.level, text: check?.hints[r.value.level - 1] ?? '' });
  }

  /** Run every check now. Game time passes if counters need watching. */
  verify(): ActionResult<{ results: CheckOutcome[]; waitedMs: number }> {
    const r = this.step(
      (run, m) =>
        verify(run, m.mission, {
          engine: this.engine,
          evidence: this.trail,
          points: this.points,
          answers: this.g.points,
        }),
      (v) => v.run,
      (v) => {
        for (const res of v.run.results ?? [])
          this.log('check', `check ${res.id}`, res.pass, res.why ? { why: res.why } : undefined);
      },
    );
    if (!r.ok) return r;
    return done({ results: r.value.run.results ?? [], waitedMs: r.value.waitedMs });
  }

  backToWork(): ActionResult<RunState> {
    return this.step(
      (run) => backToWork(run),
      (v) => v,
      () => this.log('phase', 'phase do', true),
    );
  }

  startQuiz(): ActionResult<RunState> {
    return this.step(
      (run) => toQuiz(run),
      (v) => v,
      () => this.log('phase', 'phase quiz', true),
    );
  }

  answerQuiz(itemId: string, optionId: string): ActionResult<{ correct: boolean }> {
    const item = this.mission?.quiz.find((q) => q.id === itemId);
    if (!item) return fail('unknown-item');
    const r = this.step(
      (run) => answer(run, item, optionId),
      (v) => v.run,
      (v) => this.log('quiz', `quiz ${itemId} ${optionId}`, v.correct),
    );
    return r.ok ? done({ correct: r.value.correct }) : r;
  }

  /** Close the quiz and score the attempt. */
  finishMission(): ActionResult<Score> {
    const over = this.overtimeMin;
    const r = this.step(
      (run, m) => finish(run, m.mission, m.quiz, m.scoring, over),
      (v) => v,
      (_, run) => this.log('phase', 'phase debrief', true, { score: run.score }),
    );
    if (!r.ok) return r;
    const score = r.value.score;
    return score ? done(score) : fail('wrong-phase');
  }

  /** Whole minutes of game time past a review shift's time box. */
  get overtimeMin(): number {
    const box = this.mission?.review?.minutes;
    if (box === undefined) return 0;
    return Math.max(0, Math.ceil(this.engine.state.clockMs / 60_000 - box));
  }

  get phase(): Phase | null {
    return this.g.run?.phase ?? null;
  }
}
