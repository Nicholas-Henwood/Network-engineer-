export { Engine, macFor, type CableSpec, type DeviceSpec, type EngineDeps } from './engine';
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
