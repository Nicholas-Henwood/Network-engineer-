/**
 * Save schema. Bump SAVE_VERSION and add a migration in migrations.ts whenever the shape changes.
 */
import { z } from 'zod';

export const SAVE_VERSION = 1;

export const SettingsSchema = z.object({
  mode: z.enum(['auto', 'computer', 'phone']).default('auto'),
  graphics: z.enum(['auto', 'low', 'medium', 'high']).default('auto'),
  dataSaver: z.boolean().default(false),
  uiScale: z.number().min(0.8).max(1.6).default(1),
  reducedMotion: z.enum(['system', 'on', 'off']).default('system'),
  toggleNotHold: z.boolean().default(true),
  sound: z.boolean().default(true),
  keys: z.record(z.string(), z.string()).default({}),
  language: z.enum(['en']).default('en'),
});
export type Settings = z.infer<typeof SettingsSchema>;

export const MissionProgressSchema = z.object({
  best: z.number().min(0).max(100),
  mastered: z.boolean(),
  completed: z.boolean(),
  attempts: z.number().int().min(0),
});
export type MissionProgress = z.infer<typeof MissionProgressSchema>;

export const ProgressSchema = z.object({
  missions: z.record(z.string(), MissionProgressSchema).default({}),
  persistRequested: z.boolean().default(false),
  exportRemindedActs: z.array(z.number().int()).default([]),
  /** Review shifts played. Kept apart from missions, so they never change mastery. */
  reviews: z
    .record(
      z.string(),
      z.object({
        best: z.number().min(0).max(100),
        last: z.number().min(0).max(100),
        shifts: z.number().int().min(0),
        /** When it was last played, as the number of the shift. */
        at: z.number().int().min(0),
      }),
    )
    .default({}),
});
export type Progress = z.infer<typeof ProgressSchema>;

/** Engine snapshots are checked loosely here and fully when the engine restores them. */
const EngineSnapshotSchema = z.looseObject({
  v: z.literal(1),
  devices: z.record(z.string(), z.unknown()),
  cables: z.record(z.string(), z.unknown()),
});

export const ActiveSchema = z.object({
  missionId: z.string(),
  attemptId: z.string(),
  phase: z.enum(['briefing', 'learn', 'do', 'verify', 'quiz', 'debrief']),
  startedAt: z.number(),
  elapsedMs: z.number().min(0),
  engine: EngineSnapshotSchema,
  /** Game-layer state: inventory, held item, cart, current view, hints, quiz answers. */
  game: z.looseObject({}),
});
export type Active = z.infer<typeof ActiveSchema>;

export const SaveSchema = z.object({
  schemaVersion: z.literal(SAVE_VERSION),
  savedAt: z.number(),
  settings: SettingsSchema,
  progress: ProgressSchema,
  active: ActiveSchema.nullable(),
});
export type Save = z.infer<typeof SaveSchema>;

export function emptySave(now: number): Save {
  return {
    schemaVersion: SAVE_VERSION,
    savedAt: now,
    settings: SettingsSchema.parse({}),
    progress: ProgressSchema.parse({}),
    active: null,
  };
}

export const EvidenceEntrySchema = z.object({
  /** Wall-clock time (ms since epoch). */
  t: z.number(),
  /** Engine clock time. */
  clock: z.number(),
  kind: z.enum(['action', 'command', 'output', 'check', 'hint', 'quiz', 'phase', 'note']),
  /** Short machine-readable summary, e.g. "plug cable-3 a srv-02:eth0". */
  what: z.string(),
  ok: z.boolean().optional(),
  data: z.record(z.string(), z.unknown()).optional(),
});
export type EvidenceEntry = z.infer<typeof EvidenceEntrySchema>;
