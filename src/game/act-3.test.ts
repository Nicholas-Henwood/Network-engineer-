/** Headless Act 3: each mission played well for full marks, and in the usual wrong ways. */
import { describe, expect, it } from 'vitest';
import { fabricOf } from '../engine';
import type { GameSession } from './session';
import {
  begin,
  cli,
  config,
  failing,
  finishWell,
  labelCable,
  must,
  rack,
  takeStock,
} from './testing/play';

const FULL = { total: 100, mastered: true, penalty: 0 };
const SECRET = 'Ch4ngeMe-now';

/** Plug the console cable into A02-SW1 and go to configuration mode. */
function onConsole(s: GameSession) {
  must(s.moveTo(rack('A02')));
  must(s.connectConsole('a02-sw1'), 'console');
  config(s, 'a02-sw1', 'enable', 'configure terminal');
}

/** Log in to A02-SW1 over SSH from jump-01. */
function sshIn(s: GameSession): string[] {
  cli(s, 'jump-01', 'ssh thandi@10.99.0.3');
  return cli(s, 'jump-01', SECRET);
}

const storm = (s: GameSession) => fabricOf(s.engine.state).storm;

const ping = (s: GameSession, from: string, to: string) =>
  cli(s, from, `ping -c 4 ${to}`).find((l) => /packets transmitted/.test(l)) ?? '';

describe('Mission 3.1: Out of the box', () => {
  it('starts with a switch nobody can reach', () => {
    const s = begin('3.1');
    expect(s.engine.device('a02-sw1')).toMatchObject({ hostname: 'switch', ips: [] });
    expect(s.openTerminal('a02-sw1')).toMatchObject({ ok: false, reason: 'needs-console' });
    expect(cli(s, 'jump-01', 'ping -c 2 10.99.0.2').join(' ')).toMatch(/2 received/);
  });

  it('can be played start to finish for full marks', () => {
    const s = begin('3.1');
    onConsole(s);
    config(
      s,
      'a02-sw1',
      'hostname A02-SW1',
      'vlan 99',
      'name MGMT',
      'exit',
      'interface vlan 99',
      'ip address 10.99.0.3 255.255.255.0',
      'exit',
      'interface ethernet 1/49',
      'switchport mode trunk',
      'exit',
      `username thandi secret ${SECRET}`,
      'crypto key generate rsa',
      'ip ssh version 2',
      'end',
      'write memory',
    );
    expect(sshIn(s)).toEqual(['Connected to 10.99.0.3.']);
    // Both of Lerato's lines came up on the way.
    expect(s.mentorLines).toHaveLength(2);
    expect(failing(s)).toEqual({});
    expect(finishWell(s)).toMatchObject(FULL);
  });

  it('can’t be reached while the uplink is still an access port, and nothing is saved', () => {
    const s = begin('3.1');
    onConsole(s);
    config(
      s,
      'a02-sw1',
      'hostname A02-SW1',
      'vlan 99',
      'interface vlan 99',
      'ip address 10.99.0.3/24',
      'exit',
      `username thandi secret ${SECRET}`,
      'crypto key generate rsa',
      'ip ssh',
    );
    expect(cli(s, 'jump-01', 'ssh thandi@10.99.0.3')[0]).toContain('timed out');
    expect(failing(s)).toEqual({
      reach: 'not-a-trunk',
      ssh: 'ssh-refused',
      proved: 'no-evidence',
      saved: 'not-saved',
    });
    // A wrong password doesn't count as a login either.
    config(s, 'a02-sw1', 'interface ethernet 1/49', 'switchport mode trunk');
    cli(s, 'jump-01', 'ssh thandi@10.99.0.3');
    cli(s, 'jump-01', 'not-the-password');
    expect(failing(s)['proved']).toBe('no-evidence');
    expect(sshIn(s)).toEqual(['Connected to 10.99.0.3.']);
    expect(failing(s)['proved']).toBeUndefined();
  });
});

/** The 3.2 work on one switch. */
function tenants(s: GameSession, sw: 'a01-sw1' | 'a02-sw1', ports: [string, number][]) {
  config(
    s,
    sw,
    'enable',
    'configure terminal',
    'vlan 20',
    'name SUNVELD',
    'vlan 30',
    'name MARULA',
    'vlan 40',
    'name TOLBOS',
    'exit',
  );
  for (const [port, vlan] of ports)
    config(s, sw, `interface ${port}`, `switchport access vlan ${String(vlan)}`, 'exit');
  config(s, sw, 'interface ethernet 1/49', 'switchport trunk allowed vlan 20,30,40,99', 'end');
}

describe('Mission 3.2: Three tenants', () => {
  it('starts with every customer in one network', () => {
    const s = begin('3.2');
    expect(ping(s, 'srv-01', '10.20.0.12')).toMatch(/4 received/);
    expect(s.engine.device('a02-sw1')?.ips[0]).toMatchObject({ iface: 'Vlan99' });
  });

  it('can be played start to finish for full marks', () => {
    const s = begin('3.2');
    tenants(s, 'a01-sw1', [
      ['ethernet 1/1', 20],
      ['ethernet 1/10', 30],
    ]);
    tenants(s, 'a02-sw1', [
      ['ethernet 1/5', 20],
      ['ethernet 1/10', 30],
      ['ethernet 1/20', 40],
    ]);
    expect(ping(s, 'srv-01', '10.20.0.12')).toMatch(/4 received/);
    expect(ping(s, 'led-01', '10.30.0.12')).toMatch(/4 received/);
    cli(s, 'a01-sw1', 'write memory');
    cli(s, 'a02-sw1', 'write memory');
    expect(s.mentorLines).toHaveLength(1);
    expect(failing(s)).toEqual({});
    expect(finishWell(s)).toMatchObject(FULL);
  });

  it('locks the NOC out when the trunk leaves out VLAN 99', () => {
    const s = begin('3.2');
    for (const sw of ['a01-sw1', 'a02-sw1'] as const)
      config(
        s,
        sw,
        'enable',
        'configure terminal',
        'vlan 20',
        'interface ethernet 1/49',
        'switchport trunk allowed vlan 20,30,40',
        'end',
      );
    expect(failing(s)).toMatchObject({
      'trunk-a01': 'vlan-missing',
      'trunk-a02': 'vlan-missing',
      managed: 'ssh-refused',
      'saved-a01': 'not-saved',
    });
  });
});

describe('Mission 3.3: Storm', () => {
  it('starts in a storm that drowns Sunveld’s pings', () => {
    const s = begin('3.3');
    expect(storm(s).length).toBeGreaterThan(0);
    expect(ping(s, 'srv-01', '10.20.0.12')).not.toMatch(/4 received/);
  });

  it('can be played start to finish for full marks', () => {
    const s = begin('3.3');
    s.tick(5000);
    const counters = cli(s, 'a02-sw1', 'show interfaces counters');
    expect(counters.find((l) => l.startsWith('Eth1/33'))).toBeDefined();
    expect(must(s.tracePacket('srv-01', 'srv-02')).end).toBe('storm');
    must(s.moveTo(rack('A02')));
    must(s.unplug('a02-sw1:Ethernet1/33'));
    must(s.unplug('a02-sw1:Ethernet1/34'));
    must(s.discard());
    for (const sw of ['a01-sw1', 'a02-sw1'])
      config(
        s,
        sw,
        'enable',
        'configure terminal',
        'spanning-tree mode rapid',
        'end',
        'write memory',
      );
    expect(storm(s)).toEqual([]);
    expect(s.mentorLines).toHaveLength(2);
    expect(failing(s)).toEqual({});
    expect(finishWell(s)).toMatchObject(FULL);
  });

  it('marks down pulling leads first, and turning only STP back on', () => {
    const s = begin('3.3');
    must(s.moveTo(rack('A02')));
    must(s.unplug('a02-sw1:Ethernet1/33'));
    must(s.plug('a02-sw1:Ethernet1/33'));
    config(s, 'a02-sw1', 'enable', 'configure terminal', 'spanning-tree mode rapid', 'end');
    // Spanning tree blocks the loop on its own, so the storm stops...
    expect(storm(s)).toEqual([]);
    // ...but the lead is still in, A01-SW1 is unprotected and A02-SW1 isn't saved.
    expect(failing(s)).toEqual({
      method: 'no-evidence',
      removed: 'still-in-service',
      'stp-a01': 'stp-off',
      'saved-a02': 'not-saved',
    });
  });
});

describe('Mission 3.4: Two is one', () => {
  const bondInfo = (s: GameSession) => cli(s, 'srv-02', 'cat /proc/net/bonding/bond0');

  it('starts with the bond on one lead', () => {
    const s = begin('3.4');
    expect(bondInfo(s).slice(3, 5)).toEqual([
      'LACP partner: none, using one link',
      'Active members: 1 of 2',
    ]);
    expect(ping(s, 'srv-01', '10.20.0.12')).toMatch(/4 received/);
  });

  it('can be played start to finish for full marks', () => {
    const s = begin('3.4');
    const lead = takeStock(s, 'cat6a-2m');
    must(s.moveTo(rack('A02')));
    must(s.connect('srv-02:eth1', 'a02-sw1:Ethernet1/6'));
    labelCable(s, lead, 'A02-U20-ETH1 / A02-U41-ETH1-6');
    config(
      s,
      'a02-sw1',
      'enable',
      'configure terminal',
      'interface ethernet 1/5',
      'channel-group 1 mode active',
      'interface ethernet 1/6',
      'channel-group 1 mode active',
      'interface port-channel 1',
      'switchport access vlan 20',
      'end',
    );
    expect(bondInfo(s).slice(3, 5)).toEqual(['LACP partner: agreed', 'Active members: 2 of 2']);
    must(s.moveTo(rack('A02')));
    must(s.unplug('a02-sw1:Ethernet1/6'));
    expect(ping(s, 'srv-01', '10.20.0.12')).toMatch(/4 received/);
    must(s.plug('a02-sw1:Ethernet1/6'));
    cli(s, 'a02-sw1', 'write memory');
    expect(s.mentorLines).toHaveLength(1);
    expect(failing(s)).toEqual({});
    expect(finishWell(s)).toMatchObject(FULL);
  });

  it('notices a second lead in the wrong VLAN and no group', () => {
    const s = begin('3.4');
    takeStock(s, 'cat6a-2m');
    must(s.moveTo(rack('A02')));
    must(s.connect('srv-02:eth1', 'a02-sw1:Ethernet1/6'));
    expect(failing(s)).toEqual({
      vlan: 'wrong-vlan',
      bond: 'bond-down',
      failover: 'no-evidence',
      labelled: 'lead-not-labelled',
    });
  });
});
