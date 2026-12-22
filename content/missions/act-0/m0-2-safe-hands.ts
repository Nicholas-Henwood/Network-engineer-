import { defineMission } from '../../schema';

const room = 'hall-a';

export default defineMission({
  id: '0.2',
  act: 0,
  title: 'Safe hands',
  summary: 'Swap a failed power supply without hurting yourself or the equipment.',
  objectives: ['2.4', '5.1'],
  codex: 'safe-hands',
  briefing: {
    ticket: 'INC-1002',
    from: 'mentor',
    customer: 'retailer',
    context:
      'Overnight, one of the two power supplies in srv-01 failed. The server is still running on the other one, so the customer hasn’t noticed. A spare is in your pocket.',
    task: 'Swap the failed power supply in srv-01 (rack A01) without the server going off. While you’re in Hall A, look around: there are three things on the floor that need the right decision.',
  },
  scenario: {
    site: 'jnb1',
    seed: 1002,
    setup: [
      { op: 'move', device: 'srv-02', location: { kind: 'store', place: 'stockroom' } },
      { op: 'inject', fault: { kind: 'failed-psu', device: 'srv-01', psu: 2 } },
    ],
    belt: ['tablet', 'esd-strap'],
    points: [
      {
        id: 'chassis',
        room,
        name: 'Boxed chassis',
        x: 5.6,
        z: 4.6,
        w: 1.3,
        d: 1,
        h: 0.8,
        colour: '#a7835a',
        prompt:
          'A boxed switch chassis has been left in the walkway. The label says 48 kg. It has to move two metres. What do you do?',
        options: [
          {
            id: 'two-people',
            text: 'Wait for a second person, or fetch the lifting trolley',
            reply:
              'Pieter comes over and you move it together in ten seconds. The label is there so that nobody has to guess.',
            right: true,
          },
          {
            id: 'alone',
            text: 'Lift it yourself, with a straight back',
            reply:
              'Good technique doesn’t make 48 kg a one-person load. A back injury lasts a lot longer than the wait.',
          },
          {
            id: 'drag',
            text: 'Drag it along the floor',
            reply:
              'The box tears and the floor tile lifts at the edge. Now there are two problems in the walkway.',
          },
        ],
      },
      {
        id: 'fire-panel',
        room,
        name: 'Fire panel',
        x: 10.8,
        z: -5,
        w: 0.5,
        d: 1.6,
        h: 1.7,
        colour: '#a32020',
        prompt:
          'The drill starts: a siren, a flashing light, and a sign that says “Gas release: leave now”. You have a cord in your hand. What do you do?',
        options: [
          {
            id: 'leave',
            text: 'Leave at once by the nearest exit, close the door and go to the assembly point',
            reply:
              'Well done. The gas puts a fire out by changing the air in the room, so nobody should be in here when it is released. Equipment can wait.',
            right: true,
          },
          {
            id: 'finish',
            text: 'Finish the job quickly, then leave',
            reply:
              'The delay before the gas is there for people to get out, not to finish up. Leave the cord and go.',
          },
          {
            id: 'hold',
            text: 'Press and hold the abort button until you know if it’s real',
            reply:
              'That keeps you in a room that may be on fire. Only someone trained, who can see there is no fire, should do that. You leave.',
          },
        ],
      },
      {
        id: 'coffee',
        room,
        name: 'Coffee cup',
        x: 3,
        z: 3.4,
        w: 0.7,
        d: 0.7,
        h: 0.9,
        colour: '#6b4a34',
        prompt: 'Someone has left a half-full coffee cup on a stand next to Row A. What do you do?',
        options: [
          {
            id: 'remove',
            text: 'Take it out of the hall, and tell the shift lead',
            reply:
              'Pieter knows whose it is. No food or drink in the white space: one spill can take down a rack, and crumbs bring pests that chew cables.',
            right: true,
          },
          {
            id: 'leave-it',
            text: 'Leave it: it isn’t yours',
            reply:
              'Half an hour later somebody’s elbow finds it. If you see a hazard, you deal with it or report it.',
          },
          {
            id: 'move-it',
            text: 'Move it to the top of a rack, out of the way',
            reply: 'Now it’s above the equipment, and the fans shake the rack. That’s worse.',
          },
        ],
      },
    ],
    mentor: [
      {
        on: '^action strap on$',
        say: 'Lerato: “Good. The strap clips to the bare metal of the rack, so you and the equipment are at the same level before you touch it.”',
      },
      {
        on: '^action unplug srv-01:PSU1$',
        say: 'Lerato: “Stop! That’s the supply that still works. The amber light shows you the bad one.”',
      },
      {
        on: '^action swapPsu srv-01 2$',
        say: 'Lerato: “New one’s in. Give it its cord back and look for the green light.”',
      },
    ],
  },
  checks: [
    {
      id: 'strap',
      type: 'methodBefore',
      evidence: ['^action strap on$'],
      before: '^action swapPsu srv-01',
      weight: 15,
      task: 'Protect the equipment from static before you touch it',
      hints: [
        'You can carry a charge you can’t feel, and it can still damage a circuit.',
        'Something on your tool belt keeps you at the same level as the rack.',
        'Open the ESD strap on your belt and put it on before you swap the power supply.',
      ],
      debrief: {
        pass: 'You wore the strap before you handled the power supply.',
        fail: 'You handled the power supply without the strap. Static damage often shows up only weeks later.',
      },
    },
    {
      id: 'swapped',
      type: 'faultCleared',
      fault: { kind: 'failed-psu', device: 'srv-01', psu: 2 },
      weight: 25,
      task: 'Swap the failed power supply in srv-01',
      hints: [
        'Look at the back of srv-01. One of its power supplies has an amber light.',
        'Its cord has to come out before the unit will slide out.',
        'In A01 (rear), unplug the cord from srv-01 PSU2, then use “Swap power supply” on PSU2.',
      ],
      debrief: {
        pass: 'The failed unit is out and the spare is in.',
        fail: 'The failed power supply was still in srv-01.',
      },
    },
    {
      id: 'powered',
      type: 'devicePowered',
      device: 'srv-01',
      allPsus: true,
      weight: 15,
      task: 'Get both power supplies running',
      hints: [
        'A new power supply does nothing without its cord.',
        'Plug the loose cord back into the new unit.',
        'In A01 (rear), plug the cord you’re holding into srv-01 PSU2.',
      ],
      debrief: {
        pass: 'srv-01 is on, with both power supplies live.',
        fail: 'srv-01 didn’t have two working power supplies at the end.',
      },
    },
    {
      id: 'feeds',
      type: 'psusOnDistinctFeeds',
      device: 'srv-01',
      weight: 15,
      task: 'Keep one power supply on each feed',
      hints: [
        'Two power supplies only help if they don’t depend on the same source.',
        'PSU1 is on PDU A.',
        'Leave the other end of the PSU2 cord where it was, in PDU B.',
      ],
      debrief: {
        pass: 'One power supply is on feed A and the other on feed B.',
        fail: 'The two power supplies weren’t on different feeds.',
      },
    },
    {
      id: 'lift',
      type: 'answered',
      point: 'chassis',
      option: 'two-people',
      weight: 10,
      task: 'Deal with the box in the walkway',
      hints: [
        'Look at the floor plan of Hall A.',
        'Read the weight on the label.',
        'At the boxed chassis, choose to wait for a second person or a trolley.',
      ],
      debrief: {
        pass: 'You didn’t lift a two-person load by yourself.',
        fail: 'The heavy box was handled in a way that could hurt someone.',
      },
    },
    {
      id: 'drill',
      type: 'answered',
      point: 'fire-panel',
      option: 'leave',
      weight: 10,
      task: 'Do the fire drill',
      hints: [
        'The fire panel is on the right-hand wall of Hall A.',
        'The gas is there for the fire. What does it do to the air you breathe?',
        'At the fire panel, choose to leave at once by the nearest exit.',
      ],
      debrief: {
        pass: 'You left at once. That is always the right answer to that siren.',
        fail: 'You stayed in the hall during a gas warning.',
      },
    },
    {
      id: 'coffee',
      type: 'answered',
      point: 'coffee',
      option: 'remove',
      weight: 10,
      task: 'Deal with what someone left next to Row A',
      hints: [
        'Something on the floor plan doesn’t belong in a data hall.',
        'It’s wet, and it’s next to running equipment.',
        'Take the coffee cup out of the hall and tell the shift lead.',
      ],
      debrief: {
        pass: 'The cup is out of the white space, and the shift lead knows.',
        fail: 'The cup stayed near the equipment.',
      },
    },
    {
      id: 'first-try',
      type: 'firstTry',
      points: ['chassis', 'fire-panel', 'coffee'],
      weight: 10,
      category: 'tidiness',
      task: 'Get every safety decision right the first time',
      hints: [
        'Read each choice before you pick one.',
        'People first, then equipment.',
        'You can’t change this one now. Play the mission again to get it.',
      ],
      debrief: {
        pass: 'Every safety decision was right the first time.',
        fail: 'At least one safety decision took more than one try.',
      },
    },
  ],
  quiz: ['q.0-2.esd', 'q.0-2.gas', 'q.0-2.hot-swap', 'q.0-2.lift'],
  debrief: {
    realWorld:
      'Before a hot swap, check twice which unit has failed: pulling the good one is a classic outage. Note the serial numbers of the old and new parts on the ticket, and book the failed unit back to the supplier. Every site has its own emergency plan, so find the exits and the assembly point on your first day.',
  },
  sources: [
    { kind: 'objectives', ref: 'N10-009 objectives 2.4 and 5.1', verify: true },
    {
      kind: 'standard',
      ref: 'Occupational Health and Safety Act 85 of 1993 (employer duties; no load limit is quoted)',
      verify: true,
    },
    { kind: 'game', ref: 'JNB1 safety rules and the 48 kg chassis (fictional)' },
  ],
});
