/**
 * The packet tracer: what every device decides about the frames of one ping. It reads the same
 * fabric as the simulation and changes nothing, so it shows what really would happen.
 *
 * It follows three journeys: the ARP request (a broadcast, so every switch floods it), the ARP
 * reply and the ping itself (both sent straight to one address).
 */
import { splitPortRef } from '../physical/geometry';
import { isSwitch, portConfig, vlanExists } from '../l2/config';
import { cross, exits, fabricOf, isBlocked, vlanNode } from '../l2/fabric';
import type { DeviceState, EngineState } from '../types';
import { findPath, homeVlan, ipOf, macOf, ownerOf, routable, type Hop } from './ping';

export type TraceFrame = 'arp-request' | 'arp-reply' | 'echo-request' | 'echo-reply';

export interface TraceOut {
  iface: string;
  to: string;
  toIface: string;
  /** 802.1Q tag on the wire, or null when untagged. */
  tag: number | null;
  /** Cables and permanent links on the way, to light up in the scene. */
  path: string[];
}

export interface TraceStep {
  frame: TraceFrame;
  device: string;
  /** Interface it came in on; null where the frame starts. */
  in: string | null;
  /** VLAN the frame is in on this device; null at a host. */
  vlan: number | null;
  action:
    /** A host or switch sends its own frame. */
    | 'send'
    /** A switch sends a broadcast out of every other port in the VLAN. */
    | 'flood'
    /** A switch sends the frame to the one port where it learned the address. */
    | 'forward'
    /** It has arrived at the device it was meant for. */
    | 'accept'
    /** A host sees a broadcast meant for someone else. */
    | 'ignore'
    /** The same broadcast comes back to a switch that already sent it: a loop. */
    | 'loop';
  /** Address the switch learned from this frame. */
  learned: string | null;
  out: TraceOut[];
  /** Interfaces spanning tree keeps the frame out of. */
  blocked: string[];
  /** Interfaces of up links that don't carry this VLAN. */
  otherVlan: string[];
}

export type TraceEnd =
  | 'reply'
  | 'no-ip'
  | 'other-network'
  /** The sender has no working link. */
  | 'no-link'
  /** The question went out, but nobody with that address heard it. */
  | 'no-answer'
  | 'storm';

export interface Trace {
  from: string;
  to: string;
  steps: TraceStep[];
  end: TraceEnd;
}

function floodSteps(st: EngineState, src: DeviceState, dst: string | null): TraceStep[] {
  const f = fabricOf(st);
  const start = homeVlan(src);
  if (start === null) return [];
  const steps: TraceStep[] = [];
  const seen = new Set<string>([vlanNode(src.id, start)]);
  const looped = new Set<string>();
  type Node = { dev: DeviceState; vlan: number; in: string | null };
  const queue: Node[] = [{ dev: src, vlan: start, in: null }];
  for (let n = queue.shift(); n && steps.length < 40; n = queue.shift()) {
    const sw = isSwitch(n.dev);
    const step: TraceStep = {
      frame: 'arp-request',
      device: n.dev.id,
      in: n.in,
      vlan: sw ? n.vlan : null,
      action: n.in === null ? 'send' : sw ? 'flood' : n.dev.id === dst ? 'accept' : 'ignore',
      learned: sw && n.in !== null ? macOf(src) : null,
      out: [],
      blocked: [],
      otherVlan: [],
    };
    steps.push(step);
    if (!sw && n.in !== null) continue;
    for (const { seg, near, far } of exits(f, n.dev.id)) {
      if (near.iface === n.in || (!sw && near.iface !== ipOf(n.dev)?.iface)) continue;
      if (isBlocked(f, near)) {
        step.blocked.push(near.iface);
        continue;
      }
      const c = cross(st, near, far, n.vlan);
      if (!c) {
        if (sw) step.otherVlan.push(near.iface);
        continue;
      }
      step.out.push({
        iface: near.iface,
        to: far.device,
        toIface: far.iface,
        tag: c.tag,
        path: st.links[seg.links[0] ?? '']?.path ?? [],
      });
      // The far end hears it, but keeps it to itself.
      if (isBlocked(f, far)) continue;
      const next = st.devices[far.device];
      if (!next) continue;
      const key = vlanNode(next.id, c.vlan);
      if (!seen.has(key)) {
        seen.add(key);
        queue.push({ dev: next, vlan: c.vlan, in: far.iface });
      } else if (f.storm.includes(key) && !looped.has(key)) {
        looped.add(key);
        steps.push({
          ...step,
          device: next.id,
          in: far.iface,
          vlan: c.vlan,
          action: 'loop',
          learned: null,
          out: [],
          blocked: [],
          otherVlan: [],
        });
      }
    }
  }
  return steps;
}

/** The steps of a frame sent straight to one address along a known path. */
function directSteps(
  st: EngineState,
  frame: TraceFrame,
  src: DeviceState,
  path: Hop[],
  learned: boolean,
): TraceStep[] {
  const steps: TraceStep[] = [];
  const onward = (h: Hop): TraceOut[] => [
    {
      iface: h.out,
      to: splitPortRef(h.to).device,
      toIface: h.in,
      tag: h.tag,
      path: st.links[h.from]?.path ?? [],
    },
  ];
  const home = homeVlan(src);
  const base = { frame, blocked: [], otherVlan: [] };
  const first = path[0];
  if (!first) return [];
  steps.push({
    ...base,
    device: src.id,
    in: null,
    vlan: home || null,
    action: 'send',
    learned: null,
    out: onward(first),
  });
  path.forEach((h, i) => {
    const next = path[i + 1];
    const d = st.devices[splitPortRef(h.to).device];
    if (!d) return;
    steps.push({
      ...base,
      device: d.id,
      in: h.in,
      vlan: isSwitch(d) ? h.vlan : null,
      action: next ? 'forward' : 'accept',
      learned: learned && isSwitch(d) ? macOf(src) : null,
      out: next ? onward(next) : [],
    });
  });
  return steps;
}

export function trace(st: EngineState, src: DeviceState, toIp: string): Trace {
  const ip = ipOf(src);
  const done = (end: TraceEnd, steps: TraceStep[] = []): Trace => ({
    from: ip?.addr ?? '',
    to: toIp,
    steps,
    end,
  });
  if (!ip) return done('no-ip');
  if (!routable(src, toIp)) return done('other-network');
  const dst = ownerOf(st, toIp);
  const steps = floodSteps(st, src, dst?.id ?? null);
  if (!steps[0]?.out.length) return done('no-link', steps);
  if (steps.some((s) => s.action === 'loop')) return done('storm', steps);
  const path = dst ? findPath(st, src, dst) : null;
  const back = dst ? findPath(st, dst, src) : null;
  if (!dst || !path || !back) return done('no-answer', steps);
  return done('reply', [
    ...steps,
    ...directSteps(st, 'arp-reply', dst, back, true),
    ...directSteps(st, 'echo-request', src, path, false),
    ...directSteps(st, 'echo-reply', dst, back, false),
  ]);
}

/** VLANs a switch port carries now, for explaining why a frame isn't sent there. */
export function carriedVlans(d: DeviceState, port: string): number[] | 'all' {
  const p = portConfig(d, port);
  if (p.mode === 'access') return [p.access];
  return p.allowed ? p.allowed.filter((v) => vlanExists(d, v)) : 'all';
}
