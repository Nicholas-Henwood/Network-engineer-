/**
 * Game-layer state: everything about the player that the engine doesn't model.
 * Plain JSON, saved with the engine snapshot after every action.
 */
import { z } from 'zod';
import { ToolSchema } from '../../content/schema';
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
  /** A transceiver. */
  z.strictObject({ kind: z.literal('optic'), optic: z.string() }),
]);
export type Held = z.infer<typeof HeldSchema>;

export const ToolIdSchema = ToolSchema;
export type ToolId = z.infer<typeof ToolIdSchema>;

/** An open terminal session (mirrors the engine's CliSession). */
export const TerminalSchema = z.strictObject({
  device: z.string(),
  kind: z.enum(['switch', 'linux']),
  mode: z.enum(['user', 'exec', 'config', 'config-if', 'config-vlan', 'config-line']),
  iface: z.string().nullable(),
  closed: z.boolean(),
  vlan: z.number().int().exactOptional(),
  ask: z
    .discriminatedUnion('kind', [
      z.strictObject({
        kind: z.literal('ssh'),
        device: z.string(),
        user: z.string(),
        ip: z.string(),
        tries: z.number().int(),
      }),
      z.strictObject({
        kind: z.literal('login'),
        user: z.string().nullable(),
        tries: z.number().int(),
      }),
      z.strictObject({ kind: z.literal('reload') }),
    ])
    .exactOptional(),
  ssh: z.string().exactOptional(),
  /** Inside `ssh`: the session it was typed in. */
  get parent() {
    return TerminalSchema.exactOptional();
  },
});

/** Where one end of the fibre light tester is connected. */
export const FibreEndSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('lead'), cable: z.string(), end: z.enum(['a', 'b']) }),
  z.strictObject({ kind: z.literal('port'), port: z.string() }),
]);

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
  belt: z.array(ToolIdSchema).max(ToolSchema.options.length),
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
  /** Where the light source and the power meter are connected, if anywhere. */
  light: z
    .strictObject({ source: FibreEndSchema.nullable(), meter: FibreEndSchema.nullable() })
    .default({ source: null, meter: null }),
  /** Switch the console cable is plugged into. */
  console: z.string().nullable().default(null),
  /** Wearing the ESD strap, clipped to earth. */
  strap: z.boolean().default(false),
  /** Answers given at points: the first one, and the latest. */
  points: z.record(z.string(), z.strictObject({ first: z.string(), now: z.string() })).default({}),
  /** Mentor lines already said, by their place in the mission's list. */
  said: z.array(z.number().int()).default([]),
});
export type GameState = z.infer<typeof GameStateSchema>;
