/**
 * Rack temperatures. A simple model per rack, for teaching why airflow matters. It is not a
 * thermal simulation, and every coefficient is a game value from the site's spec.
 *
 * Rules:
 * - A powered device takes air in at the cold aisle and blows it out hotter at the hot aisle.
 *   More watts means a hotter exhaust.
 * - Open U positions let hot exhaust air round to the front, which warms the air going in.
 *   Any device closes the positions it fills, blanking panels included.
 * - A device that blows into the cold aisle warms the intake far more than an open position.
 * - Temperatures drift towards their target over a few minutes, in either direction.
 */
import type { Catalogue, DeviceModel, DeviceState, EngineState, EnvSpec, Layout } from '../types';

export interface RackAir {
  loadW: number;
  openU: number;
  /** Powered devices that blow hot air into the cold aisle. */
  reversed: string[];
  /** Where the temperatures settle if nothing changes. */
  targetInletC: number;
  targetExhaustC: number;
}

/** Does this mounted device blow its exhaust into the cold aisle? */
export function blowsIntoColdAisle(d: DeviceState, model: DeviceModel): boolean {
  if (d.location.kind !== 'rack' || !model.airflow || !model.powerW) return false;
  // The front face is towards the cold aisle when the device is mounted from the rack's front.
  const frontIsCold = d.location.side === 'front';
  return frontIsCold ? model.airflow === 'back-to-front' : model.airflow === 'front-to-back';
}

export function rackAir(
  st: EngineState,
  catalogue: Catalogue,
  layout: Layout,
  spec: EnvSpec,
  rackId: string,
): RackAir {
  let loadW = 0;
  let reversedW = 0;
  let filled = 0;
  const reversed: string[] = [];
  for (const d of Object.values(st.devices)) {
    if (d.location.kind !== 'rack' || d.location.rack !== rackId) continue;
    const model = catalogue.devices[d.model];
    if (!model) continue;
    filled += model.heightU;
    if (!d.powered) continue;
    loadW += model.powerW ?? 0;
    if (blowsIntoColdAisle(d, model)) {
      reversed.push(d.id);
      reversedW += model.powerW ?? 0;
    }
  }
  const openU = Math.max(0, (layout.racks[rackId]?.heightU ?? 0) - filled);
  const kw = loadW / 1000;
  const recirculated = Math.min(spec.maxRecirculationC, openU * kw * spec.openUPerKwC);
  const blown = Math.min(spec.maxReversedC, (reversedW / 1000) * spec.reversedPerKwC);
  const targetInletC = spec.supplyC + recirculated + blown;
  return {
    loadW,
    openU,
    reversed,
    targetInletC,
    targetExhaustC: targetInletC + kw * spec.exhaustPerKwC,
  };
}

/** Start the model with every rack already at its settled temperature. */
export function createEnvironment(
  st: EngineState,
  catalogue: Catalogue,
  layout: Layout,
  spec: EnvSpec,
): void {
  st.env = { spec, racks: {} };
  for (const id of Object.keys(layout.racks)) {
    const air = rackAir(st, catalogue, layout, spec, id);
    st.env.racks[id] = { inletC: air.targetInletC, exhaustC: air.targetExhaustC };
  }
}

export function stepEnvironment(
  st: EngineState,
  catalogue: Catalogue,
  layout: Layout,
  ms: number,
): void {
  const env = st.env;
  if (!env) return;
  const k = 1 - Math.exp(-ms / env.spec.settleMs);
  for (const [id, t] of Object.entries(env.racks)) {
    const air = rackAir(st, catalogue, layout, env.spec, id);
    t.inletC += (air.targetInletC - t.inletC) * k;
    t.exhaustC += (air.targetExhaustC - t.exhaustC) * k;
  }
}
