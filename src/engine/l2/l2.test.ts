import { describe, expect, it } from 'vitest';
import { Engine } from '../engine';
import type { EngineEvent } from '../core/events';
import { makeNetworkEngine, testCatalogue, testLayout } from '../testing/fixtures';
import { makeSwitchedEngine, replies, swPort } from '../testing/switched';
import type { ConfigChange } from './apply';
import { mismatch } from './apply';
import { defaultPort } from './config';
import { lineRateFps } from '../l1/traffic';

const port = (n: number, set: Extract<ConfigChange, { kind: 'switchport' }>['set']) =>
  ({ kind: 'switchport', port: `Ethernet1/${n}`, set }) satisfies ConfigChange;
const does = (e: Engine, sw: string, ...cs: ConfigChange[]) => {
  for (const c of cs) expect(e.configure(sw, c)).toMatchObject({ ok: true });
};
const stp = (e: Engine, short: string) => e.state.fabric?.stp[swPort(short)];

/** Two switches, two tenants on each, joined by one lead between their port 4s. */
const tenants = () =>
  makeSwitchedEngine({
    switches: 2,
    hosts: { h1: 11, h2: 12, h3: 13, h4: 14 },
    leads: [
      ['h1', 'sw1/1'],
      ['h2', 'sw1/2'],
      ['h3', 'sw2/1'],
      ['h4', 'sw2/2'],
      ['sw1/4', 'sw2/4'],
    ],
  });

/** Cut or restore the power every device here runs on. */
const feedA = (e: Engine, on: boolean) => {
  e.internal.feeds.A = on;
  e.commit();
};

describe('VLANs', () => {
  it('keeps two access VLANs on one switch apart', () => {
    const e = tenants();
    expect(replies(e, 'h1', '10.0.0.12')).toBe(3);
    does(e, 'sw1', port(1, { access: 10 }));
    expect(e.state.devices['sw1']?.l2?.vlans['10']).toEqual({ name: 'VLAN0010' });
    expect(replies(e, 'h1', '10.0.0.12')).toBe(0);
    does(e, 'sw1', port(2, { access: 10 }));
    expect(replies(e, 'h1', '10.0.0.12')).toBe(3);
  });

  it('carries several VLANs over a trunk, each only to its own members', () => {
    const e = tenants();
    for (const sw of ['sw1', 'sw2'])
      does(e, sw, port(1, { access: 10 }), port(2, { access: 20 }), port(4, { mode: 'trunk' }));
    expect(replies(e, 'h1', '10.0.0.13')).toBe(3);
    expect(replies(e, 'h2', '10.0.0.14')).toBe(3);
    expect(replies(e, 'h1', '10.0.0.14')).toBe(0);
    const mac = e.device('h1')?.macs['eth0'] ?? '';
    expect(e.device('sw2')?.macTable[mac]).toMatchObject({ port: 'Ethernet1/4', vlan: 10 });
  });

  it('drops a VLAN that is not allowed on the trunk, or not created on the far switch', () => {
    const e = tenants();
    does(e, 'sw1', port(1, { access: 10 }), port(4, { mode: 'trunk', allowed: [1, 20] }));
    does(e, 'sw2', port(1, { access: 10 }), port(4, { mode: 'trunk' }));
    expect(replies(e, 'h1', '10.0.0.13')).toBe(0);
    does(e, 'sw1', port(4, { allowed: [1, 10, 20] }));
    expect(replies(e, 'h1', '10.0.0.13')).toBe(3);
    does(e, 'sw2', { kind: 'no-vlan', vlan: 10 });
    expect(replies(e, 'h1', '10.0.0.13')).toBe(0);
  });

  it('leaks between VLANs when the native VLANs differ', () => {
    const e = tenants();
    does(e, 'sw1', port(1, { access: 10 }), port(4, { mode: 'trunk', native: 10 }));
    does(e, 'sw2', port(4, { mode: 'trunk' }));
    // Untagged in VLAN 10 on one side comes out in VLAN 1 on the other.
    expect(replies(e, 'h1', '10.0.0.13')).toBe(3);
  });

  it('names what two ends disagree on', () => {
    const p = defaultPort();
    expect(mismatch(p, p)).toBeNull();
    expect(mismatch(p, { ...p, mode: 'trunk' })).toBe('mode');
    expect(mismatch(p, { ...p, access: 5 })).toBe('access-vlan');
    const t = { ...p, mode: 'trunk' as const };
    expect(mismatch(t, { ...t, native: 99 })).toBe('native-vlan');
    expect(mismatch(t, { ...t, allowed: [1] })).toBe('allowed-vlans');
  });

  it('forgets an address when its port moves to another VLAN', () => {
    const e = tenants();
    replies(e, 'h1', '10.0.0.12');
    const mac = e.device('h1')?.macs['eth0'] ?? '';
    expect(e.device('sw1')?.macTable[mac]?.vlan).toBe(1);
    does(e, 'sw1', port(1, { access: 10 }));
    expect(e.device('sw1')?.macTable[mac]).toBeUndefined();
  });
});

const triangle = () =>
  makeSwitchedEngine({
    switches: 3,
    hosts: { h1: 11, h2: 12 },
    leads: [
      ['sw1/1', 'sw2/1'],
      ['sw2/2', 'sw3/2'],
      ['sw3/3', 'sw1/3'],
      ['h1', 'sw1/4'],
      ['h2', 'sw3/4'],
    ],
  });

describe('spanning tree', () => {
  it('elects the lowest priority as root and blocks exactly one end of a loop', () => {
    const e = triangle();
    does(e, 'sw2', { kind: 'stp', priority: 4096 });
    const f = e.state.fabric;
    expect(f?.roots).toEqual({ sw1: 'sw2', sw2: 'sw2', sw3: 'sw2' });
    expect(stp(e, 'sw2/1')).toEqual({ role: 'designated', state: 'forwarding' });
    expect(stp(e, 'sw1/1')).toEqual({ role: 'root', state: 'forwarding' });
    expect(stp(e, 'sw3/2')).toEqual({ role: 'root', state: 'forwarding' });
    const blocked = Object.values(f?.stp ?? {}).filter((p) => p.state === 'blocking');
    expect(blocked).toHaveLength(1);
    expect(f?.storm).toEqual([]);
    expect(replies(e, 'h1', '10.0.0.12')).toBe(3);
  });

  it('opens the spare link when the one in use is unplugged', () => {
    const e = triangle();
    does(e, 'sw2', { kind: 'stp', priority: 4096 });
    e.unplug('lead1', 'a');
    expect(Object.values(e.state.fabric?.stp ?? {}).some((p) => p.state === 'blocking')).toBe(
      false,
    );
    expect(replies(e, 'h1', '10.0.0.12')).toBe(3);
  });

  it('breaks a loop as long as one switch on it has spanning tree on', () => {
    for (const on of ['sw1', 'sw2', 'sw3']) {
      const e = triangle();
      for (const sw of ['sw1', 'sw2', 'sw3'])
        if (sw !== on) does(e, sw, { kind: 'stp', enabled: false });
      expect(e.state.fabric?.storm, on).toEqual([]);
      expect(replies(e, 'h1', '10.0.0.12'), on).toBe(3);
    }
  });

  it('blocks a lead patched between two ports of one switch', () => {
    const e = makeSwitchedEngine({ switches: 1, leads: [['sw1/1', 'sw1/2']] });
    expect(stp(e, 'sw1/2')).toEqual({ role: 'alternate', state: 'blocking' });
    expect(e.state.fabric?.storm).toEqual([]);
  });
});

describe('storms', () => {
  const looped = () => {
    const e = makeSwitchedEngine({
      switches: 2,
      hosts: { h1: 11, h2: 12 },
      leads: [
        ['sw1/1', 'sw2/1'],
        ['sw1/2', 'sw2/2'],
        ['h1', 'sw1/3'],
        ['h2', 'sw2/3'],
      ],
    });
    return e;
  };

  it('starts when spanning tree is off on a loop, keeps links up and drowns traffic', () => {
    const e = looped();
    const seen: EngineEvent['type'][] = [];
    e.subscribe((evs) => seen.push(...evs.map((x) => x.type)));
    does(e, 'sw1', { kind: 'stp', enabled: false });
    expect(e.state.fabric?.storm).toEqual([]);
    does(e, 'sw2', { kind: 'stp', enabled: false });
    expect(e.state.fabric?.storm).toEqual(['sw1|1', 'sw2|1']);
    expect(seen.filter((t) => t === 'stormStarted')).toHaveLength(1);
    expect(e.link('sw1:Ethernet1/1')?.up).toBe(true);
    expect(replies(e, 'h1', '10.0.0.12', 20)).toBeLessThan(5);
  });

  it('fills the looped links to line rate and no further', () => {
    const e = looped();
    for (const sw of ['sw1', 'sw2']) does(e, sw, { kind: 'stp', enabled: false });
    e.advance(10_000);
    const c = e.port('sw1:Ethernet1/1')?.counters;
    expect(c?.rxBroadcast).toBeGreaterThan(0);
    expect(c?.rxBroadcast).toBeLessThanOrEqual(lineRateFps(10_000) * 10);
    // Every host in the VLAN hears it too.
    expect(e.port('h1:eth0')?.counters.rxBroadcast).toBeGreaterThan(1_000_000);
  });

  it('stops when the loop is unplugged or spanning tree comes back', () => {
    for (const fix of ['unplug', 'stp'] as const) {
      const e = looped();
      for (const sw of ['sw1', 'sw2']) does(e, sw, { kind: 'stp', enabled: false });
      if (fix === 'unplug') e.unplug('lead2', 'a');
      else does(e, 'sw1', { kind: 'stp', enabled: true });
      expect(e.state.fabric?.storm).toEqual([]);
      expect(replies(e, 'h1', '10.0.0.12', 5)).toBe(5);
    }
  });

  it('stays inside its own VLAN', () => {
    const e = looped();
    for (const sw of ['sw1', 'sw2'])
      does(e, sw, port(1, { access: 10 }), port(2, { access: 10 }), {
        kind: 'stp',
        enabled: false,
      });
    expect(e.state.fabric?.storm).toEqual(['sw1|10', 'sw2|10']);
    e.advance(5000);
    expect(e.port('h1:eth0')?.counters.rxBroadcast).toBe(0);
  });
});

describe('link aggregation', () => {
  const bonded = () => {
    const e = makeSwitchedEngine({
      switches: 1,
      hosts: { h1: 11, h2: 12 },
      leads: [
        ['h1/0', 'sw1/1'],
        ['h1/1', 'sw1/2'],
        ['h2', 'sw1/3'],
      ],
    });
    e.setup.addBond('h1', 'bond0', ['eth0', 'eth1']);
    const d = e.internal.devices['h1'];
    if (d) d.ips = [{ iface: 'bond0', addr: '10.0.0.11', prefix: 24 }];
    e.setup.done();
    return e;
  };

  it('uses one link until the switch is set up, then both', () => {
    const e = bonded();
    const h1 = () =>
      e.state.fabric?.segments.filter((s) => s.a.device === 'h1' || s.b.device === 'h1');
    expect(h1()).toHaveLength(1);
    expect(h1()?.[0]?.links).toHaveLength(1);
    expect(replies(e, 'h2', '10.0.0.11')).toBe(3);
    does(e, 'sw1', port(1, { group: 1 }), port(2, { group: 1 }));
    expect(h1()?.[0]?.links).toHaveLength(2);
    expect(e.state.fabric?.suspended).toEqual([]);
    expect(replies(e, 'h2', '10.0.0.11')).toBe(3);
    expect(e.device('sw1')?.macTable[e.device('h1')?.macs['eth0'] ?? '']?.port).toBe(
      'Port-channel1',
    );
  });

  it('stays up when either member is pulled', () => {
    for (const lead of ['lead1', 'lead2']) {
      const e = bonded();
      does(e, 'sw1', port(1, { group: 1 }), port(2, { group: 1 }));
      e.unplug(lead, 'b');
      expect(replies(e, 'h2', '10.0.0.11')).toBe(3);
    }
  });

  it('suspends a switch port whose partner does not speak LACP', () => {
    const e = bonded();
    does(e, 'sw1', port(3, { group: 2 }));
    expect(e.state.fabric?.suspended).toContain('sw1:Ethernet1/3');
    expect(replies(e, 'h2', '10.0.0.11')).toBe(0);
  });

  it('makes two links between switches one, so spanning tree blocks neither', () => {
    const e = makeSwitchedEngine({
      switches: 2,
      leads: [
        ['sw1/1', 'sw2/1'],
        ['sw1/2', 'sw2/2'],
      ],
    });
    const blocking = () =>
      Object.values(e.state.fabric?.stp ?? {}).filter((p) => p.state === 'blocking').length;
    expect(blocking()).toBe(1);
    for (const sw of ['sw1', 'sw2'])
      does(e, sw, port(1, { group: 1, mode: 'trunk' }), port(2, { group: 1 }));
    expect(e.state.fabric?.segments).toHaveLength(1);
    expect(e.device('sw1')?.l2?.ports['Ethernet1/2']?.mode).toBe('trunk');
    expect(blocking()).toBe(0);
  });

  it('will not bundle links to two different partners', () => {
    const e = triangle();
    does(e, 'sw1', port(1, { group: 1 }), port(3, { group: 1 }));
    does(e, 'sw2', port(1, { group: 1 }));
    does(e, 'sw3', port(3, { group: 1 }));
    expect(e.state.fabric?.suspended.sort()).toEqual(['sw1:Ethernet1/3', 'sw3:Ethernet1/3']);
  });
});

describe('switch configuration', () => {
  it('refuses values a switch cannot use', () => {
    const e = makeNetworkEngine();
    const bad = (c: ConfigChange) => {
      const r = e.configure('sw1', c);
      return r.ok ? 'ok' : r.reason;
    };
    expect(bad({ kind: 'vlan', vlan: 4095 })).toBe('bad-vlan');
    expect(bad({ kind: 'no-vlan', vlan: 1 })).toBe('default-vlan');
    expect(bad({ kind: 'no-vlan', vlan: 7 })).toBe('unknown-vlan');
    expect(bad(port(9, { access: 2 }))).toBe('unknown-port');
    expect(bad(port(1, { group: 0 }))).toBe('bad-group');
    expect(bad({ kind: 'stp', priority: 5000 })).toBe('bad-priority');
    const at = (addr: string, prefix = 24) => bad({ kind: 'address', vlan: 1, addr, prefix });
    expect(at('10.0.0.0')).toBe('bad-address');
    expect(at('10.0.0.255')).toBe('bad-address');
    expect(at('10.0.0.11')).toBe('address-in-use');
    expect(at('10.0.0.2')).toBe('ok');
    expect(bad({ kind: 'ssh', on: true })).toBe('no-keys');
    expect(bad({ kind: 'console-login', on: true })).toBe('no-user');
    expect(bad({ kind: 'user', name: 'nomsa', secret: 'short' })).toBe('weak-secret');
    expect(e.configure('srv1', { kind: 'keys' })).toMatchObject({ reason: 'not-a-switch' });
  });

  it('never keeps the secret itself', () => {
    const e = makeNetworkEngine();
    e.configure('sw1', { kind: 'user', name: 'nomsa', secret: 'Tr4in!ngRack' });
    e.saveConfig('sw1');
    expect(JSON.stringify(e.snapshot())).not.toContain('Tr4in!ngRack');
  });

  it('answers ping on a management VLAN', () => {
    const e = tenants();
    does(e, 'sw1', { kind: 'vlan', vlan: 99, name: 'MGMT' }, port(1, { access: 99 }));
    does(e, 'sw1', { kind: 'address', vlan: 99, addr: '10.0.0.2', prefix: 24 });
    expect(replies(e, 'h1', '10.0.0.2')).toBe(3);
    expect(replies(e, 'h2', '10.0.0.2')).toBe(0);
  });

  it('loses unsaved changes on a reload, and keeps saved ones', () => {
    const e = tenants();
    e.setHostname('sw1', 'A01-SW1');
    does(e, 'sw1', { kind: 'vlan', vlan: 10, name: 'RED' });
    e.saveConfig('sw1');
    does(e, 'sw1', { kind: 'vlan', vlan: 20, name: 'BLUE' }, { kind: 'stp', enabled: false });
    expect(e.reload('sw1').ok).toBe(true);
    const d = e.device('sw1');
    expect(d?.hostname).toBe('A01-SW1');
    expect(d?.l2?.vlans).toEqual({ '10': { name: 'RED' } });
    expect(d?.l2?.stp.enabled).toBe(true);
    expect(e.reload('sw2').ok).toBe(true);
    expect(e.device('sw2')?.hostname).toBe('switch');
  });

  it('loads the startup configuration after a power cut', () => {
    const e = tenants();
    e.setHostname('sw1', 'A01-SW1');
    feedA(e, false);
    expect(e.device('sw1')?.powered).toBe(false);
    feedA(e, true);
    expect(e.device('sw1')?.powered).toBe(true);
    expect(e.device('sw1')?.hostname).toBe('switch');
  });

  it('keeps a Phase 1 save working: no layer 2 state, and settings survive a power cut', () => {
    const old = tenants().snapshot();
    delete old.fabric;
    const sw = old.devices['sw1'];
    if (sw) sw.hostname = 'A01-SW1';
    const e = Engine.restore({ catalogue: testCatalogue, layout: testLayout }, old);
    expect(replies(e, 'h1', '10.0.0.14')).toBe(3);
    feedA(e, false);
    feedA(e, true);
    expect(e.device('sw1')?.hostname).toBe('A01-SW1');
  });
});

describe('packet tracer', () => {
  it('shows the flood, what each switch learned, and the direct answer', () => {
    const e = tenants();
    const before = JSON.stringify(e.snapshot());
    const t = e.trace('h1', '10.0.0.14');
    expect(t?.end).toBe('reply');
    const steps = t?.steps ?? [];
    expect(steps[0]).toMatchObject({ device: 'h1', action: 'send', frame: 'arp-request' });
    expect(steps[1]).toMatchObject({
      device: 'sw1',
      action: 'flood',
      in: 'Ethernet1/1',
      learned: e.device('h1')?.macs['eth0'],
    });
    expect(steps[1]?.out.map((o) => o.to)).toEqual(['h2', 'sw2']);
    expect(
      steps
        .filter((s) => s.action === 'ignore')
        .map((s) => s.device)
        .sort(),
    ).toEqual(['h2', 'h3']);
    const echo = steps.filter((s) => s.frame === 'echo-request');
    expect(echo.map((s) => [s.device, s.action])).toEqual([
      ['h1', 'send'],
      ['sw1', 'forward'],
      ['sw2', 'forward'],
      ['h4', 'accept'],
    ]);
    // It only looks: nothing changes.
    expect(JSON.stringify(e.snapshot())).toBe(before);
  });

  it('shows the tag on a trunk and the ports outside the VLAN', () => {
    const e = tenants();
    for (const sw of ['sw1', 'sw2'])
      does(e, sw, port(1, { access: 10 }), port(2, { access: 20 }), port(4, { mode: 'trunk' }));
    const steps = e.trace('h1', '10.0.0.13')?.steps ?? [];
    expect(steps[1]).toMatchObject({ vlan: 10, otherVlan: ['Ethernet1/2'] });
    expect(steps[1]?.out).toMatchObject([{ to: 'sw2', tag: 10 }]);
    const lastHop = steps.find((s) => s.device === 'sw2' && s.frame === 'arp-request');
    expect(lastHop?.out).toMatchObject([{ to: 'h3', tag: null }]);
    expect(e.trace('h1', '10.0.0.14')?.end).toBe('no-answer');
  });

  it('shows a port spanning tree blocks, and the loop when nothing does', () => {
    const e = triangle();
    const blocked = e.trace('h1', '10.0.0.12')?.steps.flatMap((s) => s.blocked) ?? [];
    expect(blocked.length).toBeGreaterThan(0);
    for (const sw of ['sw1', 'sw2', 'sw3']) does(e, sw, { kind: 'stp', enabled: false });
    const t = e.trace('h1', '10.0.0.12');
    expect(t?.end).toBe('storm');
    expect(t?.steps.some((s) => s.action === 'loop')).toBe(true);
  });

  it('says why nothing was sent', () => {
    const e = tenants();
    expect(e.trace('sw1', '10.0.0.11')?.end).toBe('no-ip');
    expect(e.trace('h1', '192.168.0.1')?.end).toBe('other-network');
    e.unplug('lead1', 'a');
    expect(e.trace('h1', '10.0.0.12')?.end).toBe('no-link');
    expect(e.trace('h2', '10.0.0.99')?.end).toBe('no-answer');
  });
});
