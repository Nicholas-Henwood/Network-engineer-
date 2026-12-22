/**
 * Builds a ready-to-play engine from a site's base state plus a mission's own set-up steps.
 */
import { applyFault, Engine, type Catalogue, type Layout } from '../engine';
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
          ...(op.faces !== undefined ? { faces: op.faces } : {}),
          ...(op.flipped !== undefined ? { flipped: op.flipped } : {}),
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
      case 'removeCable':
        engine.setup.removeCable(op.cable);
        break;
      case 'address':
        engine.setup.setAddress(op.device, op.ip);
        break;
      case 'fibreTrunk':
        engine.setup.addFibreTrunk({
          a: op.a,
          b: op.b,
          lengthM: op.lengthM,
          fibre: op.fibre,
          ...(op.splices !== undefined ? { splices: op.splices } : {}),
          ...(op.straight ? { straight: true } : {}),
        });
        break;
      case 'optic':
        engine.setup.addOptic({
          model: op.model,
          location: { kind: 'port', port: op.port },
          ...(op.id !== undefined ? { id: op.id } : {}),
        });
        break;
      case 'configure':
        engine.setup.configure(op.device, ...op.changes);
        break;
      case 'bond':
        engine.setup.addBond(op.device, op.name, op.members);
        break;
      case 'inject':
        applyFault(engine, op.fault);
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
  const all = [...site.base, ...ops];
  applySetup(engine, all);
  if (site.facility) engine.setup.addFacility(site.facility);
  engine.setup.done();
  if (site.environment) engine.setup.addEnvironment(site.environment);
  // Switches already in service have their settings saved. One out of the box has none.
  const factory = all.flatMap((op) => (op.op === 'device' && op.factory ? [op.id] : []));
  engine.setup.saveConfigs(factory);
  return engine;
}
