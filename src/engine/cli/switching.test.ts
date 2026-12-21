import { describe, expect, it } from 'vitest';
import type { Engine } from '../engine';
import { makeFibreEngine } from '../testing/fibre';
import { makeSwitchedEngine } from '../testing/switched';
import { asksSecret, complete, openSession, prompt, runLine } from './index';
import { parseVlanList, vlanRanges } from './shared';
import type { CliSession, RunOutcome } from './types';

const SECRET = 'Tr4iningRack';

function term(e: Engine, device: string, console = false) {
  const opened = openSession(e, device, { console });
  if (!opened.ok) throw new Error(opened.reason);
  let s: CliSession = opened.value;
  let last: RunOutcome | undefined;
  const run = (line: string): string[] => {
    last = runLine(e, s, line);
    s = last.session;
    return last.lines.map((l) => (l.kind === 'help' ? l.word : l.text));
  };
  return {
    run,
    /** Run several lines; every one of them must be accepted quietly. */
    all: (...lines: string[]) => {
      for (const l of lines)
        expect(
          run(l).filter((t) => t.startsWith('%') || t.includes('^')),
          l,
        ).toEqual([]);
    },
    prompt: () => prompt(e, s),
    complete: (input: string) => complete(e, s, input).options,
    get session() {
      return s;
    },
    get last() {
      if (!last) throw new Error('nothing run');
      return last;
    },
  };
}

const world = () =>
  makeSwitchedEngine({
    switches: 2,
    hosts: { h1: 11, h2: 12 },
    leads: [
      ['h1', 'sw1/1'],
      ['h2', 'sw2/1'],
      ['sw1/3', 'sw2/3'],
      ['sw1/4', 'sw2/4'],
    ],
  });

const config = (e: Engine, sw: string) => {
  const t = term(e, sw);
  t.all('enable', 'configure terminal');
  return t;
};

describe('VLAN commands', () => {
  it('creates, names and removes VLANs', () => {
    const e = world();
    const t = config(e, 'sw1');
    t.run('vlan 10');
    expect(t.prompt()).toBe('sw1(config-vlan)#');
    t.all(
      'name RED',
      'vlan 20',
      'name BLUE',
      'exit',
      'interface e1/1',
      'switchport access vlan 10',
    );
    expect(t.run('do show vlan brief')).toEqual([
      'VLAN  Name     Status  Ports',
      '1     default  active  Eth1/2, Eth1/3, Eth1/4',
      '10    RED      active  Eth1/1',
      '20    BLUE     active',
    ]);
    t.all('exit', 'no vlan 10');
    expect(t.run('do show vlan brief').at(-1)).toBe('Ports in a VLAN that does not exist: Eth1/1');
    expect(t.run('no vlan 1')).toEqual(['% VLAN 1 is built in: it cannot be renamed or removed.']);
    expect(t.run('vlan 4095')[1]).toContain('% Invalid input');
  });

  it('says when an access VLAN had to be created', () => {
    const t = config(world(), 'sw1');
    t.run('int e1/2');
    expect(t.run('switchport access vlan 30')).toEqual([
      '% Access VLAN 30 did not exist. Created it.',
    ]);
    expect(t.run('switchport access vlan 30')).toEqual([]);
  });

  it('sets up trunks and compares them with the far end', () => {
    const e = world();
    const a = config(e, 'sw1');
    expect(a.run('do show interfaces trunk')).toEqual(['No trunk ports are configured.']);
    a.all('vlan 10', 'int e1/3', 'switchport mode trunk', 'switchport trunk allowed vlan 1,10');
    expect(a.run('do show interfaces trunk')).toEqual([
      'Port     State  Native  Allowed VLANs     Far end',
      'Eth1/3   up     1       1,10              far end is an access port',
    ]);
    const b = config(e, 'sw2');
    b.all('vlan 10', 'int e1/3', 'switchport mode trunk', 'switchport trunk allowed vlan 1');
    expect(a.run('do show interfaces trunk')[1]).toContain('allowed VLANs differ');
    b.all('switchport trunk allowed vlan add 10');
    expect(a.run('do show interfaces trunk')[1]).toContain('sw2, matches');
    b.all('switchport trunk native vlan 10');
    expect(a.run('do show interfaces trunk')[1]).toContain('native VLAN differs');
    b.all('switchport trunk allowed vlan all');
    expect(e.device('sw2')?.l2?.ports['Ethernet1/3']?.allowed).toBeNull();
    expect(a.run('do show interfaces status')[3]).toMatch(/connected +trunk/);
  });

  it('reads and writes VLAN lists', () => {
    expect(parseVlanList('10,20-22')).toEqual([10, 20, 21, 22]);
    expect(parseVlanList('22-20')).toBeNull();
    expect(parseVlanList('10,,20')).toBeNull();
    expect(vlanRanges([22, 10, 21, 20])).toBe('10,20-22');
  });
});

describe('spanning tree and group commands', () => {
  it('shows the root, the blocked port, and what happens when it is off', () => {
    const e = world();
    const t = config(e, 'sw2');
    t.all('spanning-tree priority 4096');
    const out = t.run('do show spanning-tree');
    expect(out.slice(0, 3)).toEqual([
      'Spanning tree is on (rapid).',
      `This switch: priority 4096, address ${e.device('sw2')?.macs['Vlan1'] ?? ''}`,
      'Root bridge: this switch',
    ]);
    expect(out.filter((l) => l.includes('designated'))).toHaveLength(3);
    const other = term(e, 'sw1');
    const seen = other.run('show spanning-tree');
    expect(seen.find((l) => l.startsWith('Eth1/4'))).toMatch(/alternate +blocking/);
    expect(t.run('spanning-tree priority 5000')).toEqual([
      '% The priority must be a multiple of 4096, up to 61440.',
    ]);
    t.all('no spanning-tree');
    expect(t.run('do show spanning-tree')[0]).toBe('Spanning tree is off on this switch.');
    t.all('spanning-tree mode rapid');
    expect(e.device('sw2')?.l2?.stp.enabled).toBe(true);
  });

  it('builds a group and shows its members', () => {
    const e = world();
    const a = config(e, 'sw1');
    expect(a.run('interface port-channel 1')).toEqual(['% That group has no member ports yet.']);
    a.all('int e1/3', 'channel-group 1 mode active', 'int e1/4', 'channel-group 1 mode active');
    const show = 'do show etherchannel summary';
    expect(a.run(show)).toEqual([
      'Group  Interface      State  Members',
      '1      Port-channel1  down   Eth1/3 (suspended), Eth1/4 (suspended)',
      'Suspended: the far end of that link is not in a matching LACP group.',
    ]);
    const b = config(e, 'sw2');
    b.all('int e1/3', 'channel-group 7 mode active', 'int e1/4', 'channel-group 7 mode active');
    expect(a.run(show)[1]).toContain('up     Eth1/3 (active), Eth1/4 (active)');
    // A setting on the group reaches every member.
    a.all('interface port-channel 1', 'switchport mode trunk');
    expect(a.prompt()).toBe('sw1(config-if)#');
    expect(e.device('sw1')?.l2?.ports['Ethernet1/4']?.mode).toBe('trunk');
    e.unplug('lead3', 'a');
    expect(a.run(show)[1]).toContain('Eth1/3 (down), Eth1/4 (active)');
    b.all('no channel-group');
    expect(e.device('sw2')?.l2?.ports['Ethernet1/4']?.group).toBeNull();
  });

  it('shows a storm in the counters', () => {
    const e = world();
    for (const sw of ['sw1', 'sw2']) config(e, sw).all('spanning-tree disable');
    e.advance(5000);
    const row = term(e, 'sw1')
      .run('show interfaces counters')
      .find((l) => l.startsWith('Eth1/3'));
    expect(Number(row?.split(/\s+/)[2])).toBeGreaterThan(1_000_000);
  });
});

/** The set-up from Mission 3.1: management VLAN, address, user, keys and SSH on sw2. */
const manage = (e: Engine) => {
  const t = config(e, 'sw2');
  t.all(
    'hostname A02-SW1',
    'interface vlan 1',
    'ip address 10.0.0.3 255.255.255.0',
    'exit',
    `username nomsa secret ${SECRET}`,
  );
  expect(t.run('crypto key generate rsa')).toEqual(['Encryption keys created.']);
  t.all('ip ssh version 2');
  return t;
};

describe('remote access', () => {
  it('needs an address, a user and keys before SSH works', () => {
    const e = world();
    const h = term(e, 'h1');
    expect(h.run('ssh nomsa@10.0.0.3')[0]).toContain('Connection timed out');
    expect(h.run('ssh nomsa@192.168.1.1')[0]).toContain('Network is unreachable');
    const t = config(e, 'sw2');
    expect(t.run('ip ssh')[0]).toContain('Create the encryption keys first');
    t.all('int vlan 1', 'ip address 10.0.0.3/24');
    expect(h.run('ssh nomsa@10.0.0.3')[0]).toContain('Connection refused');
    manage(e);
    h.run('ssh nomsa@10.0.0.3');
    expect(h.prompt()).toBe("nomsa@10.0.0.3's password: ");
    expect(asksSecret(h.session)).toBe(true);
    expect(h.run('wrong-password')).toEqual(['Permission denied, please try again.']);
    expect(h.run(SECRET)).toEqual(['Connected to 10.0.0.3.']);
    expect(h.last).toMatchObject({
      shown: '********',
      command: 'ssh nomsa@10.0.0.3',
      device: 'h1',
    });
    expect(h.prompt()).toBe('A02-SW1>');
    h.run('show version');
    expect(h.last).toMatchObject({ device: 'sw2', command: 'show version' });
    h.run('exit');
    expect(h.prompt()).toBe('admin@h1:~$');
    expect(h.session.closed).toBe(false);
  });

  it('cuts the session when a change cuts the path', () => {
    const e = world();
    manage(e);
    const h = term(e, 'h1');
    h.run('ssh nomsa@10.0.0.3');
    h.run(SECRET);
    h.all('enable', 'configure terminal', 'interface vlan 1', 'no ip address');
    expect(h.run('end')).toEqual(['Connection to 10.0.0.3 timed out.']);
    expect(h.prompt()).toBe('admin@h1:~$');
  });

  it('gives up after three wrong passwords', () => {
    const e = world();
    manage(e);
    const h = term(e, 'h1');
    h.run('ssh nomsa@10.0.0.3');
    h.run('a');
    h.run('b');
    expect(h.run('c')).toEqual(['nomsa@10.0.0.3: Permission denied.']);
    expect(h.prompt()).toBe('admin@h1:~$');
  });

  it('never shows or stores the password that was typed', () => {
    const e = world();
    const t = config(e, 'sw2');
    t.run(`username nomsa secret ${SECRET}`);
    expect(t.last).toMatchObject({
      shown: 'username nomsa secret ********',
      command: 'username nomsa secret ********',
    });
    t.run(`username nomsa secrt ${SECRET}`);
    expect(t.last).toMatchObject({ shown: 'username nomsa secrt ********', command: null });
    expect(t.run('do show running-config')).toContain('username nomsa secret ********');
    expect(t.run('username nomsa secret short')).toEqual([
      '% Use a password of at least 8 characters.',
    ]);
  });

  it('asks for a login on the console once told to', () => {
    const e = world();
    const t = config(e, 'sw2');
    t.run('line console 0');
    expect(t.prompt()).toBe('sw2(config-line)#');
    expect(t.run('login local')[0]).toContain('Create a local user first');
    t.all('exit', `username nomsa secret ${SECRET}`, 'line console 0', 'login local');
    // Over the network nothing changes; at the console port it asks.
    expect(term(e, 'sw2').prompt()).toBe('sw2>');
    const c = term(e, 'sw2', true);
    expect(c.prompt()).toBe('Username: ');
    c.run('nomsa');
    expect(c.prompt()).toBe('Password: ');
    expect(c.run('nope')).toEqual(['% Login failed.']);
    c.run('nomsa');
    c.run(SECRET);
    expect(c.prompt()).toBe('sw2>');
  });

  it('shows the address and SSH settings', () => {
    const e = world();
    const t = manage(e);
    expect(t.run('do show ip interface')).toEqual([
      'Interface  Address             State',
      'Vlan1      10.0.0.3/24         up',
    ]);
    expect(t.run('do show ip ssh')).toEqual([
      'SSH: on, version 2',
      'Encryption keys: created',
      'Local user: nomsa',
    ]);
    t.all('vlan 99', 'interface vlan 99');
    expect(t.run('ip address 10.0.0.4/24')).toEqual([
      '% This switch keeps one management address: Vlan1 no longer has one.',
    ]);
    expect(t.run('do show ip interface')[1]).toMatch(/^Vlan99 .*down$/);
    expect(t.run('ip address 10.0.0.11/24')).toEqual([
      '% Another device already uses that address.',
    ]);
  });
});

describe('running and startup configuration', () => {
  it('prints everything that was set', () => {
    const t = manage(world());
    t.all('spanning-tree priority 8192', 'vlan 10', 'name RED');
    t.all('int e1/3', 'description To A01', 'switchport mode trunk');
    t.all('switchport trunk native vlan 10', 'switchport trunk allowed vlan 1,10');
    t.all('int e1/1', 'switchport access vlan 10', 'channel-group 2 mode active', 'shutdown');
    expect(t.run('do show running-config')).toEqual([
      '! Running configuration, A02-SW1',
      '!',
      'hostname A02-SW1',
      '!',
      'username nomsa secret ********',
      '! encryption keys created',
      'ip ssh',
      '!',
      'spanning-tree priority 8192',
      '!',
      'vlan 10',
      ' name RED',
      '!',
      'interface Ethernet1/1',
      ' switchport access vlan 10',
      ' channel-group 2 mode active',
      ' shutdown',
      '!',
      'interface Ethernet1/3',
      ' description To A01',
      ' switchport mode trunk',
      ' switchport trunk native vlan 10',
      ' switchport trunk allowed vlan 1,10',
      '!',
      'interface Vlan1',
      ' ip address 10.0.0.3/24',
      '!',
      'end',
    ]);
  });

  it('warns before a reload, and drops what was not saved', () => {
    const e = world();
    const t = manage(e);
    t.all('end', 'write memory');
    expect(t.run('reload')).toEqual(['The configuration is saved.']);
    expect(t.prompt()).toBe('Reload now? [yes/no]: ');
    expect(t.complete('')).toEqual(['yes', 'no']);
    expect(t.run('no')).toEqual(['Reload cancelled.']);
    t.all('configure terminal', 'vlan 50', 'end');
    expect(t.run('reload')[0]).toContain('unsaved changes');
    t.run('yes');
    expect(t.last.command).toBe('reload');
    expect(t.prompt()).toBe('A02-SW1>');
    expect(e.device('sw2')?.l2?.vlans['50']).toBeUndefined();
  });
});

describe('transceivers', () => {
  it('lists light levels and flags a failing transmitter', () => {
    const e = makeFibreEngine({ opticA: { fadedDb: 8 } });
    const near = term(e, 'fs1').run('show interfaces transceiver');
    expect(near[0]).toBe('Port     Transceiver  Tx dBm  Tx min  Rx dBm  Rx min  State');
    expect(near[1]).toContain('Tx LOW');
    expect(term(e, 'fs2').run('show interfaces transceiver')[1]).toContain('Rx LOW');
    expect(term(e, 'fs1').run('show interfaces e1/1')[2]).toContain('transceiver cage, sr');
    const none = makeFibreEngine({ opticA: null });
    expect(term(none, 'fs1').run('show interfaces transceiver')).toEqual([
      'No transceivers are fitted.',
    ]);
  });
});

describe('Linux additions', () => {
  it('shows a bond and its members', () => {
    const e = makeSwitchedEngine({
      switches: 1,
      hosts: { h1: null },
      leads: [
        ['h1/0', 'sw1/1'],
        ['h1/1', 'sw1/2'],
      ],
    });
    const h = term(e, 'h1');
    const cat = 'cat /proc/net/bonding/bond0';
    expect(h.run(cat)[0]).toContain('No such file');
    e.setup.addBond('h1', 'bond0', ['eth0', 'eth1']);
    e.setup.done();
    expect(h.run(cat).slice(0, 5)).toEqual([
      'Bond: bond0',
      'Mode: 802.3ad link aggregation (LACP)',
      'Link: up',
      'LACP partner: none, using one link',
      'Active members: 1 of 2',
    ]);
    config(e, 'sw1').all(
      'int e1/1',
      'channel-group 1 mode active',
      'int e1/2',
      'channel-group 1 mode active',
    );
    expect(h.run(cat).slice(3, 5)).toEqual(['LACP partner: agreed', 'Active members: 2 of 2']);
    expect(h.run('ethtool bond0')[1]).toContain('20000Mb/s');
    const link = h.run('ip link show bond0');
    expect(link[0]).toContain('MASTER');
    expect(h.run('ip link show eth1')[0]).toContain('master bond0');
  });

  it('traces the route to a host in the same network in one hop', () => {
    const h = term(world(), 'h1');
    const out = h.run('traceroute 10.0.0.12');
    expect(out).toHaveLength(2);
    expect(out[1]).toMatch(/^ 1 {2}10\.0\.0\.12 {2}[\d.]+ ms/);
    expect(h.run('traceroute 10.0.0.99')[1]).toBe(' 1  * * *');
    expect(h.run('traceroute 10.9.9.9')[0]).toContain('Network is unreachable');
    expect(h.run('cat /etc/passwd')[0]).toBe('cat: /etc/passwd: No such file or directory');
    expect(h.run('ssh')[0]).toContain('usage');
  });
});
