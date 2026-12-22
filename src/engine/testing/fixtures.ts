/**
 * Small, self-contained catalogue and layout for engine unit tests.
 * The engine must not depend on /content, so tests build their own world.
 */
import { Engine } from '../engine';
import type { Catalogue, DeviceModel, Layout, PortModel } from '../types';

function rj45Row(
  prefix: string,
  labelPrefix: string,
  count: number,
  startX: number,
  y: number,
): PortModel[] {
  return Array.from({ length: count }, (_, i) => ({
    name: `${prefix}${i + 1}`,
    label: `${labelPrefix}${i + 1}`,
    kind: 'rj45' as const,
    role: 'network' as const,
    face: 'front' as const,
    xMm: startX + i * 15,
    yMm: y,
    wMm: 15,
    hMm: 16,
    speeds: [1000, 10000] as (1000 | 10000)[],
  }));
}

const tSwitch: DeviceModel = {
  id: 't-switch',
  name: 'Test switch',
  kind: 'switch',
  heightU: 1,
  widthMm: 440,
  depthMm: 450,
  mounting: 'ears',
  powerW: 200,
  colour: '#555',
  ports: [
    ...rj45Row('Ethernet1/', 'ETH1-', 4, 40, 22),
    {
      name: 'PSU1',
      label: 'PSU1',
      kind: 'c14-inlet',
      role: 'power-in',
      face: 'back',
      xMm: 40,
      yMm: 22,
      wMm: 30,
      hMm: 25,
      psu: 1,
    },
    {
      name: 'PSU2',
      label: 'PSU2',
      kind: 'c14-inlet',
      role: 'power-in',
      face: 'back',
      xMm: 400,
      yMm: 22,
      wMm: 30,
      hMm: 25,
      psu: 2,
    },
  ],
};

const tServer: DeviceModel = {
  id: 't-server',
  name: 'Test server 2U',
  kind: 'server',
  heightU: 2,
  widthMm: 440,
  depthMm: 700,
  mounting: 'rails',
  railKit: 't-rails-2u',
  airflow: 'front-to-back',
  powerW: 300,
  colour: '#666',
  ports: [
    {
      name: 'eth0',
      label: 'ETH0',
      kind: 'rj45',
      role: 'network',
      face: 'back',
      xMm: 200,
      yMm: 30,
      wMm: 15,
      hMm: 16,
      speeds: [1000, 10000],
    },
    {
      name: 'eth1',
      label: 'ETH1',
      kind: 'rj45',
      role: 'network',
      face: 'back',
      xMm: 216,
      yMm: 30,
      wMm: 15,
      hMm: 16,
      speeds: [1000, 10000],
    },
    {
      name: 'PSU1',
      label: 'PSU1',
      kind: 'c14-inlet',
      role: 'power-in',
      face: 'back',
      xMm: 40,
      yMm: 60,
      wMm: 30,
      hMm: 25,
      psu: 1,
    },
    {
      name: 'PSU2',
      label: 'PSU2',
      kind: 'c14-inlet',
      role: 'power-in',
      face: 'back',
      xMm: 400,
      yMm: 60,
      wMm: 30,
      hMm: 25,
      psu: 2,
    },
  ],
};

const tPanel: DeviceModel = {
  id: 't-panel',
  name: 'Test patch panel',
  kind: 'patch-panel',
  heightU: 1,
  widthMm: 440,
  depthMm: 100,
  mounting: 'ears',
  colour: '#444',
  ports: Array.from({ length: 4 }, (_, i) => ({
    name: `P${String(i + 1).padStart(2, '0')}`,
    label: `P${String(i + 1).padStart(2, '0')}`,
    kind: 'rj45' as const,
    role: 'passive' as const,
    face: 'front' as const,
    xMm: 40 + i * 15,
    yMm: 22,
    wMm: 15,
    hMm: 16,
  })),
};

const tPdu: DeviceModel = {
  id: 't-pdu',
  name: 'Test PDU',
  kind: 'pdu',
  heightU: 0,
  heightMm: 1600,
  widthMm: 52,
  depthMm: 60,
  mounting: 'zero-u',
  breakerA: 16,
  voltageV: 230,
  colour: '#222',
  ports: Array.from({ length: 4 }, (_, i) => ({
    name: `OUT${i + 1}`,
    label: `OUT${i + 1}`,
    kind: 'c13-outlet' as const,
    role: 'power-out' as const,
    face: 'front' as const,
    xMm: 26,
    yMm: 900 + i * 60,
    wMm: 40,
    hMm: 50,
  })),
};

const blank = (heightU: number): DeviceModel => ({
  id: `t-blank-${heightU}u`,
  name: `Blanking panel ${heightU}U`,
  kind: 'blank',
  heightU,
  widthMm: 440,
  depthMm: 20,
  mounting: 'ears',
  colour: '#333',
  ports: [],
});

export const testCatalogue: Catalogue = {
  devices: {
    't-switch': tSwitch,
    't-server': tServer,
    't-panel': tPanel,
    't-pdu': tPdu,
    't-blank-1u': blank(1),
    't-blank-10u': blank(10),
  },
  cables: {
    'cat6a-1m': {
      id: 'cat6a-1m',
      name: 'Cat6A 1 m',
      kind: 'patch',
      category: 'cat6a',
      plugs: ['rj45', 'rj45'],
      lengthM: 1,
      colour: '#2a6fdb',
    },
    'cat6a-2m': {
      id: 'cat6a-2m',
      name: 'Cat6A 2 m',
      kind: 'patch',
      category: 'cat6a',
      plugs: ['rj45', 'rj45'],
      lengthM: 2,
      colour: '#2a6fdb',
    },
    'cat6a-5m': {
      id: 'cat6a-5m',
      name: 'Cat6A 5 m',
      kind: 'patch',
      category: 'cat6a',
      plugs: ['rj45', 'rj45'],
      lengthM: 5,
      colour: '#2a6fdb',
    },
    'cat6-2m': {
      id: 'cat6-2m',
      name: 'Cat6 2 m',
      kind: 'patch',
      category: 'cat6',
      plugs: ['rj45', 'rj45'],
      lengthM: 2,
      colour: '#d9c21e',
    },
    'power-1m': {
      id: 'power-1m',
      name: 'Power cord C13-C14 1 m',
      kind: 'power',
      plugs: ['c13', 'c14'],
      lengthM: 1,
      colour: '#111',
    },
    'power-2m': {
      id: 'power-2m',
      name: 'Power cord C13-C14 2 m',
      kind: 'power',
      plugs: ['c13', 'c14'],
      lengthM: 2,
      colour: '#111',
    },
  },
  railKits: { 't-rails-2u': { id: 't-rails-2u', name: '2U rail kit', heightU: 2 } },
};

export const testLayout: Layout = {
  racks: {
    R1: { id: 'R1', row: 'ROW', x: 0, z: 0, widthM: 0.6, depthM: 1.2, heightU: 42, baseM: 0.1 },
    R2: { id: 'R2', row: 'ROW', x: 0.6, z: 0, widthM: 0.6, depthM: 1.2, heightU: 42, baseM: 0.1 },
  },
  rows: { ROW: { id: 'ROW', room: 'HALL', racks: ['R1', 'R2'], trayM: 2.4 } },
};

/** A two-rack world: switch + panel in R1, panel + empty rails slot in R2, a server on the cart. */
export function makeTestEngine(seed = 42): Engine {
  const e = Engine.create({ catalogue: testCatalogue, layout: testLayout }, seed);
  e.setup.addDevice({
    id: 'sw1',
    model: 't-switch',
    location: { kind: 'rack', rack: 'R1', u: 42, side: 'rear' },
    powerButton: true,
  });
  e.setup.addDevice({
    id: 'pp1',
    model: 't-panel',
    location: { kind: 'rack', rack: 'R1', u: 41, side: 'rear' },
  });
  e.setup.addDevice({
    id: 'pp2',
    model: 't-panel',
    location: { kind: 'rack', rack: 'R2', u: 42, side: 'rear' },
  });
  e.setup.addDevice({ id: 'srv1', model: 't-server', location: { kind: 'store', place: 'cart' } });
  e.setup.addDevice({
    id: 'pduA',
    model: 't-pdu',
    location: { kind: 'zero-u', rack: 'R2', position: 'left' },
    feed: 'A',
  });
  e.setup.addDevice({
    id: 'pduB',
    model: 't-pdu',
    location: { kind: 'zero-u', rack: 'R2', position: 'right' },
    feed: 'B',
  });
  for (let i = 1; i <= 4; i++) {
    const p = `P${String(i).padStart(2, '0')}`;
    e.setup.addPermanentLink(`pp2:${p}`, `pp1:${p}`, 6, 'cat6a');
  }
  e.setup.done();
  return e;
}

/**
 * A powered, cabled network for layer 1–3 tests:
 * - R1: switch sw1 (VLAN 1 address 10.0.0.1/24) at U42, panel pp1 at U41, server srv2 at U10
 *   cabled straight to sw1 Ethernet1/1, PDUs A and B.
 * - R2: panel pp2 at U42, server srv1 at U20 cabled through pp2 P01 → permanent link →
 *   pp1 P01 → sw1 Ethernet1/2, PDUs A and B.
 * Every device has one PSU on each feed.
 */
export function makeNetworkEngine(seed = 42, opts: { splitPairOnSrv2?: boolean } = {}): Engine {
  const e = Engine.create({ catalogue: testCatalogue, layout: testLayout }, seed);
  const s = e.setup;
  for (const rack of ['R1', 'R2']) {
    const r = rack.toLowerCase();
    s.addDevice({
      id: `${r}-pdu-a`,
      model: 't-pdu',
      location: { kind: 'zero-u', rack, position: 'left' },
      feed: 'A',
    });
    s.addDevice({
      id: `${r}-pdu-b`,
      model: 't-pdu',
      location: { kind: 'zero-u', rack, position: 'right' },
      feed: 'B',
    });
  }
  s.addDevice({
    id: 'sw1',
    model: 't-switch',
    location: { kind: 'rack', rack: 'R1', u: 42, side: 'rear' },
    powerButton: true,
    ips: [{ iface: 'Vlan1', addr: '10.0.0.1', prefix: 24 }],
  });
  s.addDevice({
    id: 'pp1',
    model: 't-panel',
    location: { kind: 'rack', rack: 'R1', u: 41, side: 'rear' },
  });
  s.addDevice({
    id: 'pp2',
    model: 't-panel',
    location: { kind: 'rack', rack: 'R2', u: 42, side: 'rear' },
  });
  s.addRails('R1', 10, 't-rails-2u');
  s.addRails('R2', 20, 't-rails-2u');
  s.addDevice({
    id: 'srv2',
    model: 't-server',
    location: { kind: 'rack', rack: 'R1', u: 10, side: 'front' },
    powerButton: true,
    ips: [{ iface: 'eth0', addr: '10.0.0.12', prefix: 24 }],
    trafficFps: 200,
  });
  s.addDevice({
    id: 'srv1',
    model: 't-server',
    location: { kind: 'rack', rack: 'R2', u: 20, side: 'front' },
    powerButton: true,
    ips: [{ iface: 'eth0', addr: '10.0.0.11', prefix: 24 }],
  });
  for (let i = 1; i <= 4; i++) {
    const p = `P${String(i).padStart(2, '0')}`;
    s.addPermanentLink(`pp2:${p}`, `pp1:${p}`, 6, 'cat6a');
  }
  const power = (dev: string, rack: string, outlet: number) => {
    const r = rack.toLowerCase();
    // End a is the C13 plug (into the PSU), end b the C14 plug (into the PDU outlet).
    s.addCable({
      id: `pwr-${dev}-a`,
      model: 'power-2m',
      a: `${dev}:PSU1`,
      b: `${r}-pdu-a:OUT${outlet}`,
    });
    s.addCable({
      id: `pwr-${dev}-b`,
      model: 'power-2m',
      a: `${dev}:PSU2`,
      b: `${r}-pdu-b:OUT${outlet}`,
    });
  };
  power('sw1', 'R1', 1);
  power('srv2', 'R1', 2);
  power('srv1', 'R2', 1);
  s.addCable({
    id: 'lead-srv2',
    model: 'cat6a-5m',
    a: 'srv2:eth0',
    b: 'sw1:Ethernet1/1',
    fault: opts.splitPairOnSrv2 ? { kind: 'split-pair' } : null,
  });
  s.addCable({ id: 'lead-srv1', model: 'cat6a-5m', a: 'srv1:eth0', b: 'pp2:P01' });
  s.addCable({ id: 'lead-sw1', model: 'cat6a-1m', a: 'pp1:P01', b: 'sw1:Ethernet1/2' });
  s.done();
  return e;
}
