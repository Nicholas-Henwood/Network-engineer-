/**
 * Act 0 knowledge checks. Written in our own words; each item is tagged with the objectives it
 * practises and the sources behind its facts.
 */
import type { QuizItem } from '../schema';

const objectives = (ref: string) =>
  ({ kind: 'objectives', ref: `N10-009 objective ${ref}`, verify: true }) as const;
const jnb1 = (ref: string) => ({ kind: 'game', ref }) as const;
const tia942 = { kind: 'standard', ref: 'ANSI/TIA-942, data centre spaces', verify: true } as const;

export const act0Quiz: QuizItem[] = [
  // ---------------------------------------------------------------- Mission 0.1
  {
    id: 'q.0-1.tailgating',
    objectives: ['4.1'],
    difficulty: 1,
    prompt: 'Which of these is tailgating?',
    options: [
      { id: 'a', text: 'Using a colleague’s password to log in to a switch' },
      { id: 'b', text: 'Following someone through a secure door without badging in yourself' },
      { id: 'c', text: 'Parking too close to the loading bay door' },
      { id: 'd', text: 'Signing the visitor log for two people at once' },
    ],
    answer: 'b',
    explanation:
      'The door was opened by someone else’s badge, so the log never shows the second person. Politeness is what makes it work, which is why the rule is the same for everyone.',
    sources: [objectives('4.1')],
  },
  {
    id: 'q.0-1.mantrap',
    objectives: ['4.1'],
    difficulty: 1,
    prompt: 'What does a mantrap add that a single badge door doesn’t have?',
    options: [
      { id: 'a', text: 'It keeps the cold air inside the hall' },
      { id: 'b', text: 'It lets several people through on one badge' },
      { id: 'c', text: 'It makes sure only one person gets through for each badge' },
      { id: 'd', text: 'It replaces the need for a badge' },
    ],
    answer: 'c',
    explanation:
      'With a single door, anyone can follow you in. Two doors that are never open together give each person their own check and their own log entry.',
    sources: [objectives('4.1')],
  },
  {
    id: 'q.0-1.log',
    objectives: ['4.1'],
    difficulty: 2,
    prompt: 'A rack was tampered with last Tuesday. Which record helps most?',
    options: [
      { id: 'a', text: 'A log of who entered, with times, and which badge opened which door' },
      { id: 'b', text: 'A list of everyone who works for the company' },
      { id: 'c', text: 'The hall’s temperature readings' },
      { id: 'd', text: 'The switch’s MAC address table as it is today' },
    ],
    answer: 'a',
    explanation:
      'Access logs only help if they are complete and in people’s own names. That is why borrowed badges and half-filled visitor logs matter.',
    sources: [objectives('4.1')],
  },
  {
    id: 'q.0-1.why-physical',
    objectives: ['4.1'],
    difficulty: 2,
    prompt: 'Why does network security start with the building?',
    options: [
      { id: 'a', text: 'Because firewalls only work in locked rooms' },
      {
        id: 'b',
        text: 'Because someone at the rack can get round many controls, such as by plugging in a device or a console cable',
      },
      { id: 'c', text: 'Because CompTIA requires a mantrap' },
      { id: 'd', text: 'Because badges encrypt the network traffic' },
    ],
    answer: 'b',
    explanation:
      'Hands on the equipment beat most software controls. Locks, badges and logs are the first layer, and the network’s own security builds on them.',
    sources: [objectives('4.1')],
  },
  // ---------------------------------------------------------------- Mission 0.2
  {
    id: 'q.0-2.esd',
    objectives: ['2.4'],
    difficulty: 1,
    prompt: 'What does an ESD strap do?',
    options: [
      { id: 'a', text: 'Protects you from the mains supply' },
      { id: 'b', text: 'Stops you from dropping parts' },
      { id: 'c', text: 'Measures the static in the room' },
      {
        id: 'd',
        text: 'Keeps you and the equipment at the same electrical level, so no spark jumps',
      },
    ],
    answer: 'd',
    explanation:
      'It drains the charge on your body into the rack’s metal. It does not protect you from mains voltage, so never treat it as electrical safety gear.',
    sources: [objectives('2.4')],
  },
  {
    id: 'q.0-2.gas',
    objectives: ['2.4'],
    difficulty: 1,
    prompt: 'You’re in the hall when the gas release warning sounds. What comes first?',
    options: [
      { id: 'a', text: 'Shut the servers down properly' },
      { id: 'b', text: 'Leave by the nearest exit and close the door' },
      { id: 'c', text: 'Phone the NOC from the rack' },
      { id: 'd', text: 'Look for the fire so you can report it' },
    ],
    answer: 'b',
    explanation:
      'The gas works by changing the air in the room. The delay before it is released is there for people to get out. You can phone from the assembly point.',
    sources: [objectives('2.4'), jnb1('JNB1 fire drill')],
  },
  {
    id: 'q.0-2.hot-swap',
    objectives: ['2.4', '5.1'],
    difficulty: 2,
    prompt:
      'A server with two power supplies shows an amber light on one of them. What is the biggest risk while you replace it?',
    options: [
      { id: 'a', text: 'Taking out the healthy one by mistake, which switches the server off' },
      { id: 'b', text: 'The server running twice as fast on one supply' },
      { id: 'c', text: 'The network leads changing speed' },
      { id: 'd', text: 'Losing the server’s saved settings' },
    ],
    answer: 'a',
    explanation:
      'The server has only one working supply left. Match the light, the position and the ticket before you touch a cord.',
    sources: [objectives('5.1')],
  },
  {
    id: 'q.0-2.lift',
    objectives: ['2.4'],
    difficulty: 1,
    prompt: 'A boxed chassis has a 48 kg label. How should it get into the rack?',
    options: [
      { id: 'a', text: 'One strong person, with a straight back' },
      { id: 'b', text: 'Two or more people, or a lifting device' },
      { id: 'c', text: 'Slide it up the rails from the floor' },
      { id: 'd', text: 'Take the weight off by powering it on first' },
    ],
    answer: 'b',
    explanation:
      'The label tells you to plan the lift before you start. Heavy equipment also goes low in the rack, so the rack stays stable.',
    sources: [objectives('2.4'), jnb1('JNB1 lifting rule')],
  },
  // ---------------------------------------------------------------- Mission 0.3
  {
    id: 'q.0-3.mda',
    objectives: ['1.6', '3.1'],
    difficulty: 1,
    prompt: 'Which space holds the core switches and is the centre of the cabling?',
    options: [
      { id: 'a', text: 'The entrance room' },
      { id: 'b', text: 'The equipment distribution area' },
      { id: 'c', text: 'The main distribution area' },
      { id: 'd', text: 'The network operations centre' },
    ],
    answer: 'c',
    explanation:
      'All the backbone cabling meets in the MDA. Every data centre has at least one, however small.',
    sources: [tia942],
  },
  {
    id: 'q.0-3.demarc',
    objectives: ['1.6'],
    difficulty: 2,
    prompt: 'What does the demarcation point tell you?',
    options: [
      { id: 'a', text: 'Where the carrier’s responsibility ends and the site’s begins' },
      { id: 'b', text: 'Where the hot aisle meets the cold aisle' },
      { id: 'c', text: 'Which racks belong to which customer' },
      { id: 'd', text: 'Which switch is the root of the network' },
    ],
    answer: 'a',
    explanation:
      'It’s usually in the entrance room. When a line fails, testing up to that point shows whose fault it is to fix.',
    sources: [objectives('1.6'), tia942],
  },
  {
    id: 'q.0-3.eda',
    objectives: ['1.6'],
    difficulty: 1,
    prompt: 'A ticket says “replace the server in EDA, row A”. Where do you go?',
    options: [
      { id: 'a', text: 'To the room where the carriers’ cables come in' },
      { id: 'b', text: 'To the people watching the video wall' },
      { id: 'c', text: 'To the panels that feed a group of rows' },
      { id: 'd', text: 'To the racks with the servers in them' },
    ],
    answer: 'd',
    explanation:
      'The equipment distribution area is where servers and storage stand. It takes up most of the floor.',
    sources: [tia942],
  },
  {
    id: 'q.0-3.backbone',
    objectives: ['1.6', '3.1'],
    difficulty: 2,
    prompt: 'Which of these is backbone cabling?',
    options: [
      { id: 'a', text: 'The patch lead from a server to its patch panel' },
      { id: 'b', text: 'The fibre between the main and a horizontal distribution area' },
      { id: 'c', text: 'The cords from a server to its PDUs' },
      { id: 'd', text: 'The cable from a horizontal distribution area to one rack' },
    ],
    answer: 'b',
    explanation:
      'Backbone cabling joins the entrance room, the MDA and the HDAs. From an HDA out to the racks is horizontal cabling.',
    sources: [tia942],
  },
  // ---------------------------------------------------------------- Mission 0.4
  {
    id: 'q.0-4.aisles',
    objectives: ['2.4'],
    difficulty: 1,
    prompt: 'Why do the fronts of two rows of racks face each other?',
    options: [
      { id: 'a', text: 'So that technicians can reach both rows at once' },
      { id: 'b', text: 'So that both rows take their air from the same cool aisle' },
      { id: 'c', text: 'So that the network cables are shorter' },
      { id: 'd', text: 'So that the hot air from one row warms the other' },
    ],
    answer: 'b',
    explanation:
      'Fronts face a cold aisle and backs face a hot aisle, so no rack breathes in another rack’s exhaust.',
    sources: [objectives('2.4')],
  },
  {
    id: 'q.0-4.blank',
    objectives: ['2.4'],
    difficulty: 1,
    prompt: 'What is a blanking panel for?',
    options: [
      { id: 'a', text: 'Closing an empty position so hot air can’t come round to the front' },
      { id: 'b', text: 'Reserving a position for a future server' },
      { id: 'c', text: 'Hiding a customer’s equipment from others' },
      { id: 'd', text: 'Blocking unused switch ports' },
    ],
    answer: 'a',
    explanation:
      'An open position is a short cut for hot air. Closing it keeps the cool supply air going through the equipment instead.',
    sources: [objectives('2.4')],
  },
  {
    id: 'q.0-4.backwards',
    objectives: ['2.4', '5.1'],
    difficulty: 2,
    prompt:
      'One rack’s intake is 7 °C warmer than its neighbours’, and from the cold aisle you can see network ports on a server. What is the likely cause?',
    options: [
      { id: 'a', text: 'The hall’s cooling has failed' },
      { id: 'b', text: 'The server is on the wrong power feed' },
      { id: 'c', text: 'The switch has too many ports in use' },
      { id: 'd', text: 'The server is mounted backwards and blows hot air into the cold aisle' },
    ],
    answer: 'd',
    explanation:
      'A server’s network ports are normally at its back. If you see them from the cold aisle, its hot air is coming out there too. A cooling failure would warm every rack.',
    sources: [objectives('5.1'), jnb1('Rack air model')],
  },
  {
    id: 'q.0-4.intake',
    objectives: ['2.4'],
    difficulty: 2,
    prompt: 'The hot aisle is 38 °C and every rack’s intake is 21 °C. What should you do?',
    options: [
      { id: 'a', text: 'Raise an urgent incident: the hot aisle is too hot' },
      { id: 'b', text: 'Take out some blanking panels to let the hot air through' },
      { id: 'c', text: 'Nothing: the air going into the equipment is what counts' },
      { id: 'd', text: 'Turn half of the servers round' },
    ],
    answer: 'c',
    explanation:
      'The hot aisle is meant to be hot. It shows the exhaust is going where it should. The intake temperature tells you whether the equipment is comfortable.',
    sources: [objectives('2.4'), jnb1('Temperatures in the question are examples')],
  },
  // ---------------------------------------------------------------- Mission 0.5
  {
    id: 'q.0-5.ups-role',
    objectives: ['3.3', '2.4'],
    difficulty: 1,
    prompt: 'The site has generators. Why does it also need a UPS?',
    options: [
      { id: 'a', text: 'To make the generators quieter' },
      { id: 'b', text: 'To carry the load, without a gap, until the generators are ready' },
      { id: 'c', text: 'To run the site for days without fuel' },
      { id: 'd', text: 'To choose between the grid and the generators' },
    ],
    answer: 'b',
    explanation:
      'An engine takes time to start, and a server can’t wait. The batteries fill that gap, and they also smooth out short dips.',
    sources: [objectives('3.3')],
  },
  {
    id: 'q.0-5.ats',
    objectives: ['3.3'],
    difficulty: 1,
    prompt: 'Which device moves the site’s supply from the grid to the generators?',
    options: [
      { id: 'a', text: 'The rack PDU' },
      { id: 'b', text: 'The UPS' },
      { id: 'c', text: 'The automatic transfer switch' },
      { id: 'd', text: 'The core switch' },
    ],
    answer: 'c',
    explanation:
      'The ATS watches both supplies and connects one at a time. It also waits for a steady grid before it moves back.',
    sources: [objectives('3.3')],
  },
  {
    id: 'q.0-5.electrician',
    objectives: ['2.4'],
    difficulty: 1,
    prompt: 'A breaker on a distribution board has tripped and half a rack is off. What do you do?',
    options: [
      { id: 'a', text: 'Report it and log a job for the facilities electrician' },
      { id: 'b', text: 'Switch it back on and watch it for a minute' },
      { id: 'c', text: 'Swap the breaker with a spare one from the same board' },
      { id: 'd', text: 'Run an extension cord from the next rack' },
    ],
    answer: 'a',
    explanation:
      'A breaker trips for a reason, and the board is part of the building’s installation. In South Africa that work belongs to a registered electrician. Your side starts at the rack PDU’s outlets.',
    sources: [
      {
        kind: 'standard',
        ref: 'SANS 10142-1 and the Electrical Installation Regulations, 2009',
        verify: true,
      },
    ],
  },
  {
    id: 'q.0-5.a-b',
    objectives: ['3.3', '2.4'],
    difficulty: 2,
    prompt:
      'UPS A is taken out for service for an hour. Which servers in the hall are at risk of going off right away?',
    options: [
      { id: 'a', text: 'All of them' },
      { id: 'b', text: 'The ones with both cords on feed B' },
      { id: 'c', text: 'The ones with the longest uptime' },
      { id: 'd', text: 'The ones with every cord on feed A' },
    ],
    answer: 'd',
    explanation:
      'If feed A goes dead, a server with one cord on each feed keeps running on B. A server that depends only on A has nothing left.',
    sources: [objectives('3.3'), jnb1('JNB1 A and B power design')],
  },
];
