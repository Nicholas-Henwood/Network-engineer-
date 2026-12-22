/** Live state of the plant room's equipment, for its colour and its info card. */
import type { Site } from '../../content/schema';
import { feedLoadW, upsRuntimeMs, type Feed } from '../engine';
import type { GameSession } from '../game/session';

export type PlantUnit = NonNullable<Site['plant']>[number];
export type PlantTone = 'live' | 'standby' | 'warning' | 'dead';

export const PLANT_COLOUR: Record<PlantTone, string> = {
  live: '#2f7d5b',
  standby: '#64748b',
  warning: '#b7791f',
  dead: '#a33a2f',
};

export interface PlantState {
  tone: PlantTone;
  /** i18n key under `plant.state`. */
  key: string;
  params?: Record<string, string | number>;
}

const feedOf = (u: PlantUnit): Feed => (u.unit === 'B' ? 'B' : 'A');

export function plantState(session: GameSession, u: PlantUnit): PlantState {
  const st = session.engine.state;
  const f = st.facility;
  if (!f) return { tone: 'standby', key: 'unknown' };
  switch (u.kind) {
    case 'utility':
      return f.utility ? { tone: 'live', key: 'utilityOn' } : { tone: 'dead', key: 'utilityOff' };
    case 'generator': {
      const g = f.generators.find((x) => x.id === u.unit);
      const phase = g?.phase ?? 'stopped';
      const tone: PlantTone =
        phase === 'running'
          ? 'live'
          : phase === 'stopped'
            ? 'standby'
            : phase === 'failed'
              ? 'dead'
              : 'warning';
      return { tone, key: `generator.${phase}` };
    }
    case 'ats':
      return {
        tone: f.ats === 'utility' ? 'live' : f.ats === 'generator' ? 'warning' : 'dead',
        key: `ats.${f.ats}`,
      };
    case 'ups': {
      const ups = f.ups[feedOf(u)];
      const kw = Math.round(ups.loadW / 1000);
      if (ups.mode === 'battery') {
        const ms = upsRuntimeMs(st, feedOf(u));
        return {
          tone: 'warning',
          key: 'ups.battery',
          params: { kw, min: Math.max(0, Math.floor(Math.min(ms, 3_600_000) / 60_000)) },
        };
      }
      return ups.mode === 'online'
        ? { tone: 'live', key: 'ups.online', params: { kw } }
        : { tone: 'dead', key: 'ups.off' };
    }
    case 'distribution': {
      const live = st.feeds[feedOf(u)];
      return {
        tone: live ? 'live' : 'dead',
        key: live ? 'boardOn' : 'boardOff',
        params: { feed: feedOf(u), kw: Math.round(feedLoadW(st, feedOf(u)) / 1000) },
      };
    }
  }
}
