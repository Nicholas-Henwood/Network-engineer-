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
  type EngineState,
  type LabelTarget,
  type PortRef,
  type RackSide,
  type ReasonCode,
  type RunOutcome,
  type TestRecord,
} from '../engine';
import { applySetup } from '../curriculum/scenario';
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
import type { Mission, QuizItem, Scoring, SetupOp, Site } from '../../content/schema';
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

/** The mission being played, with the content the runner needs. */
export interface MissionContext {
  mission: Mission;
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
  | { kind: 'stock'; model: string };

const HAND = 'hand';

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
  }

  static start(
    site: Site,
    catalogue: Catalogue,
    opts: StartOptions,
    deps: SessionDeps,
  ): GameSession {
    const engine = Engine.create({ catalogue, layout: site.layout }, opts.seed);
    applySetup(engine, [...site.base, ...(opts.setup ?? [])]);
    engine.setup.done();
    const room = site.rooms[0];
    const nav = opts.nav && opts.nav.length > 0 ? [...opts.nav] : [ROOT];
    const game: GameState = {
      v: 1,
      at: anchorOfStack(nav),
      hand: null,
      cart: {
        id: room?.cart.id ?? 'cart-1',
        at: null,
        rails: [...(opts.cartRails ?? [])],
        leads: [],
      },
      belt: [...(opts.belt ?? [])],
      labels: [],
      nav,
      evidenceWritten: 0,
      run: opts.mission ? newRun(opts.mission.mission, opts.attemptSeed ?? opts.seed) : null,
      terminals: {},
      history: [],
      certifier: { main: null, remote: null },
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
    return at.kind === 'room';
  }

  /** Stock leads come from the shelf (on the floor plan) or the lead bin on the cart. */
  stockReachable(): boolean {
    return this.g.at.kind === 'room' || this.cartReachable();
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
    const what = `pickUp ${item.kind}:${'device' in item ? item.device : 'kit' in item ? item.kit : 'cable' in item ? item.cable : item.model}`;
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
        case 'stock': {
          if (!this.site.stock.includes(item.model)) return fail('not-in-stock');
          if (!this.stockReachable()) return fail('out-of-reach');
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
      if (this.certifierAt(port)) return fail('port-occupied');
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
      if (this.certifierAt(a) || this.certifierAt(b)) return fail('port-occupied');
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

  /** Put the loose lead in your hand in the faulty-items bin. It leaves play. */
  discard(): ActionResult {
    const h = this.g.hand;
    return this.act(`discard ${h && 'cable' in h ? h.cable : 'nothing'}`, () => {
      if (!h) return fail('hands-empty');
      if (h.kind === 'cable-end') return fail('end-in-hand');
      if (h.kind !== 'lead') return fail('wrong-item');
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
   * own; the caller redraws, and the next save picks up the clock.
   */
  tick(ms: number): void {
    if (ms <= 0) return;
    this.engine.advance(ms);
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
      const r = openSession(this.engine, device);
      if (!r.ok) return r;
      this.g.terminals[device] = r.value;
      return done(cliPrompt(this.engine, r.value));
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
      (run, m) => verify(run, m.mission, { engine: this.engine, evidence: this.trail }),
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
    const r = this.step(
      (run, m) => finish(run, m.mission, m.quiz, m.scoring),
      (v) => v,
      (_, run) => this.log('phase', 'phase debrief', true, { score: run.score }),
    );
    if (!r.ok) return r;
    const score = r.value.score;
    return score ? done(score) : fail('wrong-phase');
  }

  get phase(): Phase | null {
    return this.g.run?.phase ?? null;
  }
}
