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

describe('missions in the store', () => {
  /** Play Mission 1.1 to the debrief through the store. */
  function playRackAndStack(store: ReturnType<typeof createGameStore>) {
    const g = () => store.getState();
    const s = () => {
      const x = g().session;
      if (!x) throw new Error('no session');
      return x;
    };
    s().advancePhase();
    s().advancePhase();
    g().goTo([hallA]);
    s().moveCart('A02');
    g().goTo([rowA, rackA02]);
    s().pickUp({ kind: 'rails', kit: 'kx-rails-2u' });
    s().installRails('A02', 20);
    s().pickUp({ kind: 'device', device: 'srv-02' });
    s().mount('A02', 20, 'front');
    for (const [psu, outlet] of [
      ['PSU1', 'a02-pdu-a:OUT06'],
      ['PSU2', 'a02-pdu-b:OUT06'],
    ] as const) {
      s().pickUp({ kind: 'stock', model: 'power-1m' });
      s().connect(`srv-02:${psu}`, outlet);
    }
    s().pressPower('srv-02');
    s().printLabel('A02-U20 SRV-02');
    s().applyLabel(0, { kind: 'device', device: 'srv-02' });
    expect(s().verify().ok).toBe(true);
    s().startQuiz();
    for (const id of s().run?.quiz.items ?? []) {
      const item = s().mission?.quiz.find((q) => q.id === id);
      s().answerQuiz(id, item?.answer ?? '');
    }
  }

  it('starts an attempt, counts it, and records the best score when finished', async () => {
    const storage = memoryStorage();
    const persisted: boolean[] = [];
    const store = createGameStore({
      storage,
      now: () => 9000,
      requestPersist: () => {
        persisted.push(true);
        return Promise.resolve(true);
      },
    });
    await store.getState().boot();
    expect(store.getState().startMission('9.9')).toBe(false);
    expect(store.getState().startMission('1.1')).toBe(true);
    expect(store.getState().progress.missions['1.1']).toMatchObject({ attempts: 1, best: 0 });
    playRackAndStack(store);
    const r = store.getState().finishMission();
    expect(r.ok && r.value.total).toBe(100);
    expect(store.getState().progress.missions['1.1']).toMatchObject({
      attempts: 1,
      best: 100,
      mastered: true,
      completed: true,
    });
    expect(persisted).toEqual([true]);
    expect(store.getState().progress.persistRequested).toBe(true);
    expect(store.getState().exportReminder).toBeNull();
    await store.getState().flush();
    expect((storage.save as Save).active?.phase).toBe('debrief');
    await store.getState().endAttempt();
    expect(store.getState().saved).toBeNull();
    expect((storage.save as Save).active).toBeNull();
    expect((storage.save as Save).progress.missions['1.1']?.best).toBe(100);
  });

  it('reminds the player to export once every mission of an act is done', async () => {
    const store = createGameStore({ storage: memoryStorage(), now: () => 9000 });
    store.setState((st) => ({
      progress: {
        ...st.progress,
        missions: {
          '1.2': { attempts: 1, best: 90, mastered: true, completed: true },
          '1.3': { attempts: 1, best: 85, mastered: true, completed: true },
          '1.4': { attempts: 1, best: 85, mastered: true, completed: true },
          '1.5': { attempts: 1, best: 85, mastered: true, completed: true },
          '1.6': { attempts: 1, best: 85, mastered: true, completed: true },
        },
      },
    }));
    store.getState().startMission('1.1');
    playRackAndStack(store);
    store.getState().finishMission();
    expect(store.getState().exportReminder).toBe(1);
    store.getState().dismissExportReminder();
    expect(store.getState().exportReminder).toBeNull();
    expect(store.getState().progress.exportRemindedActs).toEqual([1]);
  });

  it('continues a mission exactly, evidence included', async () => {
    const storage = memoryStorage();
    const first = createGameStore({ storage, now: () => 9000 });
    first.getState().startMission('1.3');
    const s = first.getState().session;
    if (!s) throw new Error('no session');
    s.advancePhase();
    s.advancePhase();
    s.openTerminal('a01-sw1');
    s.runCommand('a01-sw1', 'show interfaces e1/1');
    first.getState().tick(4000);
    await first.getState().flush();
    const clock = s.engine.state.clockMs;

    const second = createGameStore({ storage, now: () => 9500 });
    await second.getState().boot();
    expect(second.getState().saved?.missionId).toBe('1.3');
    await second.getState().continueGame();
    const r = second.getState().session;
    expect(r?.phase).toBe('do');
    expect(r?.engine.state.clockMs).toBe(clock);
    expect(r?.mission?.mission.id).toBe('1.3');
    expect(r?.evidence.some((e) => e.what === 'a01-sw1 show interfaces Ethernet1/1')).toBe(true);
  });

  it('runs the clock only while the player is working', () => {
    const store = createGameStore({ storage: memoryStorage(), now: () => 9000 });
    store.getState().tick(1000);
    store.getState().startMission('1.1');
    const s = store.getState().session;
    store.getState().tick(1000);
    expect(s?.engine.state.clockMs).toBe(0); // still in the briefing
    s?.advancePhase();
    s?.advancePhase();
    const { rev, clock } = store.getState();
    store.getState().tick(1000);
    expect(s?.engine.state.clockMs).toBe(1000);
    expect(store.getState().clock).toBe(clock + 1);
    expect(store.getState().rev).toBe(rev);
    store.getState().openSettings();
    store.getState().tick(1000);
    expect(s?.engine.state.clockMs).toBe(1000);
  });
});
