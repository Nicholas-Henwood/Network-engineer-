/**
 * Act 1 start states. Each mission starts where the one before it ends, as if the player had
 * done it well, so missions can be replayed in any order.
 */
import type { SetupOp } from '../../schema';

const bothEnds = (cable: string, text: string): SetupOp[] =>
  (['a', 'b'] as const).map((end) => ({
    op: 'label',
    text,
    on: { kind: 'cable-end', cable, end },
  }));

/** After Mission 1.1: srv-02 racked at A02 U20, on A and B power, switched on and labelled. */
export const afterRacking: SetupOp[] = [
  { op: 'rails', rack: 'A02', u: 20, kit: 'kx-rails-2u' },
  {
    op: 'move',
    device: 'srv-02',
    location: { kind: 'rack', rack: 'A02', u: 20, side: 'front' },
    powerButton: true,
  },
  { op: 'cable', id: 'pwr-srv02-a', model: 'power-1m', a: 'srv-02:PSU1', b: 'a02-pdu-a:OUT06' },
  { op: 'cable', id: 'pwr-srv02-b', model: 'power-1m', a: 'srv-02:PSU2', b: 'a02-pdu-b:OUT06' },
  { op: 'label', text: 'A02-U20 SRV-02', on: { kind: 'device', device: 'srv-02' } },
];

/** After Mission 1.2: srv-02 patched through A02-PP1:05 and A01-PP1:05 to A01-SW1 Ethernet1/5. */
export const afterPatching: SetupOp[] = [
  { op: 'cable', id: 'lead-srv02', model: 'cat6a-2m', a: 'srv-02:eth0', b: 'a02-pp1:P05' },
  ...bothEnds('lead-srv02', 'A02-U20-ETH0 / A02-U42-P05'),
  {
    op: 'cable',
    id: 'lead-a01-p05',
    model: 'cat6a-0_5m',
    a: 'a01-pp1:P05',
    b: 'a01-sw1:Ethernet1/5',
  },
  ...bothEnds('lead-a01-p05', 'A01-U41-P05 / A01-U42-ETH1-5'),
];
