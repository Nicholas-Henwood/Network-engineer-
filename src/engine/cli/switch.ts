/**
 * The switch shell. The syntax follows the common style of data-centre switches (modes, `?`,
 * abbreviations) so the skills carry over; the output layouts are our own.
 */
import type { Engine } from '../engine';
import { macFor } from '../engine';
import { parseIp } from '../net/ping';
import type { DeviceState, SwitchConfig } from '../types';
import { columns, hms, mediaFor, ms3, rttStats, shortIface, speedShort, wrapList } from './format';
import { dataPorts, knownIps, PING_MAX } from './shared';
import type { ArgSupport, CommandNode } from './tree';
import type { CliContext, CliLine, CliResult, SwitchMode } from './types';
import { fail, out } from './types';

export const HOSTNAME_RE = /^[A-Za-z][A-Za-z0-9-]{0,62}$/;
export const DESCRIPTION_MAX = 80;
export const SWITCH_PING_COUNT = 5;
export const SWITCH_OS = 'KX switch software, version 4.2.1 (training simulator)';

const lines = (...text: string[]): CliResult => ({ lines: text.map(out) });
const error = (text: string): CliResult => ({ lines: [fail(text)] });
const none: CliResult = { lines: [] };

/** `e1/5`, `eth1/5`, `Ethernet1/5` and `ethernet 1/5` all mean Ethernet1/5. */
export function normaliseSwitchIface(token: string): string | null {
  const m = /^([a-z]+)(\d+(?:\/\d*)?)?$/i.exec(token);
  if (!m) return null;
  const letters = (m[1] ?? '').toLowerCase();
  const nums = m[2] ?? '';
  if ('ethernet'.startsWith(letters)) return `Ethernet${nums}`;
  if ('mgmt'.startsWith(letters)) return `mgmt${nums}`;
  return null;
}

export function switchSupport(engine: Engine, deviceId: string): ArgSupport {
  const names = () => dataPorts(engine, deviceId).map((p) => p.name);
  return {
    accept(kind, token) {
      switch (kind) {
        case 'iface': {
          const n = normaliseSwitchIface(token);
          return n !== null && names().includes(n) ? n : null;
        }
        case 'ip':
          return parseIp(token) === null ? null : token;
        case 'word':
          return HOSTNAME_RE.test(token) ? token : null;
        case 'count':
          return /^\d{1,6}$/.test(token) ? String(Number(token)) : null;
        case 'text':
          return token;
      }
    },
    suggest(kind, partial) {
      if (kind === 'iface') {
        const n = partial ? normaliseSwitchIface(partial) : '';
        return n === null ? [] : names().filter((x) => x.startsWith(n));
      }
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

// ---------------------------------------------------------------------------
// show
// ---------------------------------------------------------------------------

type PortStatus = 'connected' | 'notconnect' | 'disabled';

function statusOf(ctx: CliContext, port: string): PortStatus {
  const d = dev(ctx);
  if (ctx.engine.link(`${d.id}:${port}`)?.up) return 'connected';
  return d.ports[port]?.adminUp === false ? 'disabled' : 'notconnect';
}

function showInterfacesStatus(ctx: CliContext): CliResult {
  const d = dev(ctx);
  const rows: string[][] = [['Port', 'Description', 'Status', 'VLAN', 'Speed', 'Type']];
  for (const pm of dataPorts(ctx.engine, d.id)) {
    const link = ctx.engine.link(`${d.id}:${pm.name}`);
    const desc = d.ports[pm.name]?.description ?? '';
    rows.push([
      shortIface(pm.name),
      desc.length > 18 ? desc.slice(0, 18) : desc,
      statusOf(ctx, pm.name),
      pm.role === 'mgmt' ? '-' : '1',
      speedShort(link?.up ? link.speed : null),
      mediaFor(pm.speeds),
    ]);
  }
  return { lines: columns(rows, [7, 18, 10, 4, 5]).map(out) };
}

function interfaceDetail(ctx: CliContext, port: string): string[] {
  const d = dev(ctx);
  const p = d.ports[port];
  const pm = dataPorts(ctx.engine, d.id).find((x) => x.name === port);
  if (!p || !pm) return [];
  const link = ctx.engine.link(`${d.id}:${port}`);
  const status = statusOf(ctx, port);
  const now = ctx.engine.state.clockMs;
  const head =
    status === 'connected'
      ? `${port} is up, line protocol is up (connected)`
      : status === 'disabled'
        ? `${port} is administratively down, line protocol is down (disabled)`
        : `${port} is down, line protocol is down (notconnect)`;
  const c = p.counters;
  const text = [
    head,
    `  Description: ${p.description || '(none)'}`,
    `  Hardware: ${mediaFor(pm.speeds)} copper, address ${d.macs[port] ?? macFor(d.id, port)}`,
    link?.up && link.speed
      ? `  Speed: ${link.speed >= 1000 ? `${link.speed / 1000} Gb/s` : `${link.speed} Mb/s`}, full duplex`
      : '  Speed: auto, duplex auto',
  ];
  if (link) text.push(`  Last link change: ${hms(now - link.since)} ago`);
  text.push(
    `  Input:  ${c.rxFrames} frames, ${c.rxBroadcast} broadcasts`,
    `          ${c.inErrors} input errors, ${c.crc} CRC`,
    `  Output: ${c.txFrames} frames`,
    `  Counters last cleared: ${p.clearedAt === null ? 'never' : `${hms(now - p.clearedAt)} ago`}`,
  );
  return text;
}

function showInterface(ctx: CliContext, port: string): CliResult {
  return lines(...interfaceDetail(ctx, port));
}

/** `show interfaces` on its own: every port with a cable in it, so the output stays readable. */
function showInterfacesAll(ctx: CliContext): CliResult {
  const d = dev(ctx);
  const text: string[] = [];
  for (const pm of dataPorts(ctx.engine, d.id)) {
    if (!d.ports[pm.name]?.plug) continue;
    if (text.length) text.push('');
    text.push(...interfaceDetail(ctx, pm.name));
  }
  if (!text.length) text.push('No interfaces have a cable connected.');
  text.push('', "Use 'show interfaces status' to list every port.");
  return lines(...text);
}

function showMacTable(ctx: CliContext): CliResult {
  const d = dev(ctx);
  const order = dataPorts(ctx.engine, d.id).map((p) => p.name);
  const entries = Object.entries(d.macTable).sort(
    ([ma, a], [mb, b]) => order.indexOf(a.port) - order.indexOf(b.port) || ma.localeCompare(mb),
  );
  const rows = [
    ['VLAN', 'MAC address', 'Type', 'Port'],
    ...entries.map(([mac, e]) => [String(e.vlan), mac, 'dynamic', shortIface(e.port)]),
  ];
  return lines(...columns(rows, [4, 17, 7]), `Total entries: ${entries.length}`);
}

function showVlanBrief(ctx: CliContext): CliResult {
  const d = dev(ctx);
  const ports = dataPorts(ctx.engine, d.id)
    .filter((p) => p.role === 'network')
    .map((p) => shortIface(p.name));
  const wrapped = wrapList(ports, 48);
  const head = columns([['VLAN', 'Name', 'Status', 'Ports']], [4, 7, 6])[0] ?? '';
  const indent = ' '.repeat(head.indexOf('Ports'));
  return lines(
    head,
    `1     default  active  ${wrapped[0] ?? ''}`.trimEnd(),
    ...wrapped.slice(1).map((l) => indent + l),
  );
}

function configText(d: DeviceState, cfg: SwitchConfig, title: string): string[] {
  const text = [`! ${title}, ${cfg.hostname}`, '!', `hostname ${cfg.hostname}`, '!'];
  for (const [name, p] of Object.entries(cfg.ports)) {
    if (!p.description && p.adminUp) continue;
    text.push(`interface ${name}`);
    if (p.description) text.push(` description ${p.description}`);
    if (!p.adminUp) text.push(' shutdown');
    text.push('!');
  }
  for (const ip of d.ips)
    text.push(`interface ${ip.iface}`, ` ip address ${ip.addr}/${ip.prefix}`, '!');
  text.push('end');
  return text;
}

/** The running configuration, limited to the ports a switch can configure. */
function runningOf(ctx: CliContext): SwitchConfig {
  const d = dev(ctx);
  const names = new Set(dataPorts(ctx.engine, d.id).map((p) => p.name));
  const all = ctx.engine.runningConfig(d.id) ?? { hostname: d.hostname, ports: {} };
  return {
    hostname: all.hostname,
    ports: Object.fromEntries(Object.entries(all.ports).filter(([n]) => names.has(n))),
  };
}

function startupOf(ctx: CliContext): SwitchConfig | null {
  const d = dev(ctx);
  if (!d.startup) return null;
  const names = new Set(dataPorts(ctx.engine, d.id).map((p) => p.name));
  return {
    hostname: d.startup.hostname,
    ports: Object.fromEntries(Object.entries(d.startup.ports).filter(([n]) => names.has(n))),
  };
}

export function hasUnsavedChanges(ctx: CliContext): boolean {
  return JSON.stringify(runningOf(ctx)) !== JSON.stringify(startupOf(ctx));
}

function showRunning(ctx: CliContext): CliResult {
  return lines(...configText(dev(ctx), runningOf(ctx), 'Running configuration'));
}

function showStartup(ctx: CliContext): CliResult {
  const cfg = startupOf(ctx);
  if (!cfg) return error('% No startup configuration has been saved yet.');
  return lines(...configText(dev(ctx), cfg, 'Startup configuration'));
}

function showVersion(ctx: CliContext): CliResult {
  const d = dev(ctx);
  const ports = dataPorts(ctx.engine, d.id);
  const net = ports.filter((p) => p.role === 'network');
  const mgmt = ports.length - net.length;
  return lines(
    SWITCH_OS,
    `Model: ${ctx.engine.model(d.id)?.name ?? d.model}`,
    `Hostname: ${d.hostname}`,
    `Base MAC address: ${d.macs['Vlan1'] ?? macFor(d.id, 'Vlan1')}`,
    `Ports: ${net.length} x ${mediaFor(net[0]?.speeds)}, ${mgmt} x management`,
    `Configuration: ${hasUnsavedChanges(ctx) ? 'unsaved changes' : 'saved'}`,
  );
}

// ---------------------------------------------------------------------------
// actions
// ---------------------------------------------------------------------------

function ping(ctx: CliContext, ip: string, countText?: string): CliResult {
  const wanted = countText === undefined ? SWITCH_PING_COUNT : Number(countText);
  if (wanted < 1) return error(`% Repeat count must be between 1 and ${PING_MAX}.`);
  const count = Math.min(wanted, PING_MAX);
  const notes: CliLine[] =
    wanted > PING_MAX ? [fail(`% Repeat count limited to ${PING_MAX}.`)] : [];
  const r = ctx.engine.ping(ctx.session.device, ip, count);
  if (!r.ok) return error('% No IP address is configured on this switch.');
  const o = r.value;
  if (o.kind === 'no-route') return error(`% ${ip} is not on a connected network (no route).`);
  const rtts = o.probes.flatMap((p) => (p.rttMs === null ? [] : [p.rttMs]));
  const got = rtts.length;
  const pct = Math.round((got * 100) / o.probes.length);
  const s = rttStats(rtts);
  return {
    lines: [
      ...notes,
      out(`Sending ${count} ICMP echo requests to ${ip}, timeout 2 s:`),
      out(o.probes.map((p) => (p.rttMs === null ? '.' : '!')).join('')),
      out(
        got
          ? `Success rate ${pct}% (${got}/${count}), round-trip min/avg/max = ${ms3(s.min)}/${ms3(s.avg)}/${ms3(s.max)} ms`
          : `Success rate 0% (0/${count})`,
      ),
    ],
  };
}

function clearCounters(ctx: CliContext, port?: string): CliResult {
  ctx.engine.clearCounters(ctx.session.device, port);
  return lines(port ? `Counters cleared on ${port}.` : 'Counters cleared on all interfaces.');
}

function save(ctx: CliContext): CliResult {
  ctx.engine.saveConfig(ctx.session.device);
  return lines('Saving running configuration to startup configuration...', 'Done.');
}

function setMode(ctx: CliContext, mode: SwitchMode, iface: string | null = null): void {
  ctx.session.mode = mode;
  ctx.session.iface = iface;
}

function exit(ctx: CliContext): CliResult {
  const s = ctx.session;
  if (s.mode === 'config-if') setMode(ctx, 'config');
  else if (s.mode === 'config') setMode(ctx, 'exec');
  else {
    s.closed = true;
    return lines(`Connection to ${dev(ctx).hostname} closed.`);
  }
  return none;
}

function setDescription(ctx: CliContext, text: string): CliResult {
  if (text.length > DESCRIPTION_MAX)
    return error(`% A description can be at most ${DESCRIPTION_MAX} characters.`);
  ctx.engine.setPortDescription(ctx.session.device, ctx.session.iface ?? '', text);
  return none;
}

// ---------------------------------------------------------------------------
// trees
// ---------------------------------------------------------------------------

const ifaceArg = (run: (ctx: CliContext, iface: string) => CliResult): CommandNode => ({
  word: '<interface>',
  arg: 'iface',
  help: 'cli.help.iface',
  run: (ctx, a) => run(ctx, a['<interface>'] ?? ''),
});

const show: CommandNode = {
  word: 'show',
  help: 'cli.help.show',
  children: [
    {
      word: 'interfaces',
      help: 'cli.help.showInterfaces',
      run: showInterfacesAll,
      children: [
        { word: 'status', help: 'cli.help.showInterfacesStatus', run: showInterfacesStatus },
        ifaceArg(showInterface),
      ],
    },
    {
      word: 'mac',
      help: 'cli.help.showMac',
      children: [{ word: 'address-table', help: 'cli.help.showMacTable', run: showMacTable }],
    },
    {
      word: 'vlan',
      help: 'cli.help.showVlan',
      run: showVlanBrief,
      children: [{ word: 'brief', help: 'cli.help.showVlanBrief', run: showVlanBrief }],
    },
    { word: 'running-config', help: 'cli.help.showRunning', run: showRunning },
    { word: 'startup-config', help: 'cli.help.showStartup', run: showStartup },
    { word: 'version', help: 'cli.help.showVersion', run: showVersion },
  ],
};

const pingNode: CommandNode = {
  word: 'ping',
  help: 'cli.help.ping',
  children: [
    {
      word: '<address>',
      arg: 'ip',
      help: 'cli.help.ipAddress',
      run: (ctx, a) => ping(ctx, a['<address>'] ?? ''),
      children: [
        {
          word: 'repeat',
          help: 'cli.help.pingRepeat',
          children: [
            {
              word: '<count>',
              arg: 'count',
              help: 'cli.help.count',
              run: (ctx, a) => ping(ctx, a['<address>'] ?? '', a['<count>']),
            },
          ],
        },
      ],
    },
  ],
};

const clear: CommandNode = {
  word: 'clear',
  help: 'cli.help.clear',
  children: [
    {
      word: 'counters',
      help: 'cli.help.clearCounters',
      run: (ctx) => clearCounters(ctx),
      children: [ifaceArg((ctx, p) => clearCounters(ctx, p))],
    },
  ],
};

const copy: CommandNode = {
  word: 'copy',
  help: 'cli.help.copy',
  children: [
    {
      word: 'running-config',
      help: 'cli.help.copyRunning',
      children: [{ word: 'startup-config', help: 'cli.help.copyStartup', run: save }],
    },
  ],
};

const write: CommandNode = {
  word: 'write',
  help: 'cli.help.write',
  run: save,
  children: [{ word: 'memory', help: 'cli.help.writeMemory', run: save }],
};

const exitNode: CommandNode = { word: 'exit', help: 'cli.help.exit', run: exit };
const end: CommandNode = {
  word: 'end',
  help: 'cli.help.end',
  run: (ctx) => {
    setMode(ctx, 'exec');
    return none;
  },
};
const doNode: CommandNode = {
  word: 'do',
  help: 'cli.help.do',
  children: [show, pingNode, clear, copy, write],
};
const interfaceNode: CommandNode = {
  word: 'interface',
  help: 'cli.help.interface',
  children: [
    ifaceArg((ctx, p) => {
      setMode(ctx, 'config-if', p);
      return none;
    }),
  ],
};

const userTree: CommandNode[] = [
  {
    word: 'enable',
    help: 'cli.help.enable',
    run: (ctx) => {
      setMode(ctx, 'exec');
      return none;
    },
  },
  exitNode,
  pingNode,
  show,
];

const execTree: CommandNode[] = [
  clear,
  {
    word: 'configure',
    help: 'cli.help.configure',
    children: [
      {
        word: 'terminal',
        help: 'cli.help.configureTerminal',
        run: (ctx) => {
          setMode(ctx, 'config');
          return lines("Entering configuration mode. Type 'end' to finish.");
        },
      },
    ],
  },
  copy,
  {
    word: 'disable',
    help: 'cli.help.disable',
    run: (ctx) => {
      setMode(ctx, 'user');
      return none;
    },
  },
  exitNode,
  pingNode,
  show,
  write,
];

const configTree: CommandNode[] = [
  doNode,
  end,
  exitNode,
  {
    word: 'hostname',
    help: 'cli.help.hostname',
    children: [
      {
        word: '<name>',
        arg: 'word',
        help: 'cli.help.hostnameName',
        run: (ctx, a) => {
          ctx.engine.setHostname(ctx.session.device, a['<name>'] ?? '');
          return none;
        },
      },
    ],
  },
  interfaceNode,
];

const configIfTree: CommandNode[] = [
  {
    word: 'description',
    help: 'cli.help.description',
    children: [
      {
        word: '<text>',
        arg: 'text',
        help: 'cli.help.descriptionText',
        run: (ctx, a) => setDescription(ctx, a['<text>'] ?? ''),
      },
    ],
  },
  doNode,
  end,
  exitNode,
  interfaceNode,
  {
    word: 'no',
    help: 'cli.help.no',
    children: [
      {
        word: 'description',
        help: 'cli.help.noDescription',
        run: (ctx) => setDescription(ctx, ''),
      },
      {
        word: 'shutdown',
        help: 'cli.help.noShutdown',
        run: (ctx) => {
          ctx.engine.setPortAdmin(ctx.session.device, ctx.session.iface ?? '', true);
          return none;
        },
      },
    ],
  },
  {
    word: 'shutdown',
    help: 'cli.help.shutdown',
    run: (ctx) => {
      ctx.engine.setPortAdmin(ctx.session.device, ctx.session.iface ?? '', false);
      return none;
    },
  },
];

export const SWITCH_TREES: Record<SwitchMode, CommandNode[]> = {
  user: userTree,
  exec: execTree,
  config: configTree,
  'config-if': configIfTree,
};

export function switchPrompt(hostname: string, mode: SwitchMode): string {
  switch (mode) {
    case 'user':
      return `${hostname}>`;
    case 'exec':
      return `${hostname}#`;
    case 'config':
      return `${hostname}(config)#`;
    case 'config-if':
      return `${hostname}(config-if)#`;
  }
}
