import { describe, expect, it } from 'vitest';
import type { Review } from '../../content/schema';
import { ProgressSchema, type Progress } from '../save/schema';
import { MISSIONS } from './missions';
import { actsDone, openReviews, pickReview, recordReview, reviewsOpen } from './reviews';

const review = (id: string, after: string) => ({ id, after }) as unknown as Review;
const LIST = [review('review-a', '1.1'), review('review-b', '1.2'), review('review-c', '1.3')];

function progress(...finished: string[]): Progress {
  const p = ProgressSchema.parse({});
  for (const id of finished)
    p.missions[id] = { best: 85, mastered: true, completed: true, attempts: 1 };
  return p;
}
const act = (n: number) => MISSIONS.filter((m) => m.act === n).map((m) => m.id);

describe('review shifts', () => {
  it('count an Act only when all of its missions are finished', () => {
    expect(actsDone(progress(...act(0)))).toEqual([0]);
    expect(actsDone(progress(...act(0).slice(1)))).toEqual([]);
    expect(actsDone(progress(...act(0), ...act(1)))).toEqual([0, 1]);
    expect(reviewsOpen(progress(...act(0)))).toBe(false);
  });

  it('only bring back skills the player has learnt', () => {
    expect(openReviews(progress('1.1', '1.3'), LIST).map((r) => r.id)).toEqual([
      'review-a',
      'review-c',
    ]);
    expect(pickReview(progress(), LIST)).toBeNull();
  });

  it('pick new ones first, then the weakest, and never the same one twice in a row', () => {
    let p = progress('1.1', '1.2', '1.3');
    const play = (score: number) => {
      const r = pickReview(p, LIST);
      if (!r) throw new Error('nothing to pick');
      p = recordReview(p, r.id, score);
      return r.id;
    };
    expect([play(90), play(40), play(70)]).toEqual(['review-a', 'review-b', 'review-c']);
    expect(play(45)).toBe('review-b');
    // B is still the weakest, but it was the last one played.
    expect(play(95)).toBe('review-c');
    expect(play(80)).toBe('review-b');
    expect(p.reviews['review-b']).toMatchObject({ best: 80, last: 80, shifts: 3 });
    expect(p.missions['1.2']?.best).toBe(85);
  });

  it('repeats the only one there is', () => {
    const p = recordReview(progress('1.1'), 'review-a', 50);
    expect(pickReview(p, LIST)?.id).toBe('review-a');
  });
});
