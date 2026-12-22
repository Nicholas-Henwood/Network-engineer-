import { defineMission } from '../../schema';
import { fibreBase } from './states';

const A = 'a01-sw1:Ethernet1/49';
const B = 'a02-sw1:Ethernet1/49';

export default defineMission({
  id: '2.1',
  act: 2,
  title: 'Light match',
  summary: 'Join the two switches with fibre: the right transceivers, the right glass.',
  objectives: ['1.5', '2.4'],
  codex: 'fibre-and-optics',
  briefing: {
    ticket: 'CHG-2101',
    from: 'shift-lead',
    customer: 'retailer',
    context:
      'Sunveld Outfitters is growing into rack A02, which now has its own switch, A02-SW1. The two switches need a 10 Gb/s uplink. The fibre panels at U40 in both racks are joined by trunks: F01 to F04 are OM4 multimode, F05 to F08 are OS2 singlemode.',
    task: 'Link A01-SW1 Ethernet1/49 to A02-SW1 Ethernet1/49 through the fibre panels. Choose transceivers and leads that match each other and the trunk, use leads that fit, label them, and read the light levels to prove the link is healthy.',
  },
  scenario: {
    site: 'jnb1',
    seed: 2101,
    setup: fibreBase,
    belt: ['tablet', 'laptop', 'label-maker'],
    mentor: [
      {
        on: '^action fitOptic a0[12]-sw1:Ethernet1/49$',
        say: 'Lerato: “Read the label on the transceiver before it goes in. SR is short reach, for multimode. LR is long reach, for singlemode.”',
      },
    ],
  },
  checks: [
    {
      id: 'path',
      type: 'channelComplete',
      a: A,
      b: B,
      weight: 20,
      task: 'Patch Ethernet1/49 on both switches through the fibre panels',
      hints: [
        'Each switch reaches its own rack’s fibre panel with a lead. The trunk does the rest.',
        'Use the same panel port number in both racks, and one the trunk type suits.',
        'In A01 (rear), lead from Ethernet1/49 to A01-FP1 F01. In A02 (rear), lead from Ethernet1/49 to A02-FP1 F01.',
      ],
      debrief: {
        pass: 'Ethernet1/49 on A01-SW1 reaches Ethernet1/49 on A02-SW1.',
        fail: 'The two Ethernet1/49 ports weren’t joined end to end.',
      },
    },
    {
      id: 'link',
      type: 'linkUp',
      port: A,
      minSpeed: 10000,
      weight: 25,
      task: 'Bring the uplink up at 10 Gb/s',
      hints: [
        'Light only gets through if every part agrees: both transceivers, both leads and the trunk.',
        'A01-FP1 F01 is on OM4 multimode trunk. What transceiver and lead go with multimode?',
        'Fit a 10G SR transceiver in both cages, and use OM4 (aqua) leads on panel port F01.',
      ],
      debrief: {
        pass: 'The uplink is up at 10 Gb/s.',
        fail: 'The uplink wasn’t up. The info card on the port says why.',
      },
    },
    {
      id: 'healthy',
      type: 'opticHealthy',
      port: A,
      weight: 10,
      task: 'Keep the light levels in range',
      hints: [
        'A link can be up and still close to failing.',
        'Both transceivers must send enough light, and receive enough.',
        'Use clean, new leads straight from the stock, matched to the trunk.',
      ],
      debrief: {
        pass: 'Both ends send and receive light well within range.',
        fail: 'One end was sending or receiving too little light.',
      },
    },
    {
      id: 'levels',
      type: 'commandRun',
      device: 'a01-sw1',
      command: 'show interfaces transceiver',
      weight: 15,
      task: 'Read the light levels on A01-SW1',
      hints: [
        'Transceivers report their own light levels.',
        'Open the laptop on A01-SW1.',
        'Run "show interfaces transceiver".',
      ],
      debrief: {
        pass: 'You read the levels, so you know how much margin the link has.',
        fail: 'You didn’t read the light levels. An up link can still be on the edge.',
      },
    },
    {
      id: 'tidy',
      type: 'channelTidy',
      port: A,
      maxSlackM: 1,
      weight: 10,
      category: 'tidiness',
      task: 'Use leads that fit',
      hints: [
        'The switch and its panel are close together.',
        'Spare fibre has to be coiled somewhere, and tight coils lose light.',
        'Use 1 m leads at both ends.',
      ],
      debrief: {
        pass: 'The leads fit without spare loops.',
        fail: 'A lead was much longer than it needed to be.',
      },
    },
    {
      id: 'labelled',
      type: 'channelLabelled',
      port: A,
      weight: 20,
      category: 'tidiness',
      task: 'Label both leads at both ends',
      hints: [
        'Fibre leads are labelled like copper ones.',
        'Each label names both ends of its own lead.',
        'Print "A01-U42-ETH1-49 / A01-U40-F01" twice for A01, and "A02-U41-ETH1-49 / A02-U40-F01" twice for A02.',
      ],
      debrief: {
        pass: 'Both leads are labelled at both ends.',
        fail: 'A lead was missing a correct label at one end.',
      },
    },
  ],
  quiz: ['q.2-1.mm-sm', 'q.2-1.colour', 'q.2-1.match', 'q.2-1.lc'],
  debrief: {
    realWorld:
      'Switches often accept only transceivers they have been told to trust. Check that before you order. Leave dust caps on everything until the moment you plug it in, and put them back on whatever you unplug. A cap is the cheapest way to avoid the next mission.',
  },
  sources: [
    { kind: 'objectives', ref: 'N10-009 objectives 1.5 and 2.4', verify: true },
    { kind: 'standard', ref: 'IEEE 802.3 clause 52 (10GBASE-SR and -LR reach)', verify: true },
    { kind: 'game', ref: 'Fictional transceiver ratings (docs/VERIFY.md V19)' },
  ],
});
