/** Targets for whatever the game store is showing right now. */
import type { GameStore } from '../../game/store';
import { buildTargets, type Target } from './build';

export function buildTargetsForState(s: Pick<GameStore, 'session' | 'nav'>): Target[] {
  const session = s.session;
  const level = s.nav[s.nav.length - 1];
  if (!session || !level) return [];
  const room = session.site.rooms[0];
  return buildTargets(level, {
    site: session.site,
    engine: session.engine,
    hand: session.hand,
    cartAt: session.state.cart.at,
    cartParked: room ? room.cart.parked : null,
  });
}
