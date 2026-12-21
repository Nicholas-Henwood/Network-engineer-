/**
 * Power: PDUs on feed A or B, power cords from PDU outlets to PSU inlets, device power state,
 * PDU load and breaker trips.
 *
 * Rules:
 * - A PDU is live when its feed is live, its breaker hasn't tripped and it is installed.
 * - A PSU is live when it works and its inlet is corded to an outlet on a live PDU.
 * - A device is on when it is mounted, switched on and at least one PSU is live.
 * - A powered device draws its rated watts, shared equally by its live PSUs.
 * - A PDU whose load goes over its breaker rating (amps × volts) trips. Its devices then draw
 *   everything from their other PSU, which may trip that PDU too, so this repeats until stable.
 *
 * Ratings belong to the fictional equipment in the catalogue (game values).
 */
import type { EngineEvent } from '../core/events';
import { splitPortRef } from '../physical/geometry';
import type { Catalogue, DeviceModel, DeviceState, EngineState } from '../types';

function isInstalled(d: DeviceState): boolean {
  return d.location.kind === 'rack' || d.location.kind === 'zero-u';
}

/** The PDU and outlet at the far end of the cord in a PSU inlet, if any. */
function outletFeeding(st: EngineState, device: DeviceState, inlet: string): DeviceState | null {
  const plug = device.ports[inlet]?.plug;
  if (!plug) return null;
  const cable = st.cables[plug.cable];
  if (!cable) return null;
  const far = plug.end === 'a' ? cable.ends.b : cable.ends.a;
  if (!far) return null;
  const pdu = st.devices[splitPortRef(far).device];
  return pdu && pdu.feed !== undefined ? pdu : null;
}

/** Breaker rating of a PDU in watts. */
export function pduCapacityW(model: DeviceModel): number {
  return (model.breakerA ?? 0) * (model.voltageV ?? 0);
}

export function computePower(st: EngineState, catalogue: Catalogue, events: EngineEvent[]): void {
  const before = new Map<string, boolean>();
  for (const d of Object.values(st.devices)) before.set(d.id, d.powered);

  for (let pass = 0; pass < 8; pass++) {
    // 1. PDUs
    for (const d of Object.values(st.devices)) {
      if (d.feed === undefined) continue;
      d.powered = isInstalled(d) && st.feeds[d.feed] && d.tripped !== true;
      d.loadW = 0;
    }
    // 2. PSUs and devices
    for (const d of Object.values(st.devices)) {
      if (d.feed !== undefined) continue;
      const model = catalogue.devices[d.model];
      if (!model) continue;
      const inlets = model.ports.filter((p) => p.psu !== undefined);
      if (inlets.length === 0) continue;
      const liveFrom: DeviceState[] = [];
      for (const p of inlets) {
        const pdu = isInstalled(d) ? outletFeeding(st, d, p.name) : null;
        const bad = p.psu !== undefined && d.badPsus?.includes(p.psu) === true;
        const live = pdu?.powered === true && !bad;
        d.psuLive[String(p.psu)] = live;
        if (live) liveFrom.push(pdu);
      }
      d.powered = d.location.kind === 'rack' && d.powerButton && liveFrom.length > 0;
      if (d.powered && model.powerW) {
        const share = model.powerW / liveFrom.length;
        for (const pdu of liveFrom) pdu.loadW = (pdu.loadW ?? 0) + share;
      }
    }
    // 3. Breakers
    let tripped = false;
    for (const d of Object.values(st.devices)) {
      if (d.feed === undefined || !d.powered) continue;
      const model = catalogue.devices[d.model];
      const cap = model ? pduCapacityW(model) : 0;
      if (cap > 0 && (d.loadW ?? 0) > cap) {
        d.tripped = true;
        tripped = true;
        events.push({ type: 'breakerTripped', device: d.id });
      }
    }
    if (!tripped) break;
  }

  for (const d of Object.values(st.devices)) {
    if (before.get(d.id) !== d.powered)
      events.push({ type: 'powerChanged', device: d.id, powered: d.powered });
  }
}
