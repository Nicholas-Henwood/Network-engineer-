/**
 * Equipment catalogue. Every model is fictional; the port layouts follow common real-world
 * arrangements so the skills transfer. Ratings (watts, amps) are properties of these fictional
 * products, not claims about any real product.
 */
import type { Catalogue, DeviceModel, OpticModel, PortModel } from '../../src/engine/types';

const U = 44.45;

function torSwitch(): DeviceModel {
  const ports: PortModel[] = [];
  // 48 copper ports: odd numbers on the top row, even on the bottom, in two blocks of 12 columns.
  for (let n = 1; n <= 48; n++) {
    const col = Math.floor((n - 1) / 2);
    ports.push({
      name: `Ethernet1/${n}`,
      label: `ETH1-${n}`,
      kind: 'rj45',
      role: 'network',
      face: 'front',
      xMm: 46 + col * 13.8 + (col >= 12 ? 10 : 0),
      yMm: n % 2 === 1 ? 30 : 14,
      wMm: 13.8,
      hMm: 16,
      speeds: [1000, 10000],
    });
  }
  // Four SFP+ cages, for transceivers.
  for (let i = 0; i < 4; i++) {
    const n = 49 + i;
    ports.push({
      name: `Ethernet1/${n}`,
      label: `ETH1-${n}`,
      kind: 'sfp-cage',
      role: 'network',
      face: 'front',
      xMm: 398 + Math.floor(i / 2) * 18,
      yMm: i % 2 === 0 ? 30 : 14,
      wMm: 16,
      hMm: 14,
      speeds: [10000],
    });
  }
  ports.push(
    {
      name: 'mgmt0',
      label: 'MGMT0',
      kind: 'rj45',
      role: 'mgmt',
      face: 'front',
      xMm: 16,
      yMm: 30,
      wMm: 14,
      hMm: 16,
      speeds: [1000],
    },
    {
      name: 'console',
      label: 'CON',
      kind: 'console',
      role: 'decor',
      face: 'front',
      xMm: 16,
      yMm: 14,
      wMm: 14,
      hMm: 14,
    },
    {
      name: 'PSU1',
      label: 'PSU1',
      kind: 'c14-inlet',
      role: 'power-in',
      face: 'back',
      xMm: 40,
      yMm: 22,
      wMm: 34,
      hMm: 30,
      psu: 1,
    },
    {
      name: 'PSU2',
      label: 'PSU2',
      kind: 'c14-inlet',
      role: 'power-in',
      face: 'back',
      xMm: 400,
      yMm: 22,
      wMm: 34,
      hMm: 30,
      psu: 2,
    },
  );
  return {
    id: 'kx-tor-48t',
    name: '48-port 10G top-of-rack switch (KX-48T)',
    kind: 'switch',
    heightU: 1,
    widthMm: 440,
    depthMm: 440,
    mounting: 'ears',
    airflow: 'back-to-front',
    powerW: 260,
    colour: '#3b4350',
    ports,
  };
}

function server2u(): DeviceModel {
  return {
    id: 'kx-srv-2u',
    name: '2U rack server (KS-220)',
    kind: 'server',
    heightU: 2,
    widthMm: 440,
    depthMm: 730,
    mounting: 'rails',
    railKit: 'kx-rails-2u',
    airflow: 'front-to-back',
    powerW: 380,
    colour: '#2d3340',
    button: { face: 'front', xMm: 412, yMm: 66 },
    ports: [
      {
        name: 'eth0',
        label: 'ETH0',
        kind: 'rj45',
        role: 'network',
        face: 'back',
        xMm: 250,
        yMm: 30,
        wMm: 14,
        hMm: 16,
        speeds: [1000, 10000],
      },
      {
        name: 'eth1',
        label: 'ETH1',
        kind: 'rj45',
        role: 'network',
        face: 'back',
        xMm: 264,
        yMm: 30,
        wMm: 14,
        hMm: 16,
        speeds: [1000, 10000],
      },
      {
        name: 'bmc',
        label: 'BMC',
        kind: 'rj45',
        role: 'mgmt',
        face: 'back',
        xMm: 190,
        yMm: 30,
        wMm: 14,
        hMm: 16,
        speeds: [1000],
      },
      {
        name: 'PSU1',
        label: 'PSU1',
        kind: 'c14-inlet',
        role: 'power-in',
        face: 'back',
        xMm: 40,
        yMm: 44,
        wMm: 34,
        hMm: 30,
        psu: 1,
      },
      {
        name: 'PSU2',
        label: 'PSU2',
        kind: 'c14-inlet',
        role: 'power-in',
        face: 'back',
        xMm: 400,
        yMm: 44,
        wMm: 34,
        hMm: 30,
        psu: 2,
      },
    ],
  };
}

function patchPanel24(): DeviceModel {
  const ports: PortModel[] = [];
  for (let i = 0; i < 24; i++) {
    const n = String(i + 1).padStart(2, '0');
    ports.push({
      name: `P${n}`,
      label: `P${n}`,
      kind: 'rj45',
      role: 'passive',
      face: 'front',
      xMm: 46 + i * 14.6 + (i >= 12 ? 10 : 0),
      yMm: 24,
      wMm: 14.6,
      hMm: 20,
    });
  }
  return {
    id: 'kx-pp-24a',
    name: '24-port Cat6A patch panel',
    kind: 'patch-panel',
    heightU: 1,
    widthMm: 440,
    depthMm: 110,
    mounting: 'ears',
    colour: '#23272e',
    ports,
  };
}

function verticalPdu(): DeviceModel {
  const ports: PortModel[] = [];
  for (let i = 0; i < 12; i++) {
    const n = String(i + 1).padStart(2, '0');
    ports.push({
      name: `OUT${n}`,
      label: `OUT${n}`,
      kind: 'c13-outlet',
      role: 'power-out',
      face: 'front',
      xMm: 26,
      yMm: 220 + i * 110,
      wMm: 44,
      hMm: 100,
    });
  }
  return {
    id: 'kx-pdu-16a',
    name: 'Vertical PDU, 16 A, 12 × C13 (KP-16)',
    kind: 'pdu',
    heightU: 0,
    heightMm: 1650,
    widthMm: 52,
    depthMm: 60,
    mounting: 'zero-u',
    breakerA: 16,
    voltageV: 230,
    colour: '#16181c',
    ports,
  };
}

function fibrePanel12(): DeviceModel {
  return {
    id: 'kx-fp-12lc',
    name: '12-port LC duplex fibre panel',
    kind: 'patch-panel',
    heightU: 1,
    widthMm: 440,
    depthMm: 180,
    mounting: 'ears',
    colour: '#23272e',
    ports: Array.from({ length: 12 }, (_, i) => {
      const n = String(i + 1).padStart(2, '0');
      return {
        name: `F${n}`,
        label: `F${n}`,
        kind: 'lc-duplex',
        role: 'passive',
        face: 'front',
        xMm: 55 + i * 30,
        yMm: 22,
        wMm: 18,
        hMm: 18,
      };
    }),
  };
}

/** A blanking panel: it fills open positions so hot air can't come round to the front. */
function blank(heightU: 1 | 4 | 8): DeviceModel {
  return {
    id: `kx-blank-${heightU}u`,
    name: `${heightU}U blanking panel`,
    kind: 'blank',
    heightU,
    widthMm: 440,
    depthMm: 20,
    mounting: 'ears',
    colour: '#3a4048',
    ports: [],
  };
}

const LEAD_BLUE = '#2f6fd6';

/** Fibre jacket colours follow the usual convention: aqua for OM4, yellow for singlemode. */
function fibreLead(fibre: 'om4' | 'os2', lengthM: number) {
  return {
    id: `${fibre}-${lengthM}m`,
    name: `${fibre.toUpperCase()} fibre lead, LC–LC, ${lengthM} m`,
    kind: 'patch' as const,
    fibre,
    plugs: ['lc', 'lc'] as ['lc', 'lc'],
    lengthM,
    colour: fibre === 'om4' ? '#2cb5b8' : '#e8c22a',
  };
}

function powerCord(lengthM: number) {
  return {
    id: `power-${lengthM}m`,
    name: `Power cord C13–C14, ${lengthM} m`,
    kind: 'power' as const,
    plugs: ['c13', 'c14'] as ['c13', 'c14'],
    lengthM,
    colour: '#1b1d21',
  };
}

/**
 * Transceivers. The light levels are ratings of these fictional parts (game values); the reach
 * follows the Ethernet types they are named for. VERIFY (V19).
 */
const optics: OpticModel[] = [
  {
    id: 'kx-10g-sr',
    name: '10G SR transceiver (850 nm, multimode)',
    short: '10G-SR',
    fibre: 'multimode',
    wavelengthNm: 850,
    speed: 10000,
    reachM: { om3: 300, om4: 400 },
    txDbm: -4,
    txMinDbm: -7.3,
    rxMinDbm: -9.9,
    colour: '#d9c7a0',
  },
  {
    id: 'kx-10g-lr',
    name: '10G LR transceiver (1310 nm, singlemode)',
    short: '10G-LR',
    fibre: 'singlemode',
    wavelengthNm: 1310,
    speed: 10000,
    reachM: { os2: 10000 },
    txDbm: -3,
    txMinDbm: -8.2,
    rxMinDbm: -14.4,
    colour: '#2f6fd6',
  },
];

function lead(lengthM: number) {
  const id = `cat6a-${String(lengthM).replace('.', '_')}m`;
  return {
    id,
    name: `Cat6A patch lead, ${lengthM} m`,
    kind: 'patch' as const,
    category: 'cat6a' as const,
    plugs: ['rj45', 'rj45'] as ['rj45', 'rj45'],
    lengthM,
    colour: LEAD_BLUE,
  };
}

const leads = [0.5, 1, 2, 3, 5].map(lead);

export const catalogue: Catalogue = {
  devices: Object.fromEntries(
    [
      torSwitch(),
      server2u(),
      patchPanel24(),
      verticalPdu(),
      fibrePanel12(),
      blank(1),
      blank(4),
      blank(8),
    ].map((m) => [m.id, m]),
  ),
  cables: Object.fromEntries(
    [
      ...leads,
      {
        id: 'cat6-2m',
        name: 'Cat6 patch lead, 2 m',
        kind: 'patch' as const,
        category: 'cat6' as const,
        plugs: ['rj45', 'rj45'] as ['rj45', 'rj45'],
        lengthM: 2,
        colour: '#9aa3ad',
      },
      ...[1, 2, 5].map(powerCord),
      ...[1, 2, 5].map((m) => fibreLead('om4', m)),
      ...[1, 2].map((m) => fibreLead('os2', m)),
    ].map((c) => [c.id, c]),
  ),
  optics: Object.fromEntries(optics.map((o) => [o.id, o])),
  railKits: { 'kx-rails-2u': { id: 'kx-rails-2u', name: '2U sliding rail kit', heightU: 2 } },
};

export const RACK_UNIT_MM = U;
