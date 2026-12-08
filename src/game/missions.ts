/**
 * Mission loading: content (as written) to a ready-to-play session.
 */
import { content } from '../../content';
import { MissionSchema, type Mission } from '../../content/schema';
import { GameSession, type MissionContext, type SessionDeps } from './session';

/** Every mission, parsed (defaults filled in), in play order. */
export const MISSIONS: readonly Mission[] = content.missions.map((m) => MissionSchema.parse(m));

export function missionContext(id: string): MissionContext | null {
  const mission = MISSIONS.find((m) => m.id === id);
  if (!mission) return null;
  return {
    mission,
    quiz: content.quiz.filter((q) => mission.quiz.includes(q.id)),
    scoring: content.scoring,
  };
}

/** Start a fresh attempt at a mission. `attemptSeed` varies the quiz between attempts. */
export function startMission(id: string, deps: SessionDeps, attemptSeed = 1): GameSession | null {
  const ctx = missionContext(id);
  const site = ctx ? content.sites.find((s) => s.id === ctx.mission.scenario.site) : undefined;
  if (!ctx || !site) return null;
  const sc = ctx.mission.scenario;
  return GameSession.start(
    site,
    content.catalogue,
    {
      seed: sc.seed,
      setup: sc.setup,
      cartRails: sc.cartRails,
      belt: sc.belt,
      mission: ctx,
      attemptSeed,
    },
    deps,
  );
}
