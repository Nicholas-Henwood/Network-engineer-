import { defineMission } from '../../schema';
import { afterRacking } from './states';

export default defineMission({
  id: '1.2',
  act: 1,
  title: 'Patch it through',
  summary:
    'Certify a permanent link, patch the new server to the switch, label the leads and test.',
  objectives: ['1.5', '2.4', '3.1', '5.5'],
  codex: 'structured-cabling',
  briefing: {
    ticket: 'SR-1043',
    from: 'mentor',
    customer: 'retailer',
    context:
      'srv-02 is racked and running, but it has no network yet. The switch for Sunveld’s racks is A01-SW1, in rack A01. The cable between the two racks runs from A02-PP1 to A01-PP1 in the overhead tray.',
    task: 'Certify the permanent link on port 05 of both panels. Then patch srv-02 eth0 to A02-PP1 port 05, and A01-PP1 port 05 to A01-SW1 Ethernet1/5, with leads of a sensible length. Label both ends of both leads, check the link on the switch and ping srv-01 (10.20.0.11) from srv-02.',
  },
  scenario: {
    site: 'jnb1',
    seed: 1201,
    setup: afterRacking,
  },
  checks: [
    {
      id: 'certified',
      type: 'linkCertified',
      a: 'a02-pp1:P05',
      b: 'a01-pp1:P05',
      weight: 20,
      task: 'Certify the permanent link A02-PP1:05 ↔ A01-PP1:05',
      hints: [
        'Test the installed cable before you rely on it, while both panel ports are still empty.',
        'The certifier has two units: the main unit at one panel and the remote unit at the other.',
        'Place the main unit in A02-PP1 port 05, carry the remote unit to rack A01 and place it in A01-PP1 port 05, then run the link test.',
      ],
      debrief: {
        pass: 'The permanent link passed: it is complete, correctly paired and within length.',
        fail: 'There was no passing certification for the link between the two port 05s.',
      },
    },
    {
      id: 'channel',
      type: 'channelComplete',
      a: 'srv-02:eth0',
      b: 'a01-sw1:Ethernet1/5',
      weight: 20,
      task: 'Patch srv-02 eth0 through to A01-SW1 Ethernet1/5',
      hints: [
        'The channel has three parts: a lead, the permanent link, and another lead.',
        'One lead goes from srv-02 eth0 to A02-PP1 port 05. The other goes from A01-PP1 port 05 to the switch.',
        'In A02 (rear), connect srv-02 eth0 to A02-PP1 P05. In A01 (rear), connect A01-PP1 P05 to A01-SW1 Ethernet1/5.',
      ],
      debrief: {
        pass: 'The channel runs end to end, from srv-02 to the right switch port.',
        fail: 'The channel from srv-02 eth0 did not reach A01-SW1 Ethernet1/5.',
      },
    },
    {
      id: 'link',
      type: 'linkUp',
      port: 'srv-02:eth0',
      minSpeed: 10000,
      weight: 15,
      task: 'Bring the link up at 10 Gb/s',
      hints: [
        'A complete channel should bring the link up by itself if both ends are powered.',
        'Check the port LEDs, or run "show interfaces status" on the switch.',
        'On the laptop, open A01-SW1 and run "show interfaces status". Ethernet1/5 should say connected at 10G.',
      ],
      debrief: {
        pass: 'The link came up at 10 Gb/s over Cat6A.',
        fail: 'The link was not up at 10 Gb/s.',
      },
    },
    {
      id: 'status',
      type: 'commandRun',
      device: 'a01-sw1',
      command: 'show interfaces',
      weight: 5,
      task: 'Check the port on the switch',
      hints: [
        'Don’t trust the LEDs alone; ask the switch.',
        'Open a terminal to A01-SW1 from the laptop.',
        'Run "show interfaces status" (or "sh int stat") on A01-SW1.',
      ],
      debrief: {
        pass: 'You confirmed the port state on the switch itself.',
        fail: 'You did not check the port on the switch.',
      },
    },
    {
      id: 'ping',
      type: 'pingSucceeds',
      from: 'srv-02',
      to: 'srv-01',
      count: 4,
      minReplies: 4,
      weight: 15,
      task: 'Make sure srv-02 can reach srv-01',
      hints: [
        'A link light shows layer 1 works. A ping shows traffic actually gets through.',
        'Open a terminal to srv-02 and ping srv-01’s address, 10.20.0.11.',
        'On srv-02, run "ping -c 4 10.20.0.11". All four replies should come back.',
      ],
      debrief: {
        pass: 'srv-02 reaches srv-01 through both panels and the switch.',
        fail: 'srv-02 could not reach srv-01 reliably.',
      },
    },
    {
      id: 'ping-run',
      type: 'commandRun',
      device: 'srv-02',
      command: 'ping',
      weight: 5,
      task: 'Ping srv-01 from srv-02',
      hints: [
        'Test from the new server itself.',
        'Use the laptop to open a terminal on srv-02.',
        'On srv-02, run "ping -c 4 10.20.0.11".',
      ],
      debrief: {
        pass: 'You tested from the new server, as the customer’s traffic will flow.',
        fail: 'You did not run a ping from srv-02.',
      },
    },
    {
      id: 'macs',
      type: 'commandRun',
      device: 'a01-sw1',
      command: 'show mac address-table',
      weight: 5,
      task: 'Find both servers’ MAC addresses on the switch',
      hints: [
        'The switch keeps a table of which address it has seen on which port.',
        'After the ping, the switch has learned srv-02’s address on Ethernet1/5.',
        'On A01-SW1, run "show mac address-table".',
      ],
      debrief: {
        pass: 'You saw the switch learn srv-02’s address on Ethernet1/5.',
        fail: 'You did not look at the switch’s MAC address table.',
      },
    },
    {
      id: 'labels',
      type: 'channelLabelled',
      port: 'srv-02:eth0',
      weight: 10,
      category: 'tidiness',
      task: 'Label both ends of both leads',
      hints: [
        'Each lead carries the same label at both ends, naming where both ends go.',
        'The scheme for a port is rack, lowest U, then the port label, and a lead label names both ports.',
        'Lead 1: "A02-U20-ETH0 / A02-U42-P05". Lead 2: "A01-U41-P05 / A01-U42-ETH1-5". Stick each on both ends.',
      ],
      debrief: {
        pass: 'Both leads are labelled at both ends, so anyone can trace them.',
        fail: 'At least one lead end had no label that matched the scheme.',
      },
    },
    {
      id: 'tidy',
      type: 'channelTidy',
      port: 'srv-02:eth0',
      maxSlackM: 1,
      weight: 10,
      category: 'tidiness',
      task: 'Use leads of a sensible length',
      hints: [
        'Too short won’t reach; too long leaves loops that block airflow and hide faults.',
        'Pick the shortest stock lead that reaches without strain.',
        'Use 2 m from srv-02 to A02-PP1, and 0.5 m from A01-PP1 to the switch.',
      ],
      debrief: {
        pass: 'The leads fit their runs without big loops of slack.',
        fail: 'A lead was much longer than its run needs. Spare slack blocks airflow and makes tracing harder.',
      },
    },
  ],
  quiz: ['q.1-2.channel', 'q.1-2.lengths', 'q.1-2.why-certify', 'q.1-2.mac-learning'],
  quizShown: 3,
  debrief: {
    realWorld:
      'Certification reports are usually saved and handed to the customer or the cabling installer as proof the link met its category. Many sites also record each patch in the DCIM tool so the cable map stays accurate.',
  },
  sources: [
    { kind: 'standard', ref: 'ANSI/TIA-568.2-D, permanent link and channel', verify: true },
    { kind: 'objectives', ref: 'N10-009 objectives 1.5, 2.4, 3.1 and 5.5', verify: true },
    { kind: 'game', ref: 'Site labelling scheme and fictional KX-48T switch' },
  ],
});
