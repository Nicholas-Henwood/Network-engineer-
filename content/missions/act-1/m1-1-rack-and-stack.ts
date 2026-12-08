import { defineMission } from '../../schema';

export default defineMission({
  id: '1.1',
  act: 1,
  title: 'Rack and stack',
  summary: 'Fit rails, mount a new server, give it A and B power, switch it on and label it.',
  objectives: ['2.4', '3.1'],
  codex: 'racking-and-power',
  briefing: {
    ticket: 'SR-1042',
    from: 'mentor',
    customer: 'retailer',
    context:
      'Sunveld Outfitters has sent a second server, srv-02, for their online shop. It is waiting on the cart in Data Hall A with its rail kit. Their rack is A02.',
    task: 'Fit the rails at U20 in rack A02 and mount srv-02 so its front faces the cold aisle. Plug PSU1 into PDU A and PSU2 into PDU B, switch the server on, and label it to the site scheme.',
  },
  scenario: {
    site: 'jnb1',
    seed: 1101,
    setup: [],
    cartRails: ['kx-rails-2u'],
  },
  checks: [
    {
      id: 'rails',
      type: 'railsInstalled',
      rack: 'A02',
      u: 20,
      weight: 10,
      task: 'Fit the rail kit at U20 in rack A02',
      hints: [
        'A rail-mounted server needs its rails in the rack before anything else.',
        'Move the cart to A02, open the rack, take the rail kit from the cart tray and place it.',
        'In rack A02 (front), drag the rail kit from the cart tray to U20.',
      ],
      debrief: {
        pass: 'The rails went in at U20, where the server was planned to go.',
        fail: 'The rails were not at U20 in A02. Without them the server has nothing to slide onto.',
      },
    },
    {
      id: 'mounted',
      type: 'deviceMounted',
      device: 'srv-02',
      rack: 'A02',
      u: 20,
      weight: 20,
      task: 'Mount srv-02 at U20–U21 in rack A02',
      hints: [
        'The ticket says where the server goes. Check the rack and the U number.',
        'Take srv-02 from the cart tray and drop it on the rails you fitted.',
        'In rack A02, drag srv-02 from the cart tray onto U20. It fills U20 and U21.',
      ],
      debrief: {
        pass: 'srv-02 sits at U20–U21 in A02, matching the rack plan.',
        fail: 'srv-02 was not at U20 in A02. Equipment in the wrong place breaks the rack plan and confuses the next technician.',
      },
    },
    {
      id: 'facing',
      type: 'deviceFacing',
      device: 'srv-02',
      side: 'front',
      weight: 15,
      task: 'Mount it with its front to the cold aisle',
      hints: [
        'Servers breathe in at the front and out at the back. Which aisle is cold?',
        'The rack front faces the cold aisle. Mount the server from the rack’s front.',
        'When asked which way it faces, choose "Front of rack".',
      ],
      debrief: {
        pass: 'Cold air goes in at the server’s front and hot air out of the back, into the hot aisle.',
        fail: 'The server faced the wrong way, so it would pull in hot exhaust air and overheat.',
      },
    },
    {
      id: 'feeds',
      type: 'psusOnDistinctFeeds',
      device: 'srv-02',
      weight: 25,
      task: 'Plug PSU1 into PDU A and PSU2 into PDU B',
      hints: [
        'Two power supplies only help if they don’t share a power source.',
        'Flip to the rack’s rear. Each PDU is named for its feed: A02-PDU-A and A02-PDU-B.',
        'With a 1 m power cord, connect PSU1 to an outlet on A02-PDU-A, then PSU2 to an outlet on A02-PDU-B.',
      ],
      debrief: {
        pass: 'Each PSU is on its own feed, so the server keeps running if feed A or feed B fails.',
        fail: 'The PSUs were not on separate feeds. One breaker or PDU failing would take the server down.',
      },
    },
    {
      id: 'powered',
      type: 'devicePowered',
      device: 'srv-02',
      allPsus: true,
      weight: 15,
      task: 'Switch srv-02 on with both PSUs live',
      hints: [
        'Power cords alone don’t start a server.',
        'Open the server’s close-up view and find the power button on its front.',
        'Zoom into srv-02 from the front and press its power button. Both PSU LEDs should be green.',
      ],
      debrief: {
        pass: 'srv-02 is running on both power supplies.',
        fail: 'srv-02 was not running on both power supplies when you finished.',
      },
    },
    {
      id: 'labelled',
      type: 'deviceLabelled',
      device: 'srv-02',
      weight: 10,
      category: 'tidiness',
      task: 'Label the server to the site scheme',
      hints: [
        'Every device in the hall carries a label that says where it is and what it is.',
        'Use the label maker. The scheme is rack, lowest U, then host name.',
        'Print "A02-U20 SRV-02" and stick it on the server.',
      ],
      debrief: {
        pass: 'The label matches the scheme, so anyone can find srv-02 from the records.',
        fail: 'The server had no label that matched the scheme (rack, lowest U, host name).',
      },
    },
  ],
  quiz: ['q.1-1.rack-unit', 'q.1-1.why-a-b', 'q.1-1.same-feed', 'q.1-1.airflow'],
  quizShown: 3,
  debrief: {
    realWorld:
      'On a real site you would also check the rack’s weight and power budget before installing, ask a colleague to help lift heavier servers, and update the DCIM records and the change ticket when you are done.',
  },
  sources: [
    { kind: 'standard', ref: 'EIA-310-E, rack unit height', verify: true },
    { kind: 'objectives', ref: 'N10-009 objectives 2.4 and 3.1', verify: true },
    { kind: 'game', ref: 'Fictional KS-220 server, KP-16 PDUs and site labelling scheme' },
  ],
});
