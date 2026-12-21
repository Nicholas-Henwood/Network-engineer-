/** What the floor-plan overlays show: rack air temperatures and security zones. */
import type { Site } from '../../content/schema';
import type { NavLevel } from '../game/nav';
import type { GameSession } from '../game/session';

export type Overlay = 'none' | 'air' | 'zones';

export interface RackTemp {
  rack: string;
  /** Whole degrees, as the sensors on the rack doors show them. */
  inlet: number;
  exhaust: number;
}

/** Racks the player may work on. The others belong to customers, who read their own sensors. */
export function rackTemps(session: GameSession): RackTemp[] {
  return Object.entries(session.engine.state.env?.racks ?? {})
    .filter(([id]) => !session.isLocked(id))
    .map(([rack, t]) => ({
      rack,
      inlet: Math.round(t.inletC),
      exhaust: Math.round(t.exhaustC),
    }));
}

/** Blue when cool, through amber, to red when hot. Always drawn with the number on it. */
export function tempColour(c: number): string {
  if (c <= 21) return '#7cc4ff';
  if (c <= 23) return '#9fe0b4';
  if (c <= 25) return '#ffe08a';
  if (c <= 28) return '#ffb066';
  return '#ff8a75';
}

export const ZONE_COLOUR: Record<NonNullable<Site['zones']>[number]['level'], string> = {
  public: '#9fe0b4',
  controlled: '#ffe08a',
  'white-space': '#ff9d8a',
};

/** Which overlays make sense at a level. */
export function overlaysFor(level: NavLevel, site: Site): Overlay[] {
  if (level.level !== 'site' && level.level !== 'room') return [];
  const room = level.level === 'room' ? level.room : null;
  const out: Overlay[] = [];
  if (site.environment && Object.values(site.layout.rows).some((r) => r.room === room))
    out.push('air');
  if (site.zones?.some((z) => z.room === room)) out.push('zones');
  return out;
}
