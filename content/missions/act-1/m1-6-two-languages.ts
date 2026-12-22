import { defineMission, type MissionInput } from '../../schema';

type PointInput = NonNullable<MissionInput['scenario']['points']>[number];
type Option = PointInput['options'][number];

const TIA_SPACES = {
  entrance: 'Entrance room',
  mda: 'Main distribution area (MDA)',
  hda: 'Horizontal distribution area (HDA)',
  eda: 'Equipment distribution area (EDA)',
} as const;
type Space = keyof typeof TIA_SPACES;

/** A space in the hall, named in the ISO/IEC terms of the customer's specification. */
function space(
  id: string,
  isoName: string,
  right: Space,
  order: Space[],
  prompt: string,
  why: string,
  at: Pick<PointInput, 'x' | 'z' | 'w' | 'd'>,
): PointInput {
  return {
    room: 'hall-a',
    ...at,
    id,
    name: isoName,
    colour: '#2f8f6f',
    prompt,
    options: order.map((o): Option => ({
      id: o,
      text: TIA_SPACES[o],
      reply:
        o === right ? why : 'Not this one. Think about what that ISO name says the space does.',
      right: o === right,
    })),
  };
}

const POINTS = ['eni', 'md', 'zd', 'eo', 'class', 'pl'] as const;

const answered = (point: string, option: string, task: string, why: string) =>
  ({
    id: point,
    type: 'answered',
    point,
    option,
    weight: 15,
    task,
    hints: [
      'The two standards describe the same cabling with different words.',
      'The codex page “Standards on site” has the names side by side.',
      why,
    ] as [string, string, string],
    debrief: { pass: why, fail: `Not matched correctly. ${why}` },
  }) as const;

export default defineMission({
  id: '1.6',
  act: 1,
  title: 'Two languages',
  summary:
    'The customer’s specification uses the international cabling standard. Match its words to the TIA names you know.',
  objectives: ['1.5', '3.1'],
  codex: 'standards-on-site',
  briefing: {
    ticket: 'TASK-1106',
    from: 'mentor',
    customer: 'accounting',
    context:
      'Marula Ledger’s consultant wrote their cabling specification in ISO/IEC 11801 terms, as many South African specifications are. Our drawings use TIA names. Same hall, same cables, two vocabularies.',
    task: 'Walk Hall A with the specification. At each marked place, match the specification’s word to the TIA name, then answer its two questions about the cabling itself.',
  },
  scenario: {
    site: 'jnb1',
    seed: 1106,
    setup: [],
    belt: ['tablet'],
    points: [
      space(
        'eni',
        'External network interface',
        'entrance',
        ['mda', 'entrance', 'eda', 'hda'],
        'The specification marks this corner, where the carriers’ cables come in, as the “external network interface”. What do our drawings call it?',
        'Right. Both mean the place where outside cabling meets the building’s own.',
        { x: -10, z: 5.8, w: 3, d: 3 },
      ),
      space(
        'md',
        'Main distributor',
        'mda',
        ['hda', 'mda', 'entrance', 'eda'],
        'The specification calls this the “main distributor”: the centre all the backbone cabling meets. TIA name?',
        'Right. The main distributor sits in what TIA calls the MDA.',
        { x: 9, z: 5.4, w: 4, d: 3.6 },
      ),
      space(
        'zd',
        'Zone distributor',
        'hda',
        ['eda', 'entrance', 'mda', 'hda'],
        'The specification calls this a “zone distributor”: it serves one zone of rows. TIA name?',
        'Right. A zone distributor is what TIA calls the horizontal cross-connect, in the HDA.',
        { x: 7, z: -5.4, w: 4, d: 3 },
      ),
      space(
        'eo',
        'Equipment outlet',
        'eda',
        ['mda', 'hda', 'eda', 'entrance'],
        'The specification’s cabling ends at “equipment outlets” in each rack of Row A. Which TIA space are they in?',
        'Right. The equipment outlets are the panels in the EDA racks, where the servers patch in.',
        { x: -3, z: 0, w: 1.2, d: 1 },
      ),
      {
        room: 'hall-a',
        x: 0,
        z: -5.6,
        w: 3,
        d: 2,
        id: 'class',
        name: 'Channel class',
        colour: '#2f8f6f',
        prompt:
          'The specification asks for “Class EA channels” to every equipment outlet. What do you order?',
        options: [
          {
            id: 'cat6',
            text: 'Category 6 cable and parts',
            reply: 'Category 6 parts make a Class E channel. EA needs one step better throughout.',
          },
          {
            id: 'cat6a',
            text: 'Category 6A cable and parts',
            reply:
              'Right. ISO grades the whole channel with a Class and the parts with a Category: Class EA needs Category 6A parts.',
            right: true,
          },
          {
            id: 'class-only',
            text: 'Ask for “Class EA cable”',
            reply:
              'Suppliers sell cable and parts by Category. The Class is what the finished channel must achieve when tested.',
          },
          {
            id: 'cat8',
            text: 'Category 8 cable and parts',
            reply: 'More than asked for, much stiffer and dearer, and for short links only.',
          },
        ],
      },
      {
        room: 'hall-a',
        x: -5.5,
        z: -5.6,
        w: 3,
        d: 2,
        id: 'pl',
        name: 'Test report',
        colour: '#2f8f6f',
        prompt:
          'The specification says every “permanent link” must be tested and the results handed over. Is that the same thing our certifier calls a permanent link?',
        options: [
          {
            id: 'same',
            text: 'Yes: panel to outlet, the installed cable without the patch leads',
            reply:
              'Right. Permanent link and channel mean the same in both standards. The test limits come from the standard the specification names.',
            right: true,
          },
          {
            id: 'channel',
            text: 'No: in ISO it includes the patch leads',
            reply: 'That’s the channel, in both standards: the permanent link plus the leads.',
          },
          {
            id: 'none',
            text: 'No: ISO has no permanent link, only channels',
            reply: 'ISO/IEC 11801 uses both terms, as TIA does.',
          },
        ],
      },
    ],
    mentor: [
      {
        on: '^action answer class cat6$',
        say: 'Lerato: “Class is the channel, category is the parts. The letters after E matter: EA is the 10 Gb/s one.”',
      },
    ],
  },
  checks: [
    answered(
      'eni',
      'entrance',
      'Match “External network interface”',
      'The external network interface is in the entrance room.',
    ),
    answered('md', 'mda', 'Match “Main distributor”', 'The main distributor is in the MDA.'),
    answered(
      'zd',
      'hda',
      'Match “Zone distributor”',
      'The zone distributor is in the HDA, as the horizontal cross-connect.',
    ),
    answered(
      'eo',
      'eda',
      'Match “Equipment outlet”',
      'Equipment outlets are in the EDA, in each rack.',
    ),
    answered('class', 'cat6a', 'Order for “Class EA”', 'Class EA channels need Category 6A parts.'),
    answered(
      'pl',
      'same',
      'Read “permanent link” correctly',
      'A permanent link is the installed cable without the patch leads, in both standards.',
    ),
    {
      id: 'first-try',
      type: 'firstTry',
      points: [...POINTS],
      weight: 10,
      category: 'tidiness',
      task: 'Match every term at the first try',
      hints: [
        'Read each ISO name for what it does.',
        'The codex page lists them side by side.',
        'Each wrong reply explains why.',
      ],
      debrief: {
        pass: 'Every term matched at the first try.',
        fail: 'At least one term needed a second try.',
      },
    },
  ],
  quiz: ['q.1-6.class', 'q.1-6.floor', 'q.1-6.same', 'q.1-6.spec'],
  debrief: {
    realWorld:
      'Before you quote or install, read which standard the specification names, and its edition. Use its words in your test reports and handover, so the customer’s consultant can check your work against their document.',
  },
  sources: [
    { kind: 'objectives', ref: 'N10-009 objectives 1.5 and 3.1', verify: true },
    {
      kind: 'standard',
      ref: 'ISO/IEC 11801-1 and 11801-5 (generic cabling; data centres)',
      verify: true,
    },
    {
      kind: 'standard',
      ref: 'ANSI/TIA-568.0-E and ANSI/TIA-942 (current revisions)',
      verify: true,
    },
  ],
});
