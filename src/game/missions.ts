/**
 * Mission loading: content (as written) to a ready-to-play session.
 */
import { content } from '../../content';
import { MissionSchema, ReviewSchema, type Mission, type Review } from '../../content/schema';
import { GameSession, type MissionContext, type SessionDeps } from './session';

/** Every mission, parsed (defaults filled in), in play order. */
export const MISSIONS: readonly Mission[] = content.missions.map((m) => MissionSchema.parse(m));

export const REVIEWS: readonly Review[] = content.reviews.map((r) => ReviewSchema.parse(r));

/** A review shift runs as a mission without a quiz. */
function reviewContext(r: Review): MissionContext {
  const act = Number(r.after.split('.')[0]);
  return {
    mission: { ...r, act, quiz: [], quizShown: 2 },
    quiz: [],
    scoring: content.scoring,
    review: { minutes: r.minutes },
  };
}

/** The mission or review shift with this id, ready to run. */
export function missionContext(id: string): MissionContext | null {
  const review = REVIEWS.find((r) => r.id === id);
  if (review) return reviewContext(review);
  const mission = MISSIONS.find((m) => m.id === id);
  if (!mission) return null;
  return {
    mission,
    quiz: content.quiz.filter((q) => mission.quiz.includes(q.id)),
    scoring: content.scoring,
  };
}

/** Start a fresh attempt at a mission or review shift. `attemptSeed` varies the quiz between attempts. */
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
