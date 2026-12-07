/**
 * Every fictional company, campus and person in the game, in one place so they can be renamed.
 * Approved by the project owner on 2026-12-07. Before publishing, confirm none belongs to a
 * real company (see docs/VERIFY.md and docs/LAUNCH_CHECKLIST.md).
 */
import type { Cast } from '../schema';

export const cast: Cast = [
  {
    id: 'operator',
    kind: 'company',
    name: 'Kestrel Colocation',
    role: 'The colocation company you work for',
  },
  {
    id: 'jnb1',
    kind: 'campus',
    name: 'JNB1 "Kestrel Park", Midrand',
    role: 'Kestrel’s Johannesburg campus',
  },
  {
    id: 'retailer',
    kind: 'company',
    name: 'Sunveld Outfitters',
    role: 'Retail customer in Hall A',
  },
  {
    id: 'mentor',
    kind: 'person',
    name: 'Lerato Mokoena',
    role: 'Senior data centre technician, your mentor',
  },
  { id: 'shift-lead', kind: 'person', name: 'Pieter van der Merwe', role: 'Shift lead' },
  { id: 'noc', kind: 'person', name: 'Ayesha Patel', role: 'NOC engineer' },
];

export function castName(id: string): string {
  return cast.find((c) => c.id === id)?.name ?? id;
}
