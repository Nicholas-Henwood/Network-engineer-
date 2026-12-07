import 'fake-indexeddb/auto';
import { createStore } from 'idb-keyval';
import { describe, expect, it } from 'vitest';
import { Autosave, type AutosaveTarget } from './autosave';
import { buildExport, ImportError, parseImport } from './export-import';
import { migrate, SaveMigrationError, type Migration } from './migrations';
import { looksLikePrivateWindow, requestPersistentStorage } from './persistence';
import { decodeSaveCode, encodeSaveCode, SaveCodeError } from './save-code';
import { emptySave, SAVE_VERSION, type EvidenceEntry, type Save } from './schema';
import { EVIDENCE_CHUNK, idbStorage } from './storage';

function sampleSave(): Save {
  const s = emptySave(1000);
  s.progress.missions['1.1'] = { best: 86, mastered: true, completed: true, attempts: 2 };
  s.settings.uiScale = 1.2;
  return s;
}

function entry(i: number): EvidenceEntry {
  return { t: 1000 + i, clock: i, kind: 'action', what: `step ${i}` };
}

class FakeTarget implements AutosaveTarget {
  private fns = new Map<string, Set<() => void>>();
  visibilityState = 'visible';
  addEventListener(type: string, fn: () => void): void {
    if (!this.fns.has(type)) this.fns.set(type, new Set());
    this.fns.get(type)!.add(fn);
  }
  removeEventListener(type: string, fn: () => void): void {
    this.fns.get(type)?.delete(fn);
  }
  fire(type: string): void {
    this.fns.get(type)?.forEach((f) => {
      f();
    });
  }
}

describe('migrations', () => {
  it('accepts a current save as-is', () => {
    expect(migrate(sampleSave())).toEqual(sampleSave());
  });

  it('runs each migration step in order', () => {
    const list: Record<number, Migration> = {
      0: (s) => ({ ...s, schemaVersion: 1, savedAt: 5 }),
    };
    const old = { ...sampleSave(), schemaVersion: 0 } as unknown as Record<string, unknown>;
    const out = migrate(old, list, 1);
    expect(out.schemaVersion).toBe(1);
    expect(out.savedAt).toBe(5);
  });

  it('refuses saves from a newer game', () => {
    expect(() => migrate({ ...sampleSave(), schemaVersion: SAVE_VERSION + 1 })).toThrow(
      SaveMigrationError,
    );
  });

  it('refuses garbage', () => {
    expect(() => migrate('hello')).toThrow(SaveMigrationError);
    expect(() => migrate({})).toThrow(SaveMigrationError);
    expect(() => migrate({ schemaVersion: 1, settings: 3 })).toThrow(SaveMigrationError);
  });

  it('fills in defaults for missing settings', () => {
    const s = sampleSave() as unknown as Record<string, unknown>;
    s['settings'] = {};
    expect(migrate(s).settings.mode).toBe('auto');
  });
});

describe('IndexedDB storage', () => {
  it('writes and reads the save', async () => {
    const st = idbStorage(createStore('t1', 'saves'));
    await st.writeSave(sampleSave());
    expect(migrate(await st.loadSave())).toEqual(sampleSave());
    await st.clearSave();
    expect(await st.loadSave()).toBeUndefined();
  });

  it('appends evidence in chunks and reads it back in order', async () => {
    const st = idbStorage(createStore('t2', 'saves'));
    const all = Array.from({ length: EVIDENCE_CHUNK * 2 + 7 }, (_, i) => entry(i));
    // Append in uneven batches, as autosave does.
    let i = 0;
    for (const size of [3, 60, 1, 40, 3]) {
      await st.appendEvidence('att1', all.slice(i, i + size), i);
      i += size;
    }
    expect(i).toBe(all.length);
    expect(await st.loadEvidence('att1')).toEqual(all);
    expect(await st.loadEvidence('other')).toEqual([]);
  });
});

describe('autosave', () => {
  it('collapses many requests into one write', async () => {
    let writes = 0;
    const timers: (() => void)[] = [];
    const a = new Autosave({
      write: async () => {
        writes++;
      },
      setTimer: (fn) => timers.push(fn),
      clearTimer: () => undefined,
    });
    a.schedule();
    a.schedule();
    a.schedule();
    expect(timers).toHaveLength(1);
    timers[0]!();
    await a.flush();
    expect(writes).toBe(1);
  });

  it('writes immediately when the page is hidden or closed', async () => {
    let writes = 0;
    const win = new FakeTarget();
    const doc = new FakeTarget();
    const a = new Autosave({
      write: async () => {
        writes++;
      },
      win,
      doc,
      setTimer: () => 1,
      clearTimer: () => undefined,
    });
    a.schedule();
    doc.visibilityState = 'hidden';
    doc.fire('visibilitychange');
    await a.flush();
    expect(writes).toBe(1);
    a.schedule();
    win.fire('pagehide');
    await a.flush();
    expect(writes).toBe(2);
    a.dispose();
  });

  it('does nothing when there is nothing to save', async () => {
    let writes = 0;
    const a = new Autosave({
      write: async () => {
        writes++;
      },
    });
    await a.flush();
    expect(writes).toBe(0);
  });
});

describe('save code', () => {
  it('round-trips progress and settings', async () => {
    const s = sampleSave();
    const code = await encodeSaveCode(s.progress, s.settings);
    expect(code.startsWith('CA1-')).toBe(true);
    expect(code.length).toBeLessThan(400);
    const back = await decodeSaveCode(` ${code}\n`);
    expect(back.progress).toEqual(s.progress);
    expect(back.settings).toEqual(s.settings);
  });

  it('detects a damaged code', async () => {
    const s = sampleSave();
    const code = await encodeSaveCode(s.progress, s.settings);
    const broken = code.slice(0, 10) + (code[10] === 'A' ? 'B' : 'A') + code.slice(11);
    await expect(decodeSaveCode(broken)).rejects.toBeInstanceOf(SaveCodeError);
    await expect(decodeSaveCode('hello')).rejects.toBeInstanceOf(SaveCodeError);
  });
});

describe('export and import', () => {
  it('round-trips the full save and evidence', () => {
    const file = buildExport(sampleSave(), { att1: [entry(1), entry(2)] }, 'test', new Date(0));
    const back = parseImport(JSON.stringify(file));
    expect(back.save).toEqual(sampleSave());
    expect(back.evidence['att1']).toHaveLength(2);
  });

  it('rejects files that are not saves', () => {
    expect(() => parseImport('not json')).toThrow(ImportError);
    expect(() => parseImport('{"format":"other"}')).toThrow(ImportError);
  });
});

describe('persistence helpers', () => {
  it('asks for persistent storage', async () => {
    expect(
      await requestPersistentStorage({ persist: async () => true, persisted: async () => false }),
    ).toBe(true);
    expect(await requestPersistentStorage({ persisted: async () => true })).toBe(true);
    expect(await requestPersistentStorage(undefined)).toBe(false);
  });

  it('guesses private windows from a small quota', async () => {
    expect(
      await looksLikePrivateWindow({ estimate: async () => ({ quota: 100 * 1024 * 1024 }) }),
    ).toBe(true);
    expect(
      await looksLikePrivateWindow({ estimate: async () => ({ quota: 50 * 1024 * 1024 * 1024 }) }),
    ).toBe(false);
    expect(await looksLikePrivateWindow(undefined)).toBe(false);
  });
});
