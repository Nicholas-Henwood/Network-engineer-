/** Targets for whatever the game store is showing right now. */
import { hallOf } from '../../game/session';
import type { GameStore } from '../../game/store';
import { buildTargets, type Target } from './build';

export function buildTargetsForState(s: Pick<GameStore, 'session' | 'nav'>): Target[] {
  const session = s.session;
  const level = s.nav[s.nav.length - 1];
  if (!session || !level) return [];
  return buildTargets(level, {
    site: session.site,
    engine: session.engine,
    hand: session.hand,
    cartAt: session.state.cart.at,
    cartParked: hallOf(session.site)?.cart?.parked ?? null,
    points: session.points,
    pointsDone: new Set(session.points.filter((p) => session.pointDone(p)).map((p) => p.id)),
  });
}
