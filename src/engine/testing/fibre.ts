/** A fibre uplink between two switches, for optics and fibre-tool tests. */
import { Engine, type CableSpec, type OpticSpec } from '../engine';
import type { Catalogue, DeviceModel, OpticModel, PermanentLink, PortModel } from '../types';
import { testCatalogue, testLayout } from './fixtures';

const port = (name: string, i: number, kind: 'sfp-cage' | 'lc-duplex'): PortModel => ({
  name,
  label: name.toUpperCase(),
  kind,
  role: kind === 'sfp-cage' ? 'network' : 'passive',
  face: 'front',
  xMm: 60 + i * 20,
  yMm: 22,
  wMm: 16,
  hMm: 14,
});

const inlet = testCatalogue.devices['t-switch']?.ports.find((p) => p.name === 'PSU1');
if (!inlet) throw new Error('fixture: no PSU1');

const fSwitch: DeviceModel = {
  id: 't-fswitch',
  name: 'Test fibre switch',
  kind: 'switch',
  heightU: 1,
  widthMm: 440,
  depthMm: 450,
  mounting: 'ears',
  powerW: 100,
  colour: '#555',
  ports: [port('Ethernet1/1', 0, 'sfp-cage'), port('Ethernet1/2', 1, 'sfp-cage'), inlet],
};
const fPanel: DeviceModel = {
  id: 't-fpanel',
  name: 'Test fibre panel',
  kind: 'patch-panel',
  heightU: 1,
  widthMm: 440,
  depthMm: 100,
  mounting: 'ears',
  colour: '#444',
  ports: [port('P01', 0, 'lc-duplex'), port('P02', 1, 'lc-duplex')],
};

const optic = (id: string, over: Partial<OpticModel>): OpticModel => ({
  id,
  name: id,
  fibre: 'multimode',
  wavelengthNm: 850,
  speed: 10000,
  reachM: { om3: 300, om4: 400 },
  txDbm: -2,
  txMinDbm: -7,
  rxMinDbm: -10,
  colour: '#222',
  ...over,
});

const lead = (id: string, fibre: 'om4' | 'os2') => ({
  id,
  name: id,
  kind: 'patch' as const,
  fibre,
  plugs: ['lc', 'lc'] as ['lc', 'lc'],
  lengthM: 2,
  colour: '#0aa',
});

export const fibreCatalogue: Catalogue = {
  ...testCatalogue,
  devices: { ...testCatalogue.devices, 't-fswitch': fSwitch, 't-fpanel': fPanel },
  cables: {
    ...testCatalogue.cables,
    'om4-2m': lead('om4-2m', 'om4'),
    'os2-2m': lead('os2-2m', 'os2'),
  },
  optics: {
    sr: optic('sr', {}),
    lr: optic('lr', { fibre: 'singlemode', wavelengthNm: 1310, reachM: { os2: 10_000 } }),
  },
};

export interface FibreOpts {
  trunk?: Partial<PermanentLink>;
  leadA?: Partial<CableSpec>;
  leadB?: Partial<CableSpec>;
  opticA?: Partial<OpticSpec> | null;
  opticB?: Partial<OpticSpec> | null;
}

/**
 * fs1 Ethernet1/1 → lead-a → fp1 P01 → trunk → fp2 P01 → lead-b → fs2 Ethernet1/1.
 * Both leads have end a at the switch and end b at the panel.
 */
export function makeFibreEngine(o: FibreOpts = {}): Engine {
  const e = Engine.create({ catalogue: fibreCatalogue, layout: testLayout }, 7);
  const s = e.setup;
  for (const n of [1, 2] as const) {
    const rack = `R${n}`;
    s.addDevice({
      id: `pdu${n}`,
      model: 't-pdu',
      location: { kind: 'zero-u', rack, position: 'left' },
    });
    s.addDevice({
      id: `fs${n}`,
      model: 't-fswitch',
      location: { kind: 'rack', rack, u: 40, side: 'rear' },
      powerButton: true,
    });
    s.addDevice({
      id: `fp${n}`,
      model: 't-fpanel',
      location: { kind: 'rack', rack, u: 41, side: 'rear' },
    });
    s.addCable({ model: 'power-2m', a: `fs${n}:PSU1`, b: `pdu${n}:OUT1` });
  }
  s.addFibreTrunk({ a: 'fp1:P01', b: 'fp2:P01', lengthM: 60, fibre: 'om4', ...o.trunk });
  for (const [n, spec] of [
    [1, o.opticA],
    [2, o.opticB],
  ] as const) {
    if (spec === null) continue;
    s.addOptic({
      id: `opt${n}`,
      model: 'sr',
      location: { kind: 'port', port: `fs${n}:Ethernet1/1` },
      ...spec,
    });
  }
  const lead1 = { id: 'lead-a', model: 'om4-2m', a: 'fs1:Ethernet1/1', b: 'fp1:P01' };
  const lead2 = { id: 'lead-b', model: 'om4-2m', a: 'fs2:Ethernet1/1', b: 'fp2:P01' };
  s.addCable({ ...lead1, ...o.leadA });
  s.addCable({ ...lead2, ...o.leadB });
  s.done();
  return e;
}
