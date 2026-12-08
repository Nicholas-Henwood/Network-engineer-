/**
 * JNB1 "Kestrel Park" campus (fictional), Midrand.
 * World units are metres. Racks in Row A face +z: the cold aisle is on the +z side,
 * the hot aisle on the -z side.
 */
import type { SetupOp, Site } from '../schema';

const RACK_W = 0.6;
const RACK_D = 1.2;

const rowARacks = ['A01', 'A02', 'A03', 'A04', 'A05', 'A06'];

function rackLayout(id: string, i: number) {
  return {
    id,
    row: 'A',
    x: -1.5 + i * RACK_W,
    z: 0,
    widthM: RACK_W,
    depthM: RACK_D,
    heightU: 42,
    baseM: 0.1,
  };
}

/** Both A-side and B-side PDUs for a rack. */
function pdus(rack: string): SetupOp[] {
  const r = rack.toLowerCase();
  return [
    {
      op: 'device',
      id: `${r}-pdu-a`,
      model: 'kx-pdu-16a',
      hostname: `${rack}-PDU-A`,
      location: { kind: 'zero-u', rack, position: 'left' },
      feed: 'A',
    },
    {
      op: 'device',
      id: `${r}-pdu-b`,
      model: 'kx-pdu-16a',
      hostname: `${rack}-PDU-B`,
      location: { kind: 'zero-u', rack, position: 'right' },
      feed: 'B',
    },
  ];
}

const permanentLinks: SetupOp[] = Array.from({ length: 24 }, (_, i) => {
  const p = `P${String(i + 1).padStart(2, '0')}`;
  return {
    op: 'permanentLink',
    a: `a02-pp1:${p}`,
    b: `a01-pp1:${p}`,
    lengthM: 6,
    category: 'cat6a',
  };
});

/** Hall A as it stands at the start of Act 1. */
const base: SetupOp[] = [
  // Rack A01: top-of-rack switch, patch panel, existing server srv-01.
  {
    op: 'device',
    id: 'a01-sw1',
    model: 'kx-tor-48t',
    hostname: 'A01-SW1',
    location: { kind: 'rack', rack: 'A01', u: 42, side: 'rear' },
    powerButton: true,
    ips: [{ iface: 'Vlan1', addr: '10.20.0.2', prefix: 24 }],
  },
  {
    op: 'device',
    id: 'a01-pp1',
    model: 'kx-pp-24a',
    hostname: 'A01-PP1',
    location: { kind: 'rack', rack: 'A01', u: 41, side: 'rear' },
  },
  { op: 'rails', rack: 'A01', u: 20, kit: 'kx-rails-2u' },
  {
    op: 'device',
    id: 'srv-01',
    model: 'kx-srv-2u',
    hostname: 'srv-01',
    location: { kind: 'rack', rack: 'A01', u: 20, side: 'front' },
    powerButton: true,
    ips: [{ iface: 'eth0', addr: '10.20.0.11', prefix: 24 }],
    trafficFps: 400,
  },
  ...pdus('A01'),
  { op: 'cable', id: 'pwr-sw1-a', model: 'power-2m', a: 'a01-sw1:PSU1', b: 'a01-pdu-a:OUT12' },
  { op: 'cable', id: 'pwr-sw1-b', model: 'power-2m', a: 'a01-sw1:PSU2', b: 'a01-pdu-b:OUT12' },
  { op: 'cable', id: 'pwr-srv01-a', model: 'power-2m', a: 'srv-01:PSU1', b: 'a01-pdu-a:OUT06' },
  { op: 'cable', id: 'pwr-srv01-b', model: 'power-2m', a: 'srv-01:PSU2', b: 'a01-pdu-b:OUT06' },
  // srv-01's network lead to the switch, labelled to the site scheme.
  { op: 'cable', id: 'lead-srv01', model: 'cat6a-2m', a: 'srv-01:eth0', b: 'a01-sw1:Ethernet1/1' },
  ...(['a', 'b'] as const).map((end): SetupOp => ({
    op: 'label',
    text: 'A01-U20-ETH0 / A01-U42-ETH1-1',
    on: { kind: 'cable-end', cable: 'lead-srv01', end },
  })),
  { op: 'label', text: 'A01-U20 SRV-01', on: { kind: 'device', device: 'srv-01' } },
  // Rack A02: patch panel linked to A01 through the overhead tray; space for srv-02.
  {
    op: 'device',
    id: 'a02-pp1',
    model: 'kx-pp-24a',
    hostname: 'A02-PP1',
    location: { kind: 'rack', rack: 'A02', u: 42, side: 'rear' },
  },
  ...pdus('A02'),
  ...permanentLinks,
  // The new server waits on the cart.
  {
    op: 'device',
    id: 'srv-02',
    model: 'kx-srv-2u',
    hostname: 'srv-02',
    location: { kind: 'store', place: 'cart-1' },
    ips: [{ iface: 'eth0', addr: '10.20.0.12', prefix: 24 }],
  },
];

export const jnb1: Site = {
  id: 'jnb1',
  name: 'JNB1 "Kestrel Park", Midrand',
  campus: {
    width: 120,
    depth: 80,
    buildings: [
      {
        id: 'hall-a',
        name: 'Data Hall A',
        kind: 'data-hall',
        x: 0,
        z: 0,
        w: 26,
        d: 18,
        height: 7,
        room: 'hall-a',
      },
      {
        id: 'hall-b',
        name: 'Data Hall B',
        kind: 'data-hall',
        x: 32,
        z: 0,
        w: 26,
        d: 18,
        height: 7,
        opensInAct: 3,
      },
      {
        id: 'plant',
        name: 'Plant room',
        kind: 'plant',
        x: 0,
        z: -22,
        w: 26,
        d: 12,
        height: 6,
        opensInAct: 0,
      },
      {
        id: 'noc',
        name: 'NOC and offices',
        kind: 'noc',
        x: -30,
        z: 4,
        w: 18,
        d: 14,
        height: 9,
        opensInAct: 0,
      },
      {
        id: 'security',
        name: 'Security and mantrap',
        kind: 'security',
        x: -30,
        z: 20,
        w: 10,
        d: 8,
        height: 4,
        opensInAct: 0,
      },
      {
        id: 'loading',
        name: 'Loading bay',
        kind: 'loading',
        x: 0,
        z: 20,
        w: 16,
        d: 8,
        height: 6,
        opensInAct: 0,
      },
    ],
  },
  rooms: [
    {
      id: 'hall-a',
      name: 'Data Hall A',
      building: 'hall-a',
      x: 0,
      z: 0,
      w: 24,
      d: 16,
      coldAisles: [{ x: 0, z: 1.2, w: 6.4, d: 1.2 }],
      hotAisles: [{ x: 0, z: -1.2, w: 6.4, d: 1.2 }],
      cart: { id: 'cart-1', parked: { x: -6.5, z: 3.2 } },
      shelf: { x: -9.5, z: -5.5 },
      door: { x: -12, z: 1.2 },
    },
  ],
  layout: {
    racks: Object.fromEntries(rowARacks.map((id, i) => [id, rackLayout(id, i)])),
    rows: { A: { id: 'A', room: 'hall-a', racks: rowARacks, trayM: 2.5 } },
  },
  lockedRacks: ['A03', 'A04', 'A05', 'A06'],
  base,
  stock: ['cat6a-0_5m', 'cat6a-1m', 'cat6a-2m', 'cat6a-3m', 'cat6a-5m', 'power-1m', 'power-2m'],
};

/** Hall A rack IDs that the player may work on. */
export const openRacks = ['A01', 'A02'];
