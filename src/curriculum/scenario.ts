/**
 * Builds a ready-to-play engine from a site's base state plus a mission's own set-up steps.
 */
import { Engine, type Catalogue, type Layout } from '../engine';
import type { SetupOp, Site } from '../../content/schema';

export function applySetup(engine: Engine, ops: readonly SetupOp[]): void {
  for (const op of ops) {
    switch (op.op) {
      case 'device':
        engine.setup.addDevice({
          id: op.id,
          model: op.model,
          location: op.location,
          ...(op.hostname !== undefined ? { hostname: op.hostname } : {}),
          ...(op.powerButton !== undefined ? { powerButton: op.powerButton } : {}),
          ...(op.ips !== undefined ? { ips: op.ips } : {}),
          ...(op.feed !== undefined ? { feed: op.feed } : {}),
          ...(op.trafficFps !== undefined ? { trafficFps: op.trafficFps } : {}),
        });
        break;
      case 'rails':
        engine.setup.addRails(op.rack, op.u, op.kit);
        break;
      case 'cable':
        engine.setup.addCable({
          model: op.model,
          ...(op.id !== undefined ? { id: op.id } : {}),
          ...(op.a !== undefined ? { a: op.a } : {}),
          ...(op.b !== undefined ? { b: op.b } : {}),
          ...(op.fault !== undefined ? { fault: op.fault } : {}),
        });
        break;
      case 'permanentLink':
        engine.setup.addPermanentLink(op.a, op.b, op.lengthM, op.category);
        break;
      case 'move':
        engine.setup.moveDevice(op.device, op.location, op.powerButton);
        break;
      case 'fault':
        engine.setup.setFault(op.cable, op.fault);
        break;
      case 'label':
        engine.setup.addLabel(op.text, op.on);
        break;
    }
  }
}

export function layoutOf(site: Site): Layout {
  return site.layout;
}

export function buildEngine(
  site: Site,
  catalogue: Catalogue,
  ops: readonly SetupOp[],
  seed: number,
): Engine {
  const engine = Engine.create({ catalogue, layout: layoutOf(site) }, seed);
  applySetup(engine, [...site.base, ...ops]);
  engine.setup.done();
  return engine;
}
