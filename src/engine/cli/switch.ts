/**
 * The switch shell. The syntax follows the common style of data-centre switches (modes, `?`,
 * abbreviations) so the skills carry over; the output layouts are our own.
 */
import type { Engine } from '../engine';
import { macFor } from '../engine';
import { parseIp } from '../net/ping';
import type { ConfigChange } from '../l2/apply';
import { runningConfig } from '../l2/apply';
import { channelName, portConfig, sviVlan, VLAN_MAX, vlansOf } from '../l2/config';
import type { ReasonCode } from '../core/result';
import type { PortModel, SwitchConfig, SwitchportConfig } from '../types';
import { columns, hms, mediaFor, ms3, rttStats, shortIface, speedShort } from './format';
import {
  dataPorts,
  deviceOf,
  error,
  knownIps,
  lines,
  maskToPrefix,
  parseCidr,
  parseVlanList,
  PING_MAX,
  vlanRanges,
} from './shared';
import {
  configText,
  showCounters,
  showEtherchannel,
  showInterfacesTrunk,
  showIpInterfaces,
  showSpanningTree,
  showSsh,
  showTransceivers,
  showVlanBrief,
  vlanColumn,
} from './switch-show';
import type { ArgSupport, CommandNode } from './tree';
import type { CliContext, CliLine, CliResult, CliSession, SwitchMode } from './types';
import { fail, out } from './types';

export const HOSTNAME_RE = /^[A-Za-z][A-Za-z0-9-]{0,62}$/;
export const DESCRIPTION_MAX = 80;
export const SWITCH_PING_COUNT = 5;
export const SWITCH_OS = 'KX switch software, version 4.2.1 (training simulator)';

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
        case 'secret':
          return token;
        case 'vlan': {
          const v = /^\d{1,4}$/.test(token) ? Number(token) : 0;
          return v >= 1 && v <= VLAN_MAX ? String(v) : null;
        }
        case 'vlans': {
          const v = parseVlanList(token);
          return v ? vlanRanges(v) : null;
        }
        case 'cidr': {
          const c = parseCidr(token);
          return c ? `${c.addr}/${c.prefix}` : null;
        }
        case 'mask':
          return maskToPrefix(token) === null ? null : token;
        case 'login':
          return null;
      }
    },
    suggest(kind, partial) {
      if (kind === 'iface') {
        const n = partial ? normaliseSwitchIface(partial) : '';
        return n === null ? [] : names().filter((x) => x.startsWith(n));
      }
      if (kind === 'vlan') {
        const d = engine.device(deviceId);
        return (d ? vlansOf(d) : []).map(String).filter((v) => v.startsWith(partial));
      }
      if (kind === 'ip') return knownIps(engine).filter((ip) => ip.startsWith(partial));
      return [];
    },
  };
}

const dev = deviceOf;

// ---------------------------------------------------------------------------
// show
// ---------------------------------------------------------------------------

/** What a port is made for: its copper standard, or the transceiver in its cage. */
function mediaOf(ctx: CliContext, pm: PortModel): string {
  if (pm.kind === 'rj45') return mediaFor(pm.speeds);
  const o = ctx.engine.opticAt(`${ctx.session.device}:${pm.name}`);
  const model = o ? ctx.engine.catalogue.optics?.[o.model] : undefined;
  return model ? (model.short ?? model.id) : 'no transceiver';
}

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
      pm.role === 'mgmt' ? '-' : vlanColumn(portConfig(d, pm.name)),
      speedShort(link?.up ? link.speed : null),
      mediaOf(ctx, pm),
    ]);
  }
  return { lines: columns(rows, [7, 18, 10, 5, 5]).map(out) };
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
    `  Hardware: ${pm.kind === 'rj45' ? `${mediaFor(pm.speeds)} copper` : `transceiver cage, ${mediaOf(ctx, pm)}`}, address ${d.macs[port] ?? macFor(d.id, port)}`,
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

/** A configuration limited to the ports a switch can configure. */
function configurable(ctx: CliContext, cfg: SwitchConfig): SwitchConfig {
  const names = new Set(dataPorts(ctx.engine, ctx.session.device).map((p) => p.name));
  return {
    ...cfg,
    ports: Object.fromEntries(Object.entries(cfg.ports).filter(([n]) => names.has(n))),
  };
}

const runningOf = (ctx: CliContext): SwitchConfig => configurable(ctx, runningConfig(dev(ctx)));

function startupOf(ctx: CliContext): SwitchConfig | null {
  const cfg = dev(ctx).startup;
  return cfg ? configurable(ctx, cfg) : null;
}

export function hasUnsavedChanges(ctx: CliContext): boolean {
  const d = dev(ctx);
  const saved = startupOf(ctx);
  // Compared as printed, so a setting put back to its default counts as unchanged.
  const text = (cfg: SwitchConfig) =>
    [cfg.access?.user?.secretHash, ...configText(d, cfg, '')].join('\n');
  return !saved || text(runningOf(ctx)) !== text(saved);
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
    `Ports: ${net.filter((p) => p.kind === 'rj45').length} x ${mediaFor(net[0]?.speeds)}, ${mgmt} x management`,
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
  delete ctx.session.vlan;
}

function exit(ctx: CliContext): CliResult {
  const s = ctx.session;
  if (s.mode === 'config-if' || s.mode === 'config-vlan' || s.mode === 'config-line')
    setMode(ctx, 'config');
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

const WORDS: Partial<Record<ReasonCode, string>> = {
  'bad-vlan': '% VLAN numbers run from 1 to 4094.',
  'default-vlan': '% VLAN 1 is built in: it cannot be renamed or removed.',
  'unknown-vlan': '% That VLAN does not exist.',
  'bad-group': '% Group numbers run from 1 to 64.',
  'bad-priority': '% The priority must be a multiple of 4096, up to 61440.',
  'bad-address': '% That is not a usable host address for the prefix.',
  'address-in-use': '% Another device already uses that address.',
  'weak-secret': '% Use a password of at least 8 characters.',
  'no-keys': "% Create the encryption keys first: 'crypto key generate rsa'.",
  'no-user': "% Create a local user first: 'username <name> secret <password>'.",
};

/** Apply one configuration change and word any refusal the way this shell does. */
function change(ctx: CliContext, c: ConfigChange, ...said: string[]): CliResult {
  const r = ctx.engine.configure(ctx.session.device, c);
  if (r.ok) return lines(...said);
  return error(WORDS[r.reason] ?? '% That setting was not accepted.');
}

/** The ports an interface name covers: itself, or every member of a port channel. */
function membersOf(ctx: CliContext): string[] {
  const iface = ctx.session.iface ?? '';
  if (!iface.startsWith('Port-channel')) return [iface];
  const d = dev(ctx);
  return dataPorts(ctx.engine, d.id)
    .map((p) => p.name)
    .filter((p) => channelName(portConfig(d, p).group ?? 0) === iface);
}

function switchport(
  ctx: CliContext,
  set: Partial<SwitchportConfig> | ((now: SwitchportConfig) => Partial<SwitchportConfig>),
): CliResult {
  const d = dev(ctx);
  // Members of a group share their settings, so changing one changes them all.
  const port = membersOf(ctx)[0] ?? '';
  if (dataPorts(ctx.engine, d.id).find((p) => p.name === port)?.role !== 'network')
    return error('% The management port is not a switch port.');
  const now = portConfig(d, port);
  const next = typeof set === 'function' ? set(now) : set;
  const isNew = next.access !== undefined && !vlansOf(d).includes(next.access);
  return change(
    ctx,
    { kind: 'switchport', port, set: next },
    ...(isNew ? [`% Access VLAN ${next.access ?? ''} did not exist. Created it.`] : []),
  );
}

function setAddress(ctx: CliContext, addr: string, prefix: number): CliResult {
  const vlan = sviVlan(ctx.session.iface ?? '') ?? 1;
  const old = dev(ctx).ips.find((i) => sviVlan(i.iface) !== vlan);
  return change(
    ctx,
    { kind: 'address', vlan, addr, prefix },
    ...(old ? [`% This switch keeps one management address: ${old.iface} no longer has one.`] : []),
  );
}

const num = (a: Readonly<Record<string, string>>, word: string): number => Number(a[word]);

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
        { word: 'counters', help: 'cli.help.showInterfacesCounters', run: showCounters },
        { word: 'status', help: 'cli.help.showInterfacesStatus', run: showInterfacesStatus },
        { word: 'transceiver', help: 'cli.help.showTransceivers', run: showTransceivers },
        { word: 'trunk', help: 'cli.help.showInterfacesTrunk', run: showInterfacesTrunk },
        ifaceArg(showInterface),
      ],
    },
    {
      word: 'etherchannel',
      help: 'cli.help.showEtherchannel',
      run: showEtherchannel,
      children: [
        { word: 'summary', help: 'cli.help.showEtherchannelSummary', run: showEtherchannel },
      ],
    },
    {
      word: 'ip',
      help: 'cli.help.showIp',
      children: [
        { word: 'interface', help: 'cli.help.showIpInterface', run: showIpInterfaces },
        { word: 'ssh', help: 'cli.help.showIpSsh', run: showSsh },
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
    { word: 'spanning-tree', help: 'cli.help.showSpanningTree', run: showSpanningTree },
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
    {
      word: 'port-channel',
      help: 'cli.help.interfaceChannel',
      children: [
        {
          word: '<group>',
          arg: 'count',
          help: 'cli.help.group',
          run: (ctx, a) => {
            const was = ctx.session.iface;
            ctx.session.iface = channelName(num(a, '<group>'));
            if (membersOf(ctx).length === 0) {
              ctx.session.iface = was;
              return error('% That group has no member ports yet.');
            }
            setMode(ctx, 'config-if', channelName(num(a, '<group>')));
            return none;
          },
        },
      ],
    },
    {
      word: 'vlan',
      help: 'cli.help.interfaceVlan',
      children: [
        {
          word: '<vlan>',
          arg: 'vlan',
          help: 'cli.help.vlanId',
          run: (ctx, a) => {
            setMode(ctx, 'config-if', `Vlan${num(a, '<vlan>')}`);
            return none;
          },
        },
      ],
    },
  ],
};
const vlanNode: CommandNode = {
  word: 'vlan',
  help: 'cli.help.vlan',
  children: [
    {
      word: '<vlan>',
      arg: 'vlan',
      help: 'cli.help.vlanId',
      run: (ctx, a) => {
        const vlan = num(a, '<vlan>');
        const r = change(ctx, { kind: 'vlan', vlan });
        setMode(ctx, 'config-vlan');
        ctx.session.vlan = vlan;
        return r;
      },
    },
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
  {
    word: 'reload',
    help: 'cli.help.reload',
    run: (ctx) => {
      ctx.session.ask = { kind: 'reload' };
      return lines(
        hasUnsavedChanges(ctx)
          ? 'WARNING: there are unsaved changes. They will be lost.'
          : 'The configuration is saved.',
      );
    },
  },
  show,
  write,
];

const leaf = (word: string, help: string, run: CommandNode['run']): CommandNode => ({
  word,
  help,
  ...(run ? { run } : {}),
});

const configTree: CommandNode[] = [
  {
    word: 'crypto',
    help: 'cli.help.crypto',
    children: [
      {
        word: 'key',
        help: 'cli.help.cryptoKey',
        children: [
          {
            word: 'generate',
            help: 'cli.help.cryptoGenerate',
            children: [
              leaf('rsa', 'cli.help.cryptoRsa', (ctx) =>
                change(ctx, { kind: 'keys' }, 'Encryption keys created.'),
              ),
            ],
          },
        ],
      },
    ],
  },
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
  {
    word: 'ip',
    help: 'cli.help.ipConfig',
    children: [
      {
        word: 'ssh',
        help: 'cli.help.ipSsh',
        run: (ctx) => change(ctx, { kind: 'ssh', on: true }),
        children: [
          {
            word: 'version',
            help: 'cli.help.ipSshVersion',
            children: [
              leaf('2', 'cli.help.ipSshVersion2', (ctx) => change(ctx, { kind: 'ssh', on: true })),
            ],
          },
        ],
      },
    ],
  },
  {
    word: 'line',
    help: 'cli.help.line',
    children: [
      {
        word: 'console',
        help: 'cli.help.lineConsole',
        children: [
          leaf('0', 'cli.help.lineConsole0', (ctx) => {
            setMode(ctx, 'config-line');
            return none;
          }),
        ],
      },
    ],
  },
  {
    word: 'no',
    help: 'cli.help.no',
    children: [
      {
        word: 'ip',
        help: 'cli.help.ipConfig',
        children: [
          leaf('ssh', 'cli.help.noIpSsh', (ctx) => change(ctx, { kind: 'ssh', on: false })),
        ],
      },
      leaf('spanning-tree', 'cli.help.stpDisable', (ctx) =>
        change(ctx, { kind: 'stp', enabled: false }),
      ),
      {
        word: 'vlan',
        help: 'cli.help.noVlan',
        children: [
          {
            word: '<vlan>',
            arg: 'vlan',
            help: 'cli.help.vlanId',
            run: (ctx, a) => change(ctx, { kind: 'no-vlan', vlan: num(a, '<vlan>') }),
          },
        ],
      },
    ],
  },
  {
    word: 'spanning-tree',
    help: 'cli.help.stp',
    children: [
      leaf('disable', 'cli.help.stpDisable', (ctx) => change(ctx, { kind: 'stp', enabled: false })),
      leaf('enable', 'cli.help.stpEnable', (ctx) => change(ctx, { kind: 'stp', enabled: true })),
      {
        word: 'mode',
        help: 'cli.help.stpMode',
        children: [
          leaf('rapid', 'cli.help.stpRapid', (ctx) => change(ctx, { kind: 'stp', enabled: true })),
        ],
      },
      {
        word: 'priority',
        help: 'cli.help.stpPriority',
        children: [
          {
            word: '<priority>',
            arg: 'count',
            help: 'cli.help.stpPriorityValue',
            run: (ctx, a) => change(ctx, { kind: 'stp', priority: num(a, '<priority>') }),
          },
        ],
      },
    ],
  },
  {
    word: 'username',
    help: 'cli.help.username',
    children: [
      {
        word: '<name>',
        arg: 'word',
        help: 'cli.help.usernameName',
        children: [
          {
            word: 'secret',
            help: 'cli.help.usernameSecret',
            children: [
              {
                word: '<password>',
                arg: 'secret',
                help: 'cli.help.usernamePassword',
                run: (ctx, a) =>
                  change(ctx, {
                    kind: 'user',
                    name: a['<name>'] ?? '',
                    secret: a['<password>'] ?? '',
                  }),
              },
            ],
          },
        ],
      },
    ],
  },
  vlanNode,
];

const configVlanTree: CommandNode[] = [
  doNode,
  end,
  exitNode,
  interfaceNode,
  {
    word: 'name',
    help: 'cli.help.vlanName',
    children: [
      {
        word: '<name>',
        arg: 'word',
        help: 'cli.help.vlanNameValue',
        run: (ctx, a) =>
          change(ctx, { kind: 'vlan', vlan: ctx.session.vlan ?? 1, name: a['<name>'] ?? '' }),
      },
    ],
  },
  vlanNode,
];

const configLineTree: CommandNode[] = [
  doNode,
  end,
  exitNode,
  {
    word: 'login',
    help: 'cli.help.login',
    children: [
      leaf('local', 'cli.help.loginLocal', (ctx) =>
        change(ctx, { kind: 'console-login', on: true }),
      ),
    ],
  },
  {
    word: 'no',
    help: 'cli.help.no',
    children: [
      leaf('login', 'cli.help.noLogin', (ctx) => change(ctx, { kind: 'console-login', on: false })),
    ],
  },
];

/** `interface vlan 99`: the switch's own address. */
const configSviTree: CommandNode[] = [
  doNode,
  end,
  exitNode,
  interfaceNode,
  {
    word: 'ip',
    help: 'cli.help.ipConfig',
    children: [
      {
        word: 'address',
        help: 'cli.help.ipAddressSet',
        children: [
          {
            word: '<address/prefix>',
            arg: 'cidr',
            help: 'cli.help.cidr',
            run: (ctx, a) => {
              const c = parseCidr(a['<address/prefix>'] ?? '');
              return c ? setAddress(ctx, c.addr, c.prefix) : none;
            },
          },
          {
            word: '<address>',
            arg: 'ip',
            help: 'cli.help.ipAddressOwn',
            children: [
              {
                word: '<mask>',
                arg: 'mask',
                help: 'cli.help.mask',
                run: (ctx, a) =>
                  setAddress(ctx, a['<address>'] ?? '', maskToPrefix(a['<mask>'] ?? '') ?? 0),
              },
            ],
          },
        ],
      },
    ],
  },
  {
    word: 'no',
    help: 'cli.help.no',
    children: [
      {
        word: 'ip',
        help: 'cli.help.ipConfig',
        children: [
          leaf('address', 'cli.help.noIpAddress', (ctx) =>
            change(ctx, { kind: 'no-address', vlan: sviVlan(ctx.session.iface ?? '') ?? 1 }),
          ),
        ],
      },
      leaf('shutdown', 'cli.help.noShutdownVlan', () => none),
    ],
  },
];

const switchportNode: CommandNode = {
  word: 'switchport',
  help: 'cli.help.switchport',
  children: [
    {
      word: 'access',
      help: 'cli.help.switchportAccess',
      children: [
        {
          word: 'vlan',
          help: 'cli.help.switchportAccessVlan',
          children: [
            {
              word: '<vlan>',
              arg: 'vlan',
              help: 'cli.help.vlanId',
              run: (ctx, a) => switchport(ctx, { access: num(a, '<vlan>') }),
            },
          ],
        },
      ],
    },
    {
      word: 'mode',
      help: 'cli.help.switchportMode',
      children: [
        leaf('access', 'cli.help.modeAccess', (ctx) => switchport(ctx, { mode: 'access' })),
        leaf('trunk', 'cli.help.modeTrunk', (ctx) => switchport(ctx, { mode: 'trunk' })),
      ],
    },
    {
      word: 'trunk',
      help: 'cli.help.switchportTrunk',
      children: [
        {
          word: 'allowed',
          help: 'cli.help.trunkAllowed',
          children: [
            {
              word: 'vlan',
              help: 'cli.help.trunkAllowed',
              children: [
                {
                  word: '<vlans>',
                  arg: 'vlans',
                  help: 'cli.help.vlanList',
                  run: (ctx, a) => switchport(ctx, { allowed: parseVlanList(a['<vlans>'] ?? '') }),
                },
                {
                  word: 'add',
                  help: 'cli.help.trunkAdd',
                  children: [
                    {
                      word: '<vlans>',
                      arg: 'vlans',
                      help: 'cli.help.vlanList',
                      run: (ctx, a) =>
                        switchport(ctx, (now) => ({
                          allowed: now.allowed && [
                            ...new Set([
                              ...now.allowed,
                              ...(parseVlanList(a['<vlans>'] ?? '') ?? []),
                            ]),
                          ],
                        })),
                    },
                  ],
                },
                leaf('all', 'cli.help.trunkAll', (ctx) => switchport(ctx, { allowed: null })),
              ],
            },
          ],
        },
        {
          word: 'native',
          help: 'cli.help.trunkNative',
          children: [
            {
              word: 'vlan',
              help: 'cli.help.trunkNative',
              children: [
                {
                  word: '<vlan>',
                  arg: 'vlan',
                  help: 'cli.help.vlanId',
                  run: (ctx, a) => switchport(ctx, { native: num(a, '<vlan>') }),
                },
              ],
            },
          ],
        },
      ],
    },
  ],
};

const configChannelTree: CommandNode[] = [doNode, end, exitNode, interfaceNode, switchportNode];

const configIfTree: CommandNode[] = [
  {
    word: 'channel-group',
    help: 'cli.help.channelGroup',
    children: [
      {
        word: '<group>',
        arg: 'count',
        help: 'cli.help.group',
        children: [
          {
            word: 'mode',
            help: 'cli.help.channelMode',
            children: [
              leaf('active', 'cli.help.channelActive', (ctx, a) =>
                switchport(ctx, { group: num(a, '<group>') }),
              ),
            ],
          },
        ],
      },
    ],
  },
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
      leaf('channel-group', 'cli.help.noChannelGroup', (ctx) => switchport(ctx, { group: null })),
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
  switchportNode,
];

const TREES: Record<SwitchMode, CommandNode[]> = {
  user: userTree,
  exec: execTree,
  config: configTree,
  'config-if': configIfTree,
  'config-vlan': configVlanTree,
  'config-line': configLineTree,
};

export function switchTree(session: CliSession): CommandNode[] {
  if (session.mode === 'config-if') {
    if (sviVlan(session.iface ?? '') !== null) return configSviTree;
    if (session.iface?.startsWith('Port-channel')) return configChannelTree;
  }
  return TREES[session.mode];
}

export function switchPrompt(hostname: string, mode: SwitchMode): string {
  if (mode === 'user') return `${hostname}>`;
  return mode === 'exec' ? `${hostname}#` : `${hostname}(${mode})#`;
}
