import { describe, expect, it } from 'vitest';
import { makeNetworkEngine, makeTestEngine } from '../testing/fixtures';
import { CHANNEL_MAX_M, negotiate } from './links';
import { latestLeadTest, linkCertified, SPLIT_PAIRS } from './certifier';
import type { EngineEvent } from '../core/events';

describe('channels', () => {
  it('follows lead → panel → permanent link → panel → lead to the switch', () => {
    const e = makeNetworkEngine();
    const ch = e.channel('srv1:eth0');
    expect(ch.to).toBe('sw1:Ethernet1/2');
    expect(ch.cables).toEqual(['lead-srv1', 'lead-sw1']);
    expect(ch.links).toHaveLength(1);
    expect(ch.lengthM).toBe(5 + 6 + 1);
    expect(ch.category).toBe('cat6a');
  });

  it('stops at a loose lead end or a panel port with nothing plugged in', () => {
    const e = makeNetworkEngine();
    e.unplug('lead-sw1', 'b');
    const ch = e.channel('srv1:eth0');
    expect(ch.to).toBeNull();
    e.unplug('lead-sw1', 'a');
    expect(e.channel('srv1:eth0').openAt).toBe('pp1:P01');
  });

  it('reports an empty port as open where it starts', () => {
    const e = makeNetworkEngine();
    expect(e.channel('sw1:Ethernet1/3')).toMatchObject({ to: null, openAt: 'sw1:Ethernet1/3' });
  });
});

describe('links', () => {
  it('brings links up at 10 Gb/s over Cat6A', () => {
    const e = makeNetworkEngine();
    expect(e.link('srv2:eth0')).toMatchObject({ up: true, speed: 10000, b: 'sw1:Ethernet1/1' });
    expect(e.link('sw1:Ethernet1/2')).toMatchObject({ up: true, speed: 10000, b: 'srv1:eth0' });
  });

  it('keeps a link down while either end is unpowered', () => {
    const e = makeNetworkEngine();
    e.pressPower('srv1');
    expect(e.link('srv1:eth0')).toMatchObject({ up: false, reason: 'unpowered' });
  });

  it('keeps a link down while a port is shut down', () => {
    const e = makeNetworkEngine();
    e.setPortAdmin('sw1', 'Ethernet1/1', false);
    expect(e.link('srv2:eth0')).toMatchObject({ up: false, reason: 'admin-down' });
    e.setPortAdmin('sw1', 'Ethernet1/1', true);
    expect(e.link('srv2:eth0')?.up).toBe(true);
  });

  it('emits linkDown and linkUp when a lead is pulled and replugged', () => {
    const e = makeNetworkEngine();
    const seen: EngineEvent[] = [];
    e.subscribe((ev) => seen.push(...ev));
    e.unplug('lead-srv2', 'b');
    expect(seen).toContainEqual({ type: 'linkDown', a: 'srv2:eth0', b: 'sw1:Ethernet1/1' });
    expect(e.link('srv2:eth0')).toBeUndefined();
    e.plug('lead-srv2', 'b', 'sw1:Ethernet1/1');
    expect(seen.some((x) => x.type === 'linkUp')).toBe(true);
  });

  it('negotiates the highest speed both ends and the cable carry', () => {
    expect(negotiate([1000, 10000], [1000, 10000], 'cat6a', 90)).toBe(10000);
    expect(negotiate([1000, 10000], [1000, 10000], 'cat6', 40)).toBe(10000);
    expect(negotiate([1000, 10000], [1000, 10000], 'cat6', 70)).toBe(1000);
    expect(negotiate([1000, 10000], [1000, 10000], 'cat5e', 10)).toBe(1000);
    expect(negotiate([1000], [10000], 'cat6a', 10)).toBeNull();
    expect(negotiate([1000], [1000], null, 10)).toBeNull();
  });

  it('runs at 1 Gb/s when one end only supports 1 Gb/s', () => {
    expect(negotiate([100, 1000], [1000, 10000], 'cat6a', 3)).toBe(1000);
  });

  it('refuses a channel over the length limit', () => {
    const e = makeNetworkEngine();
    // Make the permanent link absurdly long.
    const pl = e.internal.permanentLinks[0];
    if (!pl) throw new Error('fixture');
    pl.lengthM = CHANNEL_MAX_M;
    e.setPortAdmin('sw1', 'Ethernet1/2', true);
    expect(e.link('srv1:eth0')).toMatchObject({ up: false, reason: 'too-long' });
  });

  it('marks a link with a split pair as up but error-prone', () => {
    const e = makeNetworkEngine(42, { splitPairOnSrv2: true });
    const l = e.link('srv2:eth0');
    expect(l?.up).toBe(true);
    expect(l?.errorRate).toBeGreaterThan(0);
  });
});

describe('counters and traffic', () => {
  it('counts frames on clean links and no errors', () => {
    const e = makeNetworkEngine();
    e.advance(10_000);
    const p = e.port('sw1:Ethernet1/1');
    expect(p?.counters.rxFrames).toBeGreaterThan(1500);
    expect(p?.counters.crc).toBe(0);
  });

  it('counts CRC errors on a split pair, the same way every time for a seed', () => {
    const run = () => {
      const e = makeNetworkEngine(7, { splitPairOnSrv2: true });
      e.advance(10_000);
      return e.port('sw1:Ethernet1/1')?.counters.crc ?? 0;
    };
    const first = run();
    expect(first).toBeGreaterThan(0);
    expect(run()).toBe(first);
  });

  it('clears counters on one port or a whole device', () => {
    const e = makeNetworkEngine(7, { splitPairOnSrv2: true });
    e.advance(5000);
    expect(e.clearCounters('sw1', 'Ethernet1/1').ok).toBe(true);
    expect(e.port('sw1:Ethernet1/1')?.counters).toMatchObject({ crc: 0, rxFrames: 0 });
    expect(e.port('sw1:Ethernet1/1')?.clearedAt).toBe(e.state.clockMs);
    expect(e.clearCounters('sw1').ok).toBe(true);
    expect(e.clearCounters('sw1', 'nope')).toMatchObject({ ok: false, reason: 'unknown-port' });
    expect(e.clearCounters('nope')).toMatchObject({ ok: false, reason: 'unknown-device' });
  });

  it('learns a sending host’s MAC on the switch, and forgets it after the ageing time', () => {
    const e = makeNetworkEngine();
    e.advance(2000);
    const mac = e.device('srv2')?.macs['eth0'] ?? '';
    expect(e.device('sw1')?.macTable[mac]).toMatchObject({ port: 'Ethernet1/1', vlan: 1 });
    // srv2 stops sending: the entry ages out after 300 s.
    const srv2 = e.internal.devices['srv2'];
    if (srv2) srv2.trafficFps = 0;
    e.advance(301_000);
    expect(e.device('sw1')?.macTable[mac]).toBeUndefined();
  });

  it('forgets MACs learned on a port when its link goes down', () => {
    const e = makeNetworkEngine();
    e.advance(2000);
    const mac = e.device('srv2')?.macs['eth0'] ?? '';
    e.unplug('lead-srv2', 'a');
    expect(e.device('sw1')?.macTable[mac]).toBeUndefined();
  });
});

describe('certifier', () => {
  it('passes a good lead and fails a split pair, whose wire map still looks right', () => {
    const e = makeNetworkEngine(1, { splitPairOnSrv2: true });
    e.unplug('lead-srv2', 'a');
    expect(e.certifyLead('lead-srv2')).toMatchObject({ ok: false, reason: 'cable-not-loose' });
    e.unplug('lead-srv2', 'b');
    const bad = e.certifyLead('lead-srv2');
    expect(bad.ok && bad.value).toMatchObject({ pass: false, reason: 'split-pair', lengthM: 5 });
    if (bad.ok) {
      expect(bad.value.wireMap.every((w) => w.to === w.pin)).toBe(true);
      expect(bad.value.pairs).toEqual(SPLIT_PAIRS);
    }
    const fresh = e.createCable('cat6a-2m');
    if (!fresh.ok) throw new Error('stock');
    expect(e.certifyLead(fresh.value).ok && latestLeadTest(e.state, fresh.value)?.pass).toBe(true);
  });

  it('refuses to lead-test a power cord', () => {
    const e = makeNetworkEngine();
    const c = e.createCable('power-1m');
    if (!c.ok) throw new Error('stock');
    expect(e.certifyLead(c.value)).toMatchObject({ ok: false, reason: 'connector-mismatch' });
    expect(e.certifyLead('nope')).toMatchObject({ ok: false, reason: 'unknown-cable' });
  });

  it('certifies a permanent link between empty panel ports', () => {
    const e = makeNetworkEngine();
    const r = e.certifyLink('pp2:P02', 'pp1:P02');
    expect(r.ok && r.value).toMatchObject({
      pass: true,
      reason: 'ok',
      lengthM: 6,
      category: 'cat6a',
    });
    expect(linkCertified(e.state, 'pp1:P02', 'pp2:P02')?.pass).toBe(true);
  });

  it('fails as open when the remote unit is on the wrong port', () => {
    const e = makeNetworkEngine();
    const r = e.certifyLink('pp2:P02', 'pp1:P03');
    expect(r.ok && r.value).toMatchObject({ pass: false, reason: 'open' });
    if (r.ok) expect(r.value.wireMap.every((w) => w.to === null)).toBe(true);
  });

  it('fails a permanent link over its length limit', () => {
    const e = makeNetworkEngine();
    const pl = e.internal.permanentLinks[1];
    if (!pl) throw new Error('fixture');
    pl.lengthM = 95;
    const r = e.certifyLink('pp2:P02', 'pp1:P02');
    expect(r.ok && r.value).toMatchObject({ pass: false, reason: 'too-long' });
  });

  it('needs empty panel ports for a link test', () => {
    const e = makeNetworkEngine();
    expect(e.certifyLink('pp2:P01', 'pp1:P01')).toMatchObject({
      ok: false,
      reason: 'port-occupied',
    });
    expect(e.certifyLink('sw1:Ethernet1/3', 'pp1:P02')).toMatchObject({
      ok: false,
      reason: 'not-a-panel-port',
    });
    expect(e.certifyLink('pp1:P02', 'pp1:P02')).toMatchObject({ ok: false, reason: 'same-port' });
    expect(e.certifyLink('pp1:P99', 'pp1:P02')).toMatchObject({
      ok: false,
      reason: 'unknown-port',
    });
  });

  it('keeps test records with the clock time', () => {
    const e = makeTestEngine();
    e.advance(5000);
    const r = e.certifyLink('pp2:P02', 'pp1:P02');
    expect(r.ok && r.value.at).toBe(5000);
    expect(e.state.tests).toHaveLength(1);
  });
});
