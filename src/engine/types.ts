/**
 * Engine data model. Everything in EngineState is plain JSON-safe data
 * (no Maps, Dates or class instances) so it can be saved and restored exactly.
 */
import type { PrngState } from './core/prng';

/** `${deviceId}:${portName}` */
export type PortRef = string;

export type RackSide = 'front' | 'rear';
export type DeviceFace = 'front' | 'back';
export type PortKind =
  'rj45' | 'c13-outlet' | 'c14-inlet' | 'sfp-cage' | 'lc-duplex' | 'console' | 'decor';
export type PlugKind = 'rj45' | 'c13' | 'c14' | 'lc';
export type PortRole = 'network' | 'passive' | 'power-in' | 'power-out' | 'mgmt' | 'decor';
export type CableCategory = 'cat5e' | 'cat6' | 'cat6a';
/** Multimode (OM3, OM4) and singlemode (OS2) glass. */
export type FibreType = 'om3' | 'om4' | 'os2';
export type EndFace = 'clean' | 'dust' | 'oil' | 'damaged';
export type DeviceKind = 'switch' | 'server' | 'patch-panel' | 'pdu' | 'blank';
export type Speed = 100 | 1000 | 10000;
export type Feed = 'A' | 'B';

// ---------------------------------------------------------------------------
// Catalogue (static equipment models; supplied by /content)
// ---------------------------------------------------------------------------

export interface PortModel {
  name: string;
  /** Short form used in labels, e.g. Ethernet1/5 -> ETH1-5 */
  label: string;
  kind: PortKind;
  role: PortRole;
  face: DeviceFace;
  /** Centre of the port, measured on the face from its left edge (as seen facing it) and bottom. */
  xMm: number;
  yMm: number;
  /** Size of the port's cell (its pitch), used for hit targets and drawing. */
  wMm: number;
  hMm: number;
  speeds?: Speed[];
  /** For power inlets: which PSU this inlet feeds (1-based). */
  psu?: number;
}

export interface DeviceModel {
  id: string;
  name: string;
  kind: DeviceKind;
  /** 0 for zero-U equipment such as vertical PDUs. */
  heightU: number;
  /** Physical height for zero-U equipment. */
  heightMm?: number;
  widthMm: number;
  depthMm: number;
  mounting: 'rails' | 'ears' | 'zero-u';
  railKit?: string;
  airflow?: 'front-to-back' | 'back-to-front';
  /** Draw in watts when on (split across live PSUs). */
  powerW?: number;
  /** PDUs only. */
  breakerA?: number;
  voltageV?: number;
  colour: string;
  ports: PortModel[];
  /** Front-panel power button, if the device has one. */
  button?: { face: DeviceFace; xMm: number; yMm: number };
}

export interface CableModel {
  id: string;
  name: string;
  kind: 'patch' | 'power';
  /** Copper patch leads. */
  category?: CableCategory;
  /** Fibre patch leads (duplex). */
  fibre?: FibreType;
  plugs: [PlugKind, PlugKind];
  lengthM: number;
  colour: string;
}

export interface RailKitModel {
  id: string;
  name: string;
  heightU: number;
}

export interface OpticModel {
  id: string;
  name: string;
  /** Type as the switch prints it, such as `10G-SR`. */
  short?: string;
  fibre: 'multimode' | 'singlemode';
  wavelengthNm: number;
  speed: Speed;
  /** Furthest channel by fibre type; a type that isn't listed doesn't work at all. */
  reachM: Partial<Record<FibreType, number>>;
  /** Light it sends when healthy, and the least it may send before it counts as failing. */
  txDbm: number;
  txMinDbm: number;
  /** Least light its receiver can read. */
  rxMinDbm: number;
  colour: string;
}

export interface Catalogue {
  devices: Record<string, DeviceModel>;
  cables: Record<string, CableModel>;
  railKits: Record<string, RailKitModel>;
  optics?: Record<string, OpticModel>;
}

// ---------------------------------------------------------------------------
// Layout (static site geometry; supplied by /content). Units: metres.
// ---------------------------------------------------------------------------

export interface RackLayout {
  id: string;
  row: string;
  /** Centre of the rack footprint. The rack front faces +z (cold aisle). */
  x: number;
  z: number;
  widthM: number;
  depthM: number;
  heightU: number;
  /** Height of the bottom of U1 above the floor. */
  baseM: number;
}

export interface RowLayout {
  id: string;
  room: string;
  racks: string[];
  /** Height of the overhead cable tray above the floor. */
  trayM: number;
}

export interface Layout {
  racks: Record<string, RackLayout>;
  rows: Record<string, RowLayout>;
}

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

export type DeviceLocation =
  | { kind: 'rack'; rack: string; u: number; side: RackSide }
  | { kind: 'zero-u'; rack: string; position: 'left' | 'right' }
  | { kind: 'store'; place: string };

export interface Counters {
  rxFrames: number;
  txFrames: number;
  rxBroadcast: number;
  crc: number;
  inErrors: number;
}

export interface PortState {
  plug: { cable: string; end: 'a' | 'b' } | null;
  adminUp: boolean;
  description: string;
  counters: Counters;
  /** Engine clock time of the last `clear counters`, or null if never cleared. */
  clearedAt: number | null;
}

export interface HostIp {
  iface: string;
  addr: string;
  prefix: number;
}

export interface ArpEntry {
  mac: string;
  at: number;
}

export interface MacEntry {
  port: string;
  vlan: number;
  at: number;
}

export interface SwitchportConfig {
  mode: 'access' | 'trunk';
  /** VLAN of an access port. */
  access: number;
  /** VLAN a trunk carries untagged. */
  native: number;
  /** VLANs a trunk carries, or null for all of them. */
  allowed: number[] | null;
  /** Link aggregation group (LACP), if any. */
  group: number | null;
}

export interface SwitchL2 {
  /** VLANs besides VLAN 1, by number. */
  vlans: Record<string, { name: string }>;
  /** Ports that differ from the default (access, VLAN 1). */
  ports: Record<string, SwitchportConfig>;
  stp: { enabled: boolean; priority: number };
}

/** Remote access settings. Only a hash of the secret is kept, so it never reaches a save file. */
export interface SwitchAccess {
  user: { name: string; secretHash: string } | null;
  keys: boolean;
  ssh: boolean;
  /** Does the console ask for a user name and password? */
  consoleLogin: boolean;
}

export interface SwitchConfig {
  hostname: string;
  ports: Record<string, { adminUp: boolean; description: string }>;
  l2?: SwitchL2;
  access?: SwitchAccess;
  ips?: HostIp[];
}

/** One end of a layer 2 segment: a port, or the ports of an aggregation group or server bond. */
export interface SegmentEnd {
  device: string;
  /** Port name, `Port-channel1` or the bond's name. */
  iface: string;
  ports: string[];
}

/** A link as layer 2 sees it: one cable run, or several bundled into one. */
export interface Segment {
  a: SegmentEnd;
  b: SegmentEnd;
  /** Keys into the link table, one per member, in the same order as the ends' ports. */
  links: PortRef[];
}

export interface StpPort {
  role: 'root' | 'designated' | 'alternate';
  state: 'forwarding' | 'blocking';
}

/** Computed layer 2 state. */
export interface FabricState {
  segments: Segment[];
  /** Ports held out of use because their group has no matching partner. */
  suspended: PortRef[];
  stp: Record<PortRef, StpPort>;
  /** Which root bridge each switch follows. */
  roots: Record<string, string>;
  /** Where broadcasts go round for ever, as `device|vlan`. */
  storm: string[];
}

export interface DeviceState {
  id: string;
  model: string;
  hostname: string;
  location: DeviceLocation;
  /** Power button / switch position (desired state). */
  powerButton: boolean;
  /** Computed: true when the device has power and is switched on. */
  powered: boolean;
  /** Computed: per-PSU input state, keyed by PSU number. */
  psuLive: Record<string, boolean>;
  ports: Record<string, PortState>;
  macs: Record<string, string>;
  ips: HostIp[];
  arp: Record<string, ArpEntry>;
  macTable: Record<string, MacEntry>;
  /** PDUs: which feed, breaker state and computed load in watts. */
  feed?: Feed;
  tripped?: boolean;
  loadW?: number;
  /** Background traffic in frames per second on each linked network port. */
  trafficFps: number;
  /** Switches: saved configuration (null = never saved). */
  startup: SwitchConfig | null;
  /** Power supplies that have failed, by number. */
  badPsus?: number[];
  /** Switches: VLANs, port modes, spanning tree and groups (defaults when absent). */
  l2?: SwitchL2;
  access?: SwitchAccess;
  /** Servers: bonded network ports (LACP). */
  bond?: { name: string; members: string[] };
}

export type CableFault = { kind: 'split-pair' };

export interface CableState {
  id: string;
  model: string;
  ends: { a: PortRef | null; b: PortRef | null };
  fault: CableFault | null;
  /** Fibre leads: what is on each end face (clean when absent). */
  faces?: { a: EndFace; b: EndFace };
  /** Fibre leads: the duplex clip has been swapped, so the lead no longer crosses the pair. */
  flipped?: boolean;
}

export interface OpticState {
  id: string;
  model: string;
  location: { kind: 'port'; port: PortRef } | { kind: 'store'; place: string };
  /** Transmit power lost to ageing so far, and how fast it is going. */
  fadedDb: number;
  fadeDbPerHour: number;
}

/** Where a fibre tester connects: a loose lead end, or an empty panel port. */
export type FibreEnd =
  { kind: 'lead'; cable: string; end: 'a' | 'b' } | { kind: 'port'; port: PortRef };

export interface FibreTestRecord {
  id: string;
  at: number;
  kind: 'scope' | 'loss' | 'vfl';
  /** One end for the scope; both ends joined by `|` for the others. */
  subject: string;
  pass: boolean;
  /** Scope. */
  face?: EndFace;
  /** Loss test: null when no light arrives. */
  lossDb?: number | null;
  budgetDb?: number;
  lengthM?: number;
  connectors?: number;
  splices?: number;
  /** Fault locator: which fibre of the pair glows at the far end for light into fibre 1. */
  glows?: 1 | 2 | null;
}

export interface RailState {
  id: string;
  kit: string;
  rack: string;
  u: number;
  heightU: number;
}

export interface PermanentLink {
  a: PortRef;
  b: PortRef;
  lengthM: number;
  /** Copper category, or null for a fibre trunk. */
  category: CableCategory | null;
  fibre?: FibreType;
  splices?: number;
  /** Fibre trunk installed without the crossover it should have. */
  straight?: boolean;
}

export type LabelTarget =
  { kind: 'cable-end'; cable: string; end: 'a' | 'b' } | { kind: 'device'; device: string };

export interface LabelState {
  id: string;
  text: string;
  on: LabelTarget;
}

export type LinkDownReason =
  | 'no-peer'
  | 'peer-passive'
  | 'unpowered'
  | 'admin-down'
  | 'too-long'
  | 'no-common-speed'
  | 'no-optic'
  | 'optic-mismatch'
  | 'wrong-fibre'
  | 'polarity'
  | 'low-light';

export interface LinkState {
  a: PortRef;
  b: PortRef;
  up: boolean;
  speed: Speed | null;
  lengthM: number;
  category: CableCategory | null;
  errorRate: number;
  reason: LinkDownReason | null;
  /** Cables and permanent links along the channel, in order from a to b. */
  path: string[];
  /** Engine clock time when the link last went up or down. */
  since: number;
}

export interface WireMapPin {
  pin: number;
  to: number | null;
}

export interface TestRecord {
  id: string;
  at: number;
  kind: 'lead' | 'link';
  /** Cable id for a lead test; `${portA}|${portB}` for a link test. */
  subject: string;
  pass: boolean;
  reason: 'ok' | 'split-pair' | 'too-long' | 'open';
  lengthM: number;
  category: CableCategory | null;
  wireMap: WireMapPin[];
  /** Pairs as wired, for the wire-map display. */
  pairs: [number, number][];
}

// ---------------------------------------------------------------------------
// Facility power and rack temperatures (only on sites and missions that use them)
// ---------------------------------------------------------------------------

export interface FacilitySpec {
  /** Load on each feed besides the racks we model: the rest of the hall. */
  baseLoadW: number;
  /** How long the utility must be gone before the generators are told to start. */
  confirmMs: number;
  /** From the start signal to a generator being ready to take load. */
  startMs: number;
  /** How long the utility must be back and steady before the ATS returns to it. */
  returnMs: number;
  cooldownMs: number;
  generators: string[];
  ups: { capacityWh: number; rechargeW: number };
}

export type GeneratorPhase = 'stopped' | 'starting' | 'running' | 'cooling' | 'failed';
export type AtsPosition = 'utility' | 'generator' | 'open';
export type UpsMode = 'online' | 'battery' | 'off';

export interface GeneratorState {
  id: string;
  phase: GeneratorPhase;
  /** Engine clock time when it entered this phase. */
  since: number;
  /** Won't come up to speed when told to start. */
  faulty: boolean;
}

export interface UpsState {
  mode: UpsMode;
  /** Maintenance bypass: the supply passes straight through, with no battery behind it. */
  bypass: boolean;
  batteryWh: number;
  loadW: number;
}

export interface FacilityState {
  spec: FacilitySpec;
  utility: boolean;
  utilitySince: number;
  ats: AtsPosition;
  generators: GeneratorState[];
  ups: Record<Feed, UpsState>;
}

export interface EnvSpec {
  /** Temperature of the air supplied to the cold aisle. */
  supplyC: number;
  /** Intake warming per open U position, per kW of load in the rack. */
  openUPerKwC: number;
  maxRecirculationC: number;
  /** Intake warming per kW blown into the cold aisle. */
  reversedPerKwC: number;
  maxReversedC: number;
  /** Rise from intake to exhaust per kW. */
  exhaustPerKwC: number;
  /** Time constant of the drift towards the settled temperature. */
  settleMs: number;
}

export interface EnvState {
  spec: EnvSpec;
  racks: Record<string, { inletC: number; exhaustC: number }>;
}

export interface EngineState {
  v: 1;
  seed: number;
  rng: PrngState;
  clockMs: number;
  revision: number;
  nextId: number;
  feeds: Record<Feed, boolean>;
  devices: Record<string, DeviceState>;
  cables: Record<string, CableState>;
  rails: Record<string, RailState>;
  permanentLinks: PermanentLink[];
  labels: Record<string, LabelState>;
  tests: TestRecord[];
  /** Computed link table, keyed by both endpoint PortRefs. */
  links: Record<PortRef, LinkState>;
  fabric?: FabricState;
  optics?: Record<string, OpticState>;
  fibreTests?: FibreTestRecord[];
  facility?: FacilityState;
  env?: EnvState;
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}
