import { defineMission } from '../../schema';
import { afterTenants } from './states';

const SECOND = 'a02-sw1:Ethernet1/6';

export default defineMission({
  id: '3.4',
  act: 3,
  title: 'Two is one',
  summary:
    'One lead is one failure away from an outage. Give a server two, working as one, and prove it survives losing either.',
  objectives: ['2.2', '3.3'],
  codex: 'link-aggregation',
  briefing: {
    ticket: 'CHG-3404',
    from: 'shift-lead',
    customer: 'retailer',
    context:
      'Sunveld’s srv-02 runs their tills, and it hangs off one lead to A02-SW1 Ethernet1/5. Their admin has already set up a bond (bond0) on eth0 and eth1, using LACP. eth1 has no lead yet.',
    task: 'Patch srv-02’s eth1 to A02-SW1 Ethernet1/6 with a labelled lead. Put both switch ports in one LACP group in Sunveld’s VLAN 20, and check that both members are active. Then pull one lead while you ping srv-02 from srv-01, plug it back, and save the switch.',
  },
  scenario: {
    site: 'jnb1',
    seed: 3404,
    setup: [
      ...afterTenants,
      {
        op: 'address',
        device: 'srv-02',
        ip: { iface: 'bond0', addr: '10.20.0.12', prefix: 24 },
      },
      { op: 'bond', device: 'srv-02', name: 'bond0', members: ['eth0', 'eth1'] },
    ],
    belt: ['tablet', 'laptop', 'label-maker'],
    mentor: [
      {
        on: '^command srv-02 cat /proc/net/bonding/bond0$',
        say: 'Lerato: “‘LACP partner: none’ means the switch isn’t answering in LACP yet. The bond works, but on one lead only.”',
      },
    ],
  },
  checks: [
    {
      id: 'lead',
      type: 'linkUp',
      port: SECOND,
      weight: 10,
      task: 'Patch eth1 to A02-SW1 Ethernet1/6',
      hints: [
        'srv-02’s network ports are at the back.',
        'A 2 m lead reaches from U20 to the switch at U41.',
        'Take a 2 m Cat6A lead from the cart and plug it between srv-02 eth1 and A02-SW1 Ethernet1/6.',
      ],
      debrief: { pass: 'The second lead is in and up.', fail: 'Ethernet1/6 had no working link.' },
    },
    {
      id: 'vlan',
      type: 'accessVlan',
      port: SECOND,
      vlan: 20,
      weight: 10,
      task: 'Put the new port in Sunveld’s VLAN 20',
      hints: [
        'Members of a group must match.',
        'Set the VLAN on the group, and it reaches every member.',
        'On A02-SW1: "interface port-channel 1", "switchport access vlan 20" (once the group exists).',
      ],
      debrief: {
        pass: 'Both members are in Sunveld’s VLAN.',
        fail: 'Ethernet1/6 wasn’t in VLAN 20.',
      },
    },
    {
      id: 'bond',
      type: 'bondUp',
      device: 'srv-02',
      members: 2,
      weight: 25,
      task: 'Get both members of the bond active',
      hints: [
        'The server is ready; the switch needs to agree.',
        'Both switch ports go in the same group, in LACP active mode.',
        'On A02-SW1, for Ethernet1/5 and Ethernet1/6: "interface ethernet 1/5", "channel-group 1 mode active", and the same for 1/6.',
      ],
      debrief: {
        pass: 'The bond runs on both leads, as one link.',
        fail: 'The bond wasn’t running on both members.',
      },
    },
    {
      id: 'failover',
      type: 'happened',
      evidence: [
        '^action unplug (srv-02:eth[01]|a02-sw1:Ethernet1/[56])$',
        '^command srv-01 ping .*10\\.20\\.0\\.12',
      ],
      weight: 20,
      task: 'Pull one lead while you ping srv-02',
      hints: [
        'A bond is only worth having if it survives losing a member.',
        'Unplug one of the two leads, then ping across.',
        'Unplug the lead at A02-SW1 Ethernet1/6, then from srv-01 run "ping -c 4 10.20.0.12".',
      ],
      debrief: {
        pass: 'You proved srv-02 stays reachable with a lead out.',
        fail: 'You didn’t test the bond with a lead pulled.',
      },
    },
    {
      id: 'back',
      type: 'pingSucceeds',
      from: 'srv-01',
      to: '10.20.0.12',
      minReplies: 3,
      weight: 10,
      task: 'Leave srv-02 reachable',
      hints: [
        'Put back what you pulled.',
        'Plug the lead back in where it was.',
        'Plug the lead back into A02-SW1 Ethernet1/6.',
      ],
      debrief: { pass: 'srv-02 answers.', fail: 'srv-01 couldn’t reach srv-02 at the end.' },
    },
    {
      id: 'saved',
      type: 'configSaved',
      device: 'a02-sw1',
      weight: 15,
      task: 'Save A02-SW1',
      hints: [
        'The group only exists until the switch restarts.',
        'Save the running configuration.',
        'In privileged mode, run "write memory".',
      ],
      debrief: {
        pass: 'A02-SW1 will keep the group after a restart.',
        fail: 'A02-SW1 had unsaved changes.',
      },
    },
    {
      id: 'labelled',
      type: 'channelLabelled',
      port: SECOND,
      weight: 10,
      category: 'tidiness',
      task: 'Label both ends of the new lead',
      hints: [
        'Use the site scheme: where each end goes.',
        'The other lead says "A02-U20-ETH0 / A02-U41-ETH1-5".',
        'Print "A02-U20-ETH1 / A02-U41-ETH1-6" and put it on both ends.',
      ],
      debrief: {
        pass: 'The new lead is labelled at both ends.',
        fail: 'The new lead wasn’t labelled at both ends.',
      },
    },
  ],
  quiz: ['q.3-4.lacp', 'q.3-4.speed', 'q.3-4.match', 'q.3-4.redundancy'],
  debrief: {
    realWorld:
      'Important servers usually go further: one lead to each of two switches, which work as a pair, so even a whole switch can fail. The test you just did, pulling a lead on purpose while watching, is how teams prove a design before they trust it.',
  },
  sources: [
    { kind: 'objectives', ref: 'N10-009 objectives 2.2 and 3.3', verify: true },
    { kind: 'standard', ref: 'IEEE 802.1AX (link aggregation, LACP)', verify: true },
  ],
});
