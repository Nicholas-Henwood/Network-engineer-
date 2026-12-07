/** Where device boxes sit in the world. Shared by the scene and the cable bundles. */
import type { DeviceState, Vec3 } from '../../engine';
import { PDU_OFFSET_M, RAIL_INSET_M, uBottomY } from '../../game/geometry';
import type { GameSession } from '../../game/session';
import { faceHeightM } from '../targets/build';

/** World placement of a device box. */
export function devicePlacement(
  session: GameSession,
  dev: DeviceState,
): { pos: Vec3; rotY: number; size: [number, number, number] } | null {
  const model = session.engine.catalogue.devices[dev.model];
  const loc = dev.location;
  if (!model || loc.kind === 'store') return null;
  const rack = session.site.layout.racks[loc.rack];
  if (!rack) return null;
  const w = model.widthMm / 1000;
  const h = faceHeightM(model);
  const d = model.depthMm / 1000;
  if (loc.kind === 'zero-u') {
    const cx = loc.position === 'left' ? rack.x + PDU_OFFSET_M : rack.x - PDU_OFFSET_M;
    return {
      pos: { x: cx, y: rack.baseM + 0.05 + h / 2, z: rack.z - rack.depthM / 2 + 0.05 + d / 2 },
      rotY: Math.PI,
      size: [w, h, d],
    };
  }
  const y = uBottomY(rack, loc.u) + h / 2;
  if (loc.side === 'front') {
    const front = rack.z + rack.depthM / 2 - RAIL_INSET_M;
    return { pos: { x: rack.x, y, z: front - d / 2 }, rotY: 0, size: [w, h - 0.0008, d] };
  }
  const rear = rack.z - rack.depthM / 2 + RAIL_INSET_M;
  return { pos: { x: rack.x, y, z: rear + d / 2 }, rotY: Math.PI, size: [w, h - 0.0008, d] };
}
