/**
 * Review shifts: short incidents that bring back skills from missions already finished. Their
 * scores are kept apart from the missions', so a bad shift never costs mastery.
 */
import type { Review } from '../../content/schema';
import type { Progress } from '../save/schema';
import { MISSIONS, REVIEWS } from './missions';

/** Review shifts start once this many Acts are finished. */
export const ACTS_FOR_REVIEWS = 2;

/** Acts whose missions have all been finished. */
export function actsDone(progress: Progress): number[] {
  const acts = [...new Set(MISSIONS.map((m) => m.act))];
  return acts.filter((act) =>
    MISSIONS.every((m) => m.act !== act || progress.missions[m.id]?.completed === true),
  );
}

export function openReviews(
  progress: Progress,
  reviews: readonly Review[] = REVIEWS,
): readonly Review[] {
  return reviews.filter((r) => progress.missions[r.after]?.completed === true);
}

export function reviewsOpen(progress: Progress): boolean {
  return actsDone(progress).length >= ACTS_FOR_REVIEWS && openReviews(progress).length > 0;
}

/**
 * The next incident: one never played comes first (in the order they are written), then the one
 * with the lowest last score, then the one played longest ago. Never the same one twice in a row
 * if there is a choice.
 */
export function pickReview(
  progress: Progress,
  reviews: readonly Review[] = REVIEWS,
): Review | null {
  const played = progress.reviews;
  const latest = Math.max(0, ...Object.values(played).map((p) => p.at));
  const open = openReviews(progress, reviews);
  const choice = open.filter((r) => !played[r.id] || played[r.id]?.at !== latest);
  const pool = choice.length > 0 ? choice : open;
  const rank = (r: Review) => {
    const p = played[r.id];
    return p ? [1, p.last, p.at] : [0, 0, 0];
  };
  return (
    [...pool].sort((a, b) => {
      const [x, y] = [rank(a), rank(b)];
      const i = x.findIndex((v, n) => v !== y[n]);
      return i < 0 ? 0 : (x[i] ?? 0) - (y[i] ?? 0);
    })[0] ?? null
  );
}

export function recordReview(progress: Progress, id: string, total: number): Progress {
  const prev = progress.reviews[id];
  const at = 1 + Math.max(0, ...Object.values(progress.reviews).map((p) => p.at));
  return {
    ...progress,
    reviews: {
      ...progress.reviews,
      [id]: {
        best: Math.max(prev?.best ?? 0, total),
        last: total,
        shifts: (prev?.shifts ?? 0) + 1,
        at,
      },
    },
  };
}
