import { defineMission, type SetupOp } from '../../schema';
import { afterRacking } from './states';

const PORT = 'a01-sw1:Ethernet1/5';

/** srv-02 patched as somebody left it: a 5 m lead coiled in the rack, and no labels on it. */
const asFound: SetupOp[] = [
  ...afterRacking,
  { op: 'cable', id: 'lead-srv02', model: 'cat6a-5m', a: 'srv-02:eth0', b: 'a02-pp1:P05' },
  {
    op: 'cable',
    id: 'lead-a01-p05',
    model: 'cat6a-0_5m',
    a: 'a01-pp1:P05',
    b: 'a01-sw1:Ethernet1/5',
  },
  ...(['a', 'b'] as const).map((end): SetupOp => ({
    op: 'label',
    text: 'A01-U41-P05 / A01-U42-ETH1-5',
    on: { kind: 'cable-end', cable: 'lead-a01-p05', end },
  })),
  // A lead to nowhere: plugged into the switch, the other end loose in the cable manager.
  { op: 'cable', id: 'lead-orphan', model: 'cat6a-2m', a: 'a01-sw1:Ethernet1/12' },
];

export default defineMission({
  id: '1.5',
  act: 1,
  title: 'Cable audit',
  summary:
    'Audit two racks before the customer’s inspection: right lengths, every end labelled, nothing patched to nowhere.',
  objectives: ['3.1', '2.4', '5.2'],
  codex: 'cable-audit',
  briefing: {
    ticket: 'TASK-1105',
    from: 'shift-lead',
    customer: 'retailer',
    context:
      'Sunveld’s auditors visit tomorrow. Pieter wants Row A to match the records: leads the right length, both ends labelled to the site scheme, and nothing plugged in that isn’t on the patch schedule. srv-02 is live.',
    task: 'Agree when you may touch the live lead, then fix what the audit would find in A01 and A02. Leave srv-02 reachable.',
  },
  scenario: {
    site: 'jnb1',
    seed: 1105,
    setup: asFound,
    belt: ['tablet', 'laptop', 'certifier', 'label-maker'],
    points: [
      {
        room: 'hall-a',
        x: 3.5,
        z: 5.6,
        w: 3,
        d: 2,
        id: 'notice',
        name: 'Change board',
        colour: '#c98a2b',
        prompt:
          'srv-02’s lead is too long and unlabelled, but it carries Sunveld’s live traffic. Replacing it cuts srv-02 off for a minute. What do you do first?',
        options: [
          {
            id: 'quick',
            text: 'Swap it now: it only takes a minute',
            reply:
              'A minute without warning is an outage to the customer, and the NOC sees an alarm with no ticket. Agree the moment first.',
          },
          {
            id: 'tell',
            text: 'Tell the NOC and agree a moment with Sunveld',
            reply:
              'Right. Ayesha checks with Sunveld: you may swap it now, during their quiet hour. The NOC knows the alarm is you.',
            right: true,
          },
          {
            id: 'leave',
            text: 'Leave it: it works',
            reply: 'It works, but it fails the audit, and the next person can’t trace it.',
          },
        ],
      },
    ],
    mentor: [
      {
        on: '^action inspect a01-sw1:Ethernet1/12$',
        say: 'Lerato: “Plugged in at one end and going nowhere. Not on the schedule? Then it doesn’t belong in the rack.”',
      },
    ],
  },
  checks: [
    {
      id: 'notice',
      type: 'answered',
      point: 'notice',
      option: 'tell',
      weight: 10,
      task: 'Agree when you may touch the live lead',
      hints: [
        'Someone is using that lead right now.',
        'Who needs to know before a live service drops?',
        'At the change board in Hall A, choose to tell the NOC and agree a moment with Sunveld.',
      ],
      debrief: {
        pass: 'You agreed the moment before touching a live service.',
        fail: 'You didn’t agree a moment with the NOC and the customer.',
      },
    },
    {
      id: 'order',
      type: 'methodBefore',
      evidence: ['^action answer notice tell$'],
      before: '^action unplug (srv-02:eth0|a02-pp1:P05|a01-pp1:P05|a01-sw1:Ethernet1/5)$',
      weight: 15,
      task: 'Agree it before you unplug anything on that channel',
      hints: [
        'The order matters.',
        'Agree first, then unplug.',
        'Answer at the change board before you touch srv-02’s lead.',
      ],
      debrief: {
        pass: 'Nobody was surprised: the NOC knew before srv-02 dropped.',
        fail: 'You unplugged srv-02’s channel before anyone knew.',
      },
    },
    {
      id: 'orphan',
      type: 'cableOutOfService',
      cable: 'lead-orphan',
      weight: 20,
      task: 'Remove the lead to nowhere',
      hints: [
        'One lead in A01 is plugged in at one end only.',
        'Look along A01-SW1’s ports at the rear.',
        'Unplug the lead at A01-SW1 Ethernet1/12 and put it away.',
      ],
      debrief: {
        pass: 'The lead to nowhere is gone, so the rack matches the schedule.',
        fail: 'A lead plugged in at one end only was still in A01.',
      },
    },
    {
      id: 'tidy',
      type: 'channelTidy',
      port: PORT,
      maxSlackM: 1,
      weight: 20,
      task: 'Replace srv-02’s lead with one the right length',
      hints: [
        'Spare length is coiled up in A02.',
        'The shortest stock lead that reaches is best.',
        'Replace the 5 m lead between srv-02 eth0 and A02-PP1 P05 with a 2 m lead from the cart.',
      ],
      debrief: {
        pass: 'Every lead on the channel is close to the length it needs.',
        fail: 'A lead on srv-02’s channel was far longer than its route.',
      },
    },
    {
      id: 'labelled',
      type: 'channelLabelled',
      port: PORT,
      weight: 20,
      task: 'Label both ends of srv-02’s lead',
      hints: [
        'The scheme names where each end goes.',
        'Look at the label on the A01 lead for the pattern.',
        'Print "A02-U20-ETH0 / A02-U42-P05" twice and put it on both ends.',
      ],
      debrief: {
        pass: 'Every lead on srv-02’s channel is labelled at both ends.',
        fail: 'A lead on srv-02’s channel had an end with no label.',
      },
    },
    {
      id: 'back',
      type: 'pingSucceeds',
      from: 'srv-02',
      to: '10.20.0.11',
      minReplies: 3,
      weight: 15,
      task: 'Leave srv-02 reachable',
      hints: [
        'The new lead has to go back in the same places.',
        'srv-02 eth0 to A02-PP1 P05.',
        'From srv-02, run "ping -c 4 10.20.0.11" to prove it.',
      ],
      debrief: {
        pass: 'srv-02 is back on the network.',
        fail: 'srv-02 couldn’t reach srv-01 at the end.',
      },
    },
  ],
  quiz: ['q.1-5.scheme', 'q.1-5.slack', 'q.1-5.orphan', 'q.1-5.window'],
  debrief: {
    realWorld:
      'Audits compare the racks with the records: a patch schedule that lists every lead, and labels that match it. Keeping both right as you go is much easier than a big tidy-up before an inspection.',
  },
  sources: [
    { kind: 'objectives', ref: 'N10-009 objectives 3.1, 2.4 and 5.2', verify: true },
    { kind: 'standard', ref: 'ANSI/TIA-606-D (administration and labelling)', verify: true },
  ],
});
