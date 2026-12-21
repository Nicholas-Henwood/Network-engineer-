/**
 * Mission select: which missions are open, and how each one has gone so far.
 *
 * Missions open in play order: the first is always open, and each later one opens when the
 * one before it has been finished (any score). A mission the player has already started never
 * locks again, even if a new one is added before it. Mastery (80 or more) is shown, but it
 * doesn't gate anything: a player can move on and come back.
 */
import type { Mission } from '../../content/schema';
import type { MissionProgress, Progress } from '../save/schema';
import { MISSIONS } from './missions';

export type MissionStatus = 'locked' | 'open' | 'completed' | 'mastered';

export interface MissionCard {
  mission: Mission;
  status: MissionStatus;
  best: number | null;
  attempts: number;
}

export function missionUnlocked(
  id: string,
  progress: Progress,
  missions: readonly Mission[] = MISSIONS,
): boolean {
  const i = missions.findIndex((m) => m.id === id);
  if (i < 0) return false;
  if (i === 0 || progress.missions[id] !== undefined) return true;
  const prev = missions[i - 1];
  return !!prev && progress.missions[prev.id]?.completed === true;
}

function statusOf(open: boolean, p: MissionProgress | undefined): MissionStatus {
  if (!open) return 'locked';
  if (p?.mastered) return 'mastered';
  if (p?.completed) return 'completed';
  return 'open';
}

/** Every mission with its status, grouped by act in play order. */
export function missionCards(
  progress: Progress,
  missions: readonly Mission[] = MISSIONS,
): { act: number; cards: MissionCard[] }[] {
  const acts: { act: number; cards: MissionCard[] }[] = [];
  for (const m of missions) {
    const p = progress.missions[m.id];
    const card: MissionCard = {
      mission: m,
      status: statusOf(missionUnlocked(m.id, progress, missions), p),
      best: p?.completed ? p.best : null,
      attempts: p?.attempts ?? 0,
    };
    const group = acts.find((a) => a.act === m.act);
    if (group) group.cards.push(card);
    else acts.push({ act: m.act, cards: [card] });
  }
  return acts;
}

/** The next mission in play order, if there is one. */
export function nextMission(id: string, missions: readonly Mission[] = MISSIONS): Mission | null {
  const i = missions.findIndex((m) => m.id === id);
  return i >= 0 ? (missions[i + 1] ?? null) : null;
}
