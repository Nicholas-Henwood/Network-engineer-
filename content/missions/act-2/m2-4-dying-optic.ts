import { defineMission } from '../../schema';
import { afterUplink } from './states';

const A = 'a01-sw1:Ethernet1/49';
const B = 'a02-sw1:Ethernet1/49';

export default defineMission({
  id: '2.4',
  act: 2,
  title: 'Dying optic',
  summary:
    'A transceiver is fading. Prove which one, swap it, and prove the link is healthy again.',
  objectives: ['5.2', '3.2'],
  codex: 'optic-health',
  briefing: {
    ticket: 'INC-2404',
    from: 'noc',
    customer: 'retailer',
    context:
      'The monitoring shows the light from one end of the A01–A02 uplink falling slowly for a week. Now frames are being damaged. The fibre was cleaned and tested last month.',
    task: 'Find which transceiver is failing from the readings, not by guessing. Replace it with a new one, and show that the levels are healthy and no new errors appear.',
  },
  scenario: {
    site: 'jnb1',
    seed: 2404,
    setup: [
      ...afterUplink,
      { op: 'inject', fault: { kind: 'failing-optic', port: B, fadedDb: 4.5, fadeDbPerHour: 0.5 } },
    ],
    belt: ['tablet', 'laptop', 'scope', 'cleaner'],
    mentor: [
      {
        on: '^command a0[12]-sw1 show interfaces transceiver$',
        say: 'Lerato: “Compare what each end sends with what the other end receives. If the fibre were dirty, both directions would suffer.”',
      },
    ],
  },
  checks: [
    {
      id: 'method',
      type: 'methodBefore',
      evidence: ['^command a0[12]-sw1 show interfaces transceiver'],
      before: '^action removeOptic ',
      weight: 20,
      task: 'Read the transceivers’ own readings first',
      hints: [
        'Each transceiver reports what it sends and receives.',
        'Look at both ends before you decide which one is bad.',
        'Run "show interfaces transceiver" on A01-SW1 or A02-SW1 before you take anything out.',
      ],
      debrief: {
        pass: 'You found the failing transceiver from its readings: its transmit power was low.',
        fail: 'You swapped a transceiver without reading the levels first.',
      },
    },
    {
      id: 'swapped',
      type: 'faultCleared',
      fault: { kind: 'failing-optic', port: B, fadedDb: 4.5 },
      weight: 20,
      task: 'Replace the failing transceiver',
      hints: [
        'Only one end is sending too little.',
        'The lead has to come out before the transceiver will.',
        'In A02 (rear), unplug the lead at Ethernet1/49, take the transceiver out and bin it, then fit a new 10G SR from the stock.',
      ],
      debrief: {
        pass: 'The failing transceiver is out of service.',
        fail: 'The failing transceiver was still in A02-SW1.',
      },
    },
    {
      id: 'healthy',
      type: 'opticHealthy',
      port: B,
      weight: 15,
      task: 'Get healthy readings at both ends',
      hints: [
        'Use the same type as before.',
        'A 10G SR transceiver at both ends, on multimode fibre.',
        'Fit a new 10G SR in A02-SW1 Ethernet1/49 and plug the lead back in.',
      ],
      debrief: {
        pass: 'Both ends send and receive within range.',
        fail: 'An end was still sending or receiving too little light.',
      },
    },
    {
      id: 'link',
      type: 'linkUp',
      port: B,
      minSpeed: 10000,
      weight: 10,
      task: 'Put the uplink back in service',
      hints: [
        'The new transceiver needs its lead.',
        'Inspect the lead end before it goes in.',
        'Plug the A02 lead back into A02-SW1 Ethernet1/49.',
      ],
      debrief: { pass: 'The uplink is up.', fail: 'The uplink wasn’t up at the end.' },
    },
    {
      id: 'clean',
      type: 'countersClean',
      port: A,
      forMs: 60000,
      weight: 25,
      task: 'Show that no new errors appear',
      hints: [
        'The old errors are still in the totals.',
        'Clear the counters after the swap, then watch.',
        'On A01-SW1 (privileged mode), run "clear counters ethernet 1/49", then check your work.',
      ],
      debrief: {
        pass: 'No new errors appeared after the swap.',
        fail: 'The counters weren’t cleared after the swap, or errors kept coming.',
      },
    },
    {
      id: 'inspected',
      type: 'endsInspected',
      port: B,
      weight: 10,
      category: 'tidiness',
      task: 'Inspect the lead ends before they go back in',
      hints: [
        'You had a lead end in your hand.',
        'Scope it while it’s loose.',
        'Unplug the A02 lead at the panel too, and scope both its ends. Do the same for the A01 lead.',
      ],
      debrief: {
        pass: 'Every lead end on the link passed the scope.',
        fail: 'At least one lead end on the link had no passing inspection.',
      },
    },
  ],
  quiz: ['q.2-4.dom', 'q.2-4.which-end', 'q.2-4.dbm', 'q.2-4.monitor'],
  debrief: {
    realWorld:
      'Lasers age, and a fading one is much cheaper to replace on a planned visit than after it fails at night. That’s why monitoring keeps the light levels and warns on a trend. Send the failed part back to the supplier with the readings that show the fault.',
  },
  sources: [
    { kind: 'objectives', ref: 'N10-009 objectives 5.2 and 3.2', verify: true },
    { kind: 'standard', ref: 'SFF-8472 (digital diagnostic monitoring)', verify: true },
    { kind: 'game', ref: 'Fictional transceiver ratings (docs/VERIFY.md V19)' },
  ],
});
