/**
 * Short copyable save code: progress and settings only (the evidence log stays in the export
 * file). Format: "CA1-" + base64url(deflate-raw(JSON)) + "-" + CRC32 in hex.
 */
import { z } from 'zod';
import { ProgressSchema, SettingsSchema, type Progress, type Settings } from './schema';

const PREFIX = 'CA1-';

const CodePayloadSchema = z.object({ p: ProgressSchema, s: SettingsSchema });

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = (CRC_TABLE[(c ^ b) & 0xff] ?? 0) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(text: string): Uint8Array {
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((text.length + 3) % 4);
  const bin = atob(b64);
  return Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
}

async function pipe(
  bytes: Uint8Array,
  stream: CompressionStream | DecompressionStream,
): Promise<Uint8Array> {
  const out = new Blob([bytes as BlobPart]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

export async function encodeSaveCode(progress: Progress, settings: Settings): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify({ p: progress, s: settings }));
  const packed = await pipe(json, new CompressionStream('deflate-raw'));
  return `${PREFIX}${toBase64Url(packed)}-${crc32(json).toString(16).padStart(8, '0')}`;
}

export class SaveCodeError extends Error {}

export async function decodeSaveCode(
  code: string,
): Promise<{ progress: Progress; settings: Settings }> {
  const trimmed = code.replace(/\s+/g, '');
  if (!trimmed.startsWith(PREFIX)) throw new SaveCodeError('not-a-save-code');
  const body = trimmed.slice(PREFIX.length);
  const dash = body.lastIndexOf('-');
  if (dash < 1) throw new SaveCodeError('damaged');
  const data = body.slice(0, dash);
  const sum = body.slice(dash + 1);
  let json: Uint8Array;
  try {
    json = await pipe(fromBase64Url(data), new DecompressionStream('deflate-raw'));
  } catch {
    throw new SaveCodeError('damaged');
  }
  if (crc32(json).toString(16).padStart(8, '0') !== sum.toLowerCase())
    throw new SaveCodeError('damaged');
  const parsed = CodePayloadSchema.safeParse(JSON.parse(new TextDecoder().decode(json)));
  if (!parsed.success) throw new SaveCodeError('damaged');
  return { progress: parsed.data.p, settings: parsed.data.s };
}
