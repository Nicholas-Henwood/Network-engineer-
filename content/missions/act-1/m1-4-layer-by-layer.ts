import { defineMission, type MissionInput } from '../../schema';

const LAYERS = {
  l1: 'Layer 1: physical',
  l2: 'Layer 2: data link',
  l3: 'Layer 3: network',
  l4: 'Layer 4: transport',
  l7: 'Layer 7: application',
} as const;
type Layer = keyof typeof LAYERS;

/** What each layer deals with, for the replies to a wrong answer. */
const DOES: Record<Layer, string> = {
  l1: 'Layer 1 is signals on a medium: cables, connectors, light and voltage.',
  l2: 'Layer 2 moves frames between devices on one network, by MAC address, and checks each frame for damage.',
  l3: 'Layer 3 moves packets between networks, by IP address.',
  l4: 'Layer 4 carries a conversation between two programs: TCP or UDP, and port numbers.',
  l7: 'Layer 7 is what the user’s program says: web pages, file copies, logins.',
};

type PointInput = NonNullable<MissionInput['scenario']['points']>[number];

function ticket(
  id: string,
  name: string,
  right: Layer,
  options: Layer[],
  prompt: string,
  why: string,
  at: { x: number; z: number },
): PointInput {
  return {
    room: 'noc',
    ...at,
    w: 3.4,
    d: 2.2,
    id,
    name,
    colour: '#4a7bb7',
    prompt,
    options: options.map((o) => ({
      id: o,
      text: LAYERS[o],
      reply: o === right ? why : `Not quite. ${DOES[o]}`,
      right: o === right,
    })),
  };
}

const POINTS = ['no-light', 'crc', 'mac', 'ping', 'port', 'page', 'tcpip'] as const;

const answered = (point: string, option: string, task: string, why: string) =>
  ({
    id: point,
    type: 'answered',
    point,
    option,
    weight: 10,
    task,
    hints: [
      'Ask what the problem is made of: signals, frames, packets, conversations, or what the program says.',
      'Read the replies to wrong answers: each one says what that layer covers.',
      why,
    ] as [string, string, string],
    debrief: { pass: why, fail: `Not answered correctly. ${why}` },
  }) as const;

export default defineMission({
  id: '1.4',
  act: 1,
  title: 'Layer by layer',
  summary:
    'Sort the week’s tickets by the layer of the network they belong to, starting with the ones you fixed.',
  objectives: ['1.1', '5.1'],
  codex: 'osi-model',
  briefing: {
    ticket: 'TASK-1104',
    from: 'noc',
    customer: 'operator',
    context:
      'Ayesha keeps the week’s tickets on the NOC whiteboard, sorted by layer, so the next shift knows where to start looking. You fixed some of them yourself this week.',
    task: 'Go to the NOC. For each ticket on the whiteboard, choose the layer it belongs to. The last card asks how the four-layer TCP/IP model fits over the seven-layer OSI model.',
  },
  scenario: {
    site: 'jnb1',
    seed: 1104,
    setup: [],
    belt: ['tablet'],
    points: [
      ticket(
        'no-light',
        'No link light',
        'l1',
        ['l2', 'l1', 'l3', 'l7'],
        'Ticket: “srv-02 has no link light on eth0.” The lead was never plugged in. Which layer?',
        'Right. No signal on the cable is layer 1. Always check it first: it’s the quickest to see.',
        { x: -35, z: 4.4 },
      ),
      ticket(
        'crc',
        'CRC errors',
        'l2',
        ['l1', 'l3', 'l2', 'l4'],
        'Ticket: “CRC errors on Ethernet1/1.” The cause was a split pair, but which layer noticed the damage and threw the frames away?',
        'Right. Each frame carries a check value; layer 2 recomputes it and drops damaged frames. The cause was layer 1, which is why the fix was a new lead.',
        { x: -30, z: 4.4 },
      ),
      ticket(
        'mac',
        'MAC table',
        'l2',
        ['l2', 'l3', 'l1', 'l7'],
        'Ticket: “A01-SW1 learnt srv-02’s MAC address on Ethernet1/5.” Which layer?',
        'Right. Switches forward frames by MAC address, and learn which port each one is behind.',
        { x: -25, z: 4.4 },
      ),
      ticket(
        'ping',
        'Ping by IP',
        'l3',
        ['l4', 'l2', 'l3', 'l7'],
        'Ticket: “srv-02 can’t ping 10.20.0.11.” Ping uses IP addresses. Which layer?',
        'Right. IP addresses and the packets they’re on are layer 3. A ping working proves layers 1 to 3 together.',
        { x: -35, z: 7.6 },
      ),
      ticket(
        'port',
        'Port 22 blocked',
        'l4',
        ['l3', 'l4', 'l7', 'l2'],
        'Ticket: “Pings work, but SSH to srv-01 on TCP port 22 is refused.” Which layer?',
        'Right. TCP and port numbers are layer 4. Ping works, so layers 1 to 3 are fine: the problem is above them.',
        { x: -30, z: 7.6 },
      ),
      ticket(
        'page',
        'Error page',
        'l7',
        ['l4', 'l1', 'l3', 'l7'],
        'Ticket: “Sunveld’s web shop loads, but shows ‘500 Internal Server Error’.” Which layer?',
        'Right. The page arrived, so the network carried it. The error is in the application itself: that’s the customer’s team, not ours.',
        { x: -25, z: 7.6 },
      ),
      {
        room: 'noc',
        x: -30,
        z: 9.7,
        w: 10,
        d: 0.9,
        id: 'tcpip',
        name: 'TCP/IP model',
        colour: '#4a7bb7',
        prompt:
          'The bottom card: “The TCP/IP model has four layers. Which of them covers OSI layers 5, 6 and 7?”',
        options: [
          {
            id: 'link',
            text: 'Link',
            reply: 'Not quite. Link covers OSI layers 1 and 2: the cable and the frames.',
          },
          {
            id: 'internet',
            text: 'Internet',
            reply: 'Not quite. Internet is OSI layer 3: IP.',
          },
          {
            id: 'transport',
            text: 'Transport',
            reply: 'Not quite. Transport is OSI layer 4: TCP and UDP.',
          },
          {
            id: 'application',
            text: 'Application',
            reply:
              'Right. TCP/IP folds session, presentation and application into one Application layer.',
            right: true,
          },
        ],
      },
    ],
    mentor: [
      {
        on: '^action answer crc l1$',
        say: 'Lerato: “The cause was physical, yes. But who looks at the frame and decides it’s damaged?”',
      },
    ],
  },
  checks: [
    answered('no-light', 'l1', 'Sort “No link light”', 'No signal on the medium is layer 1.'),
    answered('crc', 'l2', 'Sort “CRC errors”', 'Layer 2 checks each frame and drops damaged ones.'),
    answered('mac', 'l2', 'Sort “MAC table”', 'MAC addresses and switching are layer 2.'),
    answered('ping', 'l3', 'Sort “Ping by IP”', 'IP addresses and packets are layer 3.'),
    answered('port', 'l4', 'Sort “Port 22 blocked”', 'TCP, UDP and port numbers are layer 4.'),
    answered('page', 'l7', 'Sort “Error page”', 'What the program says is layer 7.'),
    answered(
      'tcpip',
      'application',
      'Fit TCP/IP over OSI',
      'TCP/IP’s Application layer covers OSI layers 5 to 7.',
    ),
    {
      id: 'first-try',
      type: 'firstTry',
      points: [...POINTS],
      weight: 10,
      category: 'tidiness',
      task: 'Sort every card at the first try',
      hints: [
        'Think before you choose.',
        'Use the codex page on the layers if you’re unsure.',
        'Each wrong reply says what that layer covers.',
      ],
      debrief: {
        pass: 'Every card went to the right layer at the first try.',
        fail: 'At least one card needed a second try.',
      },
    },
  ],
  quiz: ['q.1-4.order', 'q.1-4.bottom-up', 'q.1-4.encapsulation', 'q.1-4.device'],
  debrief: {
    realWorld:
      'Troubleshooting from the bottom up saves time: if there’s no link light, nothing above layer 1 matters yet. Saying “it’s a layer 2 problem” also tells the next person exactly where you’ve looked.',
  },
  sources: [
    { kind: 'objectives', ref: 'N10-009 objectives 1.1 and 5.1', verify: true },
    { kind: 'standard', ref: 'ISO/IEC 7498-1 (the OSI reference model)', verify: true },
    { kind: 'rfc', ref: 'IETF RFC 1122 (the Internet layers)', verify: true },
  ],
});
