/**
 * Act 1 knowledge checks. Written in our own words; each item is tagged with the objectives it
 * practises and the sources behind its facts.
 */
import type { QuizItem } from '../schema';

const objectives = (ref: string) =>
  ({ kind: 'objectives', ref: `N10-009 objective ${ref}`, verify: true }) as const;

export const act1Quiz: QuizItem[] = [
  // ---------------------------------------------------------------- Mission 1.1
  {
    id: 'q.1-1.rack-unit',
    objectives: ['2.4'],
    difficulty: 1,
    prompt: 'A server is described as "2U". How much vertical rack space does it take?',
    options: [
      { id: 'a', text: 'About 89 mm: two rack units of 44.45 mm each' },
      { id: 'b', text: 'About 51 mm: two rack units of 1 inch each' },
      { id: 'c', text: 'Half the rack: it uses two of the rack’s four sections' },
      { id: 'd', text: 'It depends on the server maker; U is not a fixed size' },
    ],
    answer: 'a',
    explanation:
      'A rack unit is a fixed height of 1.75 inches (44.45 mm), so a 2U device needs twice that. Fixed units let any maker’s equipment fit any standard rack.',
    sources: [{ kind: 'standard', ref: 'EIA-310-E, rack unit', verify: true }, objectives('2.4')],
  },
  {
    id: 'q.1-1.why-a-b',
    objectives: ['2.4', '3.1'],
    difficulty: 1,
    prompt:
      'A server has two power supplies. Why does one cord go to PDU A and the other to PDU B?',
    options: [
      { id: 'a', text: 'So the server keeps running if one feed, PDU or breaker fails' },
      { id: 'b', text: 'So the server can draw twice as much power when it is busy' },
      { id: 'c', text: 'Because each power supply only runs half of the server' },
      { id: 'd', text: 'So the PDUs wear out at the same rate' },
    ],
    answer: 'a',
    explanation:
      'Each power supply can run the server on its own. Putting them on separate feeds removes a single point of failure: losing one side leaves the other carrying the load.',
    sources: [objectives('2.4'), { kind: 'game', ref: 'JNB1 A and B power design' }],
  },
  {
    id: 'q.1-1.same-feed',
    objectives: ['2.4'],
    difficulty: 2,
    prompt:
      'Both of a server’s power supplies are plugged into PDU A. What happens if PDU A’s breaker trips?',
    options: [
      { id: 'a', text: 'The server goes off, even though it has two power supplies' },
      { id: 'b', text: 'The server switches to its second power supply and keeps running' },
      { id: 'c', text: 'Nothing: the server’s battery takes over' },
      { id: 'd', text: 'PDU B notices and takes over the outlets' },
    ],
    answer: 'a',
    explanation:
      'Redundant power supplies only help if they are fed from different sources. With both on PDU A, one breaker takes both supplies down at once.',
    sources: [objectives('2.4'), { kind: 'game', ref: 'JNB1 A and B power design' }],
  },
  {
    id: 'q.1-1.airflow',
    objectives: ['2.4'],
    difficulty: 2,
    prompt:
      'The racks face the cold aisle. A server draws air in at its front and blows it out of the back. How should it be mounted?',
    options: [
      { id: 'a', text: 'Front of the server at the front of the rack, facing the cold aisle' },
      { id: 'b', text: 'Front of the server facing the hot aisle, so it can cool the exhaust' },
      { id: 'c', text: 'Either way: the room’s cooling mixes the air anyway' },
      { id: 'd', text: 'Sideways, so it pulls air from both aisles' },
    ],
    answer: 'a',
    explanation:
      'Hot and cold aisles only work when every device breathes in from the cold side. A server mounted backwards pulls in hot exhaust and can overheat.',
    sources: [objectives('2.4')],
  },

  // ---------------------------------------------------------------- Mission 1.2
  {
    id: 'q.1-2.channel',
    objectives: ['1.5', '2.4'],
    difficulty: 2,
    prompt: 'What is the difference between a permanent link and a channel?',
    options: [
      {
        id: 'a',
        text: 'The permanent link is the installed cable between panels; the channel also includes the patch leads, from device to device',
      },
      {
        id: 'b',
        text: 'The permanent link is the patch lead at each end; the channel is the cable in the tray',
      },
      { id: 'c', text: 'A permanent link is copper and a channel is fibre' },
      { id: 'd', text: 'They are two names for the same thing' },
    ],
    answer: 'a',
    explanation:
      'The permanent link stays in the building: panel to panel. Add the leads that connect equipment at each end and you have the whole channel that the signal travels.',
    sources: [
      { kind: 'standard', ref: 'ANSI/TIA-568.2-D, permanent link and channel', verify: true },
      objectives('1.5'),
    ],
  },
  {
    id: 'q.1-2.lengths',
    objectives: ['1.5'],
    difficulty: 2,
    prompt: 'For twisted-pair copper, what are the usual length limits?',
    options: [
      { id: 'a', text: 'Channel up to 100 m, of which the permanent link is up to 90 m' },
      { id: 'b', text: 'Channel up to 90 m, of which the permanent link is up to 100 m' },
      { id: 'c', text: 'Channel up to 300 m, if you use Cat6A' },
      { id: 'd', text: 'There is no limit as long as the link comes up' },
    ],
    answer: 'a',
    explanation:
      'The 100 m channel leaves about 10 m for the patch leads at both ends once the 90 m permanent link is used up. A longer run needs a switch in between or fibre.',
    sources: [
      {
        kind: 'standard',
        ref: 'ANSI/TIA-568.2-D, channel and permanent link lengths',
        verify: true,
      },
      objectives('1.5'),
    ],
  },
  {
    id: 'q.1-2.why-certify',
    objectives: ['5.5'],
    difficulty: 2,
    prompt: 'Why certify a new link instead of only checking that every wire connects?',
    options: [
      {
        id: 'a',
        text: 'A certifier also checks pairing and length against the cable category; a wire can connect and still be wrong',
      },
      { id: 'b', text: 'A continuity check takes much longer' },
      { id: 'c', text: 'A certifier repairs small faults while it tests' },
      { id: 'd', text: 'Only a certifier can tell whether the switch port is enabled' },
    ],
    answer: 'a',
    explanation:
      'Continuity only proves each pin reaches the matching pin. A certifier tests the link as a whole, so it also catches problems such as split pairs or runs that are too long.',
    sources: [objectives('5.5')],
  },
  {
    id: 'q.1-2.mac-learning',
    objectives: ['2.2'],
    difficulty: 2,
    prompt: 'How does a switch learn which port leads to a particular MAC address?',
    options: [
      { id: 'a', text: 'It notes the source address of each frame and the port it arrived on' },
      { id: 'b', text: 'It reads the destination address of frames it sends out' },
      { id: 'c', text: 'An administrator types every address into the table' },
      { id: 'd', text: 'It asks a DHCP server' },
    ],
    answer: 'a',
    explanation:
      'Every frame that arrives tells the switch "this address lives through this port". That is why srv-02 showed up on Ethernet1/5 as soon as it sent its first ping.',
    sources: [{ kind: 'standard', ref: 'IEEE 802.1Q, learning process', verify: true }],
  },

  // ---------------------------------------------------------------- Mission 1.3
  {
    id: 'q.1-3.continuity',
    objectives: ['5.2', '5.5'],
    difficulty: 3,
    prompt: 'Why does a simple continuity tester pass a lead that has a split pair?',
    options: [
      {
        id: 'a',
        text: 'Every pin still reaches the matching pin; the fault is in which wires are twisted together',
      },
      { id: 'b', text: 'A split pair only appears when the lead is hot' },
      { id: 'c', text: 'Continuity testers ignore pins 3 and 6' },
      { id: 'd', text: 'It doesn’t: a continuity tester always catches a split pair' },
    ],
    answer: 'a',
    explanation:
      'In a split pair the pin-to-pin map looks perfect, but two signals share wires from different twisted pairs. The twist is what cancels noise, so the link picks up errors under load.',
    sources: [
      { kind: 'standard', ref: 'ANSI/TIA-568.2-D, pair assignments', verify: true },
      objectives('5.2'),
    ],
  },
  {
    id: 'q.1-3.crc',
    objectives: ['5.2'],
    difficulty: 2,
    prompt:
      'Which interface counter most directly points to a physical problem such as a damaged cable?',
    options: [
      { id: 'a', text: 'CRC errors' },
      { id: 'b', text: 'Output frames' },
      { id: 'c', text: 'Broadcasts' },
      { id: 'd', text: 'MAC addresses learned' },
    ],
    answer: 'a',
    explanation:
      'A CRC error means a frame arrived damaged: what was received doesn’t match its checksum. A steady climb usually means trouble at layer 1, such as cabling.',
    sources: [objectives('5.2')],
  },
  {
    id: 'q.1-3.first-step',
    objectives: ['5.1'],
    difficulty: 1,
    prompt: 'A customer reports slow transfers. What should you do first?',
    options: [
      {
        id: 'a',
        text: 'Find out more: gather information, check what changed and look at the evidence',
      },
      { id: 'b', text: 'Replace the cable to the server' },
      { id: 'c', text: 'Restart the switch' },
      { id: 'd', text: 'Write up the fix in the ticket' },
    ],
    answer: 'a',
    explanation:
      'A structured method starts by identifying the problem. Changing things before you understand them wastes time and can hide the real cause.',
    sources: [objectives('5.1')],
  },
  {
    id: 'q.1-3.clear-counters',
    objectives: ['5.1', '5.2'],
    difficulty: 2,
    prompt: 'Why clear a port’s counters after fixing a cabling fault?',
    options: [
      {
        id: 'a',
        text: 'So any new errors stand out; the old totals would hide whether the fix worked',
      },
      { id: 'b', text: 'Clearing the counters resets the link speed' },
      { id: 'c', text: 'The switch won’t use the new cable until the counters are cleared' },
      { id: 'd', text: 'To delete the evidence of the fault' },
    ],
    answer: 'a',
    explanation:
      'Counters keep their totals until cleared. Starting from zero after the fix, then watching for a while, shows clearly whether errors are still happening.',
    sources: [objectives('5.1')],
  },
];
