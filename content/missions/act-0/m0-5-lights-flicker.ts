import { defineMission } from '../../schema';

const room = 'plant';

export default defineMission({
  id: '0.5',
  act: 0,
  title: 'Lights flicker',
  summary: 'Your first grid failure: watch the site carry itself, and know what not to touch.',
  objectives: ['3.3', '2.4'],
  codex: 'power-chain',
  briefing: {
    ticket: 'TASK-1005',
    from: 'mentor',
    customer: 'operator',
    context:
      'The municipality has warned of load reduction this afternoon. JNB1 has run through many of these. The plant does it by itself, and the people in it mostly need to know what they’re looking at.',
    task: 'Meet Lerato in the plant room, at the status panel. When the grid goes, follow the power from one machine to the next, answer her questions, and stay until the site is back on the grid.',
  },
  scenario: {
    site: 'jnb1',
    seed: 1005,
    setup: [],
    belt: ['tablet'],
    points: [
      {
        id: 'panel',
        room,
        name: 'Status panel',
        x: -3.6,
        z: -18,
        w: 2.4,
        d: 0.6,
        h: 1.6,
        colour: '#3f5a78',
        prompt:
          'The lights flicker. On the panel the grid voltage is falling fast. Nothing in here has moved yet. What do you do?',
        options: [
          {
            id: 'watch',
            text: 'Stand clear, touch nothing, and watch the panel',
            reply:
              'The grid is gone. Look at the machines: the power is about to change its route.',
            right: true,
            effect: 'utility-fails',
          },
          {
            id: 'start-gen',
            text: 'Run to a generator and press start',
            reply:
              'They start by themselves. A person next to a generator that is about to start is a person in danger.',
          },
          {
            id: 'ups-off',
            text: 'Switch a UPS off to save its battery',
            reply:
              'That would cut the feed to half of every rack, and at the worst moment. The battery is there to be used.',
          },
        ],
      },
      {
        id: 'who-carried',
        room,
        name: 'UPS walkway',
        x: 1.4,
        z: -22.5,
        w: 2.6,
        d: 1,
        colour: '#2f7d5b',
        prompt:
          'The lights went out for a moment, but no server restarted. What carried the racks between the grid failing and the generators taking over?',
        options: [
          {
            id: 'ups',
            text: 'The UPS batteries',
            reply:
              'Right. They take the load with no gap, but they’re small. Their job is to last until a generator is ready.',
            right: true,
            needs: [
              {
                point: 'panel',
                option: 'watch',
                otherwise: 'The grid is still up. Go to the status panel first.',
              },
            ],
          },
          {
            id: 'generators',
            text: 'The generators, which start instantly',
            reply:
              'A diesel engine needs time to start and get up to speed. Something has to fill that gap.',
          },
          {
            id: 'capacitors',
            text: 'The power supplies inside the servers',
            reply:
              'A power supply holds enough charge for a tiny fraction of a second, not for the time an engine needs to start.',
          },
        ],
      },
      {
        id: 'ats-job',
        room,
        name: 'ATS walkway',
        x: -4.2,
        z: -20.4,
        w: 2.6,
        d: 1,
        colour: '#2f7d5b',
        prompt: 'The generators are at speed. Which machine moves the site over to them?',
        options: [
          {
            id: 'ats',
            text: 'The automatic transfer switch (ATS)',
            reply:
              'Right. It connects the site to the grid or to the generators, never to both. No person has to do it.',
            right: true,
            needs: [
              {
                point: 'panel',
                option: 'watch',
                otherwise: 'The grid is still up. Go to the status panel first.',
              },
            ],
          },
          {
            id: 'ups',
            text: 'The UPS',
            reply:
              'The UPS sits after that machine. It takes whatever supply it is given and keeps the output steady.',
          },
          {
            id: 'electrician',
            text: 'The electrician on call, by hand',
            reply:
              'Nobody could get here before the batteries ran out. It has to happen by itself.',
          },
        ],
      },
      {
        id: 'board',
        room,
        name: 'Board A, tripped breaker',
        x: 7.4,
        z: -22.5,
        w: 2.4,
        d: 0.9,
        colour: '#a32020',
        prompt:
          'One breaker on Board A is in the middle position: it has tripped. You know which rack it feeds. What do you do?',
        options: [
          {
            id: 'report',
            text: 'Leave it alone, tell the shift lead and log a job for the facilities electrician',
            reply:
              'Pieter calls the electrician, who finds a damaged cord. In South Africa, work on the electrical installation is for people who are qualified and registered to do it.',
            right: true,
          },
          {
            id: 'reset',
            text: 'Switch it back on: it’s only a breaker',
            reply:
              'It tripped for a reason. Switching it on again without knowing why can start a fire, and this board isn’t yours to touch.',
          },
          {
            id: 'open-cover',
            text: 'Take the cover off to see what’s wrong',
            reply:
              'Behind that cover are live parts that can kill. Nobody but an authorised electrician opens it.',
          },
        ],
      },
      {
        id: 'allowed',
        room,
        name: 'Rules board',
        x: 11.6,
        z: -18.4,
        w: 0.5,
        d: 2,
        h: 1.8,
        colour: '#c9a227',
        prompt: 'The rules board lists jobs. Which one may you do yourself, as a technician?',
        options: [
          {
            id: 'rack-pdu',
            text: 'Plug a server’s cord into a rack PDU, and read the PDU’s meter',
            reply:
              'Yes. From the PDU outlet onwards is your side. Everything before it belongs to facilities.',
            right: true,
          },
          {
            id: 'add-circuit',
            text: 'Wire a new circuit to a rack that needs more power',
            reply: 'That’s electrical installation work: electrician only. You log a request.',
          },
          {
            id: 'bypass',
            text: 'Put a UPS in bypass so it can be serviced',
            reply:
              'That takes the battery away from half the hall. Facilities does it, with a plan everyone has approved.',
          },
        ],
      },
      {
        id: 'radio',
        room,
        name: 'Control desk radio',
        x: 2,
        z: -17.7,
        w: 2,
        d: 0.8,
        h: 1,
        colour: '#8a6f4a',
        prompt:
          'The radio crackles: the municipality is about to switch the grid back on. What will the site do when it returns?',
        options: [
          {
            id: 'wait-then-back',
            text: 'Wait until the grid has been steady for a while, then move back to it',
            reply:
              'Right. Grid power often comes back, drops and comes back again. Watch the panel: the ATS counts first, then moves.',
            right: true,
            effect: 'utility-returns',
            needs: [
              {
                point: 'panel',
                option: 'watch',
                otherwise: 'The grid hasn’t failed yet. Go to the status panel first.',
              },
              {
                point: 'ats-job',
                option: 'ats',
                otherwise:
                  'Lerato: “Not so fast. First tell me at the ATS how we got onto the generators.”',
              },
              {
                point: 'who-carried',
                option: 'ups',
                otherwise: 'Lerato: “Wait. First tell me at the UPS what carried the racks.”',
              },
            ],
          },
          {
            id: 'at-once',
            text: 'Switch back the moment there is voltage',
            reply:
              'If the grid drops again two seconds later, the site has to change over twice more for nothing.',
          },
          {
            id: 'stay',
            text: 'Stay on the generators until the diesel runs out',
            reply:
              'Diesel costs far more than grid power, and the tank is kept for the next failure.',
          },
        ],
      },
    ],
    mentor: [
      {
        on: '^note utilityLost$',
        say: 'Lerato: “There it goes. Hear that? Nothing. The hall didn’t notice, because the UPS batteries have it.”',
      },
      {
        on: '^note generatorStarting GEN-1$',
        say: 'Lerato: “They wait a few seconds in case it was only a dip. Now the start signal. Both start, although one is enough.”',
      },
      {
        on: '^note atsTransferred generator$',
        say: 'Lerato: “That clunk was the ATS. We’re on diesel now, and the batteries are charging again.”',
      },
      {
        on: '^note utilityRestored$',
        say: 'Lerato: “Grid’s back. See how nothing moves? It wants to be sure first.”',
      },
      {
        on: '^note atsTransferred utility$',
        say: 'Lerato: “And we’re back on the grid. The generators keep turning with no load so they can cool down. Good job: you touched nothing you shouldn’t.”',
      },
    ],
  },
  checks: [
    {
      id: 'sequence',
      type: 'happened',
      evidence: [
        '^note utilityLost$',
        '^note generatorRunning GEN-1$',
        '^note atsTransferred generator$',
        '^note utilityRestored$',
      ],
      weight: 25,
      task: 'Follow a whole grid failure, from grid to generator and back',
      hints: [
        'It starts at the status panel.',
        'Give the generators time to start and take the load before you go to the radio.',
        'Choose “stand clear” at the status panel, wait for Lerato to say you’re on diesel, then answer the radio.',
      ],
      debrief: {
        pass: 'You saw the whole sequence: grid, battery, generator, and back to grid.',
        fail: 'You didn’t see the whole sequence. The grid came back before the generators had the load.',
      },
    },
    {
      id: 'ups',
      type: 'answered',
      point: 'who-carried',
      option: 'ups',
      weight: 12,
      task: 'Say what carried the racks first',
      hints: [
        'Stand in the walkway between the two UPS cabinets.',
        'Something took over with no gap at all.',
        'Answer “the UPS batteries”.',
      ],
      debrief: {
        pass: 'The UPS batteries bridge the gap until the generators are ready.',
        fail: 'What bridges the gap is the UPS and its batteries.',
      },
    },
    {
      id: 'ats',
      type: 'answered',
      point: 'ats-job',
      option: 'ats',
      weight: 12,
      task: 'Say what moved the site to the generators',
      hints: [
        'Follow the line on the floor from the generators.',
        'Its name says what it does: automatic, transfer, switch.',
        'In the walkway by the ATS, answer “the automatic transfer switch”.',
      ],
      debrief: {
        pass: 'The ATS chooses between the grid and the generators.',
        fail: 'The machine that chooses between the supplies is the ATS.',
      },
    },
    {
      id: 'board',
      type: 'answered',
      point: 'board',
      option: 'report',
      weight: 18,
      task: 'Deal with the tripped breaker on Board A',
      hints: [
        'Knowing how isn’t the same as being allowed to.',
        'Distribution boards are for a qualified, registered electrician.',
        'At Board A, choose to leave it alone, tell the shift lead and log a job.',
      ],
      debrief: {
        pass: 'You left the board alone and reported it.',
        fail: 'You chose to work on the board. That is dangerous and it isn’t a technician’s job.',
      },
    },
    {
      id: 'allowed',
      type: 'answered',
      point: 'allowed',
      option: 'rack-pdu',
      weight: 13,
      task: 'Know which power jobs are yours',
      hints: [
        'Read the rules board on the right-hand wall.',
        'Your side starts at the outlets inside a rack.',
        'Choose the job at the rack PDU.',
      ],
      debrief: {
        pass: 'Plugging into a rack PDU and reading its meter is your side of the line.',
        fail: 'Your side of the line starts at the rack PDU’s outlets.',
      },
    },
    {
      id: 'back',
      type: 'onUtility',
      weight: 20,
      task: 'Stay until the site is back on the grid',
      hints: [
        'The job isn’t done while the site runs on diesel.',
        'The radio on the control desk tells you when the grid returns.',
        'Answer the radio. When you check your work, the game waits for the ATS to move back.',
      ],
      debrief: {
        pass: 'The site is back on the grid, with the generators ready for next time.',
        fail: 'The site wasn’t back on the grid yet.',
      },
    },
    {
      id: 'first-try',
      type: 'firstTry',
      points: ['panel', 'who-carried', 'ats-job', 'board', 'allowed', 'radio'],
      weight: 10,
      category: 'tidiness',
      task: 'Answer everything right the first time',
      hints: [
        'Read each choice before you pick one.',
        'If a choice has you touching the plant, think again.',
        'You can’t change this one now. Play the mission again to get it.',
      ],
      debrief: {
        pass: 'Every answer was right the first time.',
        fail: 'At least one answer took more than one try.',
      },
    },
  ],
  quiz: ['q.0-5.ups-role', 'q.0-5.ats', 'q.0-5.electrician', 'q.0-5.a-b'],
  debrief: {
    realWorld:
      'On a real site a start takes longer than here, and teams still watch every one, because a generator that fails to start leaves only the batteries. That’s why generators are tested on a schedule and fuel is checked every week. If you’re ever in a plant room when it happens, stand clear, listen, and call in what you see.',
  },
  sources: [
    { kind: 'objectives', ref: 'N10-009 objectives 3.3 and 2.4', verify: true },
    {
      kind: 'standard',
      ref: 'SANS 10142-1 and the Electrical Installation Regulations, 2009 (who may do electrical work)',
      verify: true,
    },
    { kind: 'game', ref: 'JNB1 plant times and sizes (docs/VERIFY.md game values)' },
  ],
});
