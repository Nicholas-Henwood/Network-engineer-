/**
 * Camera frames for each level of the navigation stack, worked out from the site data.
 */
import type { Site } from '../../content/schema';
import type { Engine, RackLayout } from '../engine';
import { facePoint, RACK_UNIT_M } from '../game/geometry';
import type { NavLevel } from '../game/nav';
import { v, type Frame } from './camera/math';

/** Top-down: looking straight down, north (-z) at the top of the screen. */
const DOWN = v(0, -1, 0);
const NORTH = v(0, 0, -1);
const UP = v(0, 1, 0);

/** Distance from the rack face to the camera in side-on views. */
const FACE_CAMERA_GAP = 0.35;

export function rackHeightM(rack: RackLayout): number {
  return rack.baseM + rack.heightU * RACK_UNIT_M;
}

/** The z of the rack face plane seen from one side. */
export function rackFaceZ(rack: RackLayout, side: 'front' | 'rear'): number {
  return side === 'front' ? rack.z + rack.depthM / 2 : rack.z - rack.depthM / 2;
}

export function sideDir(side: 'front' | 'rear') {
  // Looking at the front means standing in the cold aisle (+z) and looking towards -z.
  return side === 'front' ? v(0, 0, -1) : v(0, 0, 1);
}

export function campusBounds(site: Site) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const b of site.campus.buildings) {
    minX = Math.min(minX, b.x - b.w / 2);
    maxX = Math.max(maxX, b.x + b.w / 2);
    minZ = Math.min(minZ, b.z - b.d / 2);
    maxZ = Math.max(maxZ, b.z + b.d / 2);
  }
  return { minX, maxX, minZ, maxZ };
}

export function frameFor(level: NavLevel, site: Site, engine: Engine): Frame | null {
  switch (level.level) {
    case 'site': {
      const b = campusBounds(site);
      const w = b.maxX - b.minX + 8;
      const d = b.maxZ - b.minZ + 8;
      return {
        center: v((b.minX + b.maxX) / 2, 0, (b.minZ + b.maxZ) / 2),
        dir: DOWN,
        up: NORTH,
        width: w,
        height: d,
        panW: w / 2,
        panH: d / 2,
        maxZoom: 60,
        distance: 60,
      };
    }
    case 'room': {
      const room = site.rooms.find((r) => r.id === level.room);
      if (!room) return null;
      return {
        center: v(room.x, 0, room.z),
        dir: DOWN,
        up: NORTH,
        width: room.w + 1,
        height: room.d + 1,
        panW: room.w / 2 + 0.5,
        panH: room.d / 2 + 0.5,
        maxZoom: 400,
        distance: 30,
      };
    }
    case 'row': {
      const row = site.layout.rows[level.row];
      const racks = (row?.racks ?? [])
        .map((id) => site.layout.racks[id])
        .filter((r): r is RackLayout => !!r);
      const first = racks[0];
      if (!row || !first) return null;
      const minX = Math.min(...racks.map((r) => r.x - r.widthM / 2));
      const maxX = Math.max(...racks.map((r) => r.x + r.widthM / 2));
      // Floor to just above the overhead tray: the racks are what matters here.
      const top = row.trayM + 0.12;
      const w = maxX - minX + 0.5;
      const z = rackFaceZ(first, level.side);
      return {
        center: v((minX + maxX) / 2, top / 2, z),
        dir: sideDir(level.side),
        up: UP,
        width: w,
        height: top + 0.1,
        panW: w / 2,
        panH: top / 2 + 0.1,
        maxZoom: 1200,
        distance: FACE_CAMERA_GAP,
      };
    }
    case 'rack': {
      const rack = site.layout.racks[level.rack];
      if (!rack) return null;
      const h = rackHeightM(rack) + 0.1;
      return {
        center: v(rack.x, h / 2, rackFaceZ(rack, level.side)),
        dir: sideDir(level.side),
        up: UP,
        width: rack.widthM + 0.3,
        height: h + 0.1,
        panW: rack.widthM / 2 + 0.25,
        panH: h / 2 + 0.05,
        maxZoom: 4500,
        distance: FACE_CAMERA_GAP,
      };
    }
    case 'device': {
      const dev = engine.device(level.device);
      const model = dev ? engine.catalogue.devices[dev.model] : undefined;
      const loc = dev?.location;
      if (!dev || !model || !loc || loc.kind === 'store') return null;
      const rack = site.layout.racks[loc.rack];
      if (!rack) return null;
      const heightM =
        model.heightU > 0 ? model.heightU * RACK_UNIT_M : (model.heightMm ?? 100) / 1000;
      const mid = facePoint(rack, model, dev, level.face, model.widthMm / 2, (heightM * 1000) / 2);
      if (!mid) return null;
      const side = mid.side;
      const w = model.widthMm / 1000;
      return {
        center: v(mid.position.x, mid.position.y, rackFaceZ(rack, side)),
        dir: sideDir(side),
        up: UP,
        width: Math.max(w, heightM) + 0.04,
        height: heightM + 0.04,
        panW: Math.max(w, heightM) / 2 + 0.05,
        panH: heightM / 2 + 0.05,
        maxZoom: 9000,
        distance: FACE_CAMERA_GAP,
      };
    }
    case 'port':
      return null;
  }
}
