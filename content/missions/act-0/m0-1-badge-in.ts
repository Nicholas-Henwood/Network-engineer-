import { defineMission } from '../../schema';

const room = 'security';

export default defineMission({
  id: '0.1',
  act: 0,
  title: 'Badge in',
  summary: 'Get through security the right way on your first day at JNB1.',
  objectives: ['4.1'],
  codex: 'site-access',
  briefing: {
    ticket: 'TASK-1001',
    from: 'security',
    customer: 'operator',
    context:
      'It is your first day at JNB1. Customers trust Kestrel Colocation with equipment they can’t see, so everyone who enters is identified, recorded and let in one at a time. That includes staff.',
    task: 'Open the Security and mantrap building. Collect your badge, sign the log, get through the mantrap and meet your escort. Decide what to do about anything that isn’t right on the way.',
  },
  scenario: {
    site: 'jnb1',
    seed: 1001,
    setup: [],
    belt: ['tablet'],
    points: [
      {
        id: 'badge-desk',
        room,
        name: 'Badge desk',
        x: -32.6,
        z: 17.3,
        w: 2.4,
        d: 0.9,
        h: 1.1,
        colour: '#8a6f4a',
        prompt:
          'Thandeka at the desk asks who you are and why you’re here. Your permanent badge isn’t printed yet. What do you hand over?',
        options: [
          {
            id: 'own-id',
            text: 'Your own ID and today’s work ticket',
            reply:
              'She matches your face to the ID and your name to the ticket, then gives you a visitor badge for today. Wear it where people can see it.',
            right: true,
          },
          {
            id: 'colleague-badge',
            text: 'A badge a colleague lent you to save time',
            reply:
              'The badge goes back to its owner, with a warning for both of you. A badge opens doors in one person’s name, so a borrowed one makes the access log wrong.',
          },
          {
            id: 'say-name',
            text: 'Just your name: you start here today',
            reply:
              '“Anyone can say a name.” Without an ID and a ticket she can’t confirm who you are or that you’re expected.',
          },
        ],
      },
      {
        id: 'visitor-log',
        room,
        name: 'Visitor log',
        x: -29.4,
        z: 17.3,
        w: 1.2,
        d: 0.7,
        h: 1,
        colour: '#3f5a78',
        prompt: 'The visitor log is open at today’s page. What do you write?',
        options: [
          {
            id: 'full',
            text: 'Name, company, who you’re seeing, the ticket number and the time in',
            reply:
              'That’s everything someone would need later: who was here, why, with whom and from when. You’ll add the time out when you leave.',
            right: true,
          },
          {
            id: 'name-only',
            text: 'Your name and a signature',
            reply:
              'If something goes wrong tonight, a name alone won’t show when you were inside or what you came to do.',
          },
          {
            id: 'later',
            text: 'Nothing now: you’ll fill it in on the way out',
            reply:
              'In an evacuation this page is how they know who is still inside. It has to be right while you’re in the building.',
          },
        ],
      },
      {
        id: 'courier',
        room,
        name: 'Courier with boxes',
        x: -31,
        z: 20.4,
        w: 0.8,
        d: 0.8,
        h: 1.7,
        colour: '#b4532a',
        prompt:
          'A courier with both arms full asks you to hold the door: “My badge is in the van. I’m in here every week.” What do you do?',
        options: [
          {
            id: 'report',
            text: 'Say no politely, and point them to the security desk',
            reply:
              'Thandeka signs the courier in and calls the loading bay. Following someone through a secure door is called tailgating, and stopping it is everyone’s job.',
            right: true,
          },
          {
            id: 'hold-door',
            text: 'Hold the door: their arms are full',
            reply:
              'Now someone nobody has identified is inside, on your badge. Being friendly and in a hurry is exactly how tailgating works.',
          },
          {
            id: 'ignore',
            text: 'Say nothing and walk on',
            reply:
              'The courier waits for the next person and asks them instead. If you see it, tell security.',
          },
        ],
      },
      {
        id: 'mantrap',
        room,
        name: 'Mantrap',
        x: -28.2,
        z: 20,
        w: 2,
        d: 2.6,
        colour: '#7fa7c4',
        prompt: 'The mantrap has two doors with a small space between them. How do you go through?',
        options: [
          {
            id: 'one-at-a-time',
            text: 'Alone: badge in, let the first door close, then badge at the second',
            reply:
              'The first door locks behind you before the second one opens. One person, one badge, one entry in the log.',
            right: true,
            needs: [
              {
                point: 'badge-desk',
                option: 'own-id',
                otherwise: 'The reader stays red. You need a badge from the desk first.',
              },
              {
                point: 'visitor-log',
                option: 'full',
                otherwise: 'Thandeka calls you back: sign the visitor log properly first.',
              },
            ],
          },
          {
            id: 'wedge',
            text: 'Wedge the first door open so it’s quicker to get out again',
            reply:
              'An alarm sounds. The second door won’t open while the first one is open: that is the whole point of a mantrap.',
          },
          {
            id: 'together',
            text: 'Go in together with the person behind you',
            reply:
              'The scale in the floor notices two people and both doors stay shut until one of you steps back out.',
          },
        ],
      },
      {
        id: 'escort',
        room,
        name: 'Lerato, your escort',
        x: -26.2,
        z: 20,
        w: 0.8,
        d: 0.8,
        h: 1.7,
        colour: '#2f7d5b',
        prompt:
          'Lerato meets you on the other side. A visitor badge means you need an escort. What does that mean for you?',
        options: [
          {
            id: 'stay-together',
            text: 'Stay with her the whole time, and ask before you go anywhere else',
            reply:
              '“Good. Once your own badge is active you can walk to Hall A by yourself. Until then, where I go, you go.”',
            right: true,
            needs: [
              {
                point: 'mantrap',
                option: 'one-at-a-time',
                otherwise: 'She’s on the other side of the glass. Go through the mantrap first.',
              },
            ],
          },
          {
            id: 'until-hall',
            text: 'She shows you to the hall, then you carry on alone',
            reply:
              'An escort answers for a visitor until the visitor has left the site, not just at the door.',
          },
          {
            id: 'radio',
            text: 'You can wander if you keep your phone on',
            reply: 'A phone call can’t see which rack you’ve opened. An escort has to be with you.',
          },
        ],
      },
    ],
    mentor: [
      {
        on: '^action answer courier hold-door$',
        say: 'Lerato, on the radio: “Who just came in with you? Security is on the way down. Next time, send them to the desk. Nobody will think you’re rude.”',
      },
      {
        on: '^action answer mantrap one-at-a-time$',
        say: 'Lerato waves through the glass: “Welcome to JNB1! Come and say hello.”',
      },
    ],
  },
  checks: [
    {
      id: 'badge',
      type: 'answered',
      point: 'badge-desk',
      option: 'own-id',
      weight: 20,
      task: 'Get your own badge at the desk',
      hints: [
        'Start at the desk by the entrance.',
        'Security needs to know who you are and that you’re expected.',
        'At the badge desk, hand over your own ID and today’s work ticket.',
      ],
      debrief: {
        pass: 'You were identified and given a badge in your own name.',
        fail: 'You never got a badge in your own name.',
      },
    },
    {
      id: 'log',
      type: 'answered',
      point: 'visitor-log',
      option: 'full',
      weight: 15,
      task: 'Sign the visitor log',
      hints: [
        'The log is next to the badge desk.',
        'Think about what someone would need to know if they read this page next month.',
        'Write your name, company, host, ticket number and time in.',
      ],
      debrief: {
        pass: 'Your log entry shows who, why, with whom and when.',
        fail: 'Your log entry would not help anyone who needed to know who was in the building.',
      },
    },
    {
      id: 'tailgating',
      type: 'answered',
      point: 'courier',
      option: 'report',
      weight: 25,
      task: 'Deal with the courier at the door',
      hints: [
        'Someone wants to come in with you.',
        'Nobody goes through on another person’s badge, however good the reason sounds.',
        'Tell the courier no, politely, and send them to the security desk.',
      ],
      debrief: {
        pass: 'You stopped a tailgating attempt and sent the courier to be signed in.',
        fail: 'The courier wasn’t sent to security. Tailgating gets past every lock on the site.',
      },
    },
    {
      id: 'mantrap',
      type: 'answered',
      point: 'mantrap',
      option: 'one-at-a-time',
      weight: 20,
      task: 'Go through the mantrap',
      hints: [
        'You need a badge and a log entry before the reader will let you in.',
        'Only one door opens at a time, for one person.',
        'Go in alone, let the first door close, then badge at the second door.',
      ],
      debrief: {
        pass: 'You went through alone, one door at a time.',
        fail: 'You didn’t get through the mantrap properly.',
      },
    },
    {
      id: 'escort',
      type: 'answered',
      point: 'escort',
      option: 'stay-together',
      weight: 20,
      task: 'Meet your escort',
      hints: [
        'Lerato is waiting past the mantrap.',
        'You’re still on a visitor badge.',
        'Tell her you’ll stay with her until your own badge is active.',
      ],
      debrief: {
        pass: 'You know what being escorted means: together, all the time.',
        fail: 'You didn’t agree the escort rule. A visitor is never alone in a secure area.',
      },
    },
    {
      id: 'first-try',
      type: 'firstTry',
      points: ['badge-desk', 'visitor-log', 'courier', 'mantrap', 'escort'],
      weight: 10,
      category: 'tidiness',
      task: 'Get every decision right the first time',
      hints: [
        'Read each choice before you pick one.',
        'Ask what each choice would do to the record of who is inside.',
        'You can’t change this one now. Play the mission again to get it.',
      ],
      debrief: {
        pass: 'You got every decision right the first time.',
        fail: 'At least one decision took more than one try. In real life you often get only one.',
      },
    },
  ],
  quiz: ['q.0-1.tailgating', 'q.0-1.mantrap', 'q.0-1.log', 'q.0-1.why-physical'],
  debrief: {
    realWorld:
      'Expect this at every colocation site, plus rules of its own: some take fingerprints, some hold your ID, some ask customers to book visits a day ahead. Arrive with your ID and ticket number ready. If you’re late for a maintenance window because you were at the gate without them, that’s your time, not the customer’s.',
  },
  sources: [
    { kind: 'objectives', ref: 'N10-009 objective 4.1 (physical security)', verify: true },
    { kind: 'game', ref: 'JNB1 site access rules (fictional)' },
  ],
});
