/**
 * The check library. Each check type is a pure function of the engine state (and, for method
 * checks, the evidence log). None of them can see the camera, the view or the input device.
 *
 * A verdict says pass or fail and, when it fails, why (a code the UI and tests use).
 */
import {
  accessOf,
  Engine,
  fabricOf,
  faultPresent,
  l2Config,
  latestFibreTest,
  latestLeadTest,
  linkCertified,
  parseIp,
  portConfig,
  splitPortRef,
  vlansOf,
  type PortRef,
} from '../engine';
import type { Check, Point } from '../../content/schema';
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
  /** The mission's points and the answers given at them. */
  points?: readonly Point[];
  answers?: Readonly<Record<string, { first: string; now: string }>>;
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
  | 'too-late'
  | 'not-answered'
  | 'wrong-answer'
  | 'not-first-try'
  | 'fault-present'
  | 'too-warm'
  | 'not-on-utility'
  | 'not-inspected'
  | 'optic-weak'
  | 'wrong-vlan'
  | 'not-a-trunk'
  | 'vlan-missing'
  | 'vlan-extra'
  | 'ping-worked'
  | 'stp-off'
  | 'storm'
  | 'bond-down'
  | 'not-saved'
  | 'wrong-name'
  | 'no-address'
  | 'ssh-refused';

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

/** Ping in a copy of the engine, so checking changes nothing in the player's world. */
function pingReplies(engine: Engine, from: string, to: string, count: number): number {
  const ip = ipOfTarget(engine, to);
  if (!ip) return 0;
  const copy = Engine.restore(
    { catalogue: engine.catalogue, layout: engine.layout },
    engine.snapshot(),
  );
  const r = copy.ping(from, ip, count);
  if (!r.ok || r.value.kind === 'no-route') return 0;
  return r.value.probes.filter((p) => p.rttMs !== null).length;
}

/** Game time until a rack's intake falls to `maxC`, or 0 if it is there or never will be. */
function coolingTime(engine: Engine, rack: string, maxC: number): number {
  const now = engine.state.env?.racks[rack]?.inletC;
  const target = engine.rackAir(rack)?.targetInletC;
  const settle = engine.state.env?.spec.settleMs;
  if (now === undefined || target === undefined || settle === undefined) return 0;
  if (now <= maxC || target >= maxC) return 0;
  const ms = settle * Math.log((now - target) / (maxC - target));
  return Math.ceil(ms / 1000) * 1000 + 1000;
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
      const sent = check.count ?? check.minReplies;
      const replies = pingReplies(engine, check.from, check.to, sent);
      return replies >= check.minReplies ? PASS : fail('ping-failed', { replies, sent });
    }

    case 'pingFails': {
      // Nothing gets through because of the network, not because a server is off.
      const both = [check.from, check.to].map((id) => engine.device(id));
      if (both.some((d) => !d?.powered)) return fail('not-powered');
      return pingReplies(engine, check.from, check.to, 2) === 0 ? PASS : fail('ping-worked');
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

    case 'happened': {
      let from = 0;
      for (const p of check.evidence) {
        const re = new RegExp(p);
        const start = from;
        const i = ctx.evidence.findIndex(
          (e, n) => n >= start && e.ok !== false && re.test(entryText(e)),
        );
        if (i < 0) return fail('no-evidence');
        from = i + 1;
      }
      return PASS;
    }

    case 'answered': {
      const now = ctx.answers?.[check.point]?.now;
      if (now === undefined) return fail('not-answered');
      return now === check.option ? PASS : fail('wrong-answer');
    }

    case 'firstTry': {
      for (const id of check.points) {
        const a = ctx.answers?.[id];
        if (!a) return fail('not-answered');
        const point = ctx.points?.find((p) => p.id === id);
        if (!point?.options.some((o) => o.right && o.id === a.first)) return fail('not-first-try');
      }
      return PASS;
    }

    case 'faultCleared':
      return faultPresent(engine, check.fault) ? fail('fault-present') : PASS;

    case 'inletBelow': {
      const t = engine.state.env?.racks[check.rack];
      return t && t.inletC <= check.maxC
        ? PASS
        : fail('too-warm', { inletC: Math.round((t?.inletC ?? 0) * 10) / 10 });
    }

    case 'onUtility': {
      const f = engine.state.facility;
      return f?.utility && f.ats === 'utility' ? PASS : fail('not-on-utility');
    }

    case 'endsInspected': {
      const cables = channelCables(engine, check.port);
      if (!cables.length) return fail('open');
      for (const id of cables) {
        for (const end of ['a', 'b'] as const) {
          const last = latestFibreTest(engine.state, 'scope', `${id}/${end}`);
          if (last?.pass !== true) return fail('not-inspected', { cable: id });
        }
      }
      return PASS;
    }

    case 'fibreTested': {
      // From one equipment end to the other, so both leads and the trunk are in the test.
      const ch = engine.channel(check.port);
      const ends = [ch.from, ch.to].map((ref) => {
        const plug = ref ? engine.port(ref)?.plug : null;
        return plug ? `${plug.cable}/${plug.end}` : null;
      });
      if (ends.some((e) => e === null)) return fail('open');
      const last = latestFibreTest(engine.state, check.test, ends.join('|'));
      if (!last) return fail('not-tested');
      return last.pass ? PASS : fail('test-failed');
    }

    case 'opticHealthy': {
      const r = engine.opticReadings(check.port);
      if (!r) return fail('link-down');
      return r.txLow || r.rxLow ? fail('optic-weak') : PASS;
    }

    case 'accessVlan': {
      const { device, port } = splitPortRef(check.port);
      const d = engine.device(device);
      const p = d ? portConfig(d, port) : undefined;
      return p?.mode === 'access' && p.access === check.vlan
        ? PASS
        : fail('wrong-vlan', { vlan: p?.access ?? 0 });
    }

    case 'trunkCarries': {
      const { device, port } = splitPortRef(check.port);
      const d = engine.device(device);
      const p = d ? portConfig(d, port) : undefined;
      if (!d || p?.mode !== 'trunk') return fail('not-a-trunk');
      const known = vlansOf(d);
      const carries = p.allowed ?? known;
      if (!check.vlans.every((v) => carries.includes(v) && known.includes(v)))
        return fail('vlan-missing');
      if (check.only && (!p.allowed || p.allowed.some((v) => !check.vlans.includes(v))))
        return fail('vlan-extra');
      return PASS;
    }

    case 'stpOn': {
      const on = check.devices.every((id) => {
        const d = engine.device(id);
        return d !== undefined && l2Config(d).stp.enabled;
      });
      return on ? PASS : fail('stp-off');
    }

    case 'noStorm':
      return fabricOf(engine.state).storm.length > 0 ? fail('storm') : PASS;

    case 'bondUp': {
      const bond = engine.device(check.device)?.bond;
      const seg = fabricOf(engine.state).segments.find((s) =>
        [s.a, s.b].some((e) => e.device === check.device && e.iface === bond?.name),
      );
      return seg && seg.links.length >= check.members
        ? PASS
        : fail('bond-down', { members: seg?.links.length ?? 0 });
    }

    case 'configSaved':
      return engine.configSaved(check.device) ? PASS : fail('not-saved');

    case 'hostnameIs':
      return engine.device(check.device)?.hostname.toLowerCase() === check.hostname.toLowerCase()
        ? PASS
        : fail('wrong-name');

    case 'managementIp': {
      const ip = engine.device(check.device)?.ips[0];
      return ip?.addr === check.addr && ip.iface === `Vlan${check.vlan}`
        ? PASS
        : fail('no-address');
    }

    case 'sshWorks': {
      const target = engine.device(check.to);
      const ip = target?.ips[0]?.addr;
      const r = ip ? engine.sshTo(check.from, ip) : undefined;
      const hasUser = target !== undefined && accessOf(target).user !== null;
      return r?.ok && r.device === check.to && hasUser ? PASS : fail('ssh-refused');
    }
  }
}

/**
 * How much game time must pass before the slow checks can be judged (counters, temperatures,
 * the return to utility power): the runner lets that time pass ("you watch") first.
 */
export function waitNeeded(checks: readonly Check[], engine: Engine): number {
  let wait = 0;
  const f = engine.state.facility;
  for (const c of checks) {
    if (c.type === 'inletBelow') wait = Math.max(wait, coolingTime(engine, c.rack, c.maxC));
    if (c.type === 'onUtility' && f?.utility && f.ats !== 'utility')
      wait = Math.max(wait, f.utilitySince + f.spec.returnMs + 1000 - engine.state.clockMs);
    if (c.type !== 'countersClean') continue;
    const p = engine.port(c.port);
    if (!p || p.clearedAt === null) continue;
    wait = Math.max(wait, p.clearedAt + c.forMs - engine.state.clockMs);
  }
  return wait;
}
