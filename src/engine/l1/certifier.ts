/**
 * Cable certifier. Two tests, as on a real field tester:
 * - Lead test: both ends of a loose patch lead plugged into the tester.
 * - Link test: the main unit in one panel port and the remote unit in another, testing the
 *   permanent link between them.
 * Each test gives a wire map, a length and pass or fail with a reason, and is kept as a record.
 *
 * A split pair keeps pin-to-pin continuity (1–1 … 8–8), so a simple continuity tester passes
 * it; the certifier finds it because the wires that carry one signal aren't twisted together.
 */
import { err, ok, type Result } from '../core/result';
import { splitPortRef } from '../physical/geometry';
import type { Catalogue, EngineState, TestRecord, WireMapPin } from '../types';
import {
  CHANNEL_MAX_M,
  PERMANENT_LINK_MAX_M,
  permanentLinkAt,
  portClass,
  portModelOf,
} from './links';

/** Pin pairs of a correctly twisted 8-wire cable (T568A/B: 1-2, 3-6, 4-5, 7-8). VERIFY (V9). */
export const GOOD_PAIRS: [number, number][] = [
  [1, 2],
  [3, 6],
  [4, 5],
  [7, 8],
];
/** A split pair: continuity is right but pins 3 and 6 sit on different twisted pairs. */
export const SPLIT_PAIRS: [number, number][] = [
  [1, 2],
  [3, 4],
  [5, 6],
  [7, 8],
];

function straightMap(): WireMapPin[] {
  return Array.from({ length: 8 }, (_, i) => ({ pin: i + 1, to: i + 1 }));
}

function openMap(): WireMapPin[] {
  return Array.from({ length: 8 }, (_, i) => ({ pin: i + 1, to: null }));
}

function record(st: EngineState, r: Omit<TestRecord, 'id' | 'at'>): TestRecord {
  const rec: TestRecord = { id: `test-${st.tests.length + 1}`, at: st.clockMs, ...r };
  st.tests.push(rec);
  return rec;
}

export function testLead(
  st: EngineState,
  catalogue: Catalogue,
  cableId: string,
): Result<TestRecord> {
  const cable = st.cables[cableId];
  if (!cable) return err('unknown-cable');
  const model = catalogue.cables[cable.model];
  if (!model) return err('unknown-model');
  if (model.plugs[0] !== 'rj45' || model.plugs[1] !== 'rj45') {
    return err('connector-mismatch', { plug: model.plugs[0], port: 'rj45' });
  }
  if (cable.ends.a !== null || cable.ends.b !== null) return err('cable-not-loose');
  const split = cable.fault?.kind === 'split-pair';
  const tooLong = model.lengthM > CHANNEL_MAX_M;
  return ok(
    record(st, {
      kind: 'lead',
      subject: cableId,
      pass: !split && !tooLong,
      reason: split ? 'split-pair' : tooLong ? 'too-long' : 'ok',
      lengthM: model.lengthM,
      category: model.category ?? null,
      wireMap: straightMap(),
      pairs: split ? SPLIT_PAIRS : GOOD_PAIRS,
    }),
  );
}

export function testLink(
  st: EngineState,
  catalogue: Catalogue,
  main: string,
  remote: string,
): Result<TestRecord> {
  for (const ref of [main, remote]) {
    const { device, port } = splitPortRef(ref);
    const p = st.devices[device]?.ports[port];
    if (!p) return err('unknown-port');
    if (portClass(st, catalogue, ref) !== 'passive') return err('not-a-panel-port', { port: ref });
    const kind = portModelOf(st, catalogue, ref)?.kind ?? '';
    if (kind !== 'rj45') return err('connector-mismatch', { plug: 'rj45', port: kind });
    if (p.plug) return err('port-occupied', { port: ref });
  }
  if (main === remote) return err('same-port');
  const pl = permanentLinkAt(st, main);
  const subject = `${main}|${remote}`;
  if (!pl || pl.other !== remote) {
    return ok(
      record(st, {
        kind: 'link',
        subject,
        pass: false,
        reason: 'open',
        lengthM: 0,
        category: null,
        wireMap: openMap(),
        pairs: [],
      }),
    );
  }
  const tooLong = pl.link.lengthM > PERMANENT_LINK_MAX_M;
  return ok(
    record(st, {
      kind: 'link',
      subject,
      pass: !tooLong,
      reason: tooLong ? 'too-long' : 'ok',
      lengthM: pl.link.lengthM,
      category: pl.link.category,
      wireMap: straightMap(),
      pairs: GOOD_PAIRS,
    }),
  );
}

/** The latest passing link test between two panel ports (either way round), if any. */
export function linkCertified(st: EngineState, a: string, b: string): TestRecord | undefined {
  return [...st.tests]
    .reverse()
    .find((t) => t.kind === 'link' && (t.subject === `${a}|${b}` || t.subject === `${b}|${a}`));
}

/** The latest lead test of a cable, if any. */
export function latestLeadTest(st: EngineState, cableId: string): TestRecord | undefined {
  return [...st.tests].reverse().find((t) => t.kind === 'lead' && t.subject === cableId);
}
