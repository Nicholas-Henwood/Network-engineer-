/**
 * Save migrations. Each entry upgrades a save from version N to N+1.
 * Never edit a migration once it has shipped; add a new one instead.
 */
import { SAVE_VERSION, SaveSchema, type Save } from './schema';

export type Migration = (old: Record<string, unknown>) => Record<string, unknown>;

/** migrations[n] upgrades version n to version n + 1. */
export const migrations: Record<number, Migration> = {
  // Example for the future:
  // 1: (s) => ({ ...s, schemaVersion: 2, progress: { ...(s.progress as object), streak: 0 } }),
};

export class SaveMigrationError extends Error {}

export function migrate(
  raw: unknown,
  list: Record<number, Migration> = migrations,
  target = SAVE_VERSION,
): Save {
  if (typeof raw !== 'object' || raw === null)
    throw new SaveMigrationError('Save is not an object');
  let current = raw as Record<string, unknown>;
  let version = typeof current['schemaVersion'] === 'number' ? current['schemaVersion'] : NaN;
  if (!Number.isInteger(version)) throw new SaveMigrationError('Save has no schema version');
  if (version > target)
    throw new SaveMigrationError(`Save is from a newer version (${version}) of the game`);
  while (version < target) {
    const step = list[version];
    if (!step) throw new SaveMigrationError(`No migration from version ${version}`);
    current = step(current);
    version += 1;
    if (current['schemaVersion'] !== version)
      throw new SaveMigrationError(`Migration to ${version} did not set the version`);
  }
  const parsed = SaveSchema.safeParse(current);
  if (!parsed.success)
    throw new SaveMigrationError(
      `Save does not match the schema: ${parsed.error.issues[0]?.message ?? ''}`,
    );
  return parsed.data;
}
