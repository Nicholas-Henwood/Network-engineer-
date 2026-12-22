/**
 * Act 2 knowledge checks. Written in our own words; each item is tagged with the objectives it
 * practises and the sources behind its facts.
 */
import type { QuizItem } from '../schema';

const objectives = (ref: string) =>
  ({ kind: 'objectives', ref: `N10-009 objective ${ref}`, verify: true }) as const;
const ieee = { kind: 'standard', ref: 'IEEE 802.3 clause 52', verify: true } as const;
const tia = { kind: 'standard', ref: 'ANSI/TIA-568.3-D', verify: true } as const;
const game = (ref: string) => ({ kind: 'game', ref }) as const;

export const act2Quiz: QuizItem[] = [
  // ---------------------------------------------------------------- Mission 2.1
  {
    id: 'q.2-1.mm-sm',
    objectives: ['1.5'],
    difficulty: 1,
    prompt: 'A run between two buildings is 4 km long. Which fibre suits it?',
    options: [
      { id: 'a', text: 'OM4 multimode' },
      { id: 'b', text: 'OM3 multimode' },
      { id: 'c', text: 'OS2 singlemode' },
      { id: 'd', text: 'Any of them, with a stronger transceiver' },
    ],
    answer: 'c',
    explanation:
      'Multimode reaches a few hundred metres at 10 Gb/s. Kilometres need singlemode, with transceivers made for it.',
    sources: [ieee, objectives('1.5')],
  },
  {
    id: 'q.2-1.colour',
    objectives: ['1.5'],
    difficulty: 1,
    prompt: 'You see an aqua fibre lead and a yellow one. What does the colour usually tell you?',
    options: [
      { id: 'a', text: 'Aqua is OM3/OM4 multimode; yellow is singlemode' },
      { id: 'b', text: 'Aqua is for 10 Gb/s; yellow is for 1 Gb/s' },
      { id: 'c', text: 'Aqua is transmit; yellow is receive' },
      { id: 'd', text: 'Aqua is indoor; yellow is outdoor' },
    ],
    answer: 'a',
    explanation:
      'Jacket colours follow a common convention, but check the printing on the jacket too: not every supplier keeps to it.',
    sources: [{ kind: 'standard', ref: 'ANSI/TIA-598-D (jacket colours)', verify: true }],
  },
  {
    id: 'q.2-1.match',
    objectives: ['1.5', '5.2'],
    difficulty: 2,
    prompt:
      'One switch has an SR transceiver and the other an LR transceiver, joined by singlemode fibre. What happens?',
    options: [
      { id: 'a', text: 'The link comes up at the slower speed' },
      { id: 'b', text: 'The link stays down: the two ends use different wavelengths' },
      { id: 'c', text: 'The link works, but only in one direction' },
      { id: 'd', text: 'The link works, because both are 10 Gb/s' },
    ],
    answer: 'b',
    explanation:
      'Both ends must agree on speed and wavelength, and the fibre must suit both. SR at 850 nm and LR at 1310 nm never talk to each other.',
    sources: [ieee, objectives('5.2')],
  },
  {
    id: 'q.2-1.lc',
    objectives: ['1.5'],
    difficulty: 1,
    prompt: 'What is an LC duplex connector?',
    options: [
      { id: 'a', text: 'A copper connector with eight pins' },
      { id: 'b', text: 'A connector for a dozen fibres at once' },
      { id: 'c', text: 'Two small fibre connectors clipped together: one to send, one to receive' },
      { id: 'd', text: 'A transceiver for long distances' },
    ],
    answer: 'c',
    explanation:
      'LC is the small fibre connector most patching uses. Duplex means a pair, one for each direction. Many-fibre trunks use MPO instead.',
    sources: [objectives('1.5')],
  },
  // ---------------------------------------------------------------- Mission 2.2
  {
    id: 'q.2-2.inspect-first',
    objectives: ['5.2'],
    difficulty: 1,
    prompt: 'What is the right order when you work on a fibre connector?',
    options: [
      { id: 'a', text: 'Clean, plug in, test' },
      { id: 'b', text: 'Inspect, clean if needed, inspect again, plug in' },
      { id: 'c', text: 'Plug in, and clean only if the link fails' },
      { id: 'd', text: 'Wipe it on a clean cloth, then plug in' },
    ],
    answer: 'b',
    explanation:
      'Inspecting first shows whether it needs cleaning. Inspecting again proves the clean worked. Cleaning without looking can move dirt around.',
    sources: [{ kind: 'standard', ref: 'IEC 61300-3-35', verify: true }, objectives('5.2')],
  },
  {
    id: 'q.2-2.both-ends',
    objectives: ['5.2'],
    difficulty: 2,
    prompt: 'You cleaned a lead end and it passed the scope. Why should you also look at the port?',
    options: [
      { id: 'a', text: 'You don’t need to: ports never get dirty' },
      { id: 'b', text: 'To check the transceiver model' },
      { id: 'c', text: 'Because a dirty port dirties the clean lead as soon as they touch' },
      { id: 'd', text: 'To see if the port is on' },
    ],
    answer: 'c',
    explanation:
      'A connection has two faces pressed together. If either one is dirty, the dirt moves to the other and the light is still blocked.',
    sources: [objectives('5.2')],
  },
  {
    id: 'q.2-2.budget',
    objectives: ['5.2'],
    difficulty: 2,
    prompt: 'A run’s loss budget is 2.1 dB, and you measure 5.4 dB. What does it tell you?',
    options: [
      { id: 'a', text: 'The run loses far more than it should, probably at a connector' },
      { id: 'b', text: 'The run is fine, because a lower number would be worse' },
      { id: 'c', text: 'The transceivers are too strong' },
      { id: 'd', text: 'The run is too short for the budget' },
    ],
    answer: 'a',
    explanation:
      'The budget adds up what this design should lose at most. Losing much more usually means a dirty or damaged connector, or a tight bend.',
    sources: [tia, game('Loss figures in the question are examples')],
  },
  {
    id: 'q.2-2.eyes',
    objectives: ['5.2'],
    difficulty: 1,
    prompt: 'How should you look at the end of a fibre connector?',
    options: [
      { id: 'a', text: 'Hold it up to your eye, so you can see if it glows' },
      { id: 'b', text: 'With an inspection scope, with the far end unplugged' },
      { id: 'c', text: 'Take a photo with a phone camera' },
      { id: 'd', text: 'Shine a torch into it' },
    ],
    answer: 'b',
    explanation:
      'Laser light in fibre is often invisible and can damage your eyes. The scope magnifies the face safely.',
    sources: [objectives('5.2')],
  },
  // ---------------------------------------------------------------- Mission 2.3
  {
    id: 'q.2-3.polarity',
    objectives: ['5.2'],
    difficulty: 2,
    prompt:
      'Both transceivers on a new fibre link transmit normally, but neither receives any light. What is the likely cause?',
    options: [
      { id: 'a', text: 'Dust on one connector' },
      { id: 'b', text: 'The fibres are not crossed, so transmit meets transmit' },
      { id: 'c', text: 'One transceiver is fading' },
      { id: 'd', text: 'The switch port is in the wrong VLAN' },
    ],
    answer: 'b',
    explanation:
      'Dust reduces the light but rarely stops it completely, and a fading laser shows at one end only. Nothing at both ends, with both lasers working, points to polarity.',
    sources: [tia, objectives('5.2')],
  },
  {
    id: 'q.2-3.vfl',
    objectives: ['5.2'],
    difficulty: 1,
    prompt: 'What does a visual fault locator do?',
    options: [
      { id: 'a', text: 'Measures the loss in dB' },
      { id: 'b', text: 'Magnifies the connector’s end face' },
      {
        id: 'c',
        text: 'Shines visible red light into a fibre, to see where it comes out or leaks',
      },
      { id: 'd', text: 'Tests copper cables for split pairs' },
    ],
    answer: 'c',
    explanation:
      'Red light is easy to see. It shows which fibre a signal comes out on at the far end, and it glows through a break or a sharp bend.',
    sources: [objectives('5.2')],
  },
  {
    id: 'q.2-3.symptom',
    objectives: ['5.1', '5.2'],
    difficulty: 2,
    prompt:
      'A new fibre run is reversed. You could fix it by flipping the clip at the end nearest you, or on the lead that is really wrong. Which is better, and why?',
    options: [
      { id: 'a', text: 'The nearest end: it’s quicker' },
      { id: 'b', text: 'Either: both make the link come up' },
      { id: 'c', text: 'The lead that is really wrong, so the next person isn’t caught out' },
      { id: 'd', text: 'Neither: replace the trunk' },
    ],
    answer: 'c',
    explanation:
      'Both make this link work, but a fix in the wrong place makes the next lead patched there wrong too. Fix the faulty part, and write it on the ticket.',
    sources: [objectives('5.1')],
  },
  {
    id: 'q.2-3.a-b',
    objectives: ['1.5'],
    difficulty: 3,
    prompt:
      'A run is made of two leads and a trunk, and each crosses the fibres once. How many crossings does the whole run have, and is it correct?',
    options: [
      { id: 'a', text: 'Three: an odd number, so transmit reaches receive' },
      { id: 'b', text: 'Three: an odd number, so transmit reaches transmit' },
      { id: 'c', text: 'Two: the trunk doesn’t count' },
      { id: 'd', text: 'One: only the last lead counts' },
    ],
    answer: 'a',
    explanation:
      'Every crossing swaps the positions again. An odd number of crossings ends with transmit at receive. If one part were straight, the count would be even and the link would stay down.',
    sources: [tia],
  },
  // ---------------------------------------------------------------- Mission 2.4
  {
    id: 'q.2-4.dom',
    objectives: ['3.2'],
    difficulty: 1,
    prompt: 'What does digital optical monitoring (DOM) give you?',
    options: [
      {
        id: 'a',
        text: 'The transceiver’s own readings: light sent and received, temperature and more',
      },
      { id: 'b', text: 'A picture of the connector end face' },
      { id: 'c', text: 'The length of the fibre' },
      { id: 'd', text: 'The VLANs on the port' },
    ],
    answer: 'a',
    explanation:
      'Transceivers measure themselves. Reading both ends on the switch, or the trend in the monitoring, often tells you where a problem is before you touch anything.',
    sources: [{ kind: 'standard', ref: 'SFF-8472', verify: true }, objectives('3.2')],
  },
  {
    id: 'q.2-4.which-end',
    objectives: ['5.2'],
    difficulty: 2,
    prompt:
      'End A transmits −8.5 dBm, below its range. End B transmits normally. End A receives fine. What do you replace?',
    options: [
      { id: 'a', text: 'The fibre trunk' },
      { id: 'b', text: 'The transceiver at end B' },
      { id: 'c', text: 'Both leads' },
      { id: 'd', text: 'The transceiver at end A' },
    ],
    answer: 'd',
    explanation:
      'The fibre is fine in one direction, so it is fine in both. Only A’s laser is weak, so A’s transceiver is the one to swap.',
    sources: [objectives('5.2'), game('Readings in the question are examples')],
  },
  {
    id: 'q.2-4.dbm',
    objectives: ['5.2'],
    difficulty: 2,
    prompt: 'Which reading is the most light?',
    options: [
      { id: 'a', text: '−9 dBm' },
      { id: 'b', text: '−2 dBm' },
      { id: 'c', text: '−6 dBm' },
      { id: 'd', text: 'They are all the same' },
    ],
    answer: 'b',
    explanation:
      'dBm compares with one milliwatt. Closer to zero is more light, so −2 dBm is more than −6 or −9.',
    sources: [objectives('5.2')],
  },
  {
    id: 'q.2-4.monitor',
    objectives: ['3.2'],
    difficulty: 2,
    prompt: 'Why does monitoring keep the light levels over weeks, not just the latest reading?',
    options: [
      { id: 'a', text: 'To work out the electricity bill' },
      { id: 'b', text: 'Because switches can only show one reading' },
      { id: 'c', text: 'To spot a laser that is slowly fading, before the link fails' },
      { id: 'd', text: 'To measure the length of the fibre' },
    ],
    answer: 'c',
    explanation:
      'A fade over weeks is a warning. Replacing the part on a planned visit is much better than a failed link at night.',
    sources: [objectives('3.2')],
  },
];
