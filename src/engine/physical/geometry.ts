/**
 * Physical geometry: where things are in the room and how cables are routed.
 * Units are metres. Racks face +z (front, cold aisle); the rear faces -z (hot aisle).
 *
 * The same route is used for the reach rule ("cable too short") and by the 3D view
 * to draw the cable, so the rules and the picture can never disagree.
 */
import type {
  Catalogue,
  DeviceModel,
  DeviceState,
  EngineState,
  Layout,
  PortModel,
  PortRef,
  RackLayout,
  RackSide,
  Vec3,
} from '../types';

/** One rack unit: 1.75 in = 44.45 mm (EIA-310). VERIFY: see docs/VERIFY.md */
export const RACK_UNIT_M = 0.04445;
/** Distance from the rack face to the equipment face (rail set-back). */
export const RAIL_INSET_M = 0.08;
/** Horizontal distance from the rack centre to the vertical cable managers. */
export const MANAGER_OFFSET_M = 0.275;
/** Zero-U PDUs sit just inside the rear of the rack, left and right. */
export const PDU_OFFSET_M = 0.262;
/** How far a cable leaves the port before it turns. */
export const STANDOFF_M = 0.06;
/** Service slack added to every routed cable. */
export const SERVICE_SLACK_M = 0.1;

export function splitPortRef(ref: PortRef): { device: string; port: string } {
  const i = ref.indexOf(':');
  return { device: ref.slice(0, i), port: ref.slice(i + 1) };
}

export function portRef(device: string, port: string): PortRef {
  return `${device}:${port}`;
}

export function opposite(side: RackSide): RackSide {
  return side === 'front' ? 'rear' : 'front';
}

export interface PortPlacement {
  rack: string;
  /** Which side of the rack the port faces. */
  side: RackSide;
  position: Vec3;
  /** Unit normal pointing away from the port face. */
  normal: Vec3;
}

/** Bottom of rack unit `u` (1-based) above the floor. */
export function uBottomY(rack: RackLayout, u: number): number {
  return rack.baseM + (u - 1) * RACK_UNIT_M;
}

/** Plane (z) of a device face, given which way the device front faces. */
function faceZ(
  rack: RackLayout,
  model: DeviceModel,
  deviceSide: RackSide,
  face: 'front' | 'back',
): number {
  const frontZ = rack.z + rack.depthM / 2 - RAIL_INSET_M;
  const rearZ = rack.z - rack.depthM / 2 + RAIL_INSET_M;
  const depth = model.depthMm / 1000;
  if (deviceSide === 'front') return face === 'front' ? frontZ : frontZ - depth;
  return face === 'front' ? rearZ : rearZ + depth;
}

/**
 * World position of a point on a device face.
 * xMm is measured from the face's left edge as seen by someone facing it.
 */
export function facePoint(
  rack: RackLayout,
  model: DeviceModel,
  device: DeviceState,
  face: 'front' | 'back',
  xMm: number,
  yMm: number,
): { position: Vec3; side: RackSide } | null {
  const loc = device.location;
  if (loc.kind === 'rack') {
    const side: RackSide = face === 'front' ? loc.side : opposite(loc.side);
    const halfW = model.widthMm / 2000;
    const x = side === 'front' ? rack.x - halfW + xMm / 1000 : rack.x + halfW - xMm / 1000;
    const y = uBottomY(rack, loc.u) + yMm / 1000;
    return { position: { x, y, z: faceZ(rack, model, loc.side, face) }, side };
  }
  if (loc.kind === 'zero-u') {
    // Zero-U PDUs face the rear. "left"/"right" are as seen from the hot aisle.
    const cx = loc.position === 'left' ? rack.x + PDU_OFFSET_M : rack.x - PDU_OFFSET_M;
    const halfW = model.widthMm / 2000;
    const x = cx + halfW - xMm / 1000;
    const y = rack.baseM + 0.05 + yMm / 1000;
    const z = rack.z - rack.depthM / 2 + 0.05;
    return { position: { x, y, z }, side: 'rear' };
  }
  return null;
}

export function findPortModel(model: DeviceModel, port: string): PortModel | undefined {
  return model.ports.find((p) => p.name === port);
}

export function portPlacement(
  state: EngineState,
  catalogue: Catalogue,
  layout: Layout,
  ref: PortRef,
): PortPlacement | null {
  const { device: devId, port } = splitPortRef(ref);
  const device = state.devices[devId];
  if (!device) return null;
  const model = catalogue.devices[device.model];
  if (!model) return null;
  const pm = findPortModel(model, port);
  if (!pm) return null;
  const loc = device.location;
  if (loc.kind === 'store') return null;
  const rack = layout.racks[loc.rack];
  if (!rack) return null;
  const fp = facePoint(rack, model, device, pm.face, pm.xMm, pm.yMm);
  if (!fp) return null;
  const normal: Vec3 = { x: 0, y: 0, z: fp.side === 'front' ? 1 : -1 };
  return { rack: rack.id, side: fp.side, position: fp.position, normal };
}

export interface Route {
  points: Vec3[];
  lengthM: number;
}

function dist(a: Vec3, b: Vec3): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

export function polylineLength(points: Vec3[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if (a && b) total += dist(a, b);
  }
  return total;
}

function offset(p: Vec3, n: Vec3, d: number): Vec3 {
  return { x: p.x + n.x * d, y: p.y + n.y * d, z: p.z + n.z * d };
}

/** The manager x position on the side of `rack` nearest to world x `towardX`. */
function managerX(rack: RackLayout, towardX: number): number {
  return towardX >= rack.x ? rack.x + MANAGER_OFFSET_M : rack.x - MANAGER_OFFSET_M;
}

function rackTopY(rack: RackLayout): number {
  return rack.baseM + rack.heightU * RACK_UNIT_M + 0.05;
}

/**
 * Route a cable between two placed ports:
 * - same rack: out of the port, along the nearest vertical cable manager, into the other port;
 * - different racks in a row: up the managers into the overhead tray and back down.
 */
export function routeBetween(layout: Layout, a: PortPlacement, b: PortPlacement): Route {
  const rackA = layout.racks[a.rack];
  const rackB = layout.racks[b.rack];
  if (!rackA || !rackB) return { points: [a.position, b.position], lengthM: Infinity };

  const a1 = offset(a.position, a.normal, STANDOFF_M);
  const b1 = offset(b.position, b.normal, STANDOFF_M);
  const points: Vec3[] = [a.position, a1];

  if (rackA.id === rackB.id) {
    const mx = managerX(rackA, (a.position.x + b.position.x) / 2);
    const dx = Math.abs(a.position.x - b.position.x);
    const dy = Math.abs(a.position.y - b.position.y);
    if (a.side === b.side && dy < RACK_UNIT_M * 2 && dx < 0.25) {
      // Neighbouring ports: a short loop straight across.
      points.push(b1);
    } else if (a.side === b.side) {
      points.push({ x: mx, y: a1.y, z: a1.z }, { x: mx, y: b1.y, z: b1.z });
    } else {
      const top = rackTopY(rackA);
      points.push(
        { x: mx, y: a1.y, z: a1.z },
        { x: mx, y: top, z: a1.z },
        { x: mx, y: top, z: b1.z },
        {
          x: mx,
          y: b1.y,
          z: b1.z,
        },
      );
    }
  } else {
    const row = layout.rows[rackA.row];
    const trayY = row ? row.trayM : rackTopY(rackA) + 0.3;
    const mxA = managerX(rackA, rackB.x);
    const mxB = managerX(rackB, rackA.x);
    points.push(
      { x: mxA, y: a1.y, z: a1.z },
      { x: mxA, y: trayY, z: a1.z },
      { x: mxB, y: trayY, z: b1.z },
      { x: mxB, y: b1.y, z: b1.z },
    );
  }
  points.push(b1, b.position);
  return { points, lengthM: polylineLength(points) + SERVICE_SLACK_M };
}

/** Length needed for a cable between two ports, or null if either port is not placed. */
export function requiredLength(
  state: EngineState,
  catalogue: Catalogue,
  layout: Layout,
  a: PortRef,
  b: PortRef,
): number | null {
  const pa = portPlacement(state, catalogue, layout, a);
  const pb = portPlacement(state, catalogue, layout, b);
  if (!pa || !pb) return null;
  return routeBetween(layout, pa, pb).lengthM;
}
