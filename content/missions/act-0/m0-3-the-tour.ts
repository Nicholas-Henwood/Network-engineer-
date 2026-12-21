import { defineMission, type MissionInput } from '../../schema';

const NAMES = {
  entrance: 'Entrance room',
  mda: 'Main distribution area (MDA)',
  hda: 'Horizontal distribution area (HDA)',
  eda: 'Equipment distribution area (EDA)',
  noc: 'Network operations centre (NOC)',
} as const;
type Space = keyof typeof NAMES;

/** Why each wrong name doesn't fit, in one line about what that space is for. */
const HOLDS: Record<Space, string> = {
  entrance: 'The entrance room is where cables from outside the building come in.',
  mda: 'The MDA is the centre of the cabling, where the core switches are.',
  hda: 'The HDA sits between the centre and the equipment rows, and serves a group of rows.',
  eda: 'The EDA is where the servers themselves stand.',
  noc: 'The NOC is where people watch the network. No customer equipment lives there.',
};

type PointInput = NonNullable<MissionInput['scenario']['points']>[number];

function space(
  id: Space,
  options: Space[],
  prompt: string,
  why: string,
  place: Pick<PointInput, 'room' | 'x' | 'z' | 'w' | 'd'>,
): PointInput {
  return {
    ...place,
    id,
    name: NAMES[id],
    hidden: true,
    colour: '#3f7fbf',
    prompt,
    options: options.map((o) => ({
      id: o,
      text: NAMES[o],
      reply: o === id ? why : `Not here. ${HOLDS[o]}`,
      right: o === id,
    })),
  };
}

const named = (id: Space, weight: number, hint: string, exact: string) =>
  ({
    id,
    type: 'answered',
    point: id,
    option: id,
    weight,
    task: `Find and name the ${NAMES[id]}`,
    hints: [hint, HOLDS[id], `${exact} Name it “${NAMES[id]}”.`] as [string, string, string],
    debrief: {
      pass: `You found the ${NAMES[id]}. ${HOLDS[id]}`,
      fail: `The ${NAMES[id]} wasn’t named correctly. ${HOLDS[id]}`,
    },
  }) as const;

export default defineMission({
  id: '0.3',
  act: 0,
  title: 'The tour',
  summary: 'Walk the site with Lerato and name the spaces a data centre is made of.',
  objectives: ['1.6', '3.1'],
  codex: 'data-centre-spaces',
  briefing: {
    ticket: 'TASK-1003',
    from: 'mentor',
    customer: 'operator',
    context:
      'Tickets and drawings don’t say “the corner by the door”. They say MDA, HDA and EDA. Learn the names once and you can find your way around any site that uses them.',
    task: 'Look at the security zones first. Then visit the marked areas in Hall A and the NOC building, work out what each one is for from what you see there, and give it its name.',
  },
  scenario: {
    site: 'jnb1',
    seed: 1003,
    setup: [],
    belt: ['tablet'],
    points: [
      space(
        'entrance',
        ['mda', 'entrance', 'eda', 'noc'],
        'Thick black cables come up through the floor from the street. Each ends in a box with a different carrier’s name on it. What is this space?',
        'Right. The carriers’ responsibility ends here and ours begins. A line on this wall is where one company’s fault becomes another’s.',
        { room: 'hall-a', x: -10, z: 5.8, w: 3, d: 3 },
      ),
      space(
        'mda',
        ['hda', 'eda', 'mda', 'entrance'],
        'Two core switches and a wall of fibre panels. Fibre runs from here to every part of the hall, and nothing in the hall works without it. What is this space?',
        'Right. Every site has at least one MDA, and all the backbone cabling meets here.',
        { room: 'hall-a', x: 9, z: 5.4, w: 4, d: 3.6 },
      ),
      space(
        'hda',
        ['entrance', 'hda', 'noc', 'mda'],
        'Fibre arrives from the core switches. From the panels here, shorter cables fan out to one group of rows. What is this space?',
        'Right. Bigger halls have one for each group of rows, so cables stay short. A small site can do without it.',
        { room: 'hall-a', x: 7, z: -5.4, w: 4, d: 3 },
      ),
      space(
        'eda',
        ['mda', 'noc', 'hda', 'eda'],
        'The end of Row A: racks of customer servers, each with its own patch panel and switch. What is this space?',
        'Right. This is most of the floor, and most of your work.',
        { room: 'hall-a', x: -3, z: 0, w: 1.2, d: 1 },
      ),
      space(
        'noc',
        ['mda', 'entrance', 'hda', 'noc'],
        'A video wall of graphs and alarms, and people at desks with headsets. It isn’t in the hall at all. What is this space?',
        'Right. Ayesha’s team watches the network from here day and night. When you phone in from the floor, they answer.',
        { room: 'noc', x: -30, z: 6.6, w: 7, d: 3 },
      ),
    ],
    mentor: [
      {
        on: '^action overlay zones$',
        say: 'Lerato: “The colours show who may be where. The closer you get to the equipment, the fewer people have access. The hall itself is the white space.”',
      },
      {
        on: '^action answer hda hda$',
        say: 'Lerato: “Easy to mix up with the MDA. Ask yourself: does everything pass through here, or only this group of rows?”',
      },
    ],
  },
  checks: [
    {
      id: 'zones',
      type: 'happened',
      evidence: ['^action overlay zones$'],
      weight: 10,
      task: 'Look at the security zones on the floor plan',
      hints: [
        'The floor plan can show more than walls.',
        'There’s an overlay button on the site map and in each room.',
        'Tap the overlay button until the security zones appear.',
      ],
      debrief: {
        pass: 'You checked which areas are public, controlled and white space.',
        fail: 'You never looked at the security zones. They tell you where you may be before you walk there.',
      },
    },
    named(
      'entrance',
      18,
      'Look for the place where cables come in from the street.',
      'In Hall A, open the marked area in the corner by the door.',
    ),
    named(
      'mda',
      18,
      'Look for the place that everything else depends on.',
      'In Hall A, open the large marked area at the front right.',
    ),
    named(
      'hda',
      18,
      'Look for the space between the centre and the rows.',
      'In Hall A, open the marked area at the back right.',
    ),
    named(
      'eda',
      18,
      'Look for the customers’ servers.',
      'In Hall A, open the marked area at the end of Row A.',
    ),
    named(
      'noc',
      18,
      'One of the five spaces isn’t in Hall A.',
      'On the site map, open “NOC and offices”, then the marked area.',
    ),
    {
      id: 'first-try',
      type: 'firstTry',
      points: ['entrance', 'mda', 'hda', 'eda', 'noc'],
      weight: 10,
      category: 'tidiness',
      task: 'Name every space right the first time',
      hints: [
        'Read what is there before you look at the names.',
        'Follow the cables: street, centre, rows, servers.',
        'You can’t change this one now. Play the mission again to get it.',
      ],
      debrief: {
        pass: 'You named every space right the first time.',
        fail: 'At least one space took more than one try.',
      },
    },
  ],
  quiz: ['q.0-3.mda', 'q.0-3.demarc', 'q.0-3.eda', 'q.0-3.backbone'],
  debrief: {
    realWorld:
      'Small sites fold these spaces together: the entrance room, MDA and HDA can share one corner of one room. Large ones have several of each. When a ticket says “MDA, rack 3”, find the site’s own drawing first. The names are shared, but the layout never is.',
  },
  sources: [
    { kind: 'standard', ref: 'ANSI/TIA-942, data centre spaces', verify: true },
    { kind: 'objectives', ref: 'N10-009 objectives 1.6 and 3.1', verify: true },
  ],
});
