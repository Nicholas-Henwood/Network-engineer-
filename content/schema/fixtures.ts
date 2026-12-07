/**
 * Sample content used only by tests: one mission, one codex page and a quiz set that use
 * the real site and catalogue. Tests break copies of these on purpose to prove the
 * validator catches each kind of mistake.
 */
import type { MissionInput, QuizItem } from './index';

export const sampleCodexSource = `---
id: sample-racking
title: Sample page about racking
objectives: ['2.4']
sources:
  - kind: standard
    ref: EIA-310 (rack unit dimensions)
    verify: true
---
A rack unit is a fixed height. Count units from the bottom of the rack.
`;

export const sampleQuiz: QuizItem[] = [
  {
    id: 'q.sample.1',
    objectives: ['2.4'],
    difficulty: 1,
    prompt: 'Where do you start counting rack units?',
    options: [
      { id: 'a', text: 'From the bottom of the rack' },
      { id: 'b', text: 'From the top of the rack' },
    ],
    answer: 'a',
    explanation: 'Rack units are numbered from the bottom up in this game and on most racks.',
    sources: [{ kind: 'game', ref: 'Sample item for tests' }],
  },
  {
    id: 'q.sample.2',
    objectives: ['2.4'],
    difficulty: 1,
    prompt: 'Which feeds should a dual-PSU server use?',
    options: [
      { id: 'a', text: 'Both on feed A' },
      { id: 'b', text: 'One on feed A and one on feed B' },
    ],
    answer: 'b',
    explanation: 'Separate feeds keep the server running if one feed fails.',
    sources: [{ kind: 'game', ref: 'Sample item for tests' }],
  },
];

export const sampleMission: MissionInput = {
  id: '0.99',
  act: 1,
  title: 'Sample mission',
  summary: 'A mission used only by the content tests.',
  objectives: ['2.4'],
  codex: 'sample-racking',
  briefing: {
    ticket: 'TEST-1',
    from: 'mentor',
    customer: 'retailer',
    context: 'This is sample context for the validator tests.',
    task: 'Mount the server in rack A02 at U20 facing the cold aisle.',
  },
  scenario: { site: 'jnb1', seed: 1, setup: [] },
  checks: [
    {
      id: 'mounted',
      type: 'deviceMounted',
      device: 'srv-02',
      rack: 'A02',
      u: 20,
      weight: 1,
      task: 'Mount srv-02 at A02 U20',
      hints: [
        'Look at the DCIM first.',
        'Fit the rails, then the server.',
        'Rails at A02 U20, then mount srv-02 there.',
      ],
      debrief: { pass: 'Mounted in the right place.', fail: 'The server was not at A02 U20.' },
    },
    {
      id: 'linked',
      type: 'linkUp',
      port: 'srv-02:eth0',
      weight: 1,
      task: 'Bring up srv-02 eth0',
      hints: ['Patch it.', 'Through the panels.', 'srv-02 eth0 to A02-PP1 P05.'],
      debrief: { pass: 'Link is up.', fail: 'Link was down.' },
    },
  ],
  quiz: ['q.sample.1', 'q.sample.2'],
  quizShown: 2,
  debrief: { realWorld: 'On a real site you would book the work and take an ESD strap.' },
  sources: [{ kind: 'game', ref: 'Sample mission for tests' }],
};
