import type { AtsPosition, Feed, FibreTestRecord, PortRef, UpsMode } from '../types';

/** Typed events emitted after each engine change. The world and curriculum listen to these. */
export type EngineEvent =
  | { type: 'deviceMounted'; device: string; rack: string; u: number }
  | { type: 'deviceUnmounted'; device: string }
  | { type: 'railsInstalled'; rack: string; u: number; kit: string }
  | { type: 'cablePlugged'; cable: string; end: 'a' | 'b'; port: PortRef }
  | { type: 'cableUnplugged'; cable: string; end: 'a' | 'b'; port: PortRef }
  | { type: 'powerChanged'; device: string; powered: boolean }
  | { type: 'breakerTripped'; device: string }
  | { type: 'linkUp'; a: PortRef; b: PortRef; speed: number }
  | { type: 'linkDown'; a: PortRef; b: PortRef }
  | { type: 'macLearned'; device: string; mac: string; port: string }
  | { type: 'labelApplied'; label: string }
  | { type: 'certifierResult'; test: string; pass: boolean }
  | { type: 'configChanged'; device: string }
  | { type: 'opticFitted'; optic: string; port: PortRef }
  | { type: 'opticRemoved'; optic: string; port: PortRef }
  | { type: 'fibreTest'; test: string; kind: FibreTestRecord['kind']; pass: boolean }
  | { type: 'switchReloaded'; device: string }
  | { type: 'stormStarted' }
  | { type: 'stormStopped' }
  | { type: 'utilityLost' }
  | { type: 'utilityRestored' }
  | { type: 'generatorStarting'; generator: string }
  | { type: 'generatorRunning'; generator: string }
  | { type: 'generatorFailed'; generator: string }
  | { type: 'generatorStopped'; generator: string }
  | { type: 'atsTransferred'; to: AtsPosition }
  | { type: 'upsMode'; feed: Feed; mode: UpsMode }
  | { type: 'feedChanged'; feed: Feed; live: boolean };
