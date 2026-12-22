import { defineMission } from '../../schema';
import { hotSpot } from './states';

export default defineMission({
  id: '0.4',
  act: 0,
  title: 'Hot and cold',
  summary: 'Find out why rack A02 is running warm, fix both causes and watch it cool down.',
  objectives: ['2.4', '5.1'],
  codex: 'hot-and-cold',
  briefing: {
    ticket: 'INC-1004',
    from: 'shift-lead',
    customer: 'operator',
    context:
      'The monitoring shows warm air going into rack A02. Two days ago a contractor fitted lab-01, a hired server used to test the rack’s power before a customer moves in. Nothing has failed yet, but hot equipment slows down and wears out early.',
    task: 'Read the air overlay before you touch anything. Then fix every cause you find in A02, leave lab-01 running on both feeds, and show that the intake has come down to 21 °C or less. lab-01 may be switched off while you work.',
  },
  scenario: {
    site: 'jnb1',
    seed: 1004,
    setup: hotSpot,
    belt: ['tablet', 'esd-strap', 'label-maker'],
    points: [
      {
        id: 'cold-aisle',
        room: 'hall-a',
        name: 'Cold aisle, front of A02',
        x: -0.9,
        z: 3,
        w: 2,
        d: 1.2,
        colour: '#3f7fbf',
        prompt:
          'You stand in front of A02, where the air should be cool. Warm air blows in your face at waist height. What does that tell you?',
        options: [
          {
            id: 'backwards',
            text: 'Something in this rack is blowing its hot air out of the front',
            reply:
              'Right. Cool air should be going in here, not hot air coming out. Look for the device that shows you its back.',
            right: true,
          },
          {
            id: 'cooling-failed',
            text: 'The hall’s cooling has failed',
            reply: 'Then every rack would be warm. The overlay shows only this one.',
          },
          {
            id: 'overloaded',
            text: 'The rack has too many servers in it',
            reply:
              'There is one server in it. How much heat matters less here than where the heat goes.',
          },
        ],
      },
    ],
    mentor: [
      {
        on: '^action overlay air$',
        say: 'Lerato: “The first number is the air going in, the second is the air coming out. Going in is the one that matters to the equipment. Which rack doesn’t match its neighbour?”',
      },
      {
        on: '^action unmount lab-01$',
        say: 'Lerato: “Look at that, the ports were facing the cold aisle. Whoever cabled it had to use five-metre cords to reach round.”',
      },
      {
        on: '^action mount lab-01 A02 U20 front$',
        say: 'Lerato: “Front to the cold aisle. Now its breath goes out the back, where it belongs.”',
      },
    ],
  },
  checks: [
    {
      id: 'method',
      type: 'methodBefore',
      evidence: ['^action overlay air$'],
      before: '^action (unplug|unmount|mount|pressPower) ',
      weight: 10,
      task: 'Read the temperatures before you change anything',
      hints: [
        'Find out where it is warm before you decide why.',
        'The floor plan has an overlay for airflow and temperature.',
        'In Hall A, tap the overlay button once to show the air overlay.',
      ],
      debrief: {
        pass: 'You read the temperatures first, so you knew where to look and what “fixed” would look like.',
        fail: 'You changed the rack before you read the temperatures, so you had nothing to compare with.',
      },
    },
    {
      id: 'mounted',
      type: 'deviceMounted',
      device: 'lab-01',
      rack: 'A02',
      u: 20,
      weight: 10,
      task: 'Keep lab-01 at U20 in A02',
      hints: [
        'The rack test needs lab-01 in its place.',
        'Its rails are still at U20.',
        'Mount lab-01 back on the rails at A02 U20.',
      ],
      debrief: {
        pass: 'lab-01 is at U20, where the drawing says it is.',
        fail: 'lab-01 wasn’t at A02 U20 at the end.',
      },
    },
    {
      id: 'facing',
      type: 'deviceFacing',
      device: 'lab-01',
      side: 'front',
      weight: 20,
      task: 'Make lab-01 take in cold air',
      hints: [
        'One device in A02 breathes out into the cold aisle.',
        'A server pulls air in at its front and pushes it out at the back, where the ports are.',
        'Unplug lab-01’s two cords, take it out, and mount it at U20 with its front to the cold aisle.',
      ],
      debrief: {
        pass: 'lab-01 now takes in cold air and blows hot air into the hot aisle.',
        fail: 'lab-01 was still facing the wrong way.',
      },
    },
    {
      id: 'gap',
      type: 'faultCleared',
      fault: { kind: 'missing-blank', device: 'spare-blank', place: 'cart-1' },
      weight: 15,
      task: 'Close the gap in the front of A02',
      hints: [
        'Look at the front of A02. Is every position filled?',
        'An open gap lets hot air come round from the back. Something on the cart is made to stop that.',
        'Take the 4U blanking panel from the cart and mount it at A02 U22.',
      ],
      debrief: {
        pass: 'The gap is closed, so hot air can’t come round to the front.',
        fail: 'The gap above lab-01 was still open.',
      },
    },
    {
      id: 'powered',
      type: 'devicePowered',
      device: 'lab-01',
      allPsus: true,
      weight: 15,
      task: 'Get lab-01 running again',
      hints: [
        'The power test isn’t finished, so lab-01 must be on.',
        'Both cords go back in at the rear.',
        'In A02 (rear), cord PSU1 to PDU A and PSU2 to PDU B. If it stays off, press its power button.',
      ],
      debrief: {
        pass: 'lab-01 is on, with both power supplies live.',
        fail: 'lab-01 wasn’t running on both power supplies.',
      },
    },
    {
      id: 'feeds',
      type: 'psusOnDistinctFeeds',
      device: 'lab-01',
      weight: 10,
      task: 'Keep lab-01 on both feeds',
      hints: [
        'Look at where the two cords end.',
        'One cord to each PDU.',
        'PSU1 to A02-PDU-A, PSU2 to A02-PDU-B.',
      ],
      debrief: {
        pass: 'One cord is on feed A and one on feed B.',
        fail: 'lab-01’s cords weren’t on different feeds.',
      },
    },
    {
      id: 'cool',
      type: 'inletBelow',
      rack: 'A02',
      maxC: 21,
      weight: 20,
      task: 'Bring A02’s intake down to 21 °C',
      hints: [
        'There’s more than one cause. Did you fix them all?',
        'The rack needs a few minutes to cool after a fix.',
        'Turn lab-01 round and fit the blanking panel at U22. Then check your work: the game waits for the air to settle.',
      ],
      debrief: {
        pass: 'A02 takes in air at 21 °C or less. You proved the fix, not just made it.',
        fail: 'A02’s intake was still too warm. One cause was left.',
      },
    },
    {
      id: 'first-try',
      type: 'firstTry',
      points: ['cold-aisle'],
      weight: 10,
      category: 'tidiness',
      task: 'Read the signs in the cold aisle',
      hints: [
        'There’s a marked spot in front of the racks on the floor plan.',
        'Think about which way the air should move there.',
        'At the cold aisle, choose the answer about hot air blowing out of the front.',
      ],
      debrief: {
        pass: 'You read the signs correctly the first time.',
        fail: 'You didn’t stop in the cold aisle, or needed more than one try to read the signs.',
      },
    },
  ],
  quiz: ['q.0-4.aisles', 'q.0-4.blank', 'q.0-4.backwards', 'q.0-4.intake'],
  debrief: {
    realWorld:
      'Warm spots are usually a few small things together: a missing panel here, a device the wrong way round there. Check airflow direction before you order equipment, too. Many switches come in a front-to-back and a back-to-front version, and the wrong one has the same problem as lab-01, but you can’t fix it by turning it round.',
  },
  sources: [
    { kind: 'objectives', ref: 'N10-009 objective 2.4', verify: true },
    { kind: 'game', ref: 'Rack air model (docs/VERIFY.md game values)' },
  ],
});
