import { defineMission } from '../../schema';
import { afterUplink, uplink } from './states';

const A = 'a01-sw1:Ethernet1/50';

export default defineMission({
  id: '2.3',
  act: 2,
  title: 'Crossed wires',
  summary: 'A second uplink has light at both ends but no link. Find the reversed pair and fix it.',
  objectives: ['5.2', '1.5'],
  codex: 'fibre-polarity',
  briefing: {
    ticket: 'CHG-2303',
    from: 'shift-lead',
    customer: 'retailer',
    context:
      'A contractor patched a second uplink last night, on Ethernet1/50 through F02, so the two switches have two paths. Both transceivers are in and the leads are new, but the port has never come up.',
    task: 'Find out why Ethernet1/50 stays down. Use the visual fault locator to find where the fibres are crossed wrongly, fix it at the end where it is wrong, and prove it with the locator and the link.',
  },
  scenario: {
    site: 'jnb1',
    seed: 2303,
    setup: [
      ...afterUplink,
      ...uplink(50, 2),
      { op: 'inject', fault: { kind: 'polarity', cable: 'fib-a02-50', port: A } },
    ],
    belt: ['tablet', 'laptop', 'light-meter', 'scope', 'cleaner'],
    mentor: [
      {
        on: '^action testLight vfl$',
        say: 'Lerato: “Red light goes into fibre 1. On a good run it comes out of fibre 2 at the far end: transmit has to reach receive.”',
      },
    ],
  },
  checks: [
    {
      id: 'method',
      type: 'methodBefore',
      evidence: ['^command a0[12]-sw1 show interfaces', '^action testLight vfl$'],
      before: '^action flipLead ',
      weight: 15,
      task: 'Find the fault before you change the leads',
      hints: [
        'What does the switch say about the port?',
        'A transceiver that receives no light says so.',
        'Run "show interfaces transceiver" on either switch, or test the run with the fault locator first.',
      ],
      debrief: {
        pass: 'You found the evidence first: no light arriving, then where it went.',
        fail: 'You changed a lead before you had any evidence.',
      },
    },
    {
      id: 'vfl',
      type: 'fibreTested',
      port: A,
      test: 'vfl',
      weight: 25,
      task: 'Prove the polarity of the whole run with the fault locator',
      hints: [
        'Test from one switch end of the run to the other.',
        'Unplug the leads at both switches, and put the light source and meter on the loose ends.',
        'After the fix, run the fault locator test again on the two loose switch ends.',
      ],
      debrief: {
        pass: 'Red light in fibre 1 came out of fibre 2: the run crosses the pair correctly.',
        fail: 'The latest fault locator test of the whole run wasn’t a pass.',
      },
    },
    {
      id: 'fixed',
      type: 'faultCleared',
      fault: { kind: 'polarity', cable: 'fib-a02-50', port: A },
      weight: 20,
      task: 'Fix the polarity',
      hints: [
        'One of the two new leads has its fibres swapped in the clip.',
        'Test one lead at a time to find out which one.',
        'Unplug the A02 lead (fib-a02-50) at the panel end too, and swap the fibres in its clip.',
      ],
      debrief: {
        pass: 'The run crosses the pair once, so transmit reaches receive.',
        fail: 'The run still joined transmit to transmit.',
      },
    },
    {
      id: 'link',
      type: 'linkUp',
      port: A,
      minSpeed: 10000,
      weight: 25,
      task: 'Bring Ethernet1/50 up',
      hints: [
        'Put everything back.',
        'Collect the light tester first.',
        'Plug both leads back into Ethernet1/50 on their switches.',
      ],
      debrief: { pass: 'The second uplink is up.', fail: 'Ethernet1/50 wasn’t up at the end.' },
    },
    {
      id: 'inspected',
      type: 'endsInspected',
      port: A,
      weight: 15,
      category: 'tidiness',
      task: 'Inspect every end you handled before it goes back in',
      hints: [
        'Every time a connector is out, it can pick up dust.',
        'Scope each end while it’s in your hand.',
        'Scope all four ends of the two leads, and clean any that aren’t clean.',
      ],
      debrief: {
        pass: 'Every end was inspected before it went back.',
        fail: 'At least one end went back without a passing inspection.',
      },
    },
  ],
  quiz: ['q.2-3.polarity', 'q.2-3.vfl', 'q.2-3.symptom', 'q.2-3.a-b'],
  debrief: {
    realWorld:
      'Polarity problems usually come from mixing lead types or flipping clips to “make it work” somewhere else. Many sites use one lead type everywhere and fix polarity only in the trunk, so nobody has to think about it on the floor. When you do flip a clip, write it on the ticket.',
  },
  sources: [
    { kind: 'objectives', ref: 'N10-009 objectives 5.2 and 1.5', verify: true },
    { kind: 'standard', ref: 'ANSI/TIA-568.3-D (duplex polarity methods)', verify: true },
  ],
});
