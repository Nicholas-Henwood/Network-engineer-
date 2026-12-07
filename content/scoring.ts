import type { Scoring } from './schema';

/** Game-design values, not facts. Tune freely. */
export const scoring: Scoring = {
  // Shares of the mission score, out of 100.
  weights: { core: 70, quiz: 20, tidiness: 10 },
  // Points lost for using hint level 1, 2 and 3 on a check (cumulative).
  hintPenalty: [2, 4, 8],
  // Score needed to master a mission.
  mastery: 80,
};
