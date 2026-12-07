import { describe, expect, it } from 'vitest';
import type { EvidenceEntry, Save } from '../save/schema';
import type { SaveStorage } from '../save/storage';
import { createGameStore } from './store';

function memoryStorage(): SaveStorage & { save: unknown; evidence: Map<string, EvidenceEntry[]> } {
  const evidence = new Map<string, EvidenceEntry[]>();
  const m = {
    save: undefined as unknown,
    evidence,
    loadSave: () => Promise.resolve(m.save),
    writeSave: (s: Save) => {
      m.save = JSON.parse(JSON.stringify(s));
      return Promise.resolve();
    },
    clearSave: () => {
      m.save = undefined;
      return Promise.resolve();
    },
    appendEvidence: (id: string, entries: EvidenceEntry[], start: number) => {
      const list = evidence.get(id) ?? [];
      entries.forEach((e, i) => (list[start + i] = e));
      evidence.set(id, list);
      return Promise.resolve();
    },
    loadEvidence: (id: string) => Promise.resolve(evidence.get(id) ?? []),
  };
  return m;
}

const hallA = { level: 'room', room: 'hall-a' } as const;
const rowA = { level: 'row', row: 'A', side: 'front' } as const;
const rackA02 = { level: 'rack', rack: 'A02', side: 'front' } as const;

describe('game store', () => {
  it('navigates down and back up, moving the player', async () => {
    const store = createGameStore({ storage: memoryStorage(), now: () => 5000 });
    await store.getState().boot();
    store.getState().startFreePlay();
    expect(store.getState().goTo(hallA)).toBe(true);
    expect(store.getState().goTo([rowA, rackA02])).toBe(true);
    expect(store.getState().nav).toHaveLength(4);
    expect(store.getState().session?.at).toEqual({ kind: 'rack', rack: 'A02' });
    store.getState().flip();
    expect(store.getState().nav[3]).toEqual({ ...rackA02, side: 'rear' });
    store.getState().back();
    expect(store.getState().session?.at).toEqual({ kind: 'row', row: 'A' });
    store.getState().backTo(1);
    expect(store.getState().nav).toEqual([{ level: 'site' }]);
    store.getState().back();
    expect(store.getState().screen).toBe('title');
  });

  it('refuses to enter a locked rack and says why', async () => {
    const store = createGameStore({ storage: memoryStorage(), now: () => 5000 });
    store.getState().startFreePlay();
    store.getState().goTo(hallA);
    expect(store.getState().goTo([rowA, { level: 'rack', rack: 'A05', side: 'front' }])).toBe(
      false,
    );
    expect(store.getState().nav).toHaveLength(2);
    expect(store.getState().session?.at).toEqual({ kind: 'room', room: 'hall-a' });
    expect(store.getState().toast).toMatchObject({ tone: 'error', key: 'reason.rack-locked' });
  });

  it('saves after actions and resumes in the same view with the same cable in hand', async () => {
    const storage = memoryStorage();
    const store = createGameStore({ storage, now: () => 5000, autosaveDelayMs: 1 });
    await store.getState().boot();
    store.getState().startFreePlay();
    store.getState().goTo([hallA, rowA, rackA02]);
    store.getState().run((s) => s.moveCart('A02'));
    store.getState().run((s) => s.pickUp({ kind: 'stock', model: 'cat6a-3m' }));
    store.getState().run((s) => s.plug('a02-pp1:P01'));
    await store.getState().flush();

    const again = createGameStore({ storage, now: () => 9000 });
    await again.getState().boot();
    expect(again.getState().saved?.missionId).toBe('free-play');
    await again.getState().continueGame();
    expect(again.getState().nav).toHaveLength(4);
    expect(again.getState().session?.hand).toMatchObject({ kind: 'cable-end', end: 'b' });
    const attempt = again.getState().active!.attemptId;
    expect(storage.evidence.get(attempt)?.some((e) => e.what === 'plug a02-pp1:P01')).toBe(true);
  });

  it('keeps settings across a reload', async () => {
    const storage = memoryStorage();
    const store = createGameStore({ storage, autosaveDelayMs: 1 });
    await store.getState().boot();
    store.getState().updateSettings({ mode: 'phone', uiScale: 1.2 });
    await store.getState().flush();
    const again = createGameStore({ storage });
    await again.getState().boot();
    expect(again.getState().settings).toMatchObject({ mode: 'phone', uiScale: 1.2 });
  });

  it('round-trips the export file and the save code', async () => {
    const storage = memoryStorage();
    const store = createGameStore({ storage, now: () => 5000, autosaveDelayMs: 1 });
    await store.getState().boot();
    store.getState().startFreePlay();
    store.getState().goTo(hallA);
    const file = await store.getState().exportFile('test');
    expect(file.save.active?.missionId).toBe('free-play');
    const fresh = memoryStorage();
    const other = createGameStore({ storage: fresh });
    await other.getState().importFile(JSON.stringify(file));
    expect(other.getState().saved?.missionId).toBe('free-play');
    const code = await store.getState().saveCode();
    await other.getState().loadSaveCode(code);
    expect(other.getState().settings).toEqual(store.getState().settings);
  });
});
