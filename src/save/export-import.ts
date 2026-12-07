/**
 * Export / import of the full save file: everything, including the evidence log.
 * The evidence part of this file is the portfolio-of-evidence JSON (docs/POE_FORMAT.md).
 */
import { z } from 'zod';
import { migrate } from './migrations';
import { EvidenceEntrySchema, type EvidenceEntry, type Save } from './schema';

export const EXPORT_FORMAT = 'cold-aisle-save';

export interface ExportFile {
  format: typeof EXPORT_FORMAT;
  formatVersion: 1;
  exportedAt: string;
  game: { name: 'Cold Aisle'; build: string };
  save: Save;
  evidence: Record<string, EvidenceEntry[]>;
}

const ExportFileSchema = z.object({
  format: z.literal(EXPORT_FORMAT),
  formatVersion: z.literal(1),
  exportedAt: z.string(),
  game: z.object({ name: z.literal('Cold Aisle'), build: z.string() }),
  save: z.unknown(),
  evidence: z.record(z.string(), z.array(EvidenceEntrySchema)),
});

export function buildExport(
  save: Save,
  evidence: Record<string, EvidenceEntry[]>,
  build: string,
  now: Date,
): ExportFile {
  return {
    format: EXPORT_FORMAT,
    formatVersion: 1,
    exportedAt: now.toISOString(),
    game: { name: 'Cold Aisle', build },
    save,
    evidence,
  };
}

export class ImportError extends Error {}

export function parseImport(text: string): {
  save: Save;
  evidence: Record<string, EvidenceEntry[]>;
} {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new ImportError('not-json');
  }
  const parsed = ExportFileSchema.safeParse(raw);
  if (!parsed.success) throw new ImportError('not-a-save-file');
  try {
    return { save: migrate(parsed.data.save), evidence: parsed.data.evidence };
  } catch (e) {
    throw new ImportError(e instanceof Error ? e.message : 'damaged');
  }
}
