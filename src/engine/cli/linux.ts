/**
 * The Linux host shell: the handful of tools a technician uses to check a server's network
 * connection. Commands and flags must be typed in full, as in a real shell; `ip` accepts
 * abbreviated objects (`ip a`, `ip n`) as iproute2 does.
 */
import type { Engine } from '../engine';
import { macFor } from '../engine';
import { parseIp } from '../net/ping';
import type { DeviceState } from '../types';
import { ms3, rttStats } from './format';
import { dataPorts, knownIps, PING_MAX, subnetOf } from './shared';
import type { ArgSupport, CommandNode } from './tree';
import type { CliContext, CliLine, CliResult } from './types';
import { fail, out } from './types';

export const LINUX_PING_COUNT = 4;
/** How long an ARP entry shows as REACHABLE before it goes STALE. Game value. */
export const NEIGH_REACHABLE_MS = 30_000;

const lines = (...text: string[]): CliResult => ({ lines: text.map(out) });
const error = (...text: string[]): CliResult => ({ lines: text.map(fail) });

/** The host's own network interfaces (the BMC port belongs to the management controller). */
function hostIfaces(engine: Engine, deviceId: string): string[] {
  return dataPorts(engine, deviceId)
    .filter((p) => p.role === 'network')
    .map((p) => p.name);
}

export function linuxSupport(engine: Engine, deviceId: string): ArgSupport {
  const ifaces = () => ['lo', ...hostIfaces(engine, deviceId)];
  return {
    accept(kind, token) {
      switch (kind) {
        case 'iface':
          return ifaces().includes(token) ? token : null;
        case 'ip':
          return parseIp(token) === null ? null : token;
        case 'count':
          return /^\d{1,6}$/.test(token) ? String(Number(token)) : null;
        case 'word':
        case 'text':
          return token;
      }
    },
    suggest(kind, partial) {
      if (kind === 'iface') return ifaces().filter((x) => x.startsWith(partial));
      if (kind === 'ip') return knownIps(engine).filter((ip) => ip.startsWith(partial));
      return [];
    },
  };
}

function dev(ctx: CliContext): DeviceState {
  const d = ctx.engine.device(ctx.session.device);
  if (!d) throw new Error(`CLI session for unknown device ${ctx.session.device}`);
  return d;
}

interface IfaceView {
  index: number;
  name: string;
  mac: string;
  adminUp: boolean;
  carrier: boolean;
}

function views(ctx: CliContext): IfaceView[] {
  const d = dev(ctx);
  return hostIfaces(ctx.engine, d.id).map((name, i) => ({
    index: i + 2,
    name,
    mac: d.macs[name] ?? macFor(d.id, name),
    adminUp: d.ports[name]?.adminUp !== false,
    carrier: ctx.engine.link(`${d.id}:${name}`)?.up === true,
  }));
}

function ipLinkLines(ctx: CliContext, only: string | null, withAddresses: boolean): string[] {
  const d = dev(ctx);
  const text: string[] = [];
  if (only === null || only === 'lo') {
    text.push(
      '1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN',
      '    link/loopback 00:00:00:00:00:00 brd 00:00:00:00:00:00',
    );
    if (withAddresses) text.push('    inet 127.0.0.1/8 scope host lo');
  }
  for (const v of views(ctx)) {
    if (only !== null && only !== v.name) continue;
    const flags = [
      ...(v.adminUp && !v.carrier ? ['NO-CARRIER'] : []),
      'BROADCAST',
      'MULTICAST',
      ...(v.adminUp ? ['UP'] : []),
      ...(v.carrier ? ['LOWER_UP'] : []),
    ];
    const state = v.carrier && v.adminUp ? 'UP' : 'DOWN';
    text.push(
      `${v.index}: ${v.name}: <${flags.join(',')}> mtu 1500 qdisc mq state ${state}`,
      `    link/ether ${v.mac} brd ff:ff:ff:ff:ff:ff`,
    );
    if (!withAddresses) continue;
    for (const ip of d.ips.filter((x) => x.iface === v.name)) {
      const { broadcast } = subnetOf(ip.addr, ip.prefix);
      text.push(`    inet ${ip.addr}/${ip.prefix} brd ${broadcast} scope global ${v.name}`);
    }
  }
  return text;
}

function ipNeigh(ctx: CliContext): CliResult {
  const d = dev(ctx);
  const iface = d.ips[0]?.iface ?? 'eth0';
  const now = ctx.engine.state.clockMs;
  const entries = Object.entries(d.arp).sort(([a], [b]) => (parseIp(a) ?? 0) - (parseIp(b) ?? 0));
  return lines(
    ...entries.map(
      ([ip, e]) =>
        `${ip} dev ${iface} lladdr ${e.mac} ${now - e.at < NEIGH_REACHABLE_MS ? 'REACHABLE' : 'STALE'}`,
    ),
  );
}

function ipRoute(ctx: CliContext): CliResult {
  const d = dev(ctx);
  return lines(
    ...d.ips.map((ip) => {
      const { network } = subnetOf(ip.addr, ip.prefix);
      const up = ctx.engine.link(`${d.id}:${ip.iface}`)?.up === true;
      return `${network}/${ip.prefix} dev ${ip.iface} proto kernel scope link src ${ip.addr}${up ? '' : ' linkdown'}`;
    }),
  );
}

function ping(ctx: CliContext, ip: string, countText?: string): CliResult {
  const wanted = countText === undefined ? LINUX_PING_COUNT : Number(countText);
  if (wanted < 1) return error(`ping: invalid count: ${countText ?? ''} (use 1 to ${PING_MAX})`);
  const count = Math.min(wanted, PING_MAX);
  const notes: CliLine[] =
    wanted > PING_MAX ? [fail(`ping: count limited to ${PING_MAX} in this simulator`)] : [];
  const r = ctx.engine.ping(ctx.session.device, ip, count);
  if (!r.ok) return error('ping: connect: Network is unreachable');
  const o = r.value;
  if (o.kind === 'no-route')
    return { lines: [...notes, fail('ping: connect: Network is unreachable')] };
  const text: string[] = [`PING ${ip} (${ip}) 56(84) bytes of data.`];
  for (const p of o.probes) {
    if (p.rttMs !== null)
      text.push(`64 bytes from ${ip}: icmp_seq=${p.seq} ttl=64 time=${ms3(p.rttMs)} ms`);
    else if (o.kind === 'unreachable')
      text.push(`From ${o.from} icmp_seq=${p.seq} Destination Host Unreachable`);
  }
  const rtts = o.probes.flatMap((p) => (p.rttMs === null ? [] : [p.rttMs]));
  const lost = count - rtts.length;
  const loss = Number(((lost * 100) / count).toFixed(4));
  const errors = o.kind === 'unreachable' ? `, +${count} errors` : '';
  text.push(
    '',
    `--- ${ip} ping statistics ---`,
    `${count} packets transmitted, ${rtts.length} received${errors}, ${loss}% packet loss, time ${(count - 1) * 1000}ms`,
  );
  if (rtts.length) {
    const s = rttStats(rtts);
    text.push(`rtt min/avg/max/mdev = ${ms3(s.min)}/${ms3(s.avg)}/${ms3(s.max)}/${ms3(s.mdev)} ms`);
  }
  return { lines: [...notes, ...text.map(out)] };
}

function ethtool(ctx: CliContext, iface: string): CliResult {
  if (iface === 'lo') return error('Settings for lo: no link settings (loopback)');
  const d = dev(ctx);
  const pm = dataPorts(ctx.engine, d.id).find((p) => p.name === iface);
  const link = ctx.engine.link(`${d.id}:${iface}`);
  const up = link?.up === true;
  const modes = (pm?.speeds ?? [1000]).map((s) => `${s}baseT/Full`);
  const pad = ' '.repeat(8);
  return lines(
    `Settings for ${iface}:`,
    `${pad}Supported link modes:   ${modes[0] ?? ''}`,
    ...modes.slice(1).map((m) => `${pad}                        ${m}`),
    `${pad}Speed: ${up && link.speed ? `${link.speed}Mb/s` : 'Unknown!'}`,
    `${pad}Duplex: ${up ? 'Full' : 'Unknown!'}`,
    `${pad}Port: Twisted Pair`,
    `${pad}Auto-negotiation: on`,
    `${pad}Link detected: ${up ? 'yes' : 'no'}`,
  );
}

function ethtoolStats(ctx: CliContext, iface: string): CliResult {
  if (iface === 'lo') return error('no stats available');
  const c = dev(ctx).ports[iface]?.counters;
  const pad = ' '.repeat(5);
  return lines(
    'NIC statistics:',
    `${pad}rx_packets: ${c?.rxFrames ?? 0}`,
    `${pad}tx_packets: ${c?.txFrames ?? 0}`,
    `${pad}rx_broadcast: ${c?.rxBroadcast ?? 0}`,
    `${pad}rx_crc_errors: ${c?.crc ?? 0}`,
    `${pad}rx_errors: ${c?.inErrors ?? 0}`,
  );
}

// ---------------------------------------------------------------------------
// tree
// ---------------------------------------------------------------------------

const devArg = (run: (ctx: CliContext, iface: string) => CliResult): CommandNode => ({
  word: '<interface>',
  arg: 'iface',
  help: 'cli.help.iface',
  run: (ctx, a) => run(ctx, a['<interface>'] ?? ''),
});

/** `ip address`, `ip address show`, `ip address show eth0` and `ip address show dev eth0`. */
function ipObject(word: string, help: string, withAddresses: boolean): CommandNode {
  const all = (ctx: CliContext) => lines(...ipLinkLines(ctx, null, withAddresses));
  const one = devArg((ctx, i) => lines(...ipLinkLines(ctx, i, withAddresses)));
  return {
    word,
    help,
    run: all,
    children: [
      {
        word: 'show',
        help: 'cli.help.ipShow',
        run: all,
        children: [{ word: 'dev', help: 'cli.help.ipDev', children: [one] }, one],
      },
    ],
  };
}

const neigh = (word: string, hidden: boolean): CommandNode => ({
  word,
  help: 'cli.help.ipNeigh',
  run: ipNeigh,
  ...(hidden ? { exact: true, hidden: true } : {}),
  children: [{ word: 'show', help: 'cli.help.ipShow', run: ipNeigh }],
});

const ipUsage = (): CliResult =>
  lines(
    'Usage: ip OBJECT [ show [ dev <interface> ] ]',
    'where  OBJECT := { address | link | neighbour | route | help }',
  );

const runPing: NonNullable<CommandNode['run']> = (ctx, a) =>
  ping(ctx, a['<address>'] ?? '', a['<count>']);

/** `-c <count>`, followed by `then`; `run` when the count is the last thing on the line. */
const pingCount = (then: CommandNode[], run?: CommandNode['run']): CommandNode => ({
  word: '-c',
  exact: true,
  help: 'cli.help.pingCount',
  children: [
    {
      word: '<count>',
      arg: 'count',
      help: 'cli.help.count',
      children: then,
      ...(run ? { run } : {}),
    },
  ],
});

const pingAfterAddress: CommandNode = {
  word: '<address>',
  arg: 'ip',
  help: 'cli.help.ipAddress',
  run: runPing,
};

export const LINUX_TREE: CommandNode[] = [
  {
    word: 'clear',
    exact: true,
    help: 'cli.help.clearScreen',
    run: () => ({ lines: [], clear: true }),
  },
  {
    word: 'ethtool',
    exact: true,
    help: 'cli.help.ethtool',
    children: [
      {
        word: '-S',
        exact: true,
        help: 'cli.help.ethtoolStats',
        children: [devArg(ethtoolStats)],
      },
      devArg(ethtool),
    ],
  },
  {
    word: 'exit',
    exact: true,
    help: 'cli.help.exit',
    run: (ctx) => {
      ctx.session.closed = true;
      return lines('logout', `Connection to ${dev(ctx).hostname} closed.`);
    },
  },
  {
    word: 'help',
    exact: true,
    help: 'cli.help.help',
    run: () => ({
      lines: LINUX_TREE.map((n) => ({ kind: 'help' as const, word: n.word, key: n.help })),
    }),
  },
  {
    word: 'hostname',
    exact: true,
    help: 'cli.help.hostnameShow',
    run: (ctx) => lines(dev(ctx).hostname),
  },
  {
    word: 'ip',
    exact: true,
    help: 'cli.help.ip',
    run: ipUsage,
    children: [
      { word: 'help', help: 'cli.help.help', run: ipUsage },
      ipObject('address', 'cli.help.ipAddressShow', true),
      ipObject('link', 'cli.help.ipLink', false),
      neigh('neighbour', false),
      neigh('neighbor', true),
      {
        word: 'route',
        help: 'cli.help.ipRoute',
        run: ipRoute,
        children: [{ word: 'show', help: 'cli.help.ipShow', run: ipRoute }],
      },
    ],
  },
  {
    word: 'ping',
    exact: true,
    help: 'cli.help.ping',
    children: [
      pingCount([pingAfterAddress]),
      { ...pingAfterAddress, children: [pingCount([], runPing)] },
    ],
  },
];

export function linuxPrompt(hostname: string): string {
  return `admin@${hostname}:~$`;
}

/** Linux-style wording for input the tree could not use. */
export function linuxProblem(
  input: string,
  problem:
    | { kind: 'invalid'; index: number; token: string }
    | { kind: 'ambiguous' }
    | { kind: 'incomplete' },
): CliResult {
  const cmd = input.trim().split(/\s+/)[0] ?? '';
  if (problem.kind === 'invalid' && problem.index === 0) return error(`${cmd}: command not found`);
  switch (cmd) {
    case 'ip':
      if (problem.kind === 'invalid' && problem.index === 1)
        return error(`Object "${problem.token}" is unknown, try "ip help".`);
      if (problem.kind === 'ambiguous') return error('ip: ambiguous object; type it in full.');
      return error(`ip: unexpected argument "${problem.kind === 'invalid' ? problem.token : ''}"`);
    case 'ping':
      if (problem.kind === 'incomplete')
        return error('ping: usage error: Destination address required');
      return error(
        `ping: ${problem.kind === 'invalid' ? problem.token : ''}: Name or service not known`,
      );
    case 'ethtool':
      if (problem.kind === 'invalid') return error(`ethtool: no such interface: ${problem.token}`);
      return error('Usage: ethtool <interface> | ethtool -S <interface>');
    default:
      return error(`${cmd}: invalid arguments`);
  }
}
