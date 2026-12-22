import { defineMission, type CheckInput as Check } from '../../schema';
import { afterManagement } from './states';

const UPLINKS = ['a01-sw1:Ethernet1/49', 'a02-sw1:Ethernet1/49'] as const;
const LISTED = [20, 30, 40, 99];

/** One check per server port: the customer's VLAN, and nothing else. */
const port = (
  id: string,
  ref: string,
  vlan: number,
  server: string,
  customer: string,
  where: string,
): Check => ({
  id,
  type: 'accessVlan',
  port: ref,
  vlan,
  weight: 8,
  task: `Put ${server} in VLAN ${String(vlan)} (${customer})`,
  hints: [
    'Each customer’s servers go in that customer’s VLAN, and only there.',
    `${server} is on ${where}.`,
    `On that switch, in configuration mode: "interface ${where.split(' ')[1] ?? ''}", "switchport access vlan ${String(vlan)}".`,
  ],
  debrief: {
    pass: `${server} is in ${customer}’s VLAN.`,
    fail: `${server} was not in VLAN ${String(vlan)}.`,
  },
});

export default defineMission({
  id: '3.2',
  act: 3,
  title: 'Three tenants',
  summary:
    'Three customers share two switches. Give each one a VLAN, so none of them can see the others.',
  objectives: ['2.2', '4.3'],
  codex: 'vlans-and-trunks',
  briefing: {
    ticket: 'CHG-3202',
    from: 'shift-lead',
    customer: 'accounting',
    context:
      'Marula Ledger and Tolbos Freight have moved into Hall A next to Sunveld. Today every server port is still in VLAN 1, so all three customers share one network. The site’s VLAN plan gives Sunveld VLAN 20, Marula VLAN 30 and Tolbos VLAN 40.',
    task: 'Create the three VLANs on both switches and put each server’s port in its customer’s VLAN. The uplink trunk must carry those three and the management VLAN 99, and nothing else. Prove that each customer’s two servers still reach each other, and save both switches.',
  },
  scenario: {
    site: 'jnb1',
    seed: 3202,
    setup: afterManagement,
    belt: ['tablet', 'laptop'],
    mentor: [
      {
        on: '^command a0[12]-sw1 switchport trunk allowed vlan',
        say: 'Lerato: “Before you trim a trunk, ask what you manage the switch through. Leave VLAN 99 off and you lock yourself out.”',
      },
    ],
  },
  checks: [
    port('srv-01', 'a01-sw1:Ethernet1/1', 20, 'srv-01', 'Sunveld', 'A01-SW1 Ethernet1/1'),
    port('srv-02', 'a02-sw1:Ethernet1/5', 20, 'srv-02', 'Sunveld', 'A02-SW1 Ethernet1/5'),
    port('led-01', 'a01-sw1:Ethernet1/10', 30, 'led-01', 'Marula', 'A01-SW1 Ethernet1/10'),
    port('led-02', 'a02-sw1:Ethernet1/10', 30, 'led-02', 'Marula', 'A02-SW1 Ethernet1/10'),
    port('frt-01', 'a02-sw1:Ethernet1/20', 40, 'frt-01', 'Tolbos', 'A02-SW1 Ethernet1/20'),
    ...UPLINKS.map((ref, i): Check => ({
      id: i === 0 ? 'trunk-a01' : 'trunk-a02',
      type: 'trunkCarries',
      port: ref,
      vlans: LISTED,
      only: true,
      weight: 10,
      task: `Carry only VLANs 20, 30, 40 and 99 on ${i === 0 ? 'A01-SW1' : 'A02-SW1'}’s uplink`,
      hints: [
        'A trunk carries every VLAN unless you list the ones it may carry.',
        'Tolbos has no servers in A01 yet, but the plan says the trunk carries VLAN 40 for them.',
        `On ${i === 0 ? 'A01-SW1' : 'A02-SW1'}: "interface ethernet 1/49", "switchport trunk allowed vlan 20,30,40,99". The VLANs must exist on the switch too.`,
      ],
      debrief: {
        pass: 'The trunk carries the customers’ VLANs and management, nothing more.',
        fail: 'The trunk was missing a listed VLAN, or carried one that isn’t in the plan.',
      },
    })),
    {
      id: 'sunveld',
      type: 'pingSucceeds',
      from: 'srv-01',
      to: '10.20.0.12',
      minReplies: 3,
      weight: 8,
      task: 'Sunveld’s servers still reach each other',
      hints: [
        'srv-01 is in A01 and srv-02 in A02: their traffic crosses the trunk.',
        'Both ends of the trunk must carry VLAN 20.',
        'From srv-01, run "ping 10.20.0.12".',
      ],
      debrief: {
        pass: 'Sunveld’s two servers reach each other across the trunk.',
        fail: 'srv-01 couldn’t reach srv-02.',
      },
    },
    {
      id: 'marula',
      type: 'pingSucceeds',
      from: 'led-01',
      to: '10.30.0.12',
      minReplies: 3,
      weight: 8,
      task: 'Marula’s servers still reach each other',
      hints: [
        'The two Marula servers are in different racks.',
        'VLAN 30 must exist on both switches and cross the trunk.',
        'From led-01, run "ping 10.30.0.12".',
      ],
      debrief: {
        pass: 'Marula’s two servers reach each other across the trunk.',
        fail: 'led-01 couldn’t reach led-02.',
      },
    },
    {
      id: 'managed',
      type: 'sshWorks',
      from: 'jump-01',
      to: 'a02-sw1',
      weight: 4,
      task: 'Keep the NOC’s way in to A02-SW1',
      hints: [
        'The NOC reaches A02-SW1 across the same trunk.',
        'VLAN 99 has to stay on the trunk.',
        'Add 99 to the allowed list on both ends of the uplink.',
      ],
      debrief: {
        pass: 'The NOC can still reach A02-SW1 over the management VLAN.',
        fail: 'jump-01 could no longer reach A02-SW1: VLAN 99 didn’t cross the trunk.',
      },
    },
    ...(['a01-sw1', 'a02-sw1'] as const).map((device): Check => ({
      id: `saved-${device.slice(0, 3)}`,
      type: 'configSaved',
      device,
      weight: 2,
      category: 'tidiness',
      task: `Save ${device.toUpperCase()}`,
      hints: [
        'A restart would undo unsaved changes.',
        'Save on each switch you changed.',
        'In privileged mode, run "write memory".',
      ],
      debrief: {
        pass: `${device.toUpperCase()}’s configuration is saved.`,
        fail: `${device.toUpperCase()} had unsaved changes.`,
      },
    })),
  ],
  quiz: ['q.3-2.why-vlans', 'q.3-2.access-trunk', 'q.3-2.tagging', 'q.3-2.allowed'],
  debrief: {
    realWorld:
      'Sites keep a VLAN plan: which number belongs to which customer, and which trunks carry it. Trimming every trunk to the VLANs it needs keeps one customer’s broadcasts away from the others and limits how far a mistake can spread.',
  },
  sources: [
    { kind: 'objectives', ref: 'N10-009 objectives 2.2 and 4.3', verify: true },
    { kind: 'standard', ref: 'IEEE 802.1Q (VLAN tagging)', verify: true },
  ],
});
