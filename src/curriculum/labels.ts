/**
 * The site labelling scheme (a game convention in the style of ANSI/TIA-606: location first,
 * then the port). The label maker composes labels with it and checks grade them against it.
 *
 * - A port is named `<rack>-U<nn>-<port label>`, with U as two digits and the lowest U the
 *   device occupies: `A02-U20-ETH0`, `A02-U42-P05`, `A01-U42-ETH1-5`.
 * - A device label is `<rack>-U<nn> <HOSTNAME>`: `A02-U20 SRV-02`.
 * - A patch lead carries the same label at both ends, naming both ends:
 *   `A02-U20-ETH0 / A02-U42-P05`. Either end may come first.
 *
 * Comparison ignores case and extra spaces.
 */
import { findPortModel, splitPortRef, type Engine, type PortRef } from '../engine';

export type LabelProblem =
  /** Nothing written. */
  | 'empty'
  /** Not in the scheme's shape at all. */
  | 'format'
  /** In shape, but names the wrong rack, U, port or host. */
  | 'wrong-place'
  /** The thing being labelled isn't somewhere the scheme can name (on the cart, unplugged). */
  | 'not-placed';

export type LabelVerdict = { ok: true } | { ok: false; problem: LabelProblem };

/** Upper case, single spaces, and ` / ` between the two ends of a cable label. */
export function normaliseLabel(text: string): string {
  return text
    .toUpperCase()
    .replace(/\s*\/\s*/g, ' / ')
    .replace(/\s+/g, ' ')
    .trim();
}

const PORT_ID = /^[A-Z]\d{2}-U\d{2}-[A-Z0-9-]+$/;
const DEVICE_LABEL = /^[A-Z]\d{2}-U\d{2} [A-Z0-9][A-Z0-9-]*$/;

function u2(u: number): string {
  return String(u).padStart(2, '0');
}

/** A port's name in the scheme, from its parts: `composePortId('A02', 20, 'ETH0')`. */
export function composePortId(rack: string, u: number, portLabel: string): string {
  return normaliseLabel(`${rack}-U${u2(u)}-${portLabel}`);
}

/** A device label from its parts: `composeDeviceLabel('A02', 20, 'srv-02')`. */
export function composeDeviceLabel(rack: string, u: number, hostname: string): string {
  return normaliseLabel(`${rack}-U${u2(u)} ${hostname}`);
}

/**
 * Which kind of label a text is shaped like, or null if it breaks the scheme. The label maker
 * uses this to flag a label before it is printed; it says nothing about whether the label
 * names the right place.
 */
export function labelShape(text: string): 'device' | 'cable' | null {
  const t = normaliseLabel(text);
  if (DEVICE_LABEL.test(t)) return 'device';
  const parts = t.split(' / ');
  if (parts.length === 2 && parts.every((p) => PORT_ID.test(p))) return 'cable';
  return null;
}

/** Rack and lowest U of a rack-mounted device. */
function placeOf(engine: Engine, deviceId: string): { rack: string; u: number } | null {
  const loc = engine.device(deviceId)?.location;
  return loc?.kind === 'rack' ? { rack: loc.rack, u: loc.u } : null;
}

/** The scheme's name for a port, or null if its device isn't rack-mounted. */
export function portId(engine: Engine, ref: PortRef): string | null {
  const { device, port } = splitPortRef(ref);
  const place = placeOf(engine, device);
  const model = engine.model(device);
  const pm = model ? findPortModel(model, port) : undefined;
  if (!place || !pm) return null;
  return `${place.rack}-U${u2(place.u)}-${pm.label}`;
}

/** The correct label for a device where it is now. */
export function deviceLabelFor(engine: Engine, deviceId: string): string | null {
  const place = placeOf(engine, deviceId);
  const d = engine.device(deviceId);
  if (!place || !d) return null;
  return normaliseLabel(`${place.rack}-U${u2(place.u)} ${d.hostname}`);
}

/** The correct label for a lead plugged in at both ends (end a first). */
export function cableLabelFor(engine: Engine, cableId: string): string | null {
  const c = engine.state.cables[cableId];
  if (!c?.ends.a || !c.ends.b) return null;
  const a = portId(engine, c.ends.a);
  const b = portId(engine, c.ends.b);
  return a && b ? `${a} / ${b}` : null;
}

export function checkDeviceLabel(engine: Engine, deviceId: string, text: string): LabelVerdict {
  const t = normaliseLabel(text);
  if (!t) return { ok: false, problem: 'empty' };
  if (!DEVICE_LABEL.test(t)) return { ok: false, problem: 'format' };
  const want = deviceLabelFor(engine, deviceId);
  if (!want) return { ok: false, problem: 'not-placed' };
  return t === want ? { ok: true } : { ok: false, problem: 'wrong-place' };
}

export function checkCableLabel(engine: Engine, cableId: string, text: string): LabelVerdict {
  const t = normaliseLabel(text);
  if (!t) return { ok: false, problem: 'empty' };
  const parts = t.split(' / ');
  if (parts.length !== 2 || !parts.every((p) => PORT_ID.test(p)))
    return { ok: false, problem: 'format' };
  const want = cableLabelFor(engine, cableId);
  if (!want) return { ok: false, problem: 'not-placed' };
  const [a, b] = want.split(' / ');
  const ok = (parts[0] === a && parts[1] === b) || (parts[0] === b && parts[1] === a);
  return ok ? { ok: true } : { ok: false, problem: 'wrong-place' };
}

/** Is there a correct label on this end of the cable? */
export function cableEndLabelled(engine: Engine, cableId: string, end: 'a' | 'b'): boolean {
  return engine
    .labelsOn({ kind: 'cable-end', cable: cableId, end })
    .some((text) => checkCableLabel(engine, cableId, text).ok);
}

export function deviceLabelled(engine: Engine, deviceId: string): boolean {
  return engine
    .labelsOn({ kind: 'device', device: deviceId })
    .some((text) => checkDeviceLabel(engine, deviceId, text).ok);
}
