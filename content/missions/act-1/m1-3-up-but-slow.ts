import { defineMission } from '../../schema';
import { afterPatching, afterRacking } from './states';

export default defineMission({
  id: '1.3',
  act: 1,
  title: 'It’s up, but it’s slow',
  summary: 'Find why transfers to srv-01 are slow and unreliable, fix it and prove the fix.',
  objectives: ['5.1', '5.2', '5.5', '1.5'],
  codex: 'copper-faults',
  briefing: {
    ticket: 'INC-2071',
    from: 'noc',
    customer: 'retailer',
    context:
      'Sunveld Outfitters says copying files to srv-01 has become slow and keeps stalling. The NOC sees the link to srv-01 up at 10 Gb/s, so nobody has looked at the cabling yet.',
    task: 'Find out what is wrong before you change anything. Fix the fault, prove the replacement is good, label it, and show that the errors have stopped and pings get through.',
  },
  scenario: {
    site: 'jnb1',
    seed: 1301,
    setup: [
      ...afterRacking,
      ...afterPatching,
      { op: 'fault', cable: 'lead-srv01', fault: { kind: 'split-pair' } },
    ],
  },
  checks: [
    {
      id: 'method',
      type: 'methodBefore',
      evidence: [
        '^command a01-sw1 show interfaces',
        '^command srv-0[12] ping',
        '^command srv-01 ethtool -S',
        '^action inspect a01-sw1:Ethernet1/1$',
      ],
      before: '^action unplug (srv-01:eth0|a01-sw1:Ethernet1/1)$',
      weight: 15,
      task: 'Gather evidence before you change anything',
      hints: [
        'Start by finding out what is happening. What do the switch port’s counters say?',
        'Look at Ethernet1/1’s counters (long-press the port, or ask the switch), or ping srv-01 a few times.',
        'Before unplugging anything, run "show interfaces Ethernet1/1" on A01-SW1 and look at the CRC count.',
      ],
      debrief: {
        pass: 'You collected evidence first. The rising CRC count pointed straight at layer 1.',
        fail: 'You changed the cabling before looking at any evidence. Here the guess was right, but next time it may not be.',
      },
    },
    {
      id: 'removed',
      type: 'cableOutOfService',
      cable: 'lead-srv01',
      weight: 15,
      task: 'Take the faulty lead out of service',
      hints: [
        'Something between srv-01 and the switch is damaging frames.',
        'The only thing between srv-01 eth0 and Ethernet1/1 is one patch lead. Unplug it and test it.',
        'In A01 (rear), unplug the lead at srv-01 eth0 and at Ethernet1/1, test it with the certifier, then bin it.',
      ],
      debrief: {
        pass: 'The faulty lead is out of the rack, so nobody plugs it back in by mistake.',
        fail: 'The faulty lead was still plugged in.',
      },
    },
    {
      id: 'certified',
      type: 'channelLeadsCertified',
      port: 'srv-01:eth0',
      weight: 15,
      task: 'Certify the replacement lead before you fit it',
      hints: [
        'A new lead can be faulty too. Prove it first.',
        'Test a loose lead with the certifier while you hold it.',
        'Take a 2 m Cat6A lead from the shelf, run a lead test on it, then plug it in.',
      ],
      debrief: {
        pass: 'The replacement passed its test before it went in.',
        fail: 'The lead now in srv-01’s channel had no passing test.',
      },
    },
    {
      id: 'link',
      type: 'linkUp',
      port: 'srv-01:eth0',
      minSpeed: 10000,
      weight: 10,
      task: 'Bring srv-01’s link back up at 10 Gb/s',
      hints: [
        'srv-01 needs its connection back.',
        'Plug the new lead into srv-01 eth0 and A01-SW1 Ethernet1/1.',
        'In A01 (rear), connect srv-01 eth0 to A01-SW1 Ethernet1/1 with the tested lead.',
      ],
      debrief: {
        pass: 'srv-01 is back on the network at 10 Gb/s.',
        fail: 'srv-01’s link was not up at 10 Gb/s.',
      },
    },
    {
      id: 'clean',
      type: 'countersClean',
      port: 'a01-sw1:Ethernet1/1',
      forMs: 60000,
      weight: 20,
      task: 'Show that no new errors appear',
      hints: [
        'The old error totals will always be there unless you reset them.',
        'Clear the port’s counters after the fix, then watch for a minute.',
        'On A01-SW1 (privileged mode), run "clear counters Ethernet1/1", then verify.',
      ],
      debrief: {
        pass: 'A minute after clearing the counters, Ethernet1/1 had no new CRC errors.',
        fail: 'The counters were not cleared after the fix, or errors were still appearing.',
      },
    },
    {
      id: 'ping',
      type: 'pingSucceeds',
      from: 'srv-02',
      to: 'srv-01',
      count: 20,
      minReplies: 20,
      weight: 15,
      task: 'Get a clean ping to srv-01',
      hints: [
        'The customer’s complaint was lost and slow traffic. Prove that is gone.',
        'Ping srv-01 from srv-02 with enough probes to see any loss.',
        'On srv-02, run "ping -c 20 10.20.0.11". Expect 0% packet loss.',
      ],
      debrief: {
        pass: 'Twenty pings in a row got through: the loss is gone.',
        fail: 'Pings from srv-02 to srv-01 were still being lost.',
      },
    },
    {
      id: 'labelled',
      type: 'channelLabelled',
      port: 'srv-01:eth0',
      weight: 10,
      category: 'tidiness',
      task: 'Label the new lead at both ends',
      hints: [
        'The old lead’s labels went in the bin with it.',
        'A lead label names both of its ends, using the site scheme.',
        'Print "A01-U20-ETH0 / A01-U42-ETH1-1" twice and stick one on each end.',
      ],
      debrief: {
        pass: 'The new lead is labelled at both ends.',
        fail: 'The new lead was not labelled at both ends to the scheme.',
      },
    },
  ],
  quiz: ['q.1-3.continuity', 'q.1-3.crc', 'q.1-3.first-step', 'q.1-3.clear-counters'],
  quizShown: 3,
  debrief: {
    realWorld:
      'Split pairs usually come from a plug fitted by hand with the wrong wires paired. They pass a simple continuity test, so many sites only allow factory-made, tested leads. On a real incident you would also update the ticket with what you found, what you changed and the evidence that it worked.',
  },
  sources: [
    { kind: 'standard', ref: 'ANSI/TIA-568.2-D, pin and pair assignments', verify: true },
    { kind: 'objectives', ref: 'N10-009 objectives 5.1, 5.2, 5.5 and 1.5', verify: true },
    { kind: 'game', ref: 'Split-pair error rate and counters (docs/VERIFY.md game values)' },
  ],
});
