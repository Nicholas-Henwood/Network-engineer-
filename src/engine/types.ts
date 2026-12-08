/**
 * Engine data model. Everything in EngineState is plain JSON-safe data
 * (no Maps, Dates or class instances) so it can be saved and restored exactly.
 */
import type { PrngState } from './core/prng';

/** `${deviceId}:${portName}` */
export type PortRef = string;

export type RackSide = 'front' | 'rear';
export type DeviceFace = 'front' | 'back';
export type PortKind = 'rj45' | 'c13-outlet' | 'c14-inlet' | 'sfp-cage' | 'console' | 'decor';
export type PlugKind = 'rj45' | 'c13' | 'c14';
export type PortRole = 'network' | 'passive' | 'power-in' | 'power-out' | 'mgmt' | 'decor';
export type CableCategory = 'cat5e' | 'cat6' | 'cat6a';
export type DeviceKind = 'switch' | 'server' | 'patch-panel' | 'pdu';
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
  category?: CableCategory;
  plugs: [PlugKind, PlugKind];
  lengthM: number;
  colour: string;
}

export interface RailKitModel {
  id: string;
  name: string;
  heightU: number;
}

export interface Catalogue {
  devices: Record<string, DeviceModel>;
  cables: Record<string, CableModel>;
  railKits: Record<string, RailKitModel>;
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

export interface SwitchConfig {
  hostname: string;
  ports: Record<string, { adminUp: boolean; description: string }>;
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
}

export type CableFault = { kind: 'split-pair' };

export interface CableState {
  id: string;
  model: string;
  ends: { a: PortRef | null; b: PortRef | null };
  fault: CableFault | null;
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
  category: CableCategory;
}

export type LabelTarget =
  { kind: 'cable-end'; cable: string; end: 'a' | 'b' } | { kind: 'device'; device: string };

export interface LabelState {
  id: string;
  text: string;
  on: LabelTarget;
}

export type LinkDownReason =
  'no-peer' | 'peer-passive' | 'unpowered' | 'admin-down' | 'too-long' | 'no-common-speed';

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
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}
