/**
 * Fibre tools: inspection scope, cleaner, light source with power meter, and visual fault
 * locator (VFL).
 *
 * A test runs between two open ends of the same run. An open end is a loose lead end, or an
 * empty panel port the tester plugs into with its own clean lead. Light is never sent into a
 * run that is still plugged into equipment.
 */
import { err, ok, type Result } from '../core/result';
import { findPortModel, splitPortRef } from '../physical/geometry';
import type {
  CableState,
  Catalogue,
  EndFace,
  EngineState,
  FibreEnd,
  FibreTestRecord,
  PortModel,
  PortRef,
} from '../types';
import { permanentLinkAt } from './links';
import { runFigures, type FibreRun } from './optics';

const round2 = (x: number) => Math.round(x * 100) / 100;

export const endKey = (e: FibreEnd): string => (e.kind === 'lead' ? `${e.cable}/${e.end}` : e.port);

function record(st: EngineState, r: Omit<FibreTestRecord, 'id' | 'at'>): FibreTestRecord {
  const list = (st.fibreTests ??= []);
  const rec: FibreTestRecord = { id: `fibre-${list.length + 1}`, at: st.clockMs, ...r };
  list.push(rec);
  return rec;
}

/** A fibre lead with this end in your hand, or the reason you can't work on it. */
function looseEnd(
  st: EngineState,
  catalogue: Catalogue,
  cableId: string,
  end: 'a' | 'b',
): Result<CableState> {
  const c = st.cables[cableId];
  if (!c) return err('unknown-cable');
  if (!catalogue.cables[c.model]?.fibre) return err('not-fibre');
  if (c.ends[end] !== null) return err('cable-not-loose');
  return ok(c);
}

export function inspectEnd(
  st: EngineState,
  catalogue: Catalogue,
  cableId: string,
  end: 'a' | 'b',
): Result<FibreTestRecord> {
  const c = looseEnd(st, catalogue, cableId, end);
  if (!c.ok) return c;
  const face = c.value.faces?.[end] ?? 'clean';
  const subject = endKey({ kind: 'lead', cable: cableId, end });
  return ok(record(st, { kind: 'scope', subject, pass: face === 'clean', face }));
}

/** One pass of the cleaner. Oil smears first and needs a second pass; a scratch never cleans. */
const CLEANED: Record<EndFace, EndFace> = {
  clean: 'clean',
  dust: 'clean',
  oil: 'dust',
  damaged: 'damaged',
};

export function cleanEnd(
  st: EngineState,
  catalogue: Catalogue,
  cableId: string,
  end: 'a' | 'b',
): Result {
  const c = looseEnd(st, catalogue, cableId, end);
  if (!c.ok) return c;
  const faces = c.value.faces ?? { a: 'clean', b: 'clean' };
  c.value.faces = { ...faces, [end]: CLEANED[faces[end]] };
  return ok();
}

/** Swap the two fibres in a loose lead's duplex clip, which turns its polarity over. */
export function flipLead(
  st: EngineState,
  catalogue: Catalogue,
  cableId: string,
  end: 'a' | 'b',
): Result {
  const c = looseEnd(st, catalogue, cableId, end);
  if (!c.ok) return c;
  c.value.flipped = !c.value.flipped;
  return ok();
}

function fibrePort(
  st: EngineState,
  catalogue: Catalogue,
  ref: PortRef,
): { pm: PortModel; plug: { cable: string; end: 'a' | 'b' } | null } | null {
  const { device, port } = splitPortRef(ref);
  const d = st.devices[device];
  const m = d ? catalogue.devices[d.model] : undefined;
  const pm = m ? findPortModel(m, port) : undefined;
  return pm && d ? { pm, plug: d.ports[port]?.plug ?? null } : null;
}

/** Follow a run from an open end to its other end. */
function traceRun(
  st: EngineState,
  catalogue: Catalogue,
  from: FibreEnd,
): Result<{ to: FibreEnd | null; run: FibreRun }> {
  const run: FibreRun = { cables: [], trunks: [] };
  let next: { cable: string; end: 'a' | 'b' } | null = null;
  let panel: PortRef | null = null;
  if (from.kind === 'lead') {
    const c = looseEnd(st, catalogue, from.cable, from.end);
    if (!c.ok) return c;
    next = { cable: from.cable, end: from.end };
  } else {
    const p = fibrePort(st, catalogue, from.port);
    if (!p) return err('unknown-port');
    if (p.pm.kind !== 'lc-duplex') return err('not-fibre');
    if (p.plug) return err('port-occupied', { port: from.port });
    panel = from.port;
  }
  for (let hop = 0; hop < 16; hop++) {
    if (next) {
      const c: CableState | undefined = st.cables[next.cable];
      if (!c) return err('unknown-cable');
      run.cables.push(c.id);
      const farEnd = next.end === 'a' ? 'b' : 'a';
      const far = c.ends[farEnd];
      if (!far) return ok({ to: { kind: 'lead', cable: c.id, end: farEnd }, run });
      if (fibrePort(st, catalogue, far)?.pm.kind !== 'lc-duplex')
        return err('fibre-in-use', { port: far });
      panel = far;
      next = null;
    }
    if (panel) {
      const pl = permanentLinkAt(st, panel);
      if (!pl) return ok({ to: null, run });
      run.trunks.push(`${pl.link.a}|${pl.link.b}`);
      const plug = fibrePort(st, catalogue, pl.other)?.plug ?? null;
      if (!plug) return ok({ to: { kind: 'port', port: pl.other }, run });
      next = { cable: plug.cable, end: plug.end };
      panel = null;
    }
  }
  return ok({ to: null, run });
}

function between(
  st: EngineState,
  catalogue: Catalogue,
  a: FibreEnd,
  b: FibreEnd,
): Result<FibreRun | null> {
  if (endKey(a) === endKey(b)) return err('same-port');
  const there = traceRun(st, catalogue, a);
  if (!there.ok) return there;
  // The far end has to be open too, even when it belongs to another run.
  const back = traceRun(st, catalogue, b);
  if (!back.ok) return back;
  const { to, run } = there.value;
  return ok(to && endKey(to) === endKey(b) ? run : null);
}

/** Light source at one end, power meter at the other: measured loss against the budget. */
export function testLoss(
  st: EngineState,
  catalogue: Catalogue,
  a: FibreEnd,
  b: FibreEnd,
): Result<FibreTestRecord> {
  const run = between(st, catalogue, a, b);
  if (!run.ok) return run;
  const subject = `${endKey(a)}|${endKey(b)}`;
  if (!run.value) return ok(record(st, { kind: 'loss', subject, pass: false, lossDb: null }));
  const f = runFigures(st, catalogue, run.value);
  const lossDb = round2(f.lossDb);
  const budgetDb = round2(f.allowedDb);
  return ok(
    record(st, {
      kind: 'loss',
      subject,
      pass: lossDb <= budgetDb,
      lossDb,
      budgetDb,
      lengthM: f.lengthM,
      connectors: f.connectors,
      splices: f.splices,
    }),
  );
}

/** Red light into fibre 1 at one end: which fibre glows at the other end? */
export function testPolarity(
  st: EngineState,
  catalogue: Catalogue,
  a: FibreEnd,
  b: FibreEnd,
): Result<FibreTestRecord> {
  const run = between(st, catalogue, a, b);
  if (!run.ok) return run;
  const subject = `${endKey(a)}|${endKey(b)}`;
  if (!run.value) return ok(record(st, { kind: 'vfl', subject, pass: false, glows: null }));
  const sections = run.value.cables.length + run.value.trunks.length;
  const { straight } = runFigures(st, catalogue, run.value);
  const glows = (sections - straight) % 2 === 1 ? 2 : 1;
  return ok(record(st, { kind: 'vfl', subject, pass: straight % 2 === 0, glows }));
}

/** The latest test of one kind on a subject, if any. */
export function latestFibreTest(
  st: EngineState,
  kind: FibreTestRecord['kind'],
  subject: string,
): FibreTestRecord | undefined {
  const other = subject.split('|').reverse().join('|');
  return [...(st.fibreTests ?? [])]
    .reverse()
    .find((t) => t.kind === kind && (t.subject === subject || t.subject === other));
}
