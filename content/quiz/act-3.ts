/**
 * Act 3 knowledge checks. Written in our own words; each item is tagged with the objectives it
 * practises and the sources behind its facts.
 */
import type { QuizItem } from '../schema';

const objectives = (ref: string) =>
  ({ kind: 'objectives', ref: `N10-009 objective ${ref}`, verify: true }) as const;
const dot1q = { kind: 'standard', ref: 'IEEE 802.1Q', verify: true } as const;
const lacp = { kind: 'standard', ref: 'IEEE 802.1AX', verify: true } as const;

export const act3Quiz: QuizItem[] = [
  // ---------------------------------------------------------------- Mission 3.1
  {
    id: 'q.3-1.console',
    objectives: ['3.5'],
    difficulty: 1,
    prompt: 'Why do you set up a brand-new switch over its console port?',
    options: [
      { id: 'a', text: 'The console port is faster than the network' },
      { id: 'b', text: 'It has no address yet, so it can’t be reached over the network' },
      { id: 'c', text: 'SSH is not allowed on new switches' },
      { id: 'd', text: 'The console port powers the switch' },
    ],
    answer: 'b',
    explanation:
      'Out of the box a switch has no management address and no users. The console is a direct cable that works without either.',
    sources: [objectives('3.5')],
  },
  {
    id: 'q.3-1.oob',
    objectives: ['3.5'],
    difficulty: 2,
    prompt: 'What is the point of a separate management VLAN for the switches?',
    options: [
      { id: 'a', text: 'It makes the customers’ traffic faster' },
      { id: 'b', text: 'Switches can only have an address in VLAN 99' },
      {
        id: 'c',
        text: 'Management stays apart from customer networks, so customers can’t reach it',
      },
      { id: 'd', text: 'It removes the need for passwords' },
    ],
    answer: 'c',
    explanation:
      'Keeping management on its own network means only the people who should manage the switches can reach them. Fully separate (out-of-band) networks go further and stay up when the main network is down.',
    sources: [objectives('3.5')],
  },
  {
    id: 'q.3-1.ssh',
    objectives: ['3.5', '4.3'],
    difficulty: 1,
    prompt: 'Why use SSH rather than Telnet to manage a switch?',
    options: [
      {
        id: 'a',
        text: 'SSH encrypts the session, passwords included; Telnet sends everything as plain text',
      },
      { id: 'b', text: 'SSH works without an IP address' },
      { id: 'c', text: 'Telnet only works on the console port' },
      { id: 'd', text: 'There is no difference' },
    ],
    answer: 'a',
    explanation:
      'Anyone who can capture Telnet traffic can read the password. SSH needs encryption keys on the switch, which is why you create them first.',
    sources: [{ kind: 'standard', ref: 'IETF RFC 4253', verify: true }, objectives('4.3')],
  },
  {
    id: 'q.3-1.save',
    objectives: ['3.5'],
    difficulty: 1,
    prompt:
      'You configured a switch but didn’t save. The power fails and comes back. What is left?',
    options: [
      { id: 'a', text: 'Everything you typed' },
      { id: 'b', text: 'Only the hostname' },
      { id: 'c', text: 'Only the last command' },
      { id: 'd', text: 'Only what was in the saved (startup) configuration' },
    ],
    answer: 'd',
    explanation:
      'The running configuration lives in memory. A switch starts from its startup configuration, so changes you didn’t save are lost.',
    sources: [objectives('3.5')],
  },
  // ---------------------------------------------------------------- Mission 3.2
  {
    id: 'q.3-2.why-vlans',
    objectives: ['2.2'],
    difficulty: 1,
    prompt:
      'Two customers’ servers share one switch. What does putting each customer in its own VLAN do?',
    options: [
      { id: 'a', text: 'Each customer’s traffic, broadcasts included, stays in its own network' },
      { id: 'b', text: 'It doubles the speed of every port' },
      { id: 'c', text: 'It encrypts their traffic' },
      { id: 'd', text: 'It gives each customer a separate power feed' },
    ],
    answer: 'a',
    explanation:
      'A VLAN splits one switch into separate networks. To get from one to another, traffic needs a router or firewall, where rules decide what may cross.',
    sources: [dot1q, objectives('2.2')],
  },
  {
    id: 'q.3-2.access-trunk',
    objectives: ['2.2'],
    difficulty: 1,
    prompt: 'What is the difference between an access port and a trunk port?',
    options: [
      { id: 'a', text: 'Access ports are copper; trunks are fibre' },
      {
        id: 'b',
        text: 'An access port carries one VLAN, for a device; a trunk carries several, between switches',
      },
      { id: 'c', text: 'Access ports are faster' },
      { id: 'd', text: 'Trunks are only used for management' },
    ],
    answer: 'b',
    explanation:
      'A server sits on an access port in its VLAN and knows nothing about VLANs. A trunk carries many VLANs at once, marking each frame with its VLAN number.',
    sources: [dot1q, objectives('2.2')],
  },
  {
    id: 'q.3-2.tagging',
    objectives: ['2.2'],
    difficulty: 2,
    prompt: 'How does the switch at the far end of a trunk know which VLAN a frame belongs to?',
    options: [
      { id: 'a', text: 'From the frame’s IP address' },
      { id: 'b', text: 'It sends each VLAN on a different fibre' },
      { id: 'c', text: 'A small tag added to the frame carries the VLAN number' },
      { id: 'd', text: 'It guesses from the MAC address' },
    ],
    answer: 'c',
    explanation:
      'The 802.1Q tag adds four bytes to the frame with the VLAN number in it. One VLAN on a trunk, the native VLAN, is sent without a tag.',
    sources: [dot1q],
  },
  {
    id: 'q.3-2.allowed',
    objectives: ['2.2', '5.3'],
    difficulty: 2,
    prompt:
      'You trim a trunk to “allowed VLANs 20,30,40”. Straight after, your SSH session to the far switch freezes. Why?',
    options: [
      { id: 'a', text: 'SSH only works on VLAN 1' },
      { id: 'b', text: 'The management VLAN is no longer allowed on the trunk' },
      { id: 'c', text: 'The far switch restarted' },
      { id: 'd', text: 'Trimming a trunk always drops every session for a minute' },
    ],
    answer: 'b',
    explanation:
      'The trunk now carries only the listed VLANs. If you manage the far switch through it, its VLAN must be on the list, or you’ve cut yourself off.',
    sources: [objectives('2.2')],
  },
  // ---------------------------------------------------------------- Mission 3.3
  {
    id: 'q.3-3.storm',
    objectives: ['5.3'],
    difficulty: 1,
    prompt: 'What happens in a switching loop with nothing to block it?',
    options: [
      { id: 'a', text: 'Traffic takes the shorter path' },
      { id: 'b', text: 'The switches share the load evenly' },
      { id: 'c', text: 'The loop is ignored until a cable fails' },
      { id: 'd', text: 'Broadcast frames go round forever and multiply, drowning other traffic' },
    ],
    answer: 'd',
    explanation:
      'Ethernet frames carry no hop limit. Switches copy broadcasts out of every port, so in a loop they circle and multiply until the links are full.',
    sources: [objectives('5.3')],
  },
  {
    id: 'q.3-3.stp',
    objectives: ['2.2'],
    difficulty: 1,
    prompt: 'What does spanning tree do?',
    options: [
      {
        id: 'a',
        text: 'Finds loops and blocks a port, so there is one path between any two switches',
      },
      { id: 'b', text: 'Adds VLAN tags' },
      { id: 'c', text: 'Joins two links into one' },
      { id: 'd', text: 'Encrypts traffic between switches' },
    ],
    answer: 'a',
    explanation:
      'Spanning tree picks a root switch, works out one path to it from everywhere, and blocks spare paths. If the working path fails, a blocked one takes over.',
    sources: [dot1q, objectives('2.2')],
  },
  {
    id: 'q.3-3.why-off',
    objectives: ['2.2', '5.3'],
    difficulty: 2,
    prompt:
      'Someone says: “Spanning tree is blocking one of our uplinks, so let’s turn it off.” What’s the best reply?',
    options: [
      { id: 'a', text: 'Agree: blocked ports waste money' },
      { id: 'b', text: 'Agree, but only at night' },
      {
        id: 'c',
        text: 'It’s blocking because there are two paths; turning it off makes a loop. Bond the links instead.',
      },
      { id: 'd', text: 'Turn it off on one switch only' },
    ],
    answer: 'c',
    explanation:
      'A blocked port means spanning tree is working. To use both links, join them in a link aggregation group, which spanning tree treats as one link.',
    sources: [objectives('2.2')],
  },
  {
    id: 'q.3-3.find',
    objectives: ['5.3', '5.5'],
    difficulty: 2,
    prompt: 'How do you find a loop quickly, without pulling leads at random?',
    options: [
      { id: 'a', text: 'Restart every switch' },
      { id: 'b', text: 'Look for ports whose broadcast counters climb far faster than the rest' },
      { id: 'c', text: 'Replace the newest cable' },
      { id: 'd', text: 'Turn off every port and turn them back on one at a time' },
    ],
    answer: 'b',
    explanation:
      'The ports in the loop carry the storm, so their counters race. Follow those ports and you find the lead that closes the loop.',
    sources: [objectives('5.5')],
  },
  // ---------------------------------------------------------------- Mission 3.4
  {
    id: 'q.3-4.lacp',
    objectives: ['2.2'],
    difficulty: 1,
    prompt: 'What does LACP do?',
    options: [
      { id: 'a', text: 'Blocks loops between switches' },
      { id: 'b', text: 'Lets two devices agree to use several links as one' },
      { id: 'c', text: 'Gives a server an IP address' },
      { id: 'd', text: 'Tags frames with a VLAN number' },
    ],
    answer: 'b',
    explanation:
      'Both ends exchange LACP messages to check that the links really go between the same two devices, then use them as one link.',
    sources: [lacp, objectives('2.2')],
  },
  {
    id: 'q.3-4.speed',
    objectives: ['2.2'],
    difficulty: 2,
    prompt: 'A server bonds two 10 Gb/s links. How fast can one single file copy go?',
    options: [
      { id: 'a', text: '20 Gb/s' },
      { id: 'b', text: '5 Gb/s' },
      { id: 'c', text: 'Up to 10 Gb/s: one conversation uses one member link' },
      { id: 'd', text: '40 Gb/s' },
    ],
    answer: 'c',
    explanation:
      'To keep frames in order, each conversation stays on one member. Many conversations together can use both links.',
    sources: [lacp],
  },
  {
    id: 'q.3-4.match',
    objectives: ['2.2', '5.3'],
    difficulty: 2,
    prompt:
      'A server’s bond reports “LACP partner: none, using one link”. What is most likely missing?',
    options: [
      { id: 'a', text: 'The switch ports are not in an LACP group' },
      { id: 'b', text: 'The server has no IP address' },
      { id: 'c', text: 'Spanning tree is off' },
      { id: 'd', text: 'The leads are too long' },
    ],
    answer: 'a',
    explanation:
      'The server is sending LACP, but nothing answers. Put both switch ports in the same group, in active mode.',
    sources: [lacp],
  },
  {
    id: 'q.3-4.redundancy',
    objectives: ['3.3'],
    difficulty: 2,
    prompt: 'Why pull a lead on purpose after setting up a bond?',
    options: [
      { id: 'a', text: 'To reset the counters' },
      { id: 'b', text: 'It is the only way to save the configuration' },
      { id: 'c', text: 'To make the switch learn the server’s address' },
      {
        id: 'd',
        text: 'To prove the server stays up with one link, before a real failure tests it',
      },
    ],
    answer: 'd',
    explanation:
      'A backup path that has never been tested may not work. Testing it in a planned window is much cheaper than finding out in an outage.',
    sources: [objectives('3.3')],
  },
];
