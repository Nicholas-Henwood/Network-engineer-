/**
 * Game-layer state: everything about the player that the engine doesn't model.
 * Plain JSON, saved with the engine snapshot after every action.
 */
import { z } from 'zod';
import { RunStateSchema } from '../curriculum/runner';
import { AnchorSchema, NavLevelSchema } from './nav';

export const HeldSchema = z.discriminatedUnion('kind', [
  /** A device carried from the cart. */
  z.strictObject({ kind: z.literal('device'), device: z.string() }),
  /** A rail kit (not an engine object until it is fitted). */
  z.strictObject({ kind: z.literal('rails'), kit: z.string() }),
  /** A whole lead with both ends loose. */
  z.strictObject({ kind: z.literal('lead'), cable: z.string() }),
  /** One end of a lead whose other end is plugged in somewhere. */
  z.strictObject({ kind: z.literal('cable-end'), cable: z.string(), end: z.enum(['a', 'b']) }),
]);
export type Held = z.infer<typeof HeldSchema>;

export const ToolIdSchema = z.enum(['tablet', 'laptop', 'certifier', 'label-maker']);
export type ToolId = z.infer<typeof ToolIdSchema>;

/** An open terminal session (mirrors the engine's CliSession). */
export const TerminalSchema = z.strictObject({
  device: z.string(),
  kind: z.enum(['switch', 'linux']),
  mode: z.enum(['user', 'exec', 'config', 'config-if']),
  iface: z.string().nullable(),
  closed: z.boolean(),
});

export const GameStateSchema = z.strictObject({
  v: z.literal(1),
  /** Where the player is. */
  at: AnchorSchema,
  hand: HeldSchema.nullable(),
  cart: z.strictObject({
    id: z.string(),
    /** Rack the cart stands at, or null when parked. */
    at: z.string().nullable(),
    rails: z.array(z.string()),
    leads: z.array(z.string()),
  }),
  belt: z.array(ToolIdSchema).max(6),
  /** Printed labels waiting to be stuck on. */
  labels: z.array(z.string()).max(20),
  /** The navigation stack, so Continue returns to the same view. */
  nav: z.array(NavLevelSchema).min(1),
  /** How many evidence entries have been written to storage. */
  evidenceWritten: z.number().int().min(0),
  /** The mission attempt in progress, or null in free play. */
  run: RunStateSchema.nullable().default(null),
  /** Open terminal sessions, by device. */
  terminals: z.record(z.string(), TerminalSchema).default({}),
  /** Commands typed, newest last (the phone's history list). */
  history: z.array(z.string()).max(50).default([]),
  /** Where the certifier's two units are plugged in (panel ports), if anywhere. */
  certifier: z
    .strictObject({ main: z.string().nullable(), remote: z.string().nullable() })
    .default({ main: null, remote: null }),
});
export type GameState = z.infer<typeof GameStateSchema>;
