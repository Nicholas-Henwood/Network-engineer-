/**
 * The 2.5D navigation stack: Site map → Room floor plan → Row → Rack → Device → Port.
 * Levels 1–4 are places the player goes to (they call the moveTo action). Device and port
 * levels only change what the player is looking at.
 */
import { z } from 'zod';
import type { DeviceFace, PortRef, RackSide } from '../engine';

export const NavLevelSchema = z.discriminatedUnion('level', [
  z.strictObject({ level: z.literal('site') }),
  z.strictObject({ level: z.literal('room'), room: z.string() }),
  z.strictObject({ level: z.literal('row'), row: z.string(), side: z.enum(['front', 'rear']) }),
  z.strictObject({ level: z.literal('rack'), rack: z.string(), side: z.enum(['front', 'rear']) }),
  z.strictObject({
    level: z.literal('device'),
    device: z.string(),
    face: z.enum(['front', 'back']),
  }),
  z.strictObject({ level: z.literal('port'), port: z.string() }),
]);
export type NavLevel = z.infer<typeof NavLevelSchema>;
export type NavLevelName = NavLevel['level'];

export type Anchor =
  | { kind: 'site' }
  | { kind: 'room'; room: string }
  | { kind: 'row'; row: string }
  | { kind: 'rack'; rack: string };

export const AnchorSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('site') }),
  z.strictObject({ kind: z.literal('room'), room: z.string() }),
  z.strictObject({ kind: z.literal('row'), row: z.string() }),
  z.strictObject({ kind: z.literal('rack'), rack: z.string() }),
]);

export const ROOT: NavLevel = { level: 'site' };

/** The place a navigation level puts the player, or null for view-only levels. */
export function anchorOf(level: NavLevel): Anchor | null {
  switch (level.level) {
    case 'site':
      return { kind: 'site' };
    case 'room':
      return { kind: 'room', room: level.room };
    case 'row':
      return { kind: 'row', row: level.row };
    case 'rack':
      return { kind: 'rack', rack: level.rack };
    default:
      return null;
  }
}

/** Where the player is for a whole stack: the deepest place level. */
export function anchorOfStack(stack: readonly NavLevel[]): Anchor {
  for (let i = stack.length - 1; i >= 0; i--) {
    const l = stack[i];
    const a = l ? anchorOf(l) : null;
    if (a) return a;
  }
  return { kind: 'site' };
}

export function sameLevel(a: NavLevel, b: NavLevel): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Side of the rack a level looks at (for flip), if it has one. */
export function sideOf(level: NavLevel): RackSide | null {
  if (level.level === 'row' || level.level === 'rack') return level.side;
  return null;
}

export function flipped(level: NavLevel): NavLevel {
  if (level.level === 'row' || level.level === 'rack') {
    return { ...level, side: level.side === 'front' ? 'rear' : 'front' };
  }
  if (level.level === 'device') {
    const face: DeviceFace = level.face === 'front' ? 'back' : 'front';
    return { ...level, face };
  }
  return level;
}

export function portOf(level: NavLevel): PortRef | null {
  return level.level === 'port' ? level.port : null;
}
