import { hash32, seedPrng } from './core/prng';
import { err, ok, type Result } from './core/result';
import type { EngineEvent } from './core/events';
import {
  portPlacement,
  portRef,
  requiredLength,
  routeBetween,
  splitPortRef,
  findPortModel,
  type Route,
} from './physical/geometry';
import { computePower } from './power/power';
import { createFacility, setUtility, stepFacility } from './facility/facility';
import {
  createEnvironment,
  rackAir,
  stepEnvironment,
  type RackAir,
} from './environment/environment';
import { evaluateLinks, walkChannel, type Channel } from './l1/links';
import {
  accessOf,
  secretHash,
  applyChange,
  bootSwitches,
  loadStartup,
  runningConfig,
  type ConfigChange,
} from './l2/apply';
import { defaultL2, defaultPort, isSwitch } from './l2/config';
import { evaluateFabric } from './l2/fabric';
import { trace, type Trace } from './net/trace';
import { ageTables, runTraffic } from './l1/traffic';
import { testLead, testLink } from './l1/certifier';
import { cleanEnd, flipLead, inspectEnd, testLoss, testPolarity } from './l1/fibre';
import { opticAt, opticReadings, stepOptics, type OpticReadings } from './l1/optics';
import {
  findPath,
  ipOf,
  ownerOf,
  probe,
  routable,
  type PingOutcome,
  type PingProbe,
} from './net/ping';
import type {
  Catalogue,
  CableFault,
  CableState,
  DeviceLocation,
  DeviceModel,
  DeviceState,
  EndFace,
  EngineState,
  EnvSpec,
  FacilitySpec,
  Feed,
  FibreEnd,
  FibreTestRecord,
  HostIp,
  LabelTarget,
  Layout,
  LinkState,
  OpticState,
  PermanentLink,
  SwitchConfig,
  TestRecord,
  PlugKind,
  PortKind,
  PortRef,
  PortState,
  RackSide,
} from './types';

export interface EngineDeps {
  catalogue: Catalogue;
  layout: Layout;
}

export interface DeviceSpec {
  id: string;
  model: string;
  hostname?: string;
  location: DeviceLocation;
  powerButton?: boolean;
  ips?: HostIp[];
  feed?: Feed;
  trafficFps?: number;
}

export interface CableSpec {
  id?: string;
  model: string;
  a?: PortRef | null;
  b?: PortRef | null;
  fault?: CableFault | null;
  faces?: { a: EndFace; b: EndFace };
  flipped?: boolean;
}

export interface OpticSpec {
  id?: string;
  model: string;
  location: OpticState['location'];
  fadedDb?: number;
  fadeDbPerHour?: number;
}

/** Which plug fits which port. */
const FITS: Record<PortKind, PlugKind | null> = {
  rj45: 'rj45',
  'c14-inlet': 'c13',
  'c13-outlet': 'c14',
  'sfp-cage': 'lc',
  'lc-duplex': 'lc',
  console: null,
  decor: null,
};

export function macFor(deviceId: string, port: string): string {
  const h = hash32(`${deviceId}/${port}`);
  const bytes = [0x02, 0xca, (h >>> 24) & 0xff, (h >>> 16) & 0xff, (h >>> 8) & 0xff, h & 0xff];
  return bytes.map((b) => b.toString(16).padStart(2, '0')).join(':');
}

/** Settings put back to their defaults count as not set. */
function normalised(c: SwitchConfig): SwitchConfig {
  const l2 = c.l2 ?? defaultL2();
  const plain = JSON.stringify(sorted(defaultPort()));
  const ports = Object.fromEntries(
    Object.entries(l2.ports).filter(([, p]) => JSON.stringify(sorted(p)) !== plain),
  );
  const access = c.access ?? { user: null, keys: false, ssh: false, consoleLogin: false };
  return { ...c, l2: { ...l2, ports }, access };
}

/** The same value with every object's keys in order, so equal settings compare equal. */
function sorted(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sorted);
  if (v === null || typeof v !== 'object') return v;
  const o = v as Record<string, unknown>;
  return Object.fromEntries(
    Object.keys(o)
      .sort()
      .map((k) => [k, sorted(o[k])]),
  );
}

function newPortState(adminUp: boolean): PortState {
  return {
    plug: null,
    adminUp,
    description: '',
    counters: { rxFrames: 0, txFrames: 0, rxBroadcast: 0, crc: 0, inErrors: 0 },
    clearedAt: null,
  };
}

export class Engine {
  readonly catalogue: Catalogue;
  readonly layout: Layout;
  private st: EngineState;
  private readonly listeners = new Set<(events: EngineEvent[]) => void>();

  private constructor(deps: EngineDeps, state: EngineState) {
    this.catalogue = deps.catalogue;
    this.layout = deps.layout;
    this.st = state;
  }

  static create(deps: EngineDeps, seed: number): Engine {
    const state: EngineState = {
      v: 1,
      seed,
      rng: seedPrng(seed),
      clockMs: 0,
      revision: 0,
      nextId: 1,
      feeds: { A: true, B: true },
      devices: {},
      cables: {},
      rails: {},
      permanentLinks: [],
      labels: {},
      tests: [],
      links: {},
    };
    return new Engine(deps, state);
  }

  static restore(deps: EngineDeps, state: EngineState): Engine {
    const st = JSON.parse(JSON.stringify(state)) as EngineState;
    // Saves from before layer 2 was simulated: a switch keeps its settings over a power cut.
    if (!st.fabric)
      for (const d of Object.values(st.devices)) if (isSwitch(d)) d.startup ??= runningConfig(d);
    return new Engine(deps, st);
  }

  /** Live state. Treat as read-only outside the engine. */
  get state(): Readonly<EngineState> {
    return this.st;
  }

  /** Mutable access for engine-internal modules (power, links, cli). */
  get internal(): EngineState {
    return this.st;
  }

  get revision(): number {
    return this.st.revision;
  }

  /** A deep, JSON-safe copy of the state, for saving. */
  snapshot(): EngineState {
    return JSON.parse(JSON.stringify(this.st)) as EngineState;
  }

  subscribe(listener: (events: EngineEvent[]) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  nextId(prefix: string): string {
    const id = `${prefix}${this.st.nextId}`;
    this.st.nextId += 1;
    return id;
  }

  /** Run a change, recompute derived state, bump the revision and notify listeners. */
  commit(events: EngineEvent[] = []): void {
    this.recompute(events);
    this.st.revision += 1;
    for (const l of this.listeners) l(events);
  }

  /** Recompute derived state after a change: power, then links, then layer 2 over them. */
  private recompute(events: EngineEvent[], boot = true): void {
    const on = new Set(Object.values(this.st.devices).flatMap((d) => (d.powered ? [d.id] : [])));
    computePower(this.st, this.catalogue, events);
    if (boot) bootSwitches(this.st, on);
    evaluateLinks(this.st, this.catalogue, events);
    evaluateFabric(this.st, events);
  }

  /** Background work while the clock moves: traffic, counters, learning and ageing. */
  private onAdvance(ms: number, events: EngineEvent[]): void {
    // Run in one-second steps so learning and ageing see the clock move as it would.
    let left = ms;
    while (left > 0) {
      const step = Math.min(1000, left);
      this.st.clockMs += step;
      left -= step;
      // A feed that dies or comes back changes what is on, so traffic must see it at once.
      const feeds = stepFacility(this.st, step, events);
      const light = stepOptics(this.st, step);
      if (feeds || light) this.recompute(events);
      stepEnvironment(this.st, this.catalogue, this.layout, step);
      runTraffic(this.st, this.catalogue, step, events);
      ageTables(this.st);
    }
  }

  // -------------------------------------------------------------------------
  // Lookups
  // -------------------------------------------------------------------------

  device(id: string): DeviceState | undefined {
    return this.st.devices[id];
  }

  model(deviceId: string): DeviceModel | undefined {
    const d = this.st.devices[deviceId];
    return d ? this.catalogue.devices[d.model] : undefined;
  }

  port(ref: PortRef): PortState | undefined {
    const { device, port } = splitPortRef(ref);
    return this.st.devices[device]?.ports[port];
  }

  /** Which U positions of a rack are taken, and by what (`device:<id>` or `rails:<id>`). */
  occupancy(rackId: string): Map<number, string> {
    const taken = new Map<number, string>();
    for (const d of Object.values(this.st.devices)) {
      if (d.location.kind !== 'rack' || d.location.rack !== rackId) continue;
      const m = this.catalogue.devices[d.model];
      const h = m?.heightU ?? 1;
      for (let i = 0; i < h; i++) taken.set(d.location.u + i, `device:${d.id}`);
    }
    for (const r of Object.values(this.st.rails)) {
      if (r.rack !== rackId) continue;
      for (let i = 0; i < r.heightU; i++)
        if (!taken.has(r.u + i)) taken.set(r.u + i, `rails:${r.id}`);
    }
    return taken;
  }

  /** The rail kit installed at exactly this rack and U, if any. */
  railsAt(rackId: string, u: number): string | undefined {
    return Object.values(this.st.rails).find((r) => r.rack === rackId && r.u === u)?.id;
  }

  /** Is a device mounted on these rails? */
  private railsInUse(railId: string): boolean {
    const r = this.st.rails[railId];
    if (!r) return false;
    return Object.values(this.st.devices).some(
      (d) => d.location.kind === 'rack' && d.location.rack === r.rack && d.location.u === r.u,
    );
  }

  /** Route for a cable plugged at both ends, for drawing. */
  cableRoute(cableId: string): Route | null {
    const c = this.st.cables[cableId];
    if (!c || !c.ends.a || !c.ends.b) return null;
    return this.routeForPorts(c.ends.a, c.ends.b);
  }

  routeForPorts(a: PortRef, b: PortRef): Route | null {
    const pa = portPlacement(this.st, this.catalogue, this.layout, a);
    const pb = portPlacement(this.st, this.catalogue, this.layout, b);
    if (!pa || !pb) return null;
    return routeBetween(this.layout, pa, pb);
  }

  /** The link on an active port, if its channel reaches another active port. */
  link(ref: PortRef): LinkState | undefined {
    return this.st.links[ref];
  }

  /** The channel from an active port: leads, panels and permanent links to the far end. */
  channel(ref: PortRef): Channel {
    return walkChannel(this.st, this.catalogue, ref);
  }

  /** The port at the other end of the cable plugged into `ref`, if any. */
  farEnd(ref: PortRef): PortRef | null {
    const p = this.port(ref);
    if (!p?.plug) return null;
    const c = this.st.cables[p.plug.cable];
    if (!c) return null;
    return p.plug.end === 'a' ? c.ends.b : c.ends.a;
  }

  // -------------------------------------------------------------------------
  // Scenario set-up (used to build mission start states; bypasses reach checks)
  // -------------------------------------------------------------------------

  readonly setup = {
    addDevice: (spec: DeviceSpec): void => {
      const model = this.catalogue.devices[spec.model];
      if (!model) throw new Error(`Unknown device model ${spec.model}`);
      const ports: Record<string, PortState> = {};
      const macs: Record<string, string> = {};
      for (const p of model.ports) {
        ports[p.name] = newPortState(true);
        if (p.role === 'network' || p.role === 'mgmt') macs[p.name] = macFor(spec.id, p.name);
      }
      if (model.kind === 'switch') macs['Vlan1'] = macFor(spec.id, 'Vlan1');
      const psuLive: Record<string, boolean> = {};
      for (const p of model.ports) if (p.psu !== undefined) psuLive[String(p.psu)] = false;
      const dev: DeviceState = {
        id: spec.id,
        model: spec.model,
        hostname: spec.hostname ?? spec.id,
        location: spec.location,
        powerButton: spec.powerButton ?? false,
        powered: false,
        psuLive,
        ports,
        macs,
        ips: spec.ips ?? [],
        arp: {},
        macTable: {},
        trafficFps: spec.trafficFps ?? 0,
        startup: null,
      };
      if (model.kind === 'pdu') {
        dev.feed = spec.feed ?? 'A';
        dev.tripped = false;
        dev.loadW = 0;
      }
      this.st.devices[spec.id] = dev;
    },
    addRails: (rack: string, u: number, kit: string): string => {
      const k = this.catalogue.railKits[kit];
      if (!k) throw new Error(`Unknown rail kit ${kit}`);
      const id = this.nextId('rails-');
      this.st.rails[id] = { id, kit, rack, u, heightU: k.heightU };
      return id;
    },
    addCable: (spec: CableSpec): string => {
      if (!this.catalogue.cables[spec.model]) throw new Error(`Unknown cable model ${spec.model}`);
      const id = spec.id ?? this.nextId('cable-');
      const cable: CableState = {
        id,
        model: spec.model,
        ends: { a: null, b: null },
        fault: spec.fault ?? null,
        ...(spec.faces ? { faces: { ...spec.faces } } : {}),
        ...(spec.flipped ? { flipped: true } : {}),
      };
      this.st.cables[id] = cable;
      for (const end of ['a', 'b'] as const) {
        const ref = spec[end];
        if (!ref) continue;
        const port = this.port(ref);
        if (!port) throw new Error(`Unknown port ${ref}`);
        port.plug = { cable: id, end };
        cable.ends[end] = ref;
      }
      return id;
    },
    addPermanentLink: (
      a: PortRef,
      b: PortRef,
      lengthM: number,
      category: 'cat6' | 'cat6a',
    ): void => {
      this.st.permanentLinks.push({ a, b, lengthM, category });
    },
    addFibreTrunk: (link: Omit<PermanentLink, 'category'>): void => {
      this.st.permanentLinks.push({ ...link, category: null });
    },
    addOptic: (spec: OpticSpec): string => {
      if (!this.catalogue.optics?.[spec.model]) throw new Error(`Unknown optic ${spec.model}`);
      const id = spec.id ?? this.nextId('optic-');
      (this.st.optics ??= {})[id] = {
        id,
        model: spec.model,
        location: spec.location,
        fadedDb: spec.fadedDb ?? 0,
        fadeDbPerHour: spec.fadeDbPerHour ?? 0,
      };
      return id;
    },
    /** Put an existing device somewhere else (missions that start after an earlier one). */
    moveDevice: (id: string, location: DeviceLocation, powerButton?: boolean): void => {
      const d = this.st.devices[id];
      if (!d) throw new Error(`Unknown device ${id}`);
      d.location = location;
      if (powerButton !== undefined) d.powerButton = powerButton;
    },
    /** Take a cable out of the scenario altogether. */
    removeCable: (id: string): void => {
      const c = this.st.cables[id];
      if (!c) throw new Error(`Unknown cable ${id}`);
      for (const ref of [c.ends.a, c.ends.b]) {
        const p = ref ? this.port(ref) : undefined;
        if (p) p.plug = null;
      }
      delete this.st.cables[id];
    },
    /** Give a server its address (or take it away with null). */
    setAddress: (id: string, ip: HostIp | null): void => {
      const d = this.st.devices[id];
      if (!d) throw new Error(`Unknown device ${id}`);
      d.ips = ip ? [ip] : [];
    },
    /** Put a fault on (or clear it from) an existing cable. */
    setFault: (cableId: string, fault: CableFault | null): void => {
      const c = this.st.cables[cableId];
      if (!c) throw new Error(`Unknown cable ${cableId}`);
      c.fault = fault;
    },
    addLabel: (text: string, on: LabelTarget): string => {
      const id = this.nextId('label-');
      this.st.labels[id] = { id, text, on };
      return id;
    },
    addFacility: (spec: FacilitySpec): void => {
      this.st.facility = createFacility(spec);
    },
    /** A generator that won't come up to speed, or a UPS switched to maintenance bypass. */
    setPlantFault: (fault: { generator: string } | { bypass: Feed }): void => {
      const f = this.st.facility;
      if (!f) throw new Error('This site has no facility power chain');
      if ('bypass' in fault) {
        f.ups[fault.bypass].bypass = true;
        return;
      }
      const g = f.generators.find((x) => x.id === fault.generator);
      if (!g) throw new Error(`Unknown generator ${fault.generator}`);
      g.faulty = true;
    },
    /** Add after the devices: the racks start at their settled temperatures. */
    addEnvironment: (spec: EnvSpec): void => {
      this.recompute([], false);
      createEnvironment(this.st, this.catalogue, this.layout, spec);
    },
    /** Configure a switch, or bond a server's ports, before the scenario starts. */
    configure: (id: string, ...changes: ConfigChange[]): void => {
      const d = this.st.devices[id];
      if (!d) throw new Error(`Unknown device ${id}`);
      for (const c of changes) {
        const r = applyChange(this.st, d, c);
        if (!r.ok) throw new Error(`Bad set-up for ${id}: ${r.reason}`);
      }
    },
    addBond: (id: string, name: string, members: string[]): void => {
      const d = this.st.devices[id];
      if (!d) throw new Error(`Unknown device ${id}`);
      d.bond = { name, members };
    },
    /** Save switches' configurations as they are now, except these. */
    saveConfigs: (except: readonly string[] = []): void => {
      for (const d of Object.values(this.st.devices))
        if (isSwitch(d) && !except.includes(d.id)) d.startup = runningConfig(d);
    },
    /** Finish set-up: compute derived state without emitting events. */
    done: (): void => {
      this.recompute([], false);
    },
  };

  // -------------------------------------------------------------------------
  // Physical operations
  // -------------------------------------------------------------------------

  installRails(rackId: string, u: number, kit: string): Result<string> {
    const rack = this.layout.racks[rackId];
    if (!rack) return err('unknown-rack');
    const k = this.catalogue.railKits[kit];
    if (!k) return err('unknown-model');
    if (u < 1 || u + k.heightU - 1 > rack.heightU) return err('u-out-of-range', { u });
    const taken = this.occupancy(rackId);
    for (let i = 0; i < k.heightU; i++) {
      if (taken.has(u + i)) return err('u-occupied', { u: u + i });
    }
    const id = this.nextId('rails-');
    this.st.rails[id] = { id, kit, rack: rackId, u, heightU: k.heightU };
    this.commit([{ type: 'railsInstalled', rack: rackId, u, kit }]);
    return ok(id);
  }

  mount(deviceId: string, rackId: string, u: number, side: RackSide): Result {
    const dev = this.st.devices[deviceId];
    if (!dev) return err('unknown-device');
    const model = this.catalogue.devices[dev.model];
    if (!model) return err('unknown-model');
    const rack = this.layout.racks[rackId];
    if (!rack) return err('unknown-rack');
    if (dev.location.kind !== 'store') return err('device-not-stored');
    if (model.heightU < 1) return err('u-out-of-range');
    if (u < 1 || u + model.heightU - 1 > rack.heightU) return err('u-out-of-range', { u });

    const taken = this.occupancy(rackId);
    if (model.mounting === 'rails') {
      const railId = this.railsAt(rackId, u);
      const rails = railId ? this.st.rails[railId] : undefined;
      if (!rails) return err('rails-missing', { u });
      if (rails.heightU !== model.heightU || (model.railKit && rails.kit !== model.railKit)) {
        return err('rails-wrong-size', { u });
      }
      if (this.railsInUse(rails.id)) return err('u-occupied', { u });
      for (let i = 0; i < model.heightU; i++) {
        const owner = taken.get(u + i);
        if (owner && owner !== `rails:${rails.id}`) return err('u-occupied', { u: u + i });
      }
    } else {
      for (let i = 0; i < model.heightU; i++) {
        if (taken.has(u + i)) return err('u-occupied', { u: u + i });
      }
    }
    dev.location = { kind: 'rack', rack: rackId, u, side };
    this.commit([{ type: 'deviceMounted', device: deviceId, rack: rackId, u }]);
    return ok();
  }

  unmount(deviceId: string, place: string): Result {
    const dev = this.st.devices[deviceId];
    if (!dev) return err('unknown-device');
    if (dev.location.kind !== 'rack') return err('device-not-mounted');
    if (Object.values(dev.ports).some((p) => p.plug !== null)) return err('cables-attached');
    dev.location = { kind: 'store', place };
    this.commit([{ type: 'deviceUnmounted', device: deviceId }]);
    return ok();
  }

  /** Move an unmounted device between storage places (cart, hand, shelf). */
  moveStored(deviceId: string, place: string): Result {
    const dev = this.st.devices[deviceId];
    if (!dev) return err('unknown-device');
    if (dev.location.kind !== 'store') return err('device-not-stored');
    dev.location = { kind: 'store', place };
    this.commit([]);
    return ok();
  }

  pressPower(deviceId: string): Result<boolean> {
    const dev = this.st.devices[deviceId];
    if (!dev) return err('unknown-device');
    if (dev.location.kind === 'store') return err('device-not-mounted');
    dev.powerButton = !dev.powerButton;
    this.commit([]);
    return ok(dev.powerButton);
  }

  /** Swap a failed power supply for a new one. Its cord must be out first. */
  swapPsu(deviceId: string, psu: number): Result {
    const dev = this.st.devices[deviceId];
    if (!dev) return err('unknown-device');
    const inlet = this.catalogue.devices[dev.model]?.ports.find((p) => p.psu === psu);
    if (!inlet) return err('unknown-port');
    if (!dev.badPsus?.includes(psu)) return err('psu-works');
    if (dev.ports[inlet.name]?.plug) return err('cord-attached');
    dev.badPsus = dev.badPsus.filter((n) => n !== psu);
    this.commit([]);
    return ok();
  }

  /** Take a new cable from stock. */
  createCable(modelId: string): Result<string> {
    if (!this.catalogue.cables[modelId]) return err('unknown-model');
    const id = this.nextId('cable-');
    this.st.cables[id] = { id, model: modelId, ends: { a: null, b: null }, fault: null };
    this.commit([]);
    return ok(id);
  }

  /** Plug one end of a cable into a port. */
  plug(cableId: string, end: 'a' | 'b', ref: PortRef): Result {
    const cable = this.st.cables[cableId];
    if (!cable) return err('unknown-cable');
    const cm = this.catalogue.cables[cable.model];
    if (!cm) return err('unknown-model');
    const { device: devId, port: portName } = splitPortRef(ref);
    const dev = this.st.devices[devId];
    if (!dev) return err('unknown-device');
    const model = this.catalogue.devices[dev.model];
    const pm = model ? findPortModel(model, portName) : undefined;
    const port = dev.ports[portName];
    if (!pm || !port) return err('unknown-port');
    if (dev.location.kind === 'store') return err('device-not-mounted');
    if (cable.ends[end] !== null) return err('cable-end-busy');
    if (port.plug) return err('port-occupied');
    const plugKind = cm.plugs[end === 'a' ? 0 : 1];
    if (FITS[pm.kind] !== plugKind) {
      return err('connector-mismatch', { plug: plugKind, port: pm.kind });
    }
    if (pm.kind === 'sfp-cage' && !opticAt(this.st, ref)) return err('no-optic', { port: ref });
    const other = end === 'a' ? cable.ends.b : cable.ends.a;
    if (other === ref) return err('same-port');
    if (other) {
      const need = requiredLength(this.st, this.catalogue, this.layout, other, ref);
      if (need !== null && need > cm.lengthM) {
        return err('cable-too-short', { needM: Math.round(need * 10) / 10, haveM: cm.lengthM });
      }
    }
    cable.ends[end] = ref;
    port.plug = { cable: cableId, end };
    this.commit([{ type: 'cablePlugged', cable: cableId, end, port: ref }]);
    return ok();
  }

  unplug(cableId: string, end: 'a' | 'b'): Result<PortRef> {
    const cable = this.st.cables[cableId];
    if (!cable) return err('unknown-cable');
    const ref = cable.ends[end];
    if (!ref) return err('port-empty');
    const port = this.port(ref);
    if (port) port.plug = null;
    cable.ends[end] = null;
    this.commit([{ type: 'cableUnplugged', cable: cableId, end, port: ref }]);
    return ok(ref);
  }

  applyLabel(text: string, on: LabelTarget): Result<string> {
    if (on.kind === 'cable-end' && !this.st.cables[on.cable]) return err('unknown-cable');
    if (on.kind === 'device' && !this.st.devices[on.device]) return err('unknown-device');
    // A new label on the same spot replaces the old one.
    for (const l of Object.values(this.st.labels)) {
      if (JSON.stringify(l.on) === JSON.stringify(on)) delete this.st.labels[l.id];
    }
    const id = this.nextId('label-');
    this.st.labels[id] = { id, text: text.trim(), on };
    this.commit([{ type: 'labelApplied', label: id }]);
    return ok(id);
  }

  removeLabel(labelId: string): Result {
    if (!this.st.labels[labelId]) return err('unknown-label');
    delete this.st.labels[labelId];
    this.commit([]);
    return ok();
  }

  labelsOn(on: LabelTarget): string[] {
    const key = JSON.stringify(on);
    return Object.values(this.st.labels)
      .filter((l) => JSON.stringify(l.on) === key)
      .map((l) => l.text);
  }

  /** Advance the virtual clock. Background traffic, counters and ageing run as it moves. */
  advance(ms: number): void {
    if (ms <= 0) return;
    const events: EngineEvent[] = [];
    this.onAdvance(ms, events);
    this.commit(events);
  }

  // -------------------------------------------------------------------------
  // Power
  // -------------------------------------------------------------------------

  /** Reset a tripped PDU breaker. It trips again at once if the load is still too high. */
  resetBreaker(pduId: string): Result {
    const pdu = this.st.devices[pduId];
    if (!pdu || pdu.feed === undefined) return err('unknown-device');
    pdu.tripped = false;
    this.commit([]);
    return ok();
  }

  /** The grid fails or comes back (scripted by missions). */
  setUtility(up: boolean): Result {
    if (!this.st.facility) return err('no-facility');
    const events: EngineEvent[] = [];
    setUtility(this.st, up, events);
    this.commit(events);
    return ok();
  }

  /** Load, open positions and settled temperatures of a rack, on sites with an air model. */
  rackAir(rackId: string): RackAir | null {
    if (!this.st.env || !this.layout.racks[rackId]) return null;
    return rackAir(this.st, this.catalogue, this.layout, this.st.env.spec, rackId);
  }

  // -------------------------------------------------------------------------
  // Certifier
  // -------------------------------------------------------------------------

  certifyLead(cableId: string): Result<TestRecord> {
    const r = testLead(this.st, this.catalogue, cableId);
    if (r.ok) this.commit([{ type: 'certifierResult', test: r.value.id, pass: r.value.pass }]);
    return r;
  }

  certifyLink(main: PortRef, remote: PortRef): Result<TestRecord> {
    const r = testLink(this.st, this.catalogue, main, remote);
    if (r.ok) this.commit([{ type: 'certifierResult', test: r.value.id, pass: r.value.pass }]);
    return r;
  }

  // -------------------------------------------------------------------------
  // Fibre: transceivers, cleaning and testing
  // -------------------------------------------------------------------------

  optic(id: string): OpticState | undefined {
    return this.st.optics?.[id];
  }

  /** The transceiver fitted in a cage, if any. */
  opticAt(ref: PortRef): OpticState | undefined {
    return opticAt(this.st, ref);
  }

  opticReadings(ref: PortRef): OpticReadings | null {
    return opticReadings(this.st, this.catalogue, ref, this.channel(ref));
  }

  /** Take a new transceiver from stock. */
  createOptic(modelId: string, place: string): Result<string> {
    if (!this.catalogue.optics?.[modelId]) return err('unknown-model');
    const id = this.setup.addOptic({ model: modelId, location: { kind: 'store', place } });
    this.commit([]);
    return ok(id);
  }

  /** Move a loose transceiver between storage places (cart, hand). */
  moveOptic(opticId: string, place: string): Result {
    const o = this.optic(opticId);
    if (!o) return err('unknown-optic');
    if (o.location.kind === 'port') return err('device-not-stored');
    o.location = { kind: 'store', place };
    this.commit([]);
    return ok();
  }

  fitOptic(opticId: string, ref: PortRef): Result {
    const o = this.optic(opticId);
    if (!o) return err('unknown-optic');
    if (o.location.kind === 'port') return err('device-not-stored');
    const { device, port } = splitPortRef(ref);
    const model = this.model(device);
    const pm = model ? findPortModel(model, port) : undefined;
    if (!pm) return err('unknown-port');
    if (pm.kind !== 'sfp-cage') return err('not-a-cage');
    if (this.st.devices[device]?.location.kind === 'store') return err('device-not-mounted');
    if (this.opticAt(ref)) return err('cage-occupied', { port: ref });
    o.location = { kind: 'port', port: ref };
    this.commit([{ type: 'opticFitted', optic: opticId, port: ref }]);
    return ok();
  }

  removeOptic(ref: PortRef, place: string): Result<string> {
    const o = this.opticAt(ref);
    if (!o) return err('no-optic', { port: ref });
    if (this.port(ref)?.plug) return err('cables-attached');
    o.location = { kind: 'store', place };
    this.commit([{ type: 'opticRemoved', optic: o.id, port: ref }]);
    return ok(o.id);
  }

  private fibreTested(r: Result<FibreTestRecord>): Result<FibreTestRecord> {
    if (r.ok) {
      const { id, kind, pass } = r.value;
      this.commit([{ type: 'fibreTest', test: id, kind, pass }]);
    }
    return r;
  }

  inspectEnd(cableId: string, end: 'a' | 'b'): Result<FibreTestRecord> {
    return this.fibreTested(inspectEnd(this.st, this.catalogue, cableId, end));
  }

  cleanEnd(cableId: string, end: 'a' | 'b'): Result {
    const r = cleanEnd(this.st, this.catalogue, cableId, end);
    if (r.ok) this.commit([]);
    return r;
  }

  flipLead(cableId: string, end: 'a' | 'b'): Result {
    const r = flipLead(this.st, this.catalogue, cableId, end);
    if (r.ok) this.commit([]);
    return r;
  }

  testLoss(a: FibreEnd, b: FibreEnd): Result<FibreTestRecord> {
    return this.fibreTested(testLoss(this.st, this.catalogue, a, b));
  }

  testPolarity(a: FibreEnd, b: FibreEnd): Result<FibreTestRecord> {
    return this.fibreTested(testPolarity(this.st, this.catalogue, a, b));
  }

  // -------------------------------------------------------------------------
  // Network: counters, configuration and ping
  // -------------------------------------------------------------------------

  /** Zero the counters on one port, or on every port of a device. */
  clearCounters(deviceId: string, port?: string): Result {
    const dev = this.st.devices[deviceId];
    if (!dev) return err('unknown-device');
    const names = port === undefined ? Object.keys(dev.ports) : [port];
    for (const name of names) {
      const p = dev.ports[name];
      if (!p) return err('unknown-port');
      p.counters = { rxFrames: 0, txFrames: 0, rxBroadcast: 0, crc: 0, inErrors: 0 };
      p.clearedAt = this.st.clockMs;
    }
    this.commit([]);
    return ok();
  }

  setHostname(deviceId: string, hostname: string): Result {
    const dev = this.st.devices[deviceId];
    if (!dev) return err('unknown-device');
    dev.hostname = hostname;
    this.commit([{ type: 'configChanged', device: deviceId }]);
    return ok();
  }

  setPortAdmin(deviceId: string, port: string, up: boolean): Result {
    const p = this.st.devices[deviceId]?.ports[port];
    if (!p) return err('unknown-port');
    p.adminUp = up;
    this.commit([{ type: 'configChanged', device: deviceId }]);
    return ok();
  }

  setPortDescription(deviceId: string, port: string, text: string): Result {
    const p = this.st.devices[deviceId]?.ports[port];
    if (!p) return err('unknown-port');
    p.description = text;
    this.commit([{ type: 'configChanged', device: deviceId }]);
    return ok();
  }

  /** Change a switch's VLANs, switch ports, spanning tree, address or remote access. */
  configure(deviceId: string, change: ConfigChange): Result {
    const dev = this.st.devices[deviceId];
    if (!dev) return err('unknown-device');
    const r = applyChange(this.st, dev, change);
    if (r.ok) this.commit([{ type: 'configChanged', device: deviceId }]);
    return r;
  }

  /** Is the running configuration the one saved for start-up? */
  configSaved(deviceId: string): boolean {
    const dev = this.st.devices[deviceId];
    if (!dev?.startup) return false;
    const key = (c: SwitchConfig) => JSON.stringify(sorted(normalised(c)));
    return key(runningConfig(dev)) === key(dev.startup);
  }

  /** The configuration a switch is running now. */
  runningConfig(deviceId: string): SwitchConfig | null {
    const dev = this.st.devices[deviceId];
    return dev ? runningConfig(dev) : null;
  }

  /** Save the running configuration as the startup configuration. */
  saveConfig(deviceId: string): Result {
    const dev = this.st.devices[deviceId];
    if (!dev) return err('unknown-device');
    dev.startup = runningConfig(dev);
    this.commit([]);
    return ok();
  }

  /** Restart a switch: it loads its startup configuration, and unsaved changes are gone. */
  reload(deviceId: string): Result {
    const dev = this.st.devices[deviceId];
    if (!dev) return err('unknown-device');
    if (!isSwitch(dev)) return err('not-a-switch');
    if (!dev.powered) return err('device-not-powered');
    loadStartup(dev);
    this.commit([{ type: 'switchReloaded', device: deviceId }]);
    return ok();
  }

  /**
   * Can this device open an SSH session to an address? A server always runs SSH; a switch only
   * once it has a user, keys and SSH turned on.
   */
  sshTo(
    deviceId: string,
    ip: string,
  ): { ok: true; device: string } | { ok: false; why: 'no-route' | 'timeout' | 'refused' } {
    const src = this.st.devices[deviceId];
    if (!src?.powered || !routable(src, ip)) return { ok: false, why: 'no-route' };
    const dst = ownerOf(this.st, ip);
    if (!dst || !findPath(this.st, src, dst) || !findPath(this.st, dst, src))
      return { ok: false, why: 'timeout' };
    if (isSwitch(dst)) {
      const a = accessOf(dst);
      if (!a.ssh || !a.keys || !a.user) return { ok: false, why: 'refused' };
    }
    return { ok: true, device: dst.id };
  }

  /** Is this the switch's local user and their password? */
  checkLogin(deviceId: string, user: string, secret: string): boolean {
    const d = this.st.devices[deviceId];
    const known = d ? accessOf(d).user : null;
    return known?.name === user && known.secretHash === secretHash(user, secret);
  }

  /** What the packet tracer shows for a ping from a device to an address. */
  trace(deviceId: string, toIp: string): Trace | null {
    const src = this.st.devices[deviceId];
    return src?.powered ? trace(this.st, src, toIp) : null;
  }

  /**
   * Ping from a device's IP interface. One probe a second: the clock moves on by `count`
   * seconds, with background traffic running in between, as it would on real equipment.
   */
  ping(deviceId: string, toIp: string, count: number): Result<PingOutcome> {
    const src = this.st.devices[deviceId];
    if (!src) return err('unknown-device');
    if (!src.powered) return err('device-not-powered');
    const ip = ipOf(src);
    if (!ip) return err('no-ip-address');
    if (!routable(src, toIp)) return ok({ kind: 'no-route', from: ip.addr, to: toIp });
    const events: EngineEvent[] = [];
    const probes: PingProbe[] = [];
    const n = Math.max(1, Math.min(100, Math.floor(count)));
    let reachable = false;
    for (let i = 1; i <= n; i++) {
      const dst = ownerOf(this.st, toIp);
      if (dst && findPath(this.st, src, dst)) reachable = true;
      probes.push(probe(this.st, src, toIp, i, events));
      this.onAdvance(1000, events);
    }
    this.commit(events);
    return ok({ kind: reachable ? 'replies' : 'unreachable', from: ip.addr, to: toIp, probes });
  }

  /** Port reference helper re-exported for callers. */
  static ref = portRef;
}
