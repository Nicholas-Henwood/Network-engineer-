/**
 * Geometry the 3D views need, re-exported from the engine so the world and UI depend on the
 * game layer only. The engine's route is the single source for both the reach rule and the
 * drawn cable.
 */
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
  uBottomY,
  findPortModel,
  type PortPlacement,
  type Route,
} from '../engine';
