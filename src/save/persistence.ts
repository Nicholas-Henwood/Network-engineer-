/**
 * Asking the browser to keep our storage, and guessing whether we're in a private window.
 */
export interface StorageLike {
  persist?: () => Promise<boolean>;
  persisted?: () => Promise<boolean>;
  estimate?: () => Promise<{ quota?: number }>;
}

/** Ask the browser not to clear our saves. Returns true if storage is (now) persistent. */
export async function requestPersistentStorage(storage: StorageLike | undefined): Promise<boolean> {
  if (!storage) return false;
  try {
    if (storage.persisted && (await storage.persisted())) return true;
    return storage.persist ? await storage.persist() : false;
  } catch {
    return false;
  }
}

/**
 * A guess, not a fact: private windows usually get a small storage quota.
 * Used only to show a gentle warning, never to block play.
 */
export async function looksLikePrivateWindow(storage: StorageLike | undefined): Promise<boolean> {
  if (!storage?.estimate) return false;
  try {
    const { quota } = await storage.estimate();
    return typeof quota === 'number' && quota > 0 && quota < 200 * 1024 * 1024;
  } catch {
    return false;
  }
}
