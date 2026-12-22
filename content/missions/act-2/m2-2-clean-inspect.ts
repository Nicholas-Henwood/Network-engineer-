import { defineMission } from '../../schema';
import { afterUplink } from './states';

const A = 'a01-sw1:Ethernet1/49';

export default defineMission({
  id: '2.2',
  act: 2,
  title: 'Clean, inspect, prove it',
  summary: 'An uplink is up but damaging frames. Find out why, fix it and prove the fibre is good.',
  objectives: ['5.2', '5.1'],
  codex: 'fibre-cleaning',
  briefing: {
    ticket: 'INC-2202',
    from: 'noc',
    customer: 'retailer',
    context:
      'Since yesterday’s work in A02, the NOC has seen errors on the uplink between A01-SW1 and A02-SW1. The link is up at 10 Gb/s. Whoever did the work left the dust caps on the cart.',
    task: 'Find out what the link is suffering from, then look at every connector end on it, clean what needs cleaning, and look again. Prove the whole run with a loss test, and show that no new errors appear.',
  },
  scenario: {
    site: 'jnb1',
    seed: 2202,
    setup: [
      ...afterUplink,
      { op: 'inject', fault: { kind: 'dirty-end', cable: 'fib-a01-49', end: 'b', soil: 'oil' } },
      { op: 'inject', fault: { kind: 'dirty-end', cable: 'fib-a02-49', end: 'a', soil: 'dust' } },
    ],
    belt: ['tablet', 'laptop', 'scope', 'cleaner', 'light-meter'],
    mentor: [
      {
        on: '^action scope fib-a0[12]-49 [ab]$',
        say: 'Lerato: “Never look into the end of a live fibre with your eye. The scope is the only safe way, and only with the far end unplugged.”',
      },
      {
        on: '^action testLight loss$',
        say: 'Lerato: “The budget is what the standard allows for this many connectors and this much glass. Your measurement must come in under it.”',
      },
    ],
  },
  checks: [
    {
      id: 'method',
      type: 'methodBefore',
      evidence: [
        '^command a0[12]-sw1 show interfaces',
        '^command a0[12]-sw1 show interfaces transceiver',
      ],
      before: '^action (unplug|clean) ',
      weight: 10,
      task: 'Find out what is wrong before you unplug anything',
      hints: [
        'What does the switch say about the port?',
        'The counters and the light levels both tell part of the story.',
        'On A01-SW1, run "show interfaces ethernet 1/49" and "show interfaces transceiver" first.',
      ],
      debrief: {
        pass: 'You read the errors and the light levels first: low light, close to the limit.',
        fail: 'You started unplugging before you knew what was wrong.',
      },
    },
    {
      id: 'inspected',
      type: 'endsInspected',
      port: A,
      weight: 25,
      task: 'Inspect every lead end on the link, and get a clean result for each',
      hints: [
        'There are two leads, so four ends. Each one needs a look through the scope.',
        'An end can only be inspected when it is unplugged and in your hand.',
        'Unplug each lead, scope both ends, clean any that aren’t clean, and scope them again until they pass.',
      ],
      debrief: {
        pass: 'Every end passed the scope, so you know they are clean, not just hope so.',
        fail: 'At least one lead end had no passing scope result.',
      },
    },
    {
      id: 'loss',
      type: 'fibreTested',
      port: A,
      test: 'loss',
      weight: 25,
      task: 'Prove the whole run with a loss test',
      hints: [
        'Test what the transceivers see: from one switch end of the run to the other.',
        'Unplug the lead at each switch. Put the light source on one loose end and the power meter on the other.',
        'Unplug at A01-SW1 Ethernet1/49 and put the source on that end; unplug at A02-SW1 Ethernet1/49 and put the meter on that end. Run the loss test.',
      ],
      debrief: {
        pass: 'The loss of the whole run, leads and trunk, is within its budget.',
        fail: 'The run had no passing loss test from one switch end to the other.',
      },
    },
    {
      id: 'link',
      type: 'linkUp',
      port: A,
      minSpeed: 10000,
      weight: 10,
      task: 'Put the uplink back in service',
      hints: [
        'Testers out, leads back in.',
        'Collect both units of the light tester.',
        'Plug each lead back into its switch’s Ethernet1/49.',
      ],
      debrief: { pass: 'The uplink is back up.', fail: 'The uplink wasn’t up at the end.' },
    },
    {
      id: 'clean',
      type: 'countersClean',
      port: A,
      forMs: 60000,
      weight: 30,
      task: 'Show that no new errors appear',
      hints: [
        'Old error totals hide whether the fix worked.',
        'Clear the counters after the fix, then watch.',
        'On A01-SW1 (privileged mode), run "clear counters ethernet 1/49", then check your work.',
      ],
      debrief: {
        pass: 'A minute after clearing the counters, no new errors had appeared.',
        fail: 'The counters weren’t cleared after the fix, or errors kept coming.',
      },
    },
  ],
  quiz: ['q.2-2.inspect-first', 'q.2-2.both-ends', 'q.2-2.budget', 'q.2-2.eyes'],
  debrief: {
    realWorld:
      'Most fibre problems are dirt, and most dirt arrives during work: a cap left off, a connector wiped on a shirt. Inspect, clean if needed, inspect again, then plug in, every time, on both the lead and the port. Keep the scope pictures and loss results with the ticket. They are your proof.',
  },
  sources: [
    { kind: 'objectives', ref: 'N10-009 objectives 5.2 and 5.1', verify: true },
    { kind: 'standard', ref: 'IEC 61300-3-35 (end-face inspection)', verify: true },
    {
      kind: 'standard',
      ref: 'ANSI/TIA-568.3-D (loss budget values; docs/VERIFY.md V14)',
      verify: true,
    },
  ],
});
