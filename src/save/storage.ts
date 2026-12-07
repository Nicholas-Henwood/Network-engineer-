/**
 * IndexedDB storage via idb-keyval. The main save is one key; the evidence log is stored in
 * append-only chunks so frequent autosaves stay small.
 */
import { createStore, del, get, keys, set, type UseStore } from 'idb-keyval';
import type { EvidenceEntry, Save } from './schema';

export const EVIDENCE_CHUNK = 50;

export interface SaveStorage {
  loadSave(): Promise<unknown>;
  writeSave(save: Save): Promise<void>;
  clearSave(): Promise<void>;
  appendEvidence(attemptId: string, entries: EvidenceEntry[], startIndex: number): Promise<void>;
  loadEvidence(attemptId: string): Promise<EvidenceEntry[]>;
}

let store: UseStore | null = null;
function db(): UseStore {
  store ??= createStore('cold-aisle', 'saves');
  return store;
}

function chunkKey(attemptId: string, n: number): string {
  return `ev:${attemptId}:${String(n).padStart(5, '0')}`;
}

export function idbStorage(custom?: UseStore): SaveStorage {
  const s = (): UseStore => custom ?? db();
  return {
    loadSave: () => get('save', s()),
    writeSave: (save) => set('save', save, s()),
    clearSave: () => del('save', s()),
    async appendEvidence(attemptId, entries, startIndex) {
      // Rewrite only the chunks touched by the new entries.
      const first = Math.floor(startIndex / EVIDENCE_CHUNK);
      const last = Math.floor((startIndex + entries.length - 1) / EVIDENCE_CHUNK);
      for (let n = first; n <= last; n++) {
        const existing = (await get<EvidenceEntry[]>(chunkKey(attemptId, n), s())) ?? [];
        const offset = n * EVIDENCE_CHUNK;
        const merged = [...existing];
        entries.forEach((e, i) => {
          const idx = startIndex + i - offset;
          if (idx >= 0 && idx < EVIDENCE_CHUNK) merged[idx] = e;
        });
        await set(chunkKey(attemptId, n), merged, s());
      }
    },
    async loadEvidence(attemptId) {
      const all = (await keys(s()))
        .map(String)
        .filter((k) => k.startsWith(`ev:${attemptId}:`))
        .sort();
      const out: EvidenceEntry[] = [];
      for (const k of all) out.push(...((await get<EvidenceEntry[]>(k, s())) ?? []));
      return out;
    },
  };
}
