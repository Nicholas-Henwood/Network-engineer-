import { describe, expect, it } from 'vitest';
import { makeNetworkEngine } from '../testing/fixtures';
import { parseIp, sameSubnet } from './ping';

describe('addresses', () => {
  it('parses dotted IPv4 addresses and rejects anything else', () => {
    expect(parseIp('10.0.0.1')).toBe(0x0a000001);
    expect(parseIp('256.0.0.1')).toBeNull();
    expect(parseIp('10.0.0')).toBeNull();
    expect(parseIp('10.0.0.x')).toBeNull();
  });

  it('compares subnets by prefix', () => {
    expect(sameSubnet('10.0.0.1', '10.0.0.200', 24)).toBe(true);
    expect(sameSubnet('10.0.0.1', '10.0.1.1', 24)).toBe(false);
    expect(sameSubnet('10.0.0.1', '10.0.1.1', 16)).toBe(true);
    expect(sameSubnet('10.0.0.1', '192.168.0.1', 0)).toBe(true);
  });
});

describe('ping', () => {
  it('reaches a host through panels and the switch, and fills ARP and MAC tables', () => {
    const e = makeNetworkEngine();
    const r = e.ping('srv1', '10.0.0.12', 4);
    expect(r.ok).toBe(true);
    if (!r.ok || r.value.kind !== 'replies') throw new Error('expected replies');
    expect(r.value.probes.every((p) => p.rttMs !== null)).toBe(true);
    expect(e.device('srv1')?.arp['10.0.0.12']?.mac).toBe(e.device('srv2')?.macs['eth0']);
    expect(e.device('srv2')?.arp['10.0.0.11']?.mac).toBe(e.device('srv1')?.macs['eth0']);
    const srv1Mac = e.device('srv1')?.macs['eth0'] ?? '';
    expect(e.device('sw1')?.macTable[srv1Mac]?.port).toBe('Ethernet1/2');
  });

  it('moves the clock on one second per probe', () => {
    const e = makeNetworkEngine();
    const t0 = e.state.clockMs;
    e.ping('srv1', '10.0.0.12', 5);
    expect(e.state.clockMs - t0).toBe(5000);
  });

  it('pings from the switch’s VLAN 1 address', () => {
    const e = makeNetworkEngine();
    const r = e.ping('sw1', '10.0.0.11', 2);
    expect(r.ok && r.value.kind).toBe('replies');
  });

  it('loses some pings over a split pair, the same ones every time for a seed', () => {
    const run = () => {
      const e = makeNetworkEngine(11, { splitPairOnSrv2: true });
      const r = e.ping('srv1', '10.0.0.12', 50);
      if (!r.ok || r.value.kind !== 'replies') throw new Error('expected replies');
      return r.value.probes.map((p) => p.rttMs !== null);
    };
    const first = run();
    const lost = first.filter((x) => !x).length;
    expect(lost).toBeGreaterThan(0);
    expect(lost).toBeLessThan(50);
    expect(run()).toEqual(first);
  });

  it('reports an unreachable host when the path is broken', () => {
    const e = makeNetworkEngine();
    e.unplug('lead-sw1', 'b');
    const r = e.ping('srv1', '10.0.0.12', 2);
    expect(r.ok && r.value.kind).toBe('unreachable');
    if (r.ok && r.value.kind === 'unreachable') {
      expect(r.value.probes.every((p) => p.rttMs === null)).toBe(true);
    }
  });

  it('reports an address with no owner as unreachable', () => {
    const e = makeNetworkEngine();
    const r = e.ping('srv1', '10.0.0.99', 1);
    expect(r.ok && r.value.kind).toBe('unreachable');
  });

  it('has no route outside its own subnet', () => {
    const e = makeNetworkEngine();
    const r = e.ping('srv1', '192.168.1.1', 1);
    expect(r.ok && r.value).toMatchObject({ kind: 'no-route', from: '10.0.0.11' });
  });

  it('refuses to ping from a device that is off or has no address', () => {
    const e = makeNetworkEngine();
    e.pressPower('srv1');
    expect(e.ping('srv1', '10.0.0.12', 1)).toMatchObject({
      ok: false,
      reason: 'device-not-powered',
    });
    expect(e.ping('pp1', '10.0.0.12', 1)).toMatchObject({
      ok: false,
      reason: 'device-not-powered',
    });
    expect(e.ping('nope', '10.0.0.12', 1)).toMatchObject({ ok: false, reason: 'unknown-device' });
  });

  it('counts broadcast ARP frames on ports they reach', () => {
    const e = makeNetworkEngine();
    e.ping('srv1', '10.0.0.12', 1);
    expect(e.port('sw1:Ethernet1/2')?.counters.rxBroadcast).toBeGreaterThan(0);
  });
});

describe('switch configuration', () => {
  it('changes the hostname, descriptions and admin state, and saves the startup config', () => {
    const e = makeNetworkEngine();
    expect(e.device('sw1')?.startup).toBeNull();
    e.setHostname('sw1', 'R1-SW1');
    e.setPortDescription('sw1', 'Ethernet1/1', 'srv2 eth0');
    e.setPortAdmin('sw1', 'Ethernet1/3', false);
    expect(e.saveConfig('sw1').ok).toBe(true);
    const cfg = e.device('sw1')?.startup;
    expect(cfg?.hostname).toBe('R1-SW1');
    expect(cfg?.ports['Ethernet1/1']?.description).toBe('srv2 eth0');
    expect(cfg?.ports['Ethernet1/3']?.adminUp).toBe(false);
    expect(e.setHostname('nope', 'x')).toMatchObject({ ok: false });
    expect(e.setPortAdmin('sw1', 'nope', true)).toMatchObject({ ok: false });
    expect(e.setPortDescription('sw1', 'nope', '')).toMatchObject({ ok: false });
    expect(e.saveConfig('nope')).toMatchObject({ ok: false });
    expect(e.runningConfig('nope')).toBeNull();
  });
});
