import type { GameSession } from '../../game/session';

/** Devices the laptop can reach: switches and servers mounted in a rack. */
export function hosts(session: GameSession): { id: string; name: string; kind: string }[] {
  const out: { id: string; name: string; kind: string }[] = [];
  for (const d of Object.values(session.engine.state.devices)) {
    const m = session.engine.catalogue.devices[d.model];
    if (!m || (m.kind !== 'switch' && m.kind !== 'server')) continue;
    if (d.location.kind !== 'rack') continue;
    out.push({ id: d.id, name: d.hostname, kind: m.kind === 'switch' ? 'switch' : 'linux' });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}
