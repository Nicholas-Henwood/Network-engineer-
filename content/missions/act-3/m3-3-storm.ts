import { defineMission, type CheckInput as Check } from '../../schema';
import { afterTenants } from './states';

const LOOP = { a: 'a02-sw1:Ethernet1/33', b: 'a02-sw1:Ethernet1/34' };

export default defineMission({
  id: '3.3',
  act: 3,
  title: 'Storm',
  summary:
    'Traffic is flooding round a loop. Find it from the evidence, break it, and put back what stops the next one.',
  objectives: ['5.3', '2.2', '5.5'],
  codex: 'loops-and-stp',
  briefing: {
    ticket: 'INC-3303',
    from: 'noc',
    customer: 'retailer',
    context:
      'Sunveld’s servers are dropping almost every packet, and both switches’ uplink counters are racing. Last night’s change notes say spanning tree was turned off on both switches “to stop the uplink being blocked”. This morning a Sunveld contractor was working in A02.',
    task: 'Use the counters and the packet tracer to find the loop before you pull anything. Remove the lead that makes it, turn spanning tree back on on both switches, and save them. Show that the storm has stopped and Sunveld’s servers reach each other again.',
  },
  scenario: {
    site: 'jnb1',
    seed: 3303,
    setup: [
      ...afterTenants,
      {
        op: 'configure',
        device: 'a02-sw1',
        changes: [
          { kind: 'switchport', port: 'Ethernet1/33', set: { access: 20 } },
          { kind: 'switchport', port: 'Ethernet1/34', set: { access: 20 } },
        ],
      },
      {
        op: 'inject',
        fault: {
          kind: 'loop',
          cable: 'lead-loop',
          model: 'cat6a-0_5m',
          ...LOOP,
          stpOff: ['a01-sw1', 'a02-sw1'],
        },
      },
    ],
    belt: ['tablet', 'laptop'],
    mentor: [
      {
        on: '^command a0[12]-sw1 show interfaces counters',
        say: 'Lerato: “Normal ports count hundreds of frames a second. The ones counting millions are where the frames go round.”',
      },
      {
        on: '^action trace ',
        say: 'Lerato: “See where the path comes back to a switch it has already been through? That’s your loop.”',
      },
    ],
  },
  checks: [
    {
      id: 'method',
      type: 'methodBefore',
      evidence: ['^command a0[12]-sw1 show interfaces counters', '^action trace '],
      before: '^action unplug a02-sw1:Ethernet1/3[34]$',
      weight: 20,
      task: 'Find the loop from the evidence first',
      hints: [
        'Pulling leads at random could cut a customer off.',
        'The counters show which ports are flooding; the packet tracer shows the path going round.',
        'Run "show interfaces counters" on A02-SW1, or trace from srv-01 to srv-02 with the tablet, before you unplug anything.',
      ],
      debrief: {
        pass: 'You found the loop from the counters or the tracer before you touched a lead.',
        fail: 'You pulled a lead before looking at the counters or the tracer.',
      },
    },
    {
      id: 'removed',
      type: 'cableOutOfService',
      cable: 'lead-loop',
      weight: 20,
      task: 'Remove the lead that makes the loop',
      hints: [
        'Look at A02-SW1’s ports with the highest counts.',
        'One short lead runs from one A02-SW1 port to another on the same switch.',
        'In A02 (rear), unplug the lead between Ethernet1/33 and Ethernet1/34, and put it away.',
      ],
      debrief: {
        pass: 'The lead that joined two ports of the same switch is out.',
        fail: 'The loop lead was still plugged in at both ends.',
      },
    },
    ...(['a01-sw1', 'a02-sw1'] as const).map((device): Check => ({
      id: `stp-${device.slice(0, 3)}`,
      type: 'stpOn',
      devices: [device],
      weight: 10,
      task: `Turn spanning tree back on on ${device.toUpperCase()}`,
      hints: [
        'Spanning tree is what blocks a loop before it becomes a storm.',
        'Last night’s change turned it off on both switches.',
        `On ${device.toUpperCase()}, in configuration mode: "spanning-tree mode rapid".`,
      ],
      debrief: {
        pass: `Spanning tree is on on ${device.toUpperCase()}, so the next stray lead is blocked, not looped.`,
        fail: `Spanning tree was still off on ${device.toUpperCase()}.`,
      },
    })),
    {
      id: 'calm',
      type: 'noStorm',
      weight: 10,
      task: 'Stop the storm',
      hints: [
        'A storm stops when nothing loops any more.',
        'Removing the lead, or spanning tree blocking it, ends it.',
        'Remove the loop lead.',
      ],
      debrief: { pass: 'The storm has stopped.', fail: 'Frames were still going round a loop.' },
    },
    {
      id: 'sunveld',
      type: 'pingSucceeds',
      from: 'srv-01',
      to: '10.20.0.12',
      minReplies: 3,
      weight: 10,
      task: 'Show Sunveld’s servers reach each other again',
      hints: [
        'A storm drowns ordinary traffic.',
        'Once it stops, pings get through.',
        'From srv-01, run "ping 10.20.0.12".',
      ],
      debrief: {
        pass: 'Sunveld’s servers reach each other again.',
        fail: 'srv-01 still couldn’t reach srv-02 reliably.',
      },
    },
    ...(['a01-sw1', 'a02-sw1'] as const).map((device): Check => ({
      id: `saved-${device.slice(0, 3)}`,
      type: 'configSaved',
      device,
      weight: 10,
      task: `Save ${device.toUpperCase()}`,
      hints: [
        'The saved configuration still has spanning tree off.',
        'If the switch restarted now, the protection would be gone again.',
        `On ${device.toUpperCase()}, in privileged mode, run "write memory".`,
      ],
      debrief: {
        pass: `${device.toUpperCase()} will start with spanning tree on.`,
        fail: `${device.toUpperCase()}’s saved configuration still had spanning tree off.`,
      },
    })),
  ],
  quiz: ['q.3-3.storm', 'q.3-3.stp', 'q.3-3.why-off', 'q.3-3.find'],
  debrief: {
    realWorld:
      'Turning spanning tree off is almost never the fix: it is the safety net for the day someone plugs a lead in the wrong place. Many sites also turn on loop protection on customer ports, which shuts a port that sees its own frames come back.',
  },
  sources: [
    { kind: 'objectives', ref: 'N10-009 objectives 5.3, 2.2 and 5.5', verify: true },
    {
      kind: 'standard',
      ref: 'IEEE 802.1Q (spanning tree, formerly IEEE 802.1D and 802.1w)',
      verify: true,
    },
  ],
});
