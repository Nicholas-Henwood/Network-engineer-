/**
 * Act 2 start states. Each one follows on from the end of Act 1 (srv-02 racked and patched).
 */
import type { SetupOp } from '../../schema';
import { afterPatching, afterRacking } from '../act-1/states';

const F = (n: number) => `F${String(n).padStart(2, '0')}`;

/** Fibre panels at U40 of A01 and A02, joined through the overhead tray. */
export const fibrePlant: SetupOp[] = [
  {
    op: 'device',
    id: 'a01-fp1',
    model: 'kx-fp-12lc',
    hostname: 'A01-FP1',
    location: { kind: 'rack', rack: 'A01', u: 40, side: 'rear' },
  },
  {
    op: 'device',
    id: 'a02-fp1',
    model: 'kx-fp-12lc',
    hostname: 'A02-FP1',
    location: { kind: 'rack', rack: 'A02', u: 40, side: 'rear' },
  },
  // F01–F04 on OM4 multimode, F05–F08 on OS2 singlemode.
  ...[1, 2, 3, 4, 5, 6, 7, 8].map((n): SetupOp => ({
    op: 'fibreTrunk',
    a: `a01-fp1:${F(n)}`,
    b: `a02-fp1:${F(n)}`,
    lengthM: 8,
    fibre: n <= 4 ? 'om4' : 'os2',
  })),
];

/**
 * A second switch, A02-SW1, at the top of A02 and on both feeds. Out of the box (`factory`) it
 * has no saved settings: no name, no address.
 */
export function secondSwitch(factory = false): SetupOp[] {
  return [
    factory
      ? {
          op: 'device',
          id: 'a02-sw1',
          model: 'kx-tor-48t',
          hostname: 'switch',
          location: { kind: 'rack', rack: 'A02', u: 41, side: 'rear' },
          powerButton: true,
          factory: true,
        }
      : {
          op: 'device',
          id: 'a02-sw1',
          model: 'kx-tor-48t',
          hostname: 'A02-SW1',
          location: { kind: 'rack', rack: 'A02', u: 41, side: 'rear' },
          powerButton: true,
          ips: [{ iface: 'Vlan1', addr: '10.20.0.3', prefix: 24 }],
        },
    { op: 'cable', id: 'pwr-sw2-a', model: 'power-2m', a: 'a02-sw1:PSU1', b: 'a02-pdu-a:OUT12' },
    { op: 'cable', id: 'pwr-sw2-b', model: 'power-2m', a: 'a02-sw1:PSU2', b: 'a02-pdu-b:OUT12' },
  ];
}

/** The start of Act 2: Act 1 done, the fibre plant in, and A02-SW1 in service. */
export const fibreBase: SetupOp[] = [
  ...afterRacking,
  ...afterPatching,
  ...fibrePlant,
  ...secondSwitch(),
];

const label = (cable: string, text: string): SetupOp[] =>
  (['a', 'b'] as const).map((end) => ({
    op: 'label',
    text,
    on: { kind: 'cable-end', cable, end },
  }));

/** A fibre uplink on one switch port, through one OM4 fibre pair. */
export function uplink(port: number, fibre: number): SetupOp[] {
  const p = `Ethernet1/${port}`;
  const f = F(fibre);
  return [
    { op: 'optic', id: `sr-a01-${port}`, model: 'kx-10g-sr', port: `a01-sw1:${p}` },
    { op: 'optic', id: `sr-a02-${port}`, model: 'kx-10g-sr', port: `a02-sw1:${p}` },
    { op: 'cable', id: `fib-a01-${port}`, model: 'om4-1m', a: `a01-sw1:${p}`, b: `a01-fp1:${f}` },
    { op: 'cable', id: `fib-a02-${port}`, model: 'om4-1m', a: `a02-sw1:${p}`, b: `a02-fp1:${f}` },
    ...label(`fib-a01-${port}`, `A01-U42-ETH1-${port} / A01-U40-${f}`),
    ...label(`fib-a02-${port}`, `A02-U41-ETH1-${port} / A02-U40-${f}`),
  ];
}

/** After Mission 2.1: the uplink between the switches runs on Ethernet1/49 through F01. */
export const afterUplink: SetupOp[] = [...fibreBase, ...uplink(49, 1)];
