import { describe, expect, it } from 'vitest';
import { ProgressSchema, type Progress } from '../save/schema';
import { MISSIONS } from './missions';
import { missionCards, missionUnlocked, nextMission } from './progress';

const fresh = (): Progress => ProgressSchema.parse({});
/** The first three missions of Act 1. */
const ACT_1 = MISSIONS.filter((m) => ['1.1', '1.2', '1.3'].includes(m.id));

const done = (best: number, mastered: boolean) => ({
  best,
  mastered,
  completed: true,
  attempts: 1,
});

describe('mission select', () => {
  it('opens the first mission only, at first', () => {
    const p = fresh();
    expect(missionUnlocked('0.1', p)).toBe(true);
    expect(missionUnlocked('0.2', p)).toBe(false);
    expect(missionUnlocked('1.1', p)).toBe(false);
    expect(missionUnlocked('1.2', p)).toBe(false);
    expect(missionUnlocked('1.3', p)).toBe(false);
    expect(missionUnlocked('9.9', p)).toBe(false);
  });

  it('opens each mission once the one before it is finished, at any score', () => {
    const p = fresh();
    p.missions['1.1'] = done(42, false);
    expect(missionUnlocked('1.2', p)).toBe(true);
    expect(missionUnlocked('1.3', p)).toBe(false);
    // Started but not finished doesn't count.
    p.missions['1.2'] = { best: 0, mastered: false, completed: false, attempts: 2 };
    expect(missionUnlocked('1.3', p)).toBe(false);
  });

  it('never locks a mission the player has already started', () => {
    // A save from before Act 0 existed.
    const p = fresh();
    p.missions['1.1'] = done(91, true);
    p.missions['1.2'] = { best: 0, mastered: false, completed: false, attempts: 1 };
    expect(missionUnlocked('1.1', p)).toBe(true);
    expect(missionUnlocked('1.2', p)).toBe(true);
    expect(missionUnlocked('0.1', p)).toBe(true);
    expect(missionUnlocked('0.2', p)).toBe(false);
  });

  it('shows locked, open, completed and mastered, with the best score', () => {
    const p = fresh();
    p.missions['1.1'] = done(91, true);
    p.missions['1.2'] = done(64, false);
    const [act1] = missionCards(p, ACT_1);
    expect(act1?.act).toBe(1);
    expect(act1?.cards.map((c) => [c.mission.id, c.status, c.best])).toEqual([
      ['1.1', 'mastered', 91],
      ['1.2', 'completed', 64],
      ['1.3', 'open', null],
    ]);
    expect(missionCards(fresh(), ACT_1)[0]?.cards.map((c) => c.status)).toEqual([
      'open',
      'locked',
      'locked',
    ]);
  });

  it('knows which mission comes next', () => {
    expect(nextMission('1.1')?.id).toBe('1.2');
    expect(nextMission('0.5')?.id).toBe('1.1');
    expect(nextMission(MISSIONS.at(-1)?.id ?? '')).toBeNull();
    expect(nextMission('nope')).toBeNull();
  });
});
