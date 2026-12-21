/** Words for places and held items, shared by the HUD and the tablet. */
import type { Translate } from '../i18n';
import type { NavLevel } from '../game/nav';
import type { GameSession } from '../game/session';
import type { Held } from '../game/state';

export function crumbLabel(level: NavLevel, session: GameSession, t: Translate): string {
  switch (level.level) {
    case 'site':
      return t('hud.crumb.site');
    case 'room':
      return session.site.rooms.find((r) => r.id === level.room)?.name ?? level.room;
    case 'row':
      return t('hud.crumb.row', { row: level.row });
    case 'rack':
      return t('hud.crumb.rack', { rack: level.rack, side: t(`hud.${level.side}`) });
    case 'device':
      return session.engine.device(level.device)?.hostname ?? level.device;
    case 'port':
      return level.port.split(':').slice(1).join(':');
  }
}

export function opticName(session: GameSession, id: string): string {
  const o = session.engine.optic(id);
  return (o ? session.engine.catalogue.optics?.[o.model]?.name : undefined) ?? id;
}

export function heldName(held: Held, session: GameSession, t: Translate): string {
  const { engine } = session;
  switch (held.kind) {
    case 'device': {
      const d = engine.device(held.device);
      const m = d ? engine.catalogue.devices[d.model] : undefined;
      return `${d?.hostname ?? held.device}${m ? ` · ${m.name}` : ''}`;
    }
    case 'rails':
      return engine.catalogue.railKits[held.kit]?.name ?? held.kit;
    case 'lead':
    case 'cable-end': {
      const c = engine.state.cables[held.cable];
      const m = c ? engine.catalogue.cables[c.model] : undefined;
      const name = m?.name ?? held.cable;
      return held.kind === 'lead' ? name : t('hud.held.cable-end', { name });
    }
    case 'optic':
      return opticName(session, held.optic);
  }
}
