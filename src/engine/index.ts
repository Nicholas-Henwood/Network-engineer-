export {
  Engine,
  macFor,
  type CableSpec,
  type DeviceSpec,
  type EngineDeps,
  type OpticSpec,
} from './engine';
export { ok, err, type Result, type ReasonCode } from './core/result';
export type { EngineEvent } from './core/events';
export { seedPrng, nextFloat, nextInt, hash32, type PrngState } from './core/prng';
export {
  RACK_UNIT_M,
  RAIL_INSET_M,
  MANAGER_OFFSET_M,
  PDU_OFFSET_M,
  portRef,
  splitPortRef,
  portPlacement,
  facePoint,
  routeBetween,
  requiredLength,
  uBottomY,
  findPortModel,
  type PortPlacement,
  type Route,
} from './physical/geometry';
export type * from './types';
export { computePower, pduCapacityW } from './power/power';
export { feedLoadW, upsRuntimeMs } from './facility/facility';
export { blowsIntoColdAisle, type RackAir } from './environment/environment';
export {
  CHANNEL_MAX_M,
  PERMANENT_LINK_MAX_M,
  CATEGORY_REACH,
  SPLIT_PAIR_ERROR_RATE,
  negotiate,
  type Channel,
  type PortClass,
} from './l1/links';
export { KEEPALIVE_FPS, MAC_AGEING_MS, ARP_TIMEOUT_MS } from './l1/traffic';
export { endKey, latestFibreTest } from './l1/fibre';
export { isMultimode, type OpticReadings } from './l1/optics';
export { GOOD_PAIRS, SPLIT_PAIRS, linkCertified, latestLeadTest } from './l1/certifier';
export { parseIp, sameSubnet, type PingOutcome, type PingProbe } from './net/ping';
export {
  openSession,
  runLine,
  prompt as cliPrompt,
  complete as completeCommand,
  normaliseSwitchIface,
  type CliKind,
  type CliLine,
  type CliResult,
  type CliSession,
  type Completion,
  type RunOutcome,
  type SwitchMode,
} from './cli';
