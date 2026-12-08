/**
 * The check library. Each check type is a pure function of the engine state (and, for method
 * checks, the evidence log). None of them can see the camera, the view or the input device.
 *
 * A verdict says pass or fail and, when it fails, why (a code the UI and tests use).
 */
import {
  Engine,
  latestLeadTest,
  linkCertified,
  parseIp,
  splitPortRef,
  type PortRef,
} from '../engine';
import type { Check } from '../../content/schema';
import { cableEndLabelled, deviceLabelled } from './labels';

/** The parts of an evidence-log entry that method checks read. */
export interface EvidenceLike {
  kind: string;
  what: string;
  ok?: boolean | undefined;
}

export interface CheckContext {
  engine: Engine;
  /** The whole evidence log of this attempt, oldest first. */
  evidence: readonly EvidenceLike[];
}

export type FailWhy =
  | 'no-rails'
  | 'not-mounted'
  | 'wrong-place'
  | 'wrong-facing'
  | 'psu-not-corded'
  | 'same-feed'
  | 'not-powered'
  | 'psu-not-live'
  | 'not-labelled'
  | 'link-down'
  | 'too-slow'
  | 'open'
  | 'wrong-port'
  | 'not-tested'
  | 'test-failed'
  | 'lead-not-certified'
  | 'lead-not-labelled'
  | 'lead-too-long'
  | 'ping-failed'
  | 'not-cleared'
  | 'too-soon'
  | 'errors'
  | 'still-in-service'
  | 'not-run'
  | 'no-evidence'
  | 'too-late';

export type CheckVerdict =
  { pass: true } | { pass: false; why: FailWhy; detail?: Record<string, string | number> };

const PASS: CheckVerdict = { pass: true };
const fail = (why: FailWhy, detail?: Record<string, string | number>): CheckVerdict =>
  detail === undefined ? { pass: false, why } : { pass: false, why, detail };

/** The PDU feed each PSU inlet of a device is corded to (null where nothing is plugged in). */
export function psuFeeds(engine: Engine, deviceId: string): (string | null)[] {
  const model = engine.model(deviceId);
  const d = engine.device(deviceId);
  if (!model || !d) return [];
  return model.ports
    .filter((p) => p.role === 'power-in')
    .map((p) => {
      const plug = d.ports[p.name]?.plug;
      const cable = plug ? engine.state.cables[plug.cable] : undefined;
      const far = cable && plug ? cable.ends[plug.end === 'a' ? 'b' : 'a'] : null;
      if (!far) return null;
      return engine.device(splitPortRef(far).device)?.feed ?? null;
    });
}

function ipOfTarget(engine: Engine, to: string): string | null {
  if (parseIp(to) !== null) return to;
  return engine.device(to)?.ips[0]?.addr ?? null;
}

function entryText(e: EvidenceLike): string {
  return `${e.kind} ${e.what}`;
}

function channelCables(engine: Engine, port: PortRef): string[] {
  return engine.channel(port).cables;
}

export function evaluateCheck(check: Check, ctx: CheckContext): CheckVerdict {
  const { engine } = ctx;
  switch (check.type) {
    case 'railsInstalled':
      return engine.railsAt(check.rack, check.u) ? PASS : fail('no-rails');

    case 'deviceMounted': {
      const loc = engine.device(check.device)?.location;
      if (loc?.kind !== 'rack') return fail('not-mounted');
      return loc.rack === check.rack && loc.u === check.u
        ? PASS
        : fail('wrong-place', { rack: loc.rack, u: loc.u });
    }

    case 'deviceFacing': {
      const loc = engine.device(check.device)?.location;
      if (loc?.kind !== 'rack') return fail('not-mounted');
      return loc.side === check.side ? PASS : fail('wrong-facing');
    }

    case 'psusOnDistinctFeeds': {
      const feeds = psuFeeds(engine, check.device);
      if (feeds.length === 0 || feeds.some((f) => f === null)) return fail('psu-not-corded');
      return new Set(feeds).size === feeds.length ? PASS : fail('same-feed');
    }

    case 'devicePowered': {
      const d = engine.device(check.device);
      if (!d?.powered) return fail('not-powered');
      if (!check.allPsus) return PASS;
      const psus = engine.model(check.device)?.ports.filter((p) => p.role === 'power-in') ?? [];
      return psus.every((p) => d.psuLive[String(p.psu ?? 0)] === true)
        ? PASS
        : fail('psu-not-live');
    }

    case 'deviceLabelled':
      return deviceLabelled(engine, check.device) ? PASS : fail('not-labelled');

    case 'linkUp': {
      const link = engine.link(check.port);
      if (!link?.up) return fail('link-down');
      if (check.minSpeed !== undefined && (link.speed ?? 0) < check.minSpeed)
        return fail('too-slow', { speed: link.speed ?? 0 });
      return PASS;
    }

    case 'channelComplete': {
      const ch = engine.channel(check.a);
      if (!ch.to) return fail('open', { at: ch.openAt ?? '' });
      return ch.to === check.b ? PASS : fail('wrong-port', { to: ch.to });
    }

    case 'linkCertified': {
      const rec = linkCertified(engine.state, check.a, check.b);
      if (!rec) return fail('not-tested');
      return rec.pass ? PASS : fail('test-failed', { reason: rec.reason });
    }

    case 'channelLeadsCertified': {
      const cables = channelCables(engine, check.port);
      if (!cables.length) return fail('open');
      for (const id of cables) {
        if (latestLeadTest(engine.state, id)?.pass !== true)
          return fail('lead-not-certified', { cable: id });
      }
      return PASS;
    }

    case 'channelLabelled': {
      const cables = channelCables(engine, check.port);
      if (!cables.length) return fail('open');
      for (const id of cables) {
        if (!cableEndLabelled(engine, id, 'a') || !cableEndLabelled(engine, id, 'b'))
          return fail('lead-not-labelled', { cable: id });
      }
      return PASS;
    }

    case 'channelTidy': {
      const cables = channelCables(engine, check.port);
      if (!cables.length) return fail('open');
      for (const id of cables) {
        const model = engine.catalogue.cables[engine.state.cables[id]?.model ?? ''];
        const route = engine.cableRoute(id);
        if (!model || !route) return fail('open');
        const slack = model.lengthM - route.lengthM;
        if (slack > check.maxSlackM)
          return fail('lead-too-long', { cable: id, slackM: Math.round(slack * 10) / 10 });
      }
      return PASS;
    }

    case 'pingSucceeds': {
      // Ping in a copy of the engine, so checking changes nothing in the player's world.
      const ip = ipOfTarget(engine, check.to);
      if (!ip) return fail('ping-failed');
      const copy = Engine.restore(
        { catalogue: engine.catalogue, layout: engine.layout },
        engine.snapshot(),
      );
      const r = copy.ping(check.from, ip, check.count ?? check.minReplies);
      if (!r.ok || r.value.kind === 'no-route') return fail('ping-failed');
      const replies = r.value.probes.filter((p) => p.rttMs !== null).length;
      return replies >= check.minReplies
        ? PASS
        : fail('ping-failed', { replies, sent: r.value.probes.length });
    }

    case 'countersClean': {
      const p = engine.port(check.port);
      if (!p || p.clearedAt === null) return fail('not-cleared');
      if (p.counters.crc > 0 || p.counters.inErrors > 0)
        return fail('errors', { crc: p.counters.crc });
      if (engine.state.clockMs - p.clearedAt < check.forMs) return fail('too-soon');
      return PASS;
    }

    case 'cableOutOfService': {
      const c = engine.state.cables[check.cable];
      if (!c) return PASS;
      return c.ends.a || c.ends.b ? fail('still-in-service') : PASS;
    }

    case 'commandRun': {
      const prefix = check.device ?? '';
      const ran = ctx.evidence.some((e) => {
        if (e.kind !== 'command' || e.ok === false) return false;
        const space = e.what.indexOf(' ');
        const device = e.what.slice(0, space);
        const command = e.what.slice(space + 1);
        return (!prefix || device === prefix) && command.startsWith(check.command);
      });
      return ran ? PASS : fail('not-run');
    }

    case 'methodBefore': {
      const patterns = check.evidence.map((p) => new RegExp(p));
      const before = new RegExp(check.before);
      const first = ctx.evidence.findIndex((e) => patterns.some((p) => p.test(entryText(e))));
      if (first < 0) return fail('no-evidence');
      const cut = ctx.evidence.findIndex((e) => before.test(entryText(e)));
      return cut < 0 || first < cut ? PASS : fail('too-late');
    }
  }
}

/**
 * How much game time must pass before the counters checks can be judged: the runner lets
 * that time pass ("you watch the counters") before it evaluates.
 */
export function waitNeeded(checks: readonly Check[], engine: Engine): number {
  let wait = 0;
  for (const c of checks) {
    if (c.type !== 'countersClean') continue;
    const p = engine.port(c.port);
    if (!p || p.clearedAt === null) continue;
    wait = Math.max(wait, p.clearedAt + c.forMs - engine.state.clockMs);
  }
  return wait;
}
