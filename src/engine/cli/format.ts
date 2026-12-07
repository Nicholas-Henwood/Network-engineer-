/** Small text helpers shared by the shells. */
import type { Speed } from '../types';

/** `hh:mm:ss` for a span of milliseconds; days are added in front when needed. */
export function hms(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(total / 86400);
  const h = Math.floor((total % 86400) / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const t = [h, m, s].map((n) => String(n).padStart(2, '0')).join(':');
  return d > 0 ? `${d}d ${t}` : t;
}

/** Left-aligned columns, two spaces apart; the last column is not padded. */
export function columns(rows: readonly (readonly string[])[], widths: readonly number[]): string[] {
  return rows.map((r) =>
    r
      .map((cell, i) => (i === r.length - 1 ? cell : cell.padEnd(widths[i] ?? 0)))
      .join('  ')
      .trimEnd(),
  );
}

export function speedShort(speed: Speed | null): string {
  if (speed === null) return 'auto';
  return speed >= 1000 ? `${speed / 1000}G` : `${speed}M`;
}

export function mediaFor(speeds: readonly Speed[] | undefined): string {
  const top = Math.max(...(speeds ?? [1000]));
  return top >= 10000 ? '10GBASE-T' : top >= 1000 ? '1000BASE-T' : '100BASE-TX';
}

/** `Ethernet1/5` → `Eth1/5`; other names unchanged. */
export function shortIface(name: string): string {
  return name.replace(/^Ethernet/, 'Eth');
}

/** Three decimal places, as ping prints times. */
export function ms3(n: number): string {
  return n.toFixed(3);
}

export function rttStats(rtts: readonly number[]): {
  min: number;
  avg: number;
  max: number;
  mdev: number;
} {
  if (!rtts.length) return { min: 0, avg: 0, max: 0, mdev: 0 };
  const min = Math.min(...rtts);
  const max = Math.max(...rtts);
  const avg = rtts.reduce((a, b) => a + b, 0) / rtts.length;
  const mdev = Math.sqrt(rtts.reduce((a, b) => a + (b - avg) ** 2, 0) / rtts.length);
  return { min, avg, max, mdev };
}

/** Wrap a comma-separated list to lines no wider than `width`. */
export function wrapList(items: readonly string[], width: number): string[] {
  const lines: string[] = [];
  let cur = '';
  for (const item of items) {
    const add = cur ? `${cur}, ${item}` : item;
    if (cur && add.length > width) {
      lines.push(`${cur},`);
      cur = item;
    } else cur = add;
  }
  if (cur) lines.push(cur);
  return lines;
}
