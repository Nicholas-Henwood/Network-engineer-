/**
 * Optical transceivers and the light budget of a fibre link.
 *
 * A fibre link comes up when:
 * - both ends have a transceiver, of the same speed and wavelength;
 * - every lead and trunk on the way is the kind of fibre the transceivers are made for, and the
 *   channel is within their reach on it;
 * - transmit meets receive. Each duplex lead and trunk crosses the pair once, so one straight
 *   section (or any odd number) joins transmit to transmit;
 * - the light that arrives is within the receiver's range. Just above the lowest level it can
 *   read, frames start to be damaged.
 */
import { splitPortRef } from '../physical/geometry';
import type {
  Catalogue,
  EndFace,
  EngineState,
  FibreType,
  LinkDownReason,
  OpticModel,
  OpticState,
  PortRef,
  Speed,
} from '../types';
import type { Channel } from './links';

/** Loss of glass per km at the wavelength used on it. VERIFY (V12): typical installed values. */
export const ATTENUATION_DB_KM: Record<FibreType, number> = { om3: 3, om4: 3, os2: 0.4 };
/** Loss of one clean mated connector pair, and of one splice. VERIFY (V13): typical values. */
export const CONNECTOR_DB = 0.3;
export const SPLICE_DB = 0.1;

/** What a loss budget allows for the same parts. VERIFY (V14): TIA-568.3-D maximum values. */
export const ALLOWED_DB_KM: Record<FibreType, number> = { om3: 3.5, om4: 3.5, os2: 1 };
export const ALLOWED_CONNECTOR_DB = 0.75;
export const ALLOWED_SPLICE_DB = 0.3;

/** Extra loss from what is on a connector's end face. Game values. */
export const FACE_LOSS_DB: Record<EndFace, number> = { clean: 0, dust: 1.6, oil: 3.2, damaged: 5 };

/** Within this much of the receiver's lowest level, frames are damaged. Game values. */
export const MARGIN_DB = 1;
export const LOW_LIGHT_ERROR_RATE = 0.08;

const round1 = (x: number) => Math.round(x * 10) / 10;

export const isMultimode = (f: FibreType): boolean => f !== 'os2';

export function opticAt(st: EngineState, ref: PortRef): OpticState | undefined {
  return Object.values(st.optics ?? {}).find(
    (o) => o.location.kind === 'port' && o.location.port === ref,
  );
}

export function opticModelAt(
  st: EngineState,
  catalogue: Catalogue,
  ref: PortRef,
): OpticModel | undefined {
  const o = opticAt(st, ref);
  return o ? catalogue.optics?.[o.model] : undefined;
}

/** The parts of a stretch of fibre that light passes through. */
export interface FibreRun {
  /** Cable ids, in order. */
  cables: string[];
  /** Keys of the permanent links on the way: `${a}|${b}`. */
  trunks: string[];
}

export interface RunFigures {
  lengthM: number;
  fibres: FibreType[];
  /** Sections that don't cross the pair. */
  straight: number;
  connectors: number;
  splices: number;
  lossDb: number;
  /** The most loss a budget allows for these parts, with clean connectors. */
  allowedDb: number;
}

export function runFigures(st: EngineState, catalogue: Catalogue, run: FibreRun): RunFigures {
  const r: RunFigures = {
    lengthM: 0,
    fibres: [],
    straight: 0,
    // One mated pair at each side of every trunk: where a lead or a tester plugs into the panel.
    connectors: run.trunks.length * 2,
    splices: 0,
    lossDb: 0,
    allowedDb: 0,
  };
  const glass = (f: FibreType | undefined, lengthM: number) => {
    r.lengthM += lengthM;
    if (!f) return;
    r.fibres.push(f);
    r.lossDb += (ATTENUATION_DB_KM[f] * lengthM) / 1000;
    r.allowedDb += (ALLOWED_DB_KM[f] * lengthM) / 1000;
  };
  for (const id of run.cables) {
    const c = st.cables[id];
    const m = c ? catalogue.cables[c.model] : undefined;
    if (!c || !m) continue;
    glass(m.fibre, m.lengthM);
    if (c.flipped) r.straight += 1;
    r.lossDb += FACE_LOSS_DB[c.faces?.a ?? 'clean'] + FACE_LOSS_DB[c.faces?.b ?? 'clean'];
  }
  for (const key of run.trunks) {
    const pl = st.permanentLinks.find((l) => `${l.a}|${l.b}` === key);
    if (!pl) continue;
    glass(pl.fibre, pl.lengthM);
    if (pl.straight) r.straight += 1;
    r.splices += pl.splices ?? 0;
  }
  r.lossDb += r.connectors * CONNECTOR_DB + r.splices * SPLICE_DB;
  r.allowedDb += r.connectors * ALLOWED_CONNECTOR_DB + r.splices * ALLOWED_SPLICE_DB;
  return r;
}

/** Light leaving a transceiver now, in dBm. */
export function txDbm(o: OpticState, m: OpticModel): number {
  return m.txDbm - o.fadedDb;
}

export type OpticalLink =
  { up: true; speed: Speed; errorRate: number } | { up: false; reason: LinkDownReason };

const channelFigures = (st: EngineState, catalogue: Catalogue, ch: Channel) =>
  runFigures(st, catalogue, {
    cables: ch.cables,
    trunks: ch.links.map((l) => `${l.a}|${l.b}`),
  });

/** Can the transceivers at both ends of a complete channel talk to each other? */
export function opticalLink(st: EngineState, catalogue: Catalogue, ch: Channel): OpticalLink {
  const down = (reason: LinkDownReason): OpticalLink => ({ up: false, reason });
  const [oa, ob] = [opticAt(st, ch.from), ch.to ? opticAt(st, ch.to) : undefined];
  const [ma, mb] = [
    opticModelAt(st, catalogue, ch.from),
    ch.to ? opticModelAt(st, catalogue, ch.to) : undefined,
  ];
  if (!oa || !ob || !ma || !mb) return down('no-optic');
  if (ma.speed !== mb.speed || ma.wavelengthNm !== mb.wavelengthNm) return down('optic-mismatch');
  const run = channelFigures(st, catalogue, ch);
  const reach = run.fibres.map((f) => Math.min(ma.reachM[f] ?? 0, mb.reachM[f] ?? 0));
  if (reach.some((m) => m === 0)) return down('wrong-fibre');
  if (run.lengthM > Math.min(...reach)) return down('too-long');
  if (run.straight % 2 === 1) return down('polarity');
  const margin = Math.min(
    txDbm(oa, ma) - run.lossDb - mb.rxMinDbm,
    txDbm(ob, mb) - run.lossDb - ma.rxMinDbm,
  );
  if (margin < 0) return down('low-light');
  const errorRate = margin < MARGIN_DB ? (1 - margin / MARGIN_DB) * LOW_LIGHT_ERROR_RATE : 0;
  return { up: true, speed: ma.speed, errorRate };
}

export interface OpticReadings {
  model: OpticModel;
  txDbm: number;
  /** Null when no light arrives. */
  rxDbm: number | null;
  txLow: boolean;
  rxLow: boolean;
}

/** What a transceiver reports about itself (digital optical monitoring). */
export function opticReadings(
  st: EngineState,
  catalogue: Catalogue,
  ref: PortRef,
  ch: Channel,
): OpticReadings | null {
  const o = opticAt(st, ref);
  const model = opticModelAt(st, catalogue, ref);
  if (!o || !model) return null;
  const far = ch.to ? opticAt(st, ch.to) : undefined;
  const farModel = ch.to ? opticModelAt(st, catalogue, ch.to) : undefined;
  const farOn = ch.to ? st.devices[splitPortRef(ch.to).device]?.powered === true : false;
  let rx: number | null = null;
  if (far && farModel && farOn) {
    const run = channelFigures(st, catalogue, ch);
    // With transmit joined to transmit, no light reaches either receiver.
    if (run.straight % 2 === 0) rx = round1(txDbm(far, farModel) - run.lossDb);
  }
  const tx = round1(txDbm(o, model));
  return {
    model,
    txDbm: tx,
    rxDbm: rx,
    txLow: tx < model.txMinDbm,
    rxLow: rx === null || rx < model.rxMinDbm,
  };
}

/** Failing transceivers in a port lose power as time passes. True if any did. */
export function stepOptics(st: EngineState, ms: number): boolean {
  let changed = false;
  for (const o of Object.values(st.optics ?? {})) {
    if (o.fadeDbPerHour <= 0 || o.location.kind !== 'port') continue;
    if (!st.devices[splitPortRef(o.location.port).device]?.powered) continue;
    o.fadedDb += (o.fadeDbPerHour * ms) / 3_600_000;
    changed = true;
  }
  return changed;
}
