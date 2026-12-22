/**
 * Review shifts: short jobs that bring back a skill from an earlier mission, in a new place.
 * No lesson and no quiz; a time box instead. Each one opens once its mission is finished.
 */
import { defineReview, type ReviewInput } from '../schema';
import { blanks } from '../missions/act-0/states';
import { afterPatching, afterRacking } from '../missions/act-1/states';
import { afterUplink, uplink } from '../missions/act-2/states';
import { afterTenants } from '../missions/act-3/states';

const objectives = (ids: string) =>
  ({ kind: 'objectives', ref: `N10-009 objectives ${ids}`, verify: true }) as const;

const hotSwap = defineReview({
  id: 'review-hot-swap',
  after: '0.2',
  title: 'Night shift: a second power supply',
  summary: 'Another server has lost a power supply. Swap it safely, without a shutdown.',
  objectives: ['2.4', '4.1'],
  codex: 'safe-hands',
  briefing: {
    ticket: 'INC-R021',
    from: 'noc',
    customer: 'retailer',
    context:
      'srv-02 in A02 reports PSU 1 failed. It is running on PSU 2. A spare is in its bay already.',
    task: 'Swap the failed supply the safe way, and leave srv-02 on both feeds again.',
  },
  scenario: {
    site: 'jnb1',
    seed: 9021,
    setup: [
      ...afterRacking,
      { op: 'inject', fault: { kind: 'failed-psu', device: 'srv-02', psu: 1 } },
    ],
    belt: ['tablet', 'esd-strap'],
  },
  minutes: 8,
  checks: [
    {
      id: 'strap',
      type: 'methodBefore',
      evidence: ['^action strap on$'],
      before: '^action swapPsu srv-02',
      weight: 30,
      task: 'Put on the wrist strap first',
      hints: [
        'Static can damage the parts you touch.',
        'The strap is on your belt.',
        'Put on the ESD strap before you swap the supply.',
      ],
      debrief: {
        pass: 'You were earthed before you touched the new part.',
        fail: 'You handled the part without the strap.',
      },
    },
    {
      id: 'swapped',
      type: 'faultCleared',
      fault: { kind: 'failed-psu', device: 'srv-02', psu: 1 },
      weight: 40,
      task: 'Replace the failed supply',
      hints: [
        'The failed one is PSU 1.',
        'Its cord must come out before it does.',
        'In A02 (rear), unplug PSU 1’s cord, swap the supply, and plug the cord back in.',
      ],
      debrief: { pass: 'The failed supply is replaced.', fail: 'PSU 1 was still the failed one.' },
    },
    {
      id: 'feeds',
      type: 'psusOnDistinctFeeds',
      device: 'srv-02',
      weight: 30,
      task: 'Leave srv-02 on both feeds',
      hints: [
        'Each supply goes to a different PDU.',
        'PSU 1 belongs on PDU A.',
        'Plug PSU 1’s cord back into A02-PDU-A OUT06.',
      ],
      debrief: {
        pass: 'srv-02 is on both feeds again.',
        fail: 'srv-02 wasn’t on two different feeds.',
      },
    },
  ],
  debrief: {
    realWorld:
      'Hot-swappable supplies are designed to be changed with the server running, but only one at a time: check the other one is healthy before you pull anything.',
  },
  sources: [objectives('2.4 and 4.1')],
});

const blanking = defineReview({
  id: 'review-blanking',
  after: '0.4',
  title: 'Warm rack',
  summary: 'A rack inlet is running warm. Find where the hot air is getting back in.',
  objectives: ['2.4', '3.2'],
  codex: 'hot-and-cold',
  briefing: {
    ticket: 'INC-R041',
    from: 'noc',
    customer: 'operator',
    context:
      'The A01 inlet sensor is above its limit. Nothing new was installed, but someone worked in the rack yesterday.',
    task: 'Find the cause, fix it, and show the inlet back under 21 °C.',
  },
  scenario: {
    site: 'jnb1',
    seed: 9041,
    setup: [
      ...blanks('A01', 1, 19),
      ...blanks('A01', 22, 40),
      { op: 'inject', fault: { kind: 'missing-blank', device: 'a01-blank-u30', place: 'cart-1' } },
    ],
    belt: ['tablet'],
  },
  minutes: 10,
  checks: [
    {
      id: 'look',
      type: 'methodBefore',
      evidence: ['^action overlay air$'],
      before: '^action mount ',
      weight: 30,
      task: 'Look at the airflow before you change anything',
      hints: [
        'The tablet can show the air.',
        'Turn on the airflow overlay.',
        'Use the overlay button, then look at A01’s front.',
      ],
      debrief: {
        pass: 'You saw where the hot air came back before you acted.',
        fail: 'You changed the rack before looking at the airflow.',
      },
    },
    {
      id: 'gap',
      type: 'faultCleared',
      fault: { kind: 'missing-blank', device: 'a01-blank-u30', place: 'cart-1' },
      weight: 40,
      task: 'Close the gap in A01',
      hints: [
        'Hot air comes back through an open space in the rack.',
        'The blanking panel is on the cart.',
        'Fit the 8U blank from the cart at A01 U30, front.',
      ],
      debrief: { pass: 'The gap is closed.', fail: 'A01 still had an open gap at the front.' },
    },
    {
      id: 'cool',
      type: 'inletBelow',
      rack: 'A01',
      maxC: 21,
      weight: 30,
      task: 'Bring the A01 inlet below 21 °C',
      hints: [
        'It takes a little while to cool.',
        'Once the gap is closed, the inlet drops.',
        'Check your work after the fix; the game waits for the air to settle.',
      ],
      debrief: { pass: 'The inlet is back in range.', fail: 'The A01 inlet was still too warm.' },
    },
  ],
  debrief: {
    realWorld:
      'Every open U at the front lets hot exhaust round to the inlets. A box of blanks on every cart saves a lot of cooling.',
  },
  sources: [objectives('2.4 and 3.2')],
});

const copper = defineReview({
  id: 'review-copper',
  after: '1.3',
  title: 'Slow again',
  summary: 'Another copper link is damaging frames. Prove it, replace the lead, prove the fix.',
  objectives: ['5.2', '5.5'],
  codex: 'copper-faults',
  briefing: {
    ticket: 'INC-R131',
    from: 'noc',
    customer: 'retailer',
    context:
      'srv-02’s backups keep failing. Its link is up at 10 Gb/s, and the NOC sees CRC errors on A01-SW1 Ethernet1/5.',
    task: 'Find the faulty part from the evidence, replace it with a certified lead, and show the errors have stopped.',
  },
  scenario: {
    site: 'jnb1',
    seed: 9131,
    setup: [
      ...afterRacking,
      ...afterPatching,
      { op: 'fault', cable: 'lead-a01-p05', fault: { kind: 'split-pair' } },
    ],
  },
  minutes: 12,
  checks: [
    {
      id: 'method',
      type: 'methodBefore',
      evidence: ['^command a01-sw1 show interfaces', '^action inspect a01-sw1:Ethernet1/5$'],
      before: '^action unplug ',
      weight: 25,
      task: 'Look at the evidence first',
      hints: [
        'The switch counts the errors.',
        'Look at Ethernet1/5.',
        'Run "show interfaces Ethernet1/5" on A01-SW1 before you unplug anything.',
      ],
      debrief: {
        pass: 'You confirmed the errors before you touched the cabling.',
        fail: 'You unplugged something before looking.',
      },
    },
    {
      id: 'removed',
      type: 'cableOutOfService',
      cable: 'lead-a01-p05',
      weight: 25,
      task: 'Take the faulty lead out of service',
      hints: [
        'Two leads and a permanent link make up this channel.',
        'Test each lead with the certifier.',
        'The short lead between A01-PP1 P05 and Ethernet1/5 has a split pair: bin it.',
      ],
      debrief: { pass: 'The faulty lead is out.', fail: 'The faulty lead was still in use.' },
    },
    {
      id: 'certified',
      type: 'channelLeadsCertified',
      port: 'a01-sw1:Ethernet1/5',
      weight: 25,
      task: 'Certify the replacement',
      hints: [
        'Prove the new lead before it goes in.',
        'Test it with the certifier in your hand.',
        'Take a 0.5 m lead from the cart, test it, then plug it in.',
      ],
      debrief: {
        pass: 'Every lead on the channel passed the certifier.',
        fail: 'A lead on the channel had no passing test.',
      },
    },
    {
      id: 'clean',
      type: 'countersClean',
      port: 'a01-sw1:Ethernet1/5',
      forMs: 60000,
      weight: 25,
      task: 'Show the errors have stopped',
      hints: [
        'The old errors stay in the totals.',
        'Clear them, then watch.',
        'On A01-SW1, run "clear counters ethernet 1/5" in privileged mode.',
      ],
      debrief: {
        pass: 'No new errors appeared.',
        fail: 'The counters weren’t cleared after the fix, or errors kept coming.',
      },
    },
  ],
  debrief: {
    realWorld:
      'A channel has several parts. Testing each one, not just the one you suspect, finds the fault faster and proves the rest.',
  },
  sources: [objectives('5.2 and 5.5')],
});

const dirtyFibre = defineReview({
  id: 'review-dirty-fibre',
  after: '2.2',
  title: 'Errors on the uplink',
  summary: 'The fibre uplink is damaging frames. Inspect, clean and prove it.',
  objectives: ['5.2'],
  codex: 'fibre-cleaning',
  briefing: {
    ticket: 'INC-R221',
    from: 'noc',
    customer: 'operator',
    context:
      'After a contractor moved some leads in A02, the A01–A02 uplink is up but counting errors.',
    task: 'Find the dirty end, clean it, and prove the link is clean.',
  },
  scenario: {
    site: 'jnb1',
    seed: 9221,
    setup: [
      ...afterUplink,
      { op: 'inject', fault: { kind: 'dirty-end', cable: 'fib-a02-49', end: 'b', soil: 'oil' } },
    ],
    belt: ['tablet', 'laptop', 'scope', 'cleaner'],
  },
  minutes: 12,
  checks: [
    {
      id: 'inspected',
      type: 'endsInspected',
      port: 'a01-sw1:Ethernet1/49',
      weight: 40,
      task: 'Inspect every lead end on the link',
      hints: [
        'Scope before you clean.',
        'Each lead has two ends.',
        'Unplug each lead and scope both its ends, cleaning any that fail.',
      ],
      debrief: {
        pass: 'Every lead end on the link passed the scope.',
        fail: 'At least one lead end had no passing inspection.',
      },
    },
    {
      id: 'link',
      type: 'linkUp',
      port: 'a01-sw1:Ethernet1/49',
      minSpeed: 10000,
      weight: 20,
      task: 'Leave the uplink up',
      hints: [
        'Plug everything back in.',
        'Both leads go back where they were.',
        'Plug the leads back in.',
      ],
      debrief: { pass: 'The uplink is up.', fail: 'The uplink wasn’t up at the end.' },
    },
    {
      id: 'clean',
      type: 'countersClean',
      port: 'a01-sw1:Ethernet1/49',
      forMs: 60000,
      weight: 40,
      task: 'Show no new errors appear',
      hints: [
        'The old errors stay in the totals.',
        'Clear them after the fix.',
        'On A01-SW1, run "clear counters ethernet 1/49".',
      ],
      debrief: {
        pass: 'No new errors appeared.',
        fail: 'The counters weren’t cleared, or errors kept coming.',
      },
    },
  ],
  debrief: {
    realWorld:
      'Dirt is the most common cause of fibre trouble, and every time a lead is moved is a chance to pick some up. Inspect before you connect, every time.',
  },
  sources: [objectives('5.2'), { kind: 'standard', ref: 'IEC 61300-3-35', verify: true }],
});

const polarity = defineReview({
  id: 'review-polarity',
  after: '2.3',
  title: 'Dark link',
  summary: 'A new fibre link has light at both lasers and nothing at either receiver.',
  objectives: ['5.2'],
  codex: 'fibre-polarity',
  briefing: {
    ticket: 'CHG-R231',
    from: 'shift-lead',
    customer: 'operator',
    context:
      'A third uplink on Ethernet1/51 through F03 was patched today. It won’t come up, and both transceivers say they are sending.',
    task: 'Find the reversed part and fix it there, then show the link is up.',
  },
  scenario: {
    site: 'jnb1',
    seed: 9231,
    setup: [
      ...afterUplink,
      ...uplink(51, 3),
      {
        op: 'inject',
        fault: { kind: 'polarity', cable: 'fib-a01-51', port: 'a01-sw1:Ethernet1/51' },
      },
    ],
    belt: ['tablet', 'laptop', 'scope', 'cleaner', 'light-meter'],
  },
  minutes: 12,
  checks: [
    {
      id: 'vfl',
      type: 'fibreTested',
      port: 'a01-sw1:Ethernet1/51',
      test: 'vfl',
      weight: 30,
      task: 'Prove the run with the red-light tester',
      hints: [
        'Which fibre does the light come out of? It should be the other one.',
        'Use the light kit: red light in at one switch end, look at the other.',
        'Unplug both switch ends, put the source on one and the meter on the other, and run the red-light test until it passes.',
      ],
      debrief: {
        pass: 'The red-light test shows the light crossing to the right fibre.',
        fail: 'There was no passing red-light test on the run.',
      },
    },
    {
      id: 'fixed',
      type: 'faultCleared',
      fault: { kind: 'polarity', cable: 'fib-a01-51', port: 'a01-sw1:Ethernet1/51' },
      weight: 40,
      task: 'Fix the reversed lead',
      hints: [
        'Fix the part that is wrong, not the nearest one.',
        'One of the two leads is reversed.',
        'Turn the clip over on the A01 lead for Ethernet1/51.',
      ],
      debrief: {
        pass: 'The reversed lead is fixed.',
        fail: 'The reversed lead was still reversed.',
      },
    },
    {
      id: 'link',
      type: 'linkUp',
      port: 'a01-sw1:Ethernet1/51',
      minSpeed: 10000,
      weight: 30,
      task: 'Bring the link up',
      hints: [
        'Plug everything back in.',
        'Both ends back in the switches.',
        'Plug the leads back in.',
      ],
      debrief: { pass: 'The new uplink is up.', fail: 'The new uplink wasn’t up.' },
    },
  ],
  debrief: {
    realWorld:
      'Polarity mistakes are common on new runs. A red-light check before handover catches them while the installer is still on site.',
  },
  sources: [objectives('5.2'), { kind: 'standard', ref: 'ANSI/TIA-568.3-D', verify: true }],
});

const wrongVlan = defineReview({
  id: 'review-wrong-vlan',
  after: '3.2',
  title: 'Can’t see its partner',
  summary: 'One customer server can’t reach the other. Find out why from the switch.',
  objectives: ['2.2', '5.3'],
  codex: 'vlans-and-trunks',
  briefing: {
    ticket: 'INC-R321',
    from: 'noc',
    customer: 'accounting',
    context:
      'Marula Ledger says led-02 can’t reach led-01 since yesterday’s change window. Both servers are up and their links are up.',
    task: 'Find the cause from the switch configuration, fix it, save, and prove the two servers reach each other.',
  },
  scenario: {
    site: 'jnb1',
    seed: 9321,
    setup: [
      ...afterTenants,
      {
        op: 'inject',
        fault: { kind: 'wrong-vlan', port: 'a02-sw1:Ethernet1/10', vlan: 40, right: 30 },
      },
    ],
    belt: ['tablet', 'laptop'],
  },
  minutes: 10,
  checks: [
    {
      id: 'method',
      type: 'methodBefore',
      evidence: ['^command a02-sw1 show (vlan|interfaces|running-config)'],
      before: '^command a02-sw1 switchport access vlan',
      weight: 25,
      task: 'Find the cause before you change it',
      hints: [
        'Which VLAN is led-02’s port in?',
        'The switch can list VLANs and their ports.',
        'On A02-SW1, run "show vlan brief".',
      ],
      debrief: {
        pass: 'You found the wrong VLAN from the switch.',
        fail: 'You changed the port without looking first.',
      },
    },
    {
      id: 'vlan',
      type: 'accessVlan',
      port: 'a02-sw1:Ethernet1/10',
      vlan: 30,
      weight: 35,
      task: 'Put led-02 back in VLAN 30',
      hints: [
        'Marula is VLAN 30.',
        'led-02 is on A02-SW1 Ethernet1/10.',
        '"interface ethernet 1/10", "switchport access vlan 30".',
      ],
      debrief: { pass: 'led-02 is in Marula’s VLAN.', fail: 'led-02 wasn’t in VLAN 30.' },
    },
    {
      id: 'ping',
      type: 'pingSucceeds',
      from: 'led-02',
      to: '10.30.0.11',
      minReplies: 3,
      weight: 25,
      task: 'Prove led-02 reaches led-01',
      hints: ['Test it.', 'Ping from one to the other.', 'From led-02, run "ping 10.30.0.11".'],
      debrief: {
        pass: 'Marula’s servers reach each other.',
        fail: 'led-02 couldn’t reach led-01.',
      },
    },
    {
      id: 'saved',
      type: 'configSaved',
      device: 'a02-sw1',
      weight: 15,
      task: 'Save A02-SW1',
      hints: ['A restart would undo it.', 'Save the running configuration.', '"write memory".'],
      debrief: { pass: 'The fix is saved.', fail: 'A02-SW1 had unsaved changes.' },
    },
  ],
  debrief: {
    realWorld:
      'A port in the wrong VLAN looks perfect from the outside: the link is up and the lights blink. Only the configuration shows it.',
  },
  sources: [objectives('2.2 and 5.3')],
});

const loop = defineReview({
  id: 'review-loop',
  after: '3.3',
  title: 'Storm in A01',
  summary: 'Another loop, another switch. Find it, break it, and make sure spanning tree is on.',
  objectives: ['5.3', '2.2'],
  codex: 'loops-and-stp',
  briefing: {
    ticket: 'INC-R331',
    from: 'noc',
    customer: 'accounting',
    context:
      'Marula’s servers have nearly stopped answering. A01-SW1 has spanning tree off after a firmware update reset it.',
    task: 'Find the loop from the evidence, remove it, turn spanning tree on, and save.',
  },
  scenario: {
    site: 'jnb1',
    seed: 9331,
    setup: [
      ...afterTenants,
      {
        op: 'configure',
        device: 'a01-sw1',
        changes: [
          { kind: 'switchport', port: 'Ethernet1/21', set: { access: 30 } },
          { kind: 'switchport', port: 'Ethernet1/22', set: { access: 30 } },
        ],
      },
      {
        op: 'inject',
        fault: {
          kind: 'loop',
          cable: 'lead-loop',
          model: 'cat6a-0_5m',
          a: 'a01-sw1:Ethernet1/21',
          b: 'a01-sw1:Ethernet1/22',
          stpOff: ['a01-sw1'],
        },
      },
    ],
    belt: ['tablet', 'laptop'],
  },
  minutes: 10,
  checks: [
    {
      id: 'method',
      type: 'methodBefore',
      evidence: ['^command a01-sw1 show interfaces counters', '^action trace '],
      before: '^action unplug a01-sw1:Ethernet1/2[12]$',
      weight: 25,
      task: 'Find the loop from the evidence first',
      hints: [
        'Which ports are counting millions?',
        'The counters or the packet tracer will show you.',
        'Run "show interfaces counters" on A01-SW1.',
      ],
      debrief: {
        pass: 'You found the loop before pulling anything.',
        fail: 'You pulled a lead before looking.',
      },
    },
    {
      id: 'removed',
      type: 'cableOutOfService',
      cable: 'lead-loop',
      weight: 25,
      task: 'Remove the loop lead',
      hints: [
        'One short lead joins two ports of the same switch.',
        'It is in A01.',
        'Unplug the lead between A01-SW1 Ethernet1/21 and 1/22.',
      ],
      debrief: { pass: 'The loop lead is out.', fail: 'The loop lead was still in.' },
    },
    {
      id: 'stp',
      type: 'stpOn',
      devices: ['a01-sw1'],
      weight: 25,
      task: 'Turn spanning tree back on',
      hints: [
        'It’s off on A01-SW1.',
        'One command in configuration mode.',
        '"spanning-tree mode rapid".',
      ],
      debrief: { pass: 'Spanning tree is on.', fail: 'Spanning tree was still off.' },
    },
    {
      id: 'saved',
      type: 'configSaved',
      device: 'a01-sw1',
      weight: 25,
      task: 'Save A01-SW1',
      hints: ['A restart would undo it.', 'Save the running configuration.', '"write memory".'],
      debrief: {
        pass: 'A01-SW1 starts with spanning tree on.',
        fail: 'A01-SW1 had unsaved changes.',
      },
    },
  ],
  debrief: {
    realWorld:
      'Updates and resets can bring back default settings. After any update, check the settings that protect the network are still there.',
  },
  sources: [objectives('5.3 and 2.2')],
});

/** Review shifts, in the order a player first meets them. */
export const reviews: ReviewInput[] = [
  hotSwap,
  blanking,
  copper,
  dirtyFibre,
  polarity,
  wrongVlan,
  loop,
];
