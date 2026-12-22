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

  // ---------------------------------------------------------------- Mission 1.4
  {
    id: 'q.1-4.order',
    objectives: ['1.1'],
    difficulty: 1,
    prompt: 'Which list has the OSI layers in order, from layer 1 up?',
    options: [
      {
        id: 'a',
        text: 'Physical, network, data link, transport, session, application, presentation',
      },
      {
        id: 'b',
        text: 'Physical, data link, network, transport, session, presentation, application',
      },
      {
        id: 'c',
        text: 'Application, transport, network, data link, physical, session, presentation',
      },
      {
        id: 'd',
        text: 'Data link, physical, network, session, transport, presentation, application',
      },
    ],
    answer: 'b',
    explanation:
      'From the bottom: physical, data link, network, transport, session, presentation, application. Many people learn it with a memory phrase of their own.',
    sources: [objectives('1.1'), { kind: 'standard', ref: 'ISO/IEC 7498-1', verify: true }],
  },
  {
    id: 'q.1-4.bottom-up',
    objectives: ['5.1'],
    difficulty: 1,
    prompt: 'A server can’t be reached. Why check the link light before its IP settings?',
    options: [
      { id: 'a', text: 'IP settings can’t be checked remotely' },
      { id: 'b', text: 'Link lights are more often wrong than IP settings' },
      { id: 'c', text: 'Without layer 1, nothing above it can work, and it is quick to check' },
      { id: 'd', text: 'The standard requires it' },
    ],
    answer: 'c',
    explanation:
      'Working from the bottom up rules out each layer in turn. A missing link makes every higher-layer test fail, so look at it first.',
    sources: [objectives('5.1')],
  },
  {
    id: 'q.1-4.encapsulation',
    objectives: ['1.1'],
    difficulty: 2,
    prompt: 'A web request leaves a server. What wraps what, from the inside out?',
    options: [
      { id: 'a', text: 'Data inside a TCP segment, inside an IP packet, inside an Ethernet frame' },
      { id: 'b', text: 'An Ethernet frame inside an IP packet, inside a TCP segment' },
      { id: 'c', text: 'An IP packet inside data, inside a frame' },
      { id: 'd', text: 'Nothing is wrapped; each layer sends its own message' },
    ],
    answer: 'a',
    explanation:
      'Each layer adds its own header around what the layer above gave it. The receiver removes them in the opposite order.',
    sources: [objectives('1.1')],
  },
  {
    id: 'q.1-4.device',
    objectives: ['1.1', '1.2'],
    difficulty: 2,
    prompt: 'Which device makes its forwarding decisions at layer 3?',
    options: [
      { id: 'a', text: 'A patch panel' },
      { id: 'b', text: 'A switch that only switches frames' },
      { id: 'c', text: 'A media converter' },
      { id: 'd', text: 'A router' },
    ],
    answer: 'd',
    explanation:
      'A router forwards packets between networks by IP address. A switch forwards frames by MAC address (layer 2); a patch panel and a media converter only carry the signal (layer 1).',
    sources: [objectives('1.2')],
  },
  // ---------------------------------------------------------------- Mission 1.5
  {
    id: 'q.1-5.scheme',
    objectives: ['3.1'],
    difficulty: 1,
    prompt: 'A lead’s label reads “A02-U20-ETH0 / A02-U42-P05”. What does it tell you?',
    options: [
      { id: 'a', text: 'Who installed it, and when' },
      { id: 'b', text: 'Where each end goes: rack, height and port' },
      { id: 'c', text: 'Its length and category' },
      { id: 'd', text: 'The customer’s account number' },
    ],
    answer: 'b',
    explanation:
      'A good scheme lets anyone find both ends without tracing the cable. It also has to match the records, or it misleads.',
    sources: [{ kind: 'standard', ref: 'ANSI/TIA-606-D', verify: true }],
  },
  {
    id: 'q.1-5.slack',
    objectives: ['2.4'],
    difficulty: 1,
    prompt: 'Why replace a 5 m lead that only needs 2 m, if it works?',
    options: [
      { id: 'a', text: 'Long leads are slower' },
      { id: 'b', text: 'Coiled spare length blocks airflow and makes leads hard to trace' },
      { id: 'c', text: 'Long leads use more power' },
      { id: 'd', text: 'There is no reason' },
    ],
    answer: 'b',
    explanation:
      'A few metres make no difference to the signal here, but coils fill the cable managers, trap heat and hide which lead is which.',
    sources: [objectives('2.4')],
  },
  {
    id: 'q.1-5.orphan',
    objectives: ['3.1'],
    difficulty: 2,
    prompt:
      'You find a lead plugged into a switch, with the other end loose. It isn’t on the patch schedule. What do you do?',
    options: [
      { id: 'a', text: 'Leave it: someone may need it' },
      { id: 'b', text: 'Plug the loose end into the nearest free port' },
      { id: 'c', text: 'Remove it, and note it on the ticket' },
      { id: 'd', text: 'Label it “spare”' },
    ],
    answer: 'c',
    explanation:
      'A lead that isn’t in the records confuses the next audit, and someone may plug it in somewhere it makes a loop. The records say what belongs.',
    sources: [objectives('3.1')],
  },
  {
    id: 'q.1-5.window',
    objectives: ['3.1'],
    difficulty: 1,
    prompt: 'Why tell the NOC before you unplug a live lead, even for a minute?',
    options: [
      {
        id: 'a',
        text: 'So they can agree it with the customer, and know the alarm is planned work',
      },
      { id: 'b', text: 'Because they have to unlock the rack' },
      { id: 'c', text: 'It is only polite; it changes nothing' },
      { id: 'd', text: 'So they can turn off the switch first' },
    ],
    answer: 'a',
    explanation:
      'To the customer a planned minute and a fault look the same unless they were told. The NOC won’t chase an alarm it expects.',
    sources: [objectives('3.1')],
  },
  // ---------------------------------------------------------------- Mission 1.6
  {
    id: 'q.1-6.class',
    objectives: ['1.5'],
    difficulty: 2,
    prompt: 'In ISO/IEC 11801 terms, what does “Class EA” describe?',
    options: [
      { id: 'a', text: 'The performance of a whole channel or link, made from Category 6A parts' },
      { id: 'b', text: 'A brand of cable' },
      { id: 'c', text: 'A fibre type' },
      { id: 'd', text: 'The colour of the jacket' },
    ],
    answer: 'a',
    explanation:
      'ISO uses Class for the installed channel or link and Category for the parts. TIA uses Category for both.',
    sources: [{ kind: 'standard', ref: 'ISO/IEC 11801-1', verify: true }],
  },
  {
    id: 'q.1-6.floor',
    objectives: ['1.5'],
    difficulty: 2,
    prompt:
      'An office specification mentions a “floor distributor”. What would a TIA drawing call it?',
    options: [
      { id: 'a', text: 'The main cross-connect' },
      { id: 'b', text: 'The horizontal cross-connect, usually in the telecommunications room' },
      { id: 'c', text: 'The entrance room' },
      { id: 'd', text: 'A consolidation point' },
    ],
    answer: 'b',
    explanation:
      'The floor distributor serves the outlets on one floor, which is what TIA’s horizontal cross-connect does. The campus and building distributors match TIA’s main and intermediate cross-connects.',
    sources: [
      { kind: 'standard', ref: 'ISO/IEC 11801-1', verify: true },
      { kind: 'standard', ref: 'ANSI/TIA-568.0-E', verify: true },
    ],
  },
  {
    id: 'q.1-6.same',
    objectives: ['1.5'],
    difficulty: 1,
    prompt:
      'In both TIA and ISO/IEC terms, what is the difference between a channel and a permanent link?',
    options: [
      { id: 'a', text: 'There is none' },
      { id: 'b', text: 'The channel is fibre, the permanent link copper' },
      { id: 'c', text: 'The permanent link is longer' },
      {
        id: 'd',
        text: 'The channel includes the patch leads; the permanent link is the installed cable only',
      },
    ],
    answer: 'd',
    explanation:
      'The permanent link stays in the walls and trays. The channel is everything between the two pieces of equipment, leads included.',
    sources: [{ kind: 'standard', ref: 'ISO/IEC 11801-1', verify: true }],
  },
  {
    id: 'q.1-6.spec',
    objectives: ['3.1'],
    difficulty: 1,
    prompt: 'A specification names ISO/IEC 11801. Which words do you use in your test report?',
    options: [
      { id: 'a', text: 'TIA words, because the certifier uses them' },
      { id: 'b', text: 'Whatever is shortest' },
      {
        id: 'c',
        text: 'The specification’s own terms and test limits, so the customer can check them',
      },
      { id: 'd', text: 'Both, mixed together' },
    ],
    answer: 'c',
    explanation:
      'The customer’s consultant checks your report against their specification. Using its words and limits makes that easy, and certifiers can test to either standard.',
    sources: [objectives('3.1')],
  },
];
