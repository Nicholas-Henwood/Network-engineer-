import { describe, expect, it } from 'vitest';
import { macFor, type Engine } from '../engine';
import { makeNetworkEngine } from '../testing/fixtures';
import { complete, normaliseSwitchIface, openSession, prompt, runLine } from './index';
import type { CliLine, CliSession, RunOutcome } from './types';

function text(lines: readonly CliLine[]): string[] {
  return lines.map((l) => (l.kind === 'help' ? `${l.word} ${l.key}` : l.text));
}

/** A terminal on one device: `run` returns the output lines as text. */
function term(device: string, e: Engine = makeNetworkEngine()) {
  const opened = openSession(e, device);
  if (!opened.ok) throw new Error(opened.reason);
  let s: CliSession = opened.value;
  let last: RunOutcome | null = null;
  return {
    e,
    get session() {
      return s;
    },
    get last() {
      if (!last) throw new Error('nothing run yet');
      return last;
    },
    prompt: () => prompt(e, s),
    run(line: string): string[] {
      last = runLine(e, s, line);
      s = last.session;
      return text(last.lines);
    },
    complete: (input: string) => complete(e, s, input),
  };
}

function enabled(e?: Engine) {
  const t = term('sw1', e);
  t.run('enable');
  return t;
}

describe('sessions', () => {
  it('opens on switches and servers that are powered', () => {
    const e = makeNetworkEngine();
    expect(openSession(e, 'sw1')).toMatchObject({
      ok: true,
      value: { kind: 'switch', mode: 'user' },
    });
    expect(openSession(e, 'srv1')).toMatchObject({ ok: true, value: { kind: 'linux' } });
    expect(openSession(e, 'pp1')).toMatchObject({ ok: false, reason: 'not-a-host' });
    expect(openSession(e, 'nope')).toMatchObject({ ok: false, reason: 'unknown-device' });
    e.pressPower('srv1');
    expect(openSession(e, 'srv1')).toMatchObject({ ok: false, reason: 'device-not-powered' });
  });

  it('does not change the session passed in', () => {
    const e = makeNetworkEngine();
    const r = openSession(e, 'sw1');
    if (!r.ok) throw new Error('open');
    const out = runLine(e, r.value, 'enable');
    expect(r.value.mode).toBe('user');
    expect(out.session.mode).toBe('exec');
  });

  it('drops the connection when the device loses power', () => {
    const t = term('srv1');
    t.e.pressPower('srv1');
    expect(t.run('ip a')).toEqual(['Connection to srv1 lost.']);
    expect(t.session.closed).toBe(true);
    expect(t.run('ip a')).toEqual(['Session closed.']);
    expect(t.complete('ip ')).toEqual({ partial: '', options: [] });
  });

  it('does nothing for an empty line', () => {
    const t = term('sw1');
    expect(t.run('   ')).toEqual([]);
    expect(t.last.command).toBeNull();
  });
});

describe('switch modes and prompts', () => {
  it('moves through user, privileged, configuration and interface modes', () => {
    const t = term('sw1');
    expect(t.prompt()).toBe('sw1>');
    t.run('enable');
    expect(t.prompt()).toBe('sw1#');
    expect(t.run('configure terminal')).toEqual([
      "Entering configuration mode. Type 'end' to finish.",
    ]);
    expect(t.prompt()).toBe('sw1(config)#');
    t.run('interface Ethernet1/2');
    expect(t.prompt()).toBe('sw1(config-if)#');
    expect(t.session.iface).toBe('Ethernet1/2');
    t.run('interface e1/3');
    expect(t.session.iface).toBe('Ethernet1/3');
    t.run('exit');
    expect(t.prompt()).toBe('sw1(config)#');
    t.run('exit');
    expect(t.prompt()).toBe('sw1#');
    t.run('conf t');
    t.run('int e1/1');
    t.run('end');
    expect(t.prompt()).toBe('sw1#');
    t.run('disable');
    expect(t.prompt()).toBe('sw1>');
    expect(t.run('exit')).toEqual(['Connection to sw1 closed.']);
    expect(t.session.closed).toBe(true);
  });

  it('accepts unique abbreviations and records the command in full', () => {
    const t = term('sw1');
    t.run('en');
    t.run('sh int stat');
    expect(t.last.command).toBe('show interfaces status');
    t.run('sh int eth 1/2');
    expect(t.last.command).toBe('show interfaces Ethernet1/2');
    t.run('conf t');
    t.run('do sh ver');
    expect(t.last.command).toBe('show version');
  });

  it('says when a command is ambiguous', () => {
    const t = enabled();
    expect(t.run('co')).toEqual(['% Ambiguous command: "co"']);
    expect(t.last.command).toBeNull();
  });

  it('marks the first word it cannot use, lined up under the input', () => {
    const t = term('sw1');
    expect(t.run('shw version')).toEqual(['    ^', "% Invalid input detected at '^' marker."]);
    expect(t.run('show foo')).toEqual(['         ^', "% Invalid input detected at '^' marker."]);
    // Commands from another mode are invalid here.
    expect(t.run('configure terminal')[0]).toBe('    ^');
  });

  it('says when a command is incomplete', () => {
    const t = enabled();
    expect(t.run('show')).toEqual(['% Incomplete command.']);
    expect(t.run('conf')).toEqual(['% Incomplete command.']);
    expect(t.run('show mac')).toEqual(['% Incomplete command.']);
  });

  it('lists what can come next with ?', () => {
    const t = term('sw1');
    expect(t.run('?')).toEqual([
      'enable cli.help.enable',
      'exit cli.help.exit',
      'ping cli.help.ping',
      'show cli.help.show',
    ]);
    expect(t.run('sh?')).toEqual(['show cli.help.show']);
    expect(t.run('show interfaces ?')).toEqual([
      'counters cli.help.showInterfacesCounters',
      'status cli.help.showInterfacesStatus',
      'transceiver cli.help.showTransceivers',
      'trunk cli.help.showInterfacesTrunk',
      '<interface> cli.help.iface',
      '<cr> cli.help.cr',
    ]);
    expect(t.run('show v?')).toEqual(['vlan cli.help.showVlan', 'version cli.help.showVersion']);
    expect(t.run('show x?')).toEqual(['         ^', "% Invalid input detected at '^' marker."]);
  });
});

describe('interface names', () => {
  it('normalises the usual short forms', () => {
    expect(normaliseSwitchIface('e1/5')).toBe('Ethernet1/5');
    expect(normaliseSwitchIface('eth1/5')).toBe('Ethernet1/5');
    expect(normaliseSwitchIface('ETHERNET1/5')).toBe('Ethernet1/5');
    expect(normaliseSwitchIface('mgmt0')).toBe('mgmt0');
    expect(normaliseSwitchIface('m0')).toBe('mgmt0');
    expect(normaliseSwitchIface('x1/5')).toBeNull();
    expect(normaliseSwitchIface('1/5')).toBeNull();
  });

  it('accepts a name typed with a space, and refuses ports the switch does not have', () => {
    const t = enabled();
    t.run('show interfaces ethernet 1/1');
    expect(t.last.command).toBe('show interfaces Ethernet1/1');
    expect(t.run('show interfaces e1/9')[1]).toBe("% Invalid input detected at '^' marker.");
  });
});

describe('switch show commands', () => {
  it('show interfaces status', () => {
    const t = term('sw1');
    expect(t.run('show interfaces status')).toEqual([
      'Port     Description         Status      VLAN   Speed  Type',
      'Eth1/1                       connected   1      10G    10GBASE-T',
      'Eth1/2                       connected   1      10G    10GBASE-T',
      'Eth1/3                       notconnect  1      auto   10GBASE-T',
      'Eth1/4                       notconnect  1      auto   10GBASE-T',
    ]);
  });

  it('show interfaces <id>, with CRC and input errors on a split pair', () => {
    const e = makeNetworkEngine(7, { splitPairOnSrv2: true });
    e.advance(5000);
    const t = term('sw1', e);
    const out = t.run('show interfaces Ethernet1/1');
    const c = e.port('sw1:Ethernet1/1')?.counters;
    expect(c?.crc).toBeGreaterThan(0);
    expect(out).toEqual([
      'Ethernet1/1 is up, line protocol is up (connected)',
      '  Description: (none)',
      `  Hardware: 10GBASE-T copper, address ${macFor('sw1', 'Ethernet1/1')}`,
      '  Speed: 10 Gb/s, full duplex',
      '  Last link change: 00:00:05 ago',
      `  Input:  ${c?.rxFrames} frames, ${c?.rxBroadcast} broadcasts`,
      `          ${c?.inErrors} input errors, ${c?.crc} CRC`,
      `  Output: ${c?.txFrames} frames`,
      '  Counters last cleared: never',
    ]);
  });

  it('show interfaces <id> for ports that are down or shut down', () => {
    const t = enabled();
    expect(t.run('show interfaces e1/3').slice(0, 4)).toEqual([
      'Ethernet1/3 is down, line protocol is down (notconnect)',
      '  Description: (none)',
      `  Hardware: 10GBASE-T copper, address ${macFor('sw1', 'Ethernet1/3')}`,
      '  Speed: auto, duplex auto',
    ]);
    t.e.setPortAdmin('sw1', 'Ethernet1/1', false);
    const down = t.run('show interfaces e1/1');
    expect(down[0]).toBe('Ethernet1/1 is administratively down, line protocol is down (disabled)');
    expect(down).toContain('  Last link change: 00:00:00 ago');
  });

  it('show interfaces on its own covers the ports with cables in them', () => {
    const t = term('sw1');
    const out = t.run('show interfaces');
    expect(out.filter((l) => / is (up|down|administratively)/.test(l))).toEqual([
      'Ethernet1/1 is up, line protocol is up (connected)',
      'Ethernet1/2 is up, line protocol is up (connected)',
    ]);
    expect(out.at(-1)).toBe("Use 'show interfaces status' to list every port.");
    t.e.unplug('lead-srv2', 'b');
    t.e.unplug('lead-sw1', 'b');
    expect(t.run('show interfaces')[0]).toBe('No interfaces have a cable connected.');
  });

  it('show mac address-table', () => {
    const t = term('sw1');
    expect(t.run('show mac address-table')).toEqual([
      'VLAN  MAC address        Type     Port',
      'Total entries: 0',
    ]);
    t.e.ping('srv1', '10.0.0.12', 1);
    expect(t.run('show mac address-table')).toEqual([
      'VLAN  MAC address        Type     Port',
      `1     ${macFor('srv2', 'eth0')}  dynamic  Eth1/1`,
      `1     ${macFor('srv1', 'eth0')}  dynamic  Eth1/2`,
      'Total entries: 2',
    ]);
  });

  it('show vlan brief', () => {
    const t = term('sw1');
    const expected = [
      'VLAN  Name     Status  Ports',
      '1     default  active  Eth1/1, Eth1/2, Eth1/3, Eth1/4',
    ];
    expect(t.run('show vlan brief')).toEqual(expected);
    expect(t.run('show vlan')).toEqual(expected);
  });

  it('show running-config and show startup-config', () => {
    const t = enabled();
    expect(t.run('show running-config')).toEqual([
      '! Running configuration, sw1',
      '!',
      'hostname sw1',
      '!',
      'interface Vlan1',
      ' ip address 10.0.0.1/24',
      '!',
      'end',
    ]);
    expect(t.run('show startup-config')).toEqual([
      '% No startup configuration has been saved yet.',
    ]);
    t.run('conf t');
    t.run('int e1/1');
    t.run('description srv2 eth0');
    t.run('int e1/3');
    t.run('shutdown');
    t.run('end');
    expect(t.run('show run')).toEqual([
      '! Running configuration, sw1',
      '!',
      'hostname sw1',
      '!',
      'interface Ethernet1/1',
      ' description srv2 eth0',
      '!',
      'interface Ethernet1/3',
      ' shutdown',
      '!',
      'interface Vlan1',
      ' ip address 10.0.0.1/24',
      '!',
      'end',
    ]);
    t.run('copy running-config startup-config');
    expect(t.run('show startup-config')[0]).toBe('! Startup configuration, sw1');
  });

  it('show version, including whether the configuration is saved', () => {
    const t = enabled();
    const version = (saved: string) => [
      'KX switch software, version 4.2.1 (training simulator)',
      'Model: Test switch',
      'Hostname: sw1',
      `Base MAC address: ${macFor('sw1', 'Vlan1')}`,
      'Ports: 4 x 10GBASE-T, 0 x management',
      `Configuration: ${saved}`,
    ];
    expect(t.run('show version')).toEqual(version('unsaved changes'));
    expect(t.run('write memory')).toEqual([
      'Saving running configuration to startup configuration...',
      'Done.',
    ]);
    expect(t.run('show version')).toEqual(version('saved'));
  });
});

describe('switch configuration commands', () => {
  it('hostname changes the prompt and refuses invalid names', () => {
    const t = enabled();
    t.run('conf t');
    t.run('hostname A01-SW1');
    expect(t.prompt()).toBe('A01-SW1(config)#');
    expect(t.e.device('sw1')?.hostname).toBe('A01-SW1');
    expect(t.run('hostname 1bad')[1]).toBe("% Invalid input detected at '^' marker.");
  });

  it('description keeps spaces, has a length limit, and can be removed', () => {
    const t = enabled();
    t.run('conf t');
    t.run('int e1/2');
    expect(t.run('description  srv1 eth0 via A02-PP1:01')).toEqual([]);
    expect(t.e.port('sw1:Ethernet1/2')?.description).toBe('srv1 eth0 via A02-PP1:01');
    expect(t.run(`description ${'x'.repeat(81)}`)).toEqual([
      '% A description can be at most 80 characters.',
    ]);
    t.run('no description');
    expect(t.e.port('sw1:Ethernet1/2')?.description).toBe('');
  });

  it('shutdown takes the link down and no shutdown brings it back', () => {
    const t = enabled();
    t.run('conf t');
    t.run('int e1/1');
    t.run('shutdown');
    expect(t.e.link('sw1:Ethernet1/1')?.up).toBe(false);
    expect(t.run('do show interfaces status')[1]).toContain('disabled');
    t.run('no shut');
    expect(t.e.link('sw1:Ethernet1/1')?.up).toBe(true);
  });

  it('copy run start and write both save the configuration', () => {
    const t = enabled();
    t.run('copy run start');
    expect(t.last.command).toBe('copy running-config startup-config');
    expect(t.e.device('sw1')?.startup).not.toBeNull();
    t.run('wr');
    expect(t.last.command).toBe('write');
  });

  it('clear counters, for one port or all', () => {
    const e = makeNetworkEngine(7, { splitPairOnSrv2: true });
    e.advance(3000);
    const t = enabled(e);
    expect(t.run('clear counters e1/1')).toEqual(['Counters cleared on Ethernet1/1.']);
    expect(e.port('sw1:Ethernet1/1')?.counters.crc).toBe(0);
    expect(t.run('show interfaces e1/1')).toContain('  Counters last cleared: 00:00:00 ago');
    expect(t.run('clear counters')).toEqual(['Counters cleared on all interfaces.']);
    expect(t.last.command).toBe('clear counters');
  });
});

describe('switch ping', () => {
  it('pings a host and prints a mark per probe', () => {
    const t = term('sw1');
    const out = t.run('ping 10.0.0.11');
    expect(out[0]).toBe('Sending 5 ICMP echo requests to 10.0.0.11, timeout 2 s:');
    expect(out[1]).toBe('!!!!!');
    expect(out[2]).toMatch(
      /^Success rate 100% \(5\/5\), round-trip min\/avg\/max = \d\.\d{3}\/\d\.\d{3}\/\d\.\d{3} ms$/,
    );
  });

  it('takes a repeat count, within limits', () => {
    const t = term('sw1');
    expect(t.run('ping 10.0.0.11 repeat 3')[1]).toBe('!!!');
    expect(t.run('ping 10.0.0.11 repeat 0')).toEqual(['% Repeat count must be between 1 and 100.']);
    const big = t.run('ping 10.0.0.11 repeat 500');
    expect(big[0]).toBe('% Repeat count limited to 100.');
    expect(big[2]).toHaveLength(100);
  });

  it('shows lost probes over a split pair', () => {
    const t = term('sw1', makeNetworkEngine(7, { splitPairOnSrv2: true }));
    const out = t.run('ping 10.0.0.12 repeat 40');
    expect(out[1]).toContain('.');
    expect(out[1]).toContain('!');
  });

  it('shows every probe lost when the host is unreachable, and refuses other subnets', () => {
    const t = term('sw1');
    expect(t.run('ping 10.0.0.99 repeat 2')).toEqual([
      'Sending 2 ICMP echo requests to 10.0.0.99, timeout 2 s:',
      '..',
      'Success rate 0% (0/2)',
    ]);
    expect(t.run('ping 192.168.0.1')).toEqual([
      '% 192.168.0.1 is not on a connected network (no route).',
    ]);
    expect(t.run('ping 10.0.0.300')[1]).toBe("% Invalid input detected at '^' marker.");
  });
});

describe('switch completion', () => {
  it('offers keywords for the mode', () => {
    const t = term('sw1');
    expect(t.complete('')).toEqual({ partial: '', options: ['enable', 'exit', 'ping', 'show'] });
    expect(t.complete('sh')).toEqual({ partial: 'sh', options: ['show'] });
    expect(t.complete('show int')).toEqual({ partial: 'int', options: ['interfaces'] });
  });

  it('offers interface names that match what was typed, in any short form', () => {
    const t = term('sw1');
    expect(t.complete('show interfaces ').options).toEqual([
      'counters',
      'status',
      'transceiver',
      'trunk',
      'Ethernet1/1',
      'Ethernet1/2',
      'Ethernet1/3',
      'Ethernet1/4',
    ]);
    expect(t.complete('sh int e1/')).toEqual({
      partial: 'e1/',
      options: ['Ethernet1/1', 'Ethernet1/2', 'Ethernet1/3', 'Ethernet1/4'],
    });
    expect(t.complete('sh int x').options).toEqual([]);
  });

  it('offers known addresses for ping', () => {
    const t = term('sw1');
    expect(t.complete('ping ').options).toEqual(['10.0.0.1', '10.0.0.11', '10.0.0.12']);
    expect(t.complete('ping 10.0.0.1').options).toEqual(['10.0.0.1', '10.0.0.11', '10.0.0.12']);
    expect(t.complete('ping 10.0.0.11 ').options).toEqual(['repeat']);
    expect(t.complete('ping 10.0.0.11 repeat ').options).toEqual([]);
  });

  it('offers nothing after a word it cannot follow', () => {
    const t = enabled();
    expect(t.complete('bogus ').options).toEqual([]);
    expect(t.complete('c').options).toEqual(['clear', 'configure', 'copy']);
    t.run('conf t');
    t.run('int e1/1');
    expect(t.complete('description some ').options).toEqual([]);
    expect(t.complete('no ').options).toEqual(['channel-group', 'description', 'shutdown']);
  });
});

describe('Linux hosts', () => {
  it('shows a prompt with the host name', () => {
    expect(term('srv1').prompt()).toBe('admin@srv1:~$');
  });

  it('ip a', () => {
    const t = term('srv1');
    const expected = [
      '1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN',
      '    link/loopback 00:00:00:00:00:00 brd 00:00:00:00:00:00',
      '    inet 127.0.0.1/8 scope host lo',
      '2: eth0: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc mq state UP',
      `    link/ether ${macFor('srv1', 'eth0')} brd ff:ff:ff:ff:ff:ff`,
      '    inet 10.0.0.11/24 brd 10.0.0.255 scope global eth0',
      '3: eth1: <NO-CARRIER,BROADCAST,MULTICAST,UP> mtu 1500 qdisc mq state DOWN',
      `    link/ether ${macFor('srv1', 'eth1')} brd ff:ff:ff:ff:ff:ff`,
    ];
    expect(t.run('ip a')).toEqual(expected);
    expect(t.run('ip addr show')).toEqual(expected);
    expect(t.last.command).toBe('ip address show');
    expect(t.run('ip address show dev eth0')).toEqual(expected.slice(3, 6));
    expect(t.run('ip a show lo')).toEqual(expected.slice(0, 3));
  });

  it('ip link', () => {
    const t = term('srv1');
    expect(t.run('ip link')).toEqual([
      '1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN',
      '    link/loopback 00:00:00:00:00:00 brd 00:00:00:00:00:00',
      '2: eth0: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc mq state UP',
      `    link/ether ${macFor('srv1', 'eth0')} brd ff:ff:ff:ff:ff:ff`,
      '3: eth1: <NO-CARRIER,BROADCAST,MULTICAST,UP> mtu 1500 qdisc mq state DOWN',
      `    link/ether ${macFor('srv1', 'eth1')} brd ff:ff:ff:ff:ff:ff`,
    ]);
    t.e.unplug('lead-srv1', 'a');
    expect(t.run('ip l show eth0')[0]).toBe(
      '2: eth0: <NO-CARRIER,BROADCAST,MULTICAST,UP> mtu 1500 qdisc mq state DOWN',
    );
  });

  it('ip neigh: entries go stale after a while', () => {
    const t = term('srv1');
    expect(t.run('ip neigh')).toEqual([]);
    t.run('ping -c 1 10.0.0.12');
    const line = `10.0.0.12 dev eth0 lladdr ${macFor('srv2', 'eth0')}`;
    expect(t.run('ip n')).toEqual([`${line} REACHABLE`]);
    t.e.advance(31_000);
    expect(t.run('ip neighbor')).toEqual([`${line} STALE`]);
    expect(t.last.command).toBe('ip neighbor');
    expect(t.run('ip neighbour show')).toEqual([`${line} STALE`]);
  });

  it('ip route, marked linkdown when the cable is out', () => {
    const t = term('srv1');
    expect(t.run('ip route')).toEqual([
      '10.0.0.0/24 dev eth0 proto kernel scope link src 10.0.0.11',
    ]);
    t.e.unplug('lead-srv1', 'a');
    expect(t.run('ip r show')).toEqual([
      '10.0.0.0/24 dev eth0 proto kernel scope link src 10.0.0.11 linkdown',
    ]);
  });

  it('ip with no object, ip help and unknown objects', () => {
    const t = term('srv1');
    const usage = [
      'Usage: ip OBJECT [ show [ dev <interface> ] ]',
      'where  OBJECT := { address | link | neighbour | route | help }',
    ];
    expect(t.run('ip')).toEqual(usage);
    expect(t.run('ip help')).toEqual(usage);
    expect(t.run('ip x')).toEqual(['Object "x" is unknown, try "ip help".']);
    expect(t.run('ip a show eth7')).toEqual(['ip: unexpected argument "eth7"']);
  });

  it('ping -c, in either order, with statistics', () => {
    const t = term('srv1');
    const out = t.run('ping -c 3 10.0.0.12');
    expect(out[0]).toBe('PING 10.0.0.12 (10.0.0.12) 56(84) bytes of data.');
    for (const [i, l] of out.slice(1, 4).entries())
      expect(l).toMatch(
        new RegExp(
          `^64 bytes from 10\\.0\\.0\\.12: icmp_seq=${i + 1} ttl=64 time=\\d\\.\\d{3} ms$`,
        ),
      );
    expect(out.slice(4, 7)).toEqual([
      '',
      '--- 10.0.0.12 ping statistics ---',
      '3 packets transmitted, 3 received, 0% packet loss, time 2000ms',
    ]);
    expect(out[7]).toMatch(/^rtt min\/avg\/max\/mdev = [\d.]+\/[\d.]+\/[\d.]+\/[\d.]+ ms$/);
    expect(t.run('ping 10.0.0.12 -c 2')[5]).toBe(
      '2 packets transmitted, 2 received, 0% packet loss, time 1000ms',
    );
    expect(t.last.command).toBe('ping 10.0.0.12 -c 2');
    expect(t.run('ping 10.0.0.12')[7]).toBe(
      '4 packets transmitted, 4 received, 0% packet loss, time 3000ms',
    );
  });

  it('ping reports loss over a split pair', () => {
    const t = term('srv1', makeNetworkEngine(11, { splitPairOnSrv2: true }));
    const out = t.run('ping -c 50 10.0.0.12');
    const stats = out.find((l) => l.includes('packets transmitted')) ?? '';
    const m = /50 packets transmitted, (\d+) received, ([\d.]+)% packet loss/.exec(stats);
    expect(m).not.toBeNull();
    const received = Number(m?.[1]);
    expect(received).toBeLessThan(50);
    expect(Number(m?.[2])).toBe(((50 - received) * 100) / 50);
  });

  it('ping: unreachable hosts, other networks and bad input', () => {
    const t = term('srv1');
    expect(t.run('ping -c 2 10.0.0.99')).toEqual([
      'PING 10.0.0.99 (10.0.0.99) 56(84) bytes of data.',
      'From 10.0.0.11 icmp_seq=1 Destination Host Unreachable',
      'From 10.0.0.11 icmp_seq=2 Destination Host Unreachable',
      '',
      '--- 10.0.0.99 ping statistics ---',
      '2 packets transmitted, 0 received, +2 errors, 100% packet loss, time 1000ms',
    ]);
    expect(t.run('ping 8.8.8.8')).toEqual(['ping: connect: Network is unreachable']);
    expect(t.run('ping')).toEqual(['ping: usage error: Destination address required']);
    expect(t.run('ping foo')).toEqual(['ping: foo: Name or service not known']);
    expect(t.run('ping -c 0 10.0.0.12')).toEqual(['ping: invalid count: 0 (use 1 to 100)']);
    const big = t.run('ping -c 101 10.0.0.12');
    expect(big[0]).toBe('ping: count limited to 100 in this simulator');
    expect(big).toContain('100 packets transmitted, 100 received, 0% packet loss, time 99000ms');
  });

  it('ethtool', () => {
    const t = term('srv1');
    const pad = ' '.repeat(8);
    expect(t.run('ethtool eth0')).toEqual([
      'Settings for eth0:',
      `${pad}Supported link modes:   1000baseT/Full`,
      `${pad}                        10000baseT/Full`,
      `${pad}Speed: 10000Mb/s`,
      `${pad}Duplex: Full`,
      `${pad}Port: Twisted Pair`,
      `${pad}Auto-negotiation: on`,
      `${pad}Link detected: yes`,
    ]);
    const eth1 = t.run('ethtool eth1');
    expect(eth1).toContain(`${pad}Speed: Unknown!`);
    expect(eth1).toContain(`${pad}Link detected: no`);
    expect(t.run('ethtool lo')).toEqual(['Settings for lo: no link settings (loopback)']);
    expect(t.run('ethtool bar')).toEqual(['ethtool: no such interface: bar']);
    expect(t.run('ethtool')).toEqual(['Usage: ethtool <interface> | ethtool -S <interface>']);
  });

  it('ethtool -S shows the NIC counters', () => {
    const e = makeNetworkEngine(7, { splitPairOnSrv2: true });
    e.advance(5000);
    const t = term('srv2', e);
    const c = e.port('srv2:eth0')?.counters;
    expect(c?.crc).toBeGreaterThan(0);
    expect(t.run('ethtool -S eth0')).toEqual([
      'NIC statistics:',
      `     rx_packets: ${c?.rxFrames}`,
      `     tx_packets: ${c?.txFrames}`,
      `     rx_broadcast: ${c?.rxBroadcast}`,
      `     rx_crc_errors: ${c?.crc}`,
      `     rx_errors: ${c?.inErrors}`,
    ]);
    expect(t.run('ethtool -S lo')).toEqual(['no stats available']);
  });

  it('commands must be typed in full and in the right case', () => {
    const t = term('srv1');
    expect(t.run('foo')).toEqual(['foo: command not found']);
    expect(t.run('IP a')).toEqual(['IP: command not found']);
    expect(t.run('eth eth0')).toEqual(['eth: command not found']);
    expect(t.run('hostname extra')).toEqual(['hostname: invalid arguments']);
  });

  it('hostname, clear, help, ? and exit', () => {
    const t = term('srv1');
    expect(t.run('hostname')).toEqual(['srv1']);
    t.run('clear');
    expect(t.last.clear).toBe(true);
    const help = [
      'cat cli.help.cat',
      'clear cli.help.clearScreen',
      'ethtool cli.help.ethtool',
      'exit cli.help.exit',
      'help cli.help.help',
      'hostname cli.help.hostnameShow',
      'ip cli.help.ip',
      'ping cli.help.ping',
      'ssh cli.help.ssh',
      'traceroute cli.help.traceroute',
    ];
    expect(t.run('help')).toEqual(help);
    expect(t.run('?')).toEqual(help);
    expect(t.run('ip ?')).toEqual([
      'help cli.help.help',
      'address cli.help.ipAddressShow',
      'link cli.help.ipLink',
      'neighbour cli.help.ipNeigh',
      'route cli.help.ipRoute',
      '<cr> cli.help.cr',
    ]);
    expect(t.run('exit')).toEqual(['logout', 'Connection to srv1 closed.']);
    expect(t.session.closed).toBe(true);
  });

  it('completes commands, objects, flags, interfaces and addresses', () => {
    const t = term('srv1');
    expect(t.complete('e').options).toEqual(['ethtool', 'exit']);
    expect(t.complete('ip ').options).toEqual(['help', 'address', 'link', 'neighbour', 'route']);
    expect(t.complete('ethtool ').options).toEqual(['-S', 'lo', 'eth0', 'eth1']);
    expect(t.complete('ethtool -S e').options).toEqual(['eth0', 'eth1']);
    expect(t.complete('ping -c 4 ').options).toEqual(['10.0.0.1', '10.0.0.11', '10.0.0.12']);
    expect(t.complete('ping 10.0.0.12 ').options).toEqual(['-c']);
    expect(t.complete('IP ').options).toEqual([]);
  });
});
