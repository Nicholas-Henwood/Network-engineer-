/**
 * Targets: the things you can tap, click or focus on each level of the navigation stack.
 *
 * Each target has a world-space rectangle in the level's view plane. The target layer
 * projects it to the screen; a target only takes pointer input once it is at least the
 * minimum size (44 px for touch, 24 px for a mouse). Until then, tapping it zooms in.
 * Keyboard and screen-reader users can reach every target at any zoom.
 */
import type { Point, Site } from '../../../content/schema';
import type {
  DeviceModel,
  DeviceState,
  Engine,
  PortModel,
  PortRef,
  RackLayout,
  Vec3,
} from '../../engine';
import { facePoint, findPortModel, RACK_UNIT_M, uBottomY } from '../../game/geometry';
import type { NavLevel } from '../../game/nav';
import type { Held } from '../../game/state';
import { rackFaceZ, rackHeightM } from '../levels';

export type TargetAction =
  | { type: 'building'; building: string; room: string | null; opensInAct: number | null }
  | { type: 'row'; row: string }
  | { type: 'rack'; rack: string; row: string; locked: boolean }
  | { type: 'cart' }
  | { type: 'shelf' }
  | { type: 'tray'; row: string }
  | { type: 'device'; device: string }
  | { type: 'port'; port: PortRef }
  | { type: 'button'; device: string }
  | { type: 'slot'; rack: string; u: number }
  | { type: 'point'; point: string }
  | { type: 'plant'; unit: string };

export interface Label {
  key: string;
  params?: Record<string, string | number>;
}

export interface Target {
  id: string;
  action: TargetAction;
  label: Label;
  center: Vec3;
  /** Size in metres along the view's right and up directions. */
  w: number;
  h: number;
  /** Text drawn on the target at a fixed, readable size, whatever the zoom. */
  name?: string;
  /** Never smaller on the screen than the minimum size: for the few places a mission needs. */
  grow?: boolean;
  /** Higher layers win where targets overlap (a port over its device). */
  layer: number;
  disabled?: boolean;
}

export interface TargetContext {
  site: Site;
  engine: Engine;
  hand: Held | null;
  cartAt: string | null;
  cartParked: { x: number; z: number } | null;
  /** The mission's points, and which are answered rightly. */
  points?: readonly Point[];
  pointsDone?: ReadonlySet<string>;
}

const LAYER = { area: 0, rack: 1, slot: 1, device: 2, port: 3, button: 3 } as const;

/** The size a device face takes up. */
export function faceHeightM(model: DeviceModel): number {
  return model.heightU > 0 ? model.heightU * RACK_UNIT_M : (model.heightMm ?? 100) / 1000;
}

/** Which face of a device can be seen from a side of the rack, if any. */
export function visibleFace(dev: DeviceState, side: 'front' | 'rear'): 'front' | 'back' | null {
  const loc = dev.location;
  if (loc.kind === 'rack') return loc.side === side ? 'front' : 'back';
  if (loc.kind === 'zero-u') return side === 'rear' ? 'front' : null;
  return null;
}

function devicesInRack(engine: Engine, rack: string): DeviceState[] {
  return Object.values(engine.state.devices).filter(
    (d) => (d.location.kind === 'rack' || d.location.kind === 'zero-u') && d.location.rack === rack,
  );
}

/** Ports worth targeting: everything that takes a plug, console ports included. */
export function interactivePort(p: PortModel): boolean {
  return p.role !== 'decor' || p.kind === 'console';
}

export function cartPosition(ctx: Pick<TargetContext, 'site' | 'cartAt' | 'cartParked'>): {
  x: number;
  z: number;
} {
  if (ctx.cartAt) {
    const r = ctx.site.layout.racks[ctx.cartAt];
    if (r) return { x: r.x, z: r.z + r.depthM / 2 + 0.65 };
  }
  return ctx.cartParked ?? { x: 0, z: 0 };
}

function rackTargets(ctx: TargetContext, rack: RackLayout, side: 'front' | 'rear'): Target[] {
  const out: Target[] = [];
  const { engine } = ctx;
  const z = rackFaceZ(rack, side);
  for (const dev of devicesInRack(engine, rack.id)) {
    const model = engine.catalogue.devices[dev.model];
    const face = visibleFace(dev, side);
    if (!model || !face) continue;
    const h = faceHeightM(model);
    const mid = facePoint(rack, model, dev, face, model.widthMm / 2, (h * 1000) / 2);
    if (!mid) continue;
    out.push({
      id: `device:${dev.id}`,
      action: { type: 'device', device: dev.id },
      label: { key: 'target.device', params: { name: dev.hostname, face } },
      center: { ...mid.position, z },
      w: model.widthMm / 1000,
      h,
      layer: LAYER.device,
    });
    for (const p of model.ports) {
      if (p.face !== face || !interactivePort(p)) continue;
      const fp = facePoint(rack, model, dev, face, p.xMm, p.yMm);
      if (!fp) continue;
      out.push({
        id: `port:${dev.id}:${p.name}`,
        action: { type: 'port', port: `${dev.id}:${p.name}` },
        label: { key: 'target.port', params: { port: p.name, device: dev.hostname } },
        center: { ...fp.position, z },
        w: p.wMm / 1000,
        h: p.hMm / 1000,
        layer: LAYER.port,
      });
    }
    if (model.button && model.button.face === face) {
      const bp = facePoint(rack, model, dev, face, model.button.xMm, model.button.yMm);
      if (bp) {
        out.push({
          id: `button:${dev.id}`,
          action: { type: 'button', device: dev.id },
          label: { key: 'target.button', params: { device: dev.hostname } },
          center: { ...bp.position, z },
          w: 0.024,
          h: 0.024,
          layer: LAYER.button,
        });
      }
    }
  }
  out.push(...slotTargets(ctx, rack, z));
  return out;
}

/** Free U positions where the item in hand can go. */
function slotTargets(ctx: TargetContext, rack: RackLayout, z: number): Target[] {
  const { engine, hand } = ctx;
  if (!hand || (hand.kind !== 'rails' && hand.kind !== 'device')) return [];
  const taken = engine.occupancy(rack.id);
  let heightU: number;
  let needsRails: string | null = null;
  if (hand.kind === 'rails') {
    heightU = engine.catalogue.railKits[hand.kit]?.heightU ?? 1;
  } else {
    const dev = engine.device(hand.device);
    const model = dev ? engine.catalogue.devices[dev.model] : undefined;
    if (!model || model.heightU < 1) return [];
    heightU = model.heightU;
    if (model.mounting === 'rails') needsRails = model.railKit ?? null;
  }
  const out: Target[] = [];
  for (let u = 1; u + heightU - 1 <= rack.heightU; u++) {
    let fits = true;
    if (needsRails) {
      const railId = engine.railsAt(rack.id, u);
      const rails = railId ? engine.state.rails[railId] : undefined;
      fits = !!rails && rails.kit === needsRails;
      for (let i = 0; fits && i < heightU; i++) {
        const owner = taken.get(u + i);
        if (owner && owner !== `rails:${railId ?? ''}`) fits = false;
      }
    } else {
      for (let i = 0; fits && i < heightU; i++) if (taken.has(u + i)) fits = false;
    }
    if (!fits) continue;
    out.push({
      id: `slot:${rack.id}:${u}`,
      action: { type: 'slot', rack: rack.id, u },
      label: { key: 'target.slot', params: { u, top: u + heightU - 1 } },
      center: { x: rack.x, y: uBottomY(rack, u) + (heightU * RACK_UNIT_M) / 2, z },
      w: 0.45,
      // One U tall per slot, so neighbouring slots never overlap.
      h: RACK_UNIT_M,
      layer: LAYER.slot,
    });
  }
  return out;
}

export function buildTargets(level: NavLevel, ctx: TargetContext): Target[] {
  const { site } = ctx;
  switch (level.level) {
    case 'site':
      return site.campus.buildings.map((b) => ({
        id: `building:${b.id}`,
        action: {
          type: 'building',
          building: b.id,
          room: b.room ?? null,
          opensInAct: b.opensInAct ?? null,
        },
        label: { key: 'target.building', params: { name: b.name } },
        center: { x: b.x, y: b.height, z: b.z },
        w: b.w,
        h: b.d,
        layer: LAYER.area,
        disabled: !b.room,
      }));
    case 'room': {
      const room = site.rooms.find((r) => r.id === level.room);
      if (!room) return [];
      const out: Target[] = [];
      for (const row of Object.values(site.layout.rows)) {
        if (row.room !== room.id) continue;
        const racks = row.racks
          .map((id) => site.layout.racks[id])
          .filter((r): r is RackLayout => !!r);
        if (racks.length === 0) continue;
        const minX = Math.min(...racks.map((r) => r.x - r.widthM / 2));
        const maxX = Math.max(...racks.map((r) => r.x + r.widthM / 2));
        const z = racks[0]?.z ?? 0;
        out.push({
          id: `row:${row.id}`,
          action: { type: 'row', row: row.id },
          label: { key: 'target.row', params: { row: row.id } },
          center: { x: (minX + maxX) / 2, y: 2.1, z },
          w: maxX - minX + 0.4,
          h: 3.6,
          layer: LAYER.area,
        });
        for (const r of racks) {
          const locked = site.lockedRacks.includes(r.id);
          out.push({
            id: `rack:${r.id}`,
            action: { type: 'rack', rack: r.id, row: row.id, locked },
            label: { key: locked ? 'target.rackLocked' : 'target.rack', params: { rack: r.id } },
            center: { x: r.x, y: rackHeightM(r), z: r.z },
            w: r.widthM,
            h: r.depthM,
            layer: LAYER.rack,
            disabled: locked,
          });
        }
      }
      if (room.cart) {
        const cart = cartPosition(ctx);
        out.push({
          id: 'cart',
          action: { type: 'cart' },
          label: { key: 'target.cart' },
          center: { x: cart.x, y: 1, z: cart.z },
          w: 1.4,
          h: 1.4,
          layer: LAYER.rack,
        });
      }
      if (room.shelf) {
        out.push({
          id: 'shelf',
          action: { type: 'shelf' },
          label: { key: 'target.shelf' },
          center: { x: room.shelf.x, y: 2, z: room.shelf.z },
          w: 2.4,
          h: 1.4,
          layer: LAYER.rack,
        });
      }
      (ctx.points ?? []).forEach((p, i) => {
        if (p.room !== room.id) return;
        const done = ctx.pointsDone?.has(p.id) ?? false;
        out.push({
          id: `point:${p.id}`,
          action: { type: 'point', point: p.id },
          label: done
            ? { key: 'target.pointDone', params: { name: p.name } }
            : p.hidden
              ? { key: 'target.pointHidden', params: { n: i + 1 } }
              : { key: 'target.point', params: { name: p.name } },
          center: { x: p.x, y: p.h ?? 0, z: p.z },
          w: p.w,
          h: p.d,
          layer: LAYER.device,
          name: done ? `✓ ${p.name}` : p.hidden ? '?' : p.name,
          grow: true,
        });
      });
      for (const u of site.plant ?? []) {
        if (u.room !== room.id) continue;
        out.push({
          id: `plant:${u.id}`,
          action: { type: 'plant', unit: u.id },
          label: { key: 'target.plant', params: { name: u.name } },
          center: { x: u.x, y: u.h, z: u.z },
          w: u.w,
          h: u.d,
          layer: LAYER.rack,
          name: u.name,
          grow: true,
        });
      }
      return out;
    }
    case 'row': {
      const row = site.layout.rows[level.row];
      if (!row) return [];
      const out: Target[] = [];
      for (const id of row.racks) {
        const r = site.layout.racks[id];
        if (!r) continue;
        const locked = site.lockedRacks.includes(id);
        const h = rackHeightM(r);
        out.push({
          id: `rack:${id}`,
          action: { type: 'rack', rack: id, row: row.id, locked },
          label: { key: locked ? 'target.rackLocked' : 'target.rack', params: { rack: id } },
          center: { x: r.x, y: h / 2, z: rackFaceZ(r, level.side) },
          w: r.widthM,
          h,
          layer: LAYER.rack,
          disabled: locked,
        });
      }
      const first = site.layout.racks[row.racks[0] ?? ''];
      const xs = row.racks.map((id) => site.layout.racks[id]?.x ?? 0);
      if (first) {
        out.push({
          id: `tray:${row.id}`,
          action: { type: 'tray', row: row.id },
          label: { key: 'target.tray', params: { row: row.id } },
          center: {
            x: (Math.min(...xs) + Math.max(...xs)) / 2,
            y: row.trayM,
            z: rackFaceZ(first, level.side),
          },
          w: Math.max(...xs) - Math.min(...xs) + first.widthM,
          h: 0.2,
          layer: LAYER.area,
        });
      }
      return out;
    }
    case 'rack': {
      const rack = site.layout.racks[level.rack];
      return rack ? rackTargets(ctx, rack, level.side) : [];
    }
    case 'device': {
      const dev = ctx.engine.device(level.device);
      const loc = dev?.location;
      if (!dev || !loc || loc.kind === 'store') return [];
      const rack = site.layout.racks[loc.rack];
      if (!rack) return [];
      const model = ctx.engine.catalogue.devices[dev.model];
      const side =
        loc.kind === 'zero-u'
          ? 'rear'
          : level.face === 'front'
            ? loc.side
            : loc.side === 'front'
              ? 'rear'
              : 'front';
      return rackTargets(ctx, rack, side).filter(
        (t) =>
          (t.action.type === 'port' &&
            t.action.port.startsWith(`${dev.id}:`) &&
            !!model &&
            !!findPortModel(model, t.action.port.slice(dev.id.length + 1))) ||
          (t.action.type === 'button' && t.action.device === dev.id),
      );
    }
    case 'port':
      return [];
  }
}
