/** Rack states for Act 0. */
import type { SetupOp } from '../../schema';

/** Blanking panels that fill a run of open positions, biggest first. */
export function blanks(rack: string, from: number, to: number): SetupOp[] {
  const ops: SetupOp[] = [];
  let u = from;
  while (u <= to) {
    const size = ([8, 4, 1] as const).find((n) => u + n - 1 <= to) ?? 1;
    ops.push({
      op: 'device',
      id: `${rack.toLowerCase()}-blank-u${String(u).padStart(2, '0')}`,
      model: `kx-blank-${size}u`,
      hostname: `${size}U BLANK`,
      location: { kind: 'rack', rack, u, side: 'front' },
    });
    u += size;
  }
  return ops;
}

/**
 * Rack A02 with a hired server that somebody fitted in a hurry: it faces the hot aisle, and the
 * blanking panel above it was never put back. Everything else is blanked.
 */
export const hotSpot: SetupOp[] = [
  { op: 'move', device: 'srv-02', location: { kind: 'store', place: 'stockroom' } },
  ...blanks('A01', 1, 19),
  ...blanks('A01', 22, 40),
  ...blanks('A02', 1, 19),
  ...blanks('A02', 26, 41),
  { op: 'rails', rack: 'A02', u: 20, kit: 'kx-rails-2u' },
  {
    op: 'device',
    id: 'lab-01',
    model: 'kx-srv-2u',
    hostname: 'lab-01',
    location: { kind: 'rack', rack: 'A02', u: 20, side: 'front' },
    powerButton: true,
    ips: [{ iface: 'eth0', addr: '10.20.0.31', prefix: 24 }],
  },
  {
    op: 'device',
    id: 'spare-blank',
    model: 'kx-blank-4u',
    hostname: '4U BLANK',
    location: { kind: 'rack', rack: 'A02', u: 22, side: 'front' },
  },
  { op: 'inject', fault: { kind: 'backwards', device: 'lab-01' } },
  { op: 'inject', fault: { kind: 'missing-blank', device: 'spare-blank', place: 'cart-1' } },
  { op: 'cable', id: 'pwr-lab01-a', model: 'power-5m', a: 'lab-01:PSU1', b: 'a02-pdu-a:OUT06' },
  { op: 'cable', id: 'pwr-lab01-b', model: 'power-5m', a: 'lab-01:PSU2', b: 'a02-pdu-b:OUT06' },
];
