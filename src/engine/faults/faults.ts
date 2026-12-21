/**
 * The fault library: things that go wrong, described as data. Missions and review shifts put a
 * fault in with `applyFault`, and `faultPresent` says whether it is still there. Fixing the
 * cause clears it, however the player did it.
 */
import type { Engine } from '../engine';
import { portConfig } from '../l2/config';
import { splitPortRef } from '../physical/geometry';
import type { DeviceLocation, EndFace, PortRef } from '../types';

export type Fault =
  /** A copper lead with its wires paired wrongly: the link is up but frames are damaged. */
  | { kind: 'split-pair'; cable: string }
  | { kind: 'dirty-end'; cable: string; end: 'a' | 'b'; soil: Exclude<EndFace, 'clean'> }
  /** A fibre lead that no longer crosses the pair, so both ends send into the same fibre. */
  | { kind: 'polarity'; cable: string; port: PortRef }
  | { kind: 'failing-optic'; port: PortRef; fadedDb: number; fadeDbPerHour?: number }
  /** An access port in the wrong VLAN; `right` is where it belongs. */
  | { kind: 'wrong-vlan'; port: PortRef; vlan: number; right: number }
  /** A lead patched where it makes a loop, on switches with spanning tree off. */
  | { kind: 'loop'; cable: string; model: string; a: PortRef; b: PortRef; stpOff: string[] }
  | { kind: 'failed-psu'; device: string; psu: number }
  /** A blanking panel taken out of its rack and left in the store. */
  | { kind: 'missing-blank'; device: string; place: string }
  /** A device mounted so that it blows hot air into the cold aisle. */
  | { kind: 'backwards'; device: string };

export type FaultKind = Fault['kind'];

function need<T>(x: T | undefined, what: string): T {
  if (x === undefined) throw new Error(`Fault set-up: ${what} does not exist`);
  return x;
}

/** Put a fault in, before the scenario starts. Throws if the scenario has no place for it. */
export function applyFault(e: Engine, f: Fault): void {
  const st = e.internal;
  switch (f.kind) {
    case 'split-pair':
      e.setup.setFault(f.cable, { kind: 'split-pair' });
      return;
    case 'dirty-end': {
      const c = need(st.cables[f.cable], f.cable);
      c.faces = { ...(c.faces ?? { a: 'clean', b: 'clean' }), [f.end]: f.soil };
      return;
    }
    case 'polarity': {
      const c = need(st.cables[f.cable], f.cable);
      if (c.flipped) delete c.flipped;
      else c.flipped = true;
      return;
    }
    case 'failing-optic': {
      const o = need(e.opticAt(f.port), `transceiver in ${f.port}`);
      o.fadedDb = f.fadedDb;
      o.fadeDbPerHour = f.fadeDbPerHour ?? 0;
      return;
    }
    case 'wrong-vlan': {
      const { device, port } = splitPortRef(f.port);
      e.setup.configure(device, { kind: 'switchport', port, set: { access: f.vlan } });
      return;
    }
    case 'loop':
      e.setup.addCable({ id: f.cable, model: f.model, a: f.a, b: f.b });
      for (const sw of f.stpOff) e.setup.configure(sw, { kind: 'stp', enabled: false });
      return;
    case 'failed-psu': {
      const d = need(st.devices[f.device], f.device);
      d.badPsus = [...new Set([...(d.badPsus ?? []), f.psu])];
      return;
    }
    case 'missing-blank':
      e.setup.moveDevice(f.device, { kind: 'store', place: f.place });
      return;
    case 'backwards': {
      const d = need(st.devices[f.device], f.device);
      if (d.location.kind !== 'rack') throw new Error(`Fault set-up: ${f.device} is not in a rack`);
      const side: DeviceLocation & { kind: 'rack' } = {
        ...d.location,
        side: d.location.side === 'front' ? 'rear' : 'front',
      };
      e.setup.moveDevice(f.device, side);
      return;
    }
  }
}

function plugged(e: Engine, cable: string): boolean {
  const c = e.state.cables[cable];
  return c !== undefined && (c.ends.a !== null || c.ends.b !== null);
}

/** Is the fault still there? */
export function faultPresent(e: Engine, f: Fault): boolean {
  switch (f.kind) {
    case 'split-pair':
      return plugged(e, f.cable) && e.state.cables[f.cable]?.fault?.kind === 'split-pair';
    case 'dirty-end':
      return (
        plugged(e, f.cable) && (e.state.cables[f.cable]?.faces?.[f.end] ?? 'clean') !== 'clean'
      );
    case 'polarity':
      return e.link(f.port)?.reason === 'polarity';
    case 'failing-optic':
      return e.opticReadings(f.port)?.txLow === true;
    case 'wrong-vlan': {
      const { device, port } = splitPortRef(f.port);
      const d = e.device(device);
      return d !== undefined && portConfig(d, port).access !== f.right;
    }
    case 'loop': {
      const c = e.state.cables[f.cable];
      const looped = c !== undefined && c.ends.a !== null && c.ends.b !== null;
      return looped || f.stpOff.some((sw) => e.device(sw)?.l2?.stp.enabled === false);
    }
    case 'failed-psu':
      return e.device(f.device)?.badPsus?.includes(f.psu) === true;
    case 'missing-blank':
      return e.device(f.device)?.location.kind === 'store';
    case 'backwards': {
      const loc = e.device(f.device)?.location;
      if (loc?.kind !== 'rack') return false;
      return e.rackAir(loc.rack)?.reversed.includes(f.device) === true;
    }
  }
}
