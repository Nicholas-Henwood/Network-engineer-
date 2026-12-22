/**
 * Act 3 start states. Hall A after Act 2, with three customers moving in:
 *
 * - Sunveld Outfitters (the retailer): srv-01 in A01 and srv-02 in A02, 10.20.0.0/24.
 * - Marula Ledger: led-01 in A01 and led-02 in A02, 10.30.0.0/24.
 * - Tolbos Freight: frt-01 in A02, 10.40.0.0/24.
 *
 * Switches are managed on VLAN 99, from the NOC's jump host jump-01 (10.99.0.10) in A01.
 * There is no router in the hall, so a device only reaches others in its own network.
 */
import type { ConfigChange, SetupOp } from '../../schema';
import { afterRacking } from '../act-1/states';
import { fibrePlant, secondSwitch, uplink } from '../act-2/states';

export const MGMT_VLAN = 99;
/** Each customer's VLAN, named as the site's VLAN plan names it. */
export const TENANTS = [
  { vlan: 20, name: 'SUNVELD' },
  { vlan: 30, name: 'MARULA' },
  { vlan: 40, name: 'TOLBOS' },
] as const;
/** The local user both switches are managed with. A training password, set by the scenario. */
export const OPS_USER = { name: 'kestrel-ops', secret: 'training-only-01' };

const bothEnds = (cable: string, text: string): SetupOp[] =>
  (['a', 'b'] as const).map((end) => ({
    op: 'label',
    text,
    on: { kind: 'cable-end', cable, end },
  }));

/** A 2U server on rails at the front of a rack, on both feeds, with a lead to its switch. */
function server(
  id: string,
  rack: 'A01' | 'A02',
  u: number,
  addr: string,
  port: string,
  outlet: string,
): SetupOp[] {
  const r = rack.toLowerCase();
  const swU = rack === 'A01' ? 42 : 41;
  const swPort = port.split(':')[1]?.replace('Ethernet1/', '') ?? '';
  return [
    { op: 'rails', rack, u, kit: 'kx-rails-2u' },
    {
      op: 'device',
      id,
      model: 'kx-srv-2u',
      hostname: id,
      location: { kind: 'rack', rack, u, side: 'front' },
      powerButton: true,
      ips: [{ iface: 'eth0', addr, prefix: 24 }],
    },
    { op: 'cable', model: 'power-2m', a: `${id}:PSU1`, b: `${r}-pdu-a:${outlet}` },
    { op: 'cable', model: 'power-2m', a: `${id}:PSU2`, b: `${r}-pdu-b:${outlet}` },
    { op: 'label', text: `${rack}-U${u} ${id.toUpperCase()}`, on: { kind: 'device', device: id } },
    { op: 'cable', id: `lead-${id}`, model: 'cat6a-2m', a: `${id}:eth0`, b: port },
    ...bothEnds(`lead-${id}`, `${rack}-U${u}-ETH0 / ${rack}-U${swU}-ETH1-${swPort}`),
  ];
}

/** The servers, and srv-02 moved from A01-SW1 to its own rack's switch. */
const servers: SetupOp[] = [
  { op: 'cable', id: 'lead-srv02', model: 'cat6a-2m', a: 'srv-02:eth0', b: 'a02-sw1:Ethernet1/5' },
  ...bothEnds('lead-srv02', 'A02-U20-ETH0 / A02-U41-ETH1-5'),
  ...server('jump-01', 'A01', 16, '10.99.0.10', 'a01-sw1:Ethernet1/48', 'OUT05'),
  ...server('led-01', 'A01', 18, '10.30.0.11', 'a01-sw1:Ethernet1/10', 'OUT04'),
  ...server('led-02', 'A02', 18, '10.30.0.12', 'a02-sw1:Ethernet1/10', 'OUT04'),
  ...server('frt-01', 'A02', 16, '10.40.0.11', 'a02-sw1:Ethernet1/20', 'OUT05'),
];

/** What the managed switches share: the management VLAN, the uplink as a trunk, the user, SSH. */
function managed(addr: string): ConfigChange[] {
  return [
    { kind: 'vlan', vlan: MGMT_VLAN, name: 'MGMT' },
    { kind: 'address', vlan: MGMT_VLAN, addr, prefix: 24 },
    { kind: 'switchport', port: 'Ethernet1/49', set: { mode: 'trunk' } },
    { kind: 'user', ...OPS_USER },
    { kind: 'keys' },
    { kind: 'ssh', on: true },
  ];
}

const a01Managed: SetupOp = {
  op: 'configure',
  device: 'a01-sw1',
  changes: [
    ...managed('10.99.0.2'),
    { kind: 'switchport', port: 'Ethernet1/48', set: { access: MGMT_VLAN } },
  ],
};

/** Mission 3.1 starts here: A02-SW1 is new, straight out of the box. */
export const newSwitch: SetupOp[] = [
  ...afterRacking,
  ...fibrePlant,
  ...secondSwitch(true),
  ...uplink(49, 1),
  ...servers,
  a01Managed,
];

/** After Mission 3.1: A02-SW1 named, on the management VLAN, with SSH. */
export const afterManagement: SetupOp[] = [
  ...afterRacking,
  ...fibrePlant,
  ...secondSwitch(),
  ...uplink(49, 1),
  ...servers,
  a01Managed,
  { op: 'configure', device: 'a02-sw1', changes: managed('10.99.0.3') },
];

const tenantPorts = {
  'a01-sw1': [
    ['Ethernet1/1', 20],
    ['Ethernet1/10', 30],
  ],
  'a02-sw1': [
    ['Ethernet1/5', 20],
    ['Ethernet1/10', 30],
    ['Ethernet1/20', 40],
  ],
} as const;

/** After Mission 3.2: a VLAN per customer, their ports in it, and a trunk that carries only them. */
export const afterTenants: SetupOp[] = [
  ...afterManagement,
  ...(['a01-sw1', 'a02-sw1'] as const).map((device): SetupOp => ({
    op: 'configure',
    device,
    changes: [
      ...TENANTS.map((t): ConfigChange => ({ kind: 'vlan', vlan: t.vlan, name: t.name })),
      ...tenantPorts[device].map(([port, vlan]): ConfigChange => ({
        kind: 'switchport',
        port,
        set: { access: vlan },
      })),
      {
        kind: 'switchport',
        port: 'Ethernet1/49',
        set: { allowed: [...TENANTS.map((t) => t.vlan), MGMT_VLAN] },
      },
    ],
  })),
];
