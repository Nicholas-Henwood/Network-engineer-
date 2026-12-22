/** Switches and servers joined by plain leads, for layer 2 tests. */
import { Engine } from '../engine';
import { testCatalogue, testLayout } from './fixtures';

export interface SwitchedOpts {
  switches: number;
  /** Server number → last octet of its 10.0.0.x address; null for a server without one. */
  hosts?: Record<string, number | null>;
  /** Pairs of ports to join, such as `['sw1/1', 'sw2/1']` or `['h1', 'sw1/2']`. */
  leads: [string, string][];
  trafficFps?: number;
}

/** `sw1/2` is sw1's Ethernet1/2; `h1` is h1's eth0 and `h1/1` its eth1. */
export function swPort(short: string): string {
  const [dev = '', n] = short.split('/');
  return dev.startsWith('sw') ? `${dev}:Ethernet1/${n ?? 1}` : `${dev}:eth${n ?? 0}`;
}

export function makeSwitchedEngine(o: SwitchedOpts): Engine {
  const e = Engine.create({ catalogue: testCatalogue, layout: testLayout }, 5);
  const s = e.setup;
  let u = 1;
  const power = (id: string) => {
    s.addDevice({
      id: `pdu-${id}`,
      model: 't-pdu',
      location: { kind: 'zero-u', rack: 'R1', position: 'left' },
    });
    s.addCable({ id: `pwr-${id}`, model: 'power-2m', a: `${id}:PSU1`, b: `pdu-${id}:OUT1` });
  };
  for (let i = 1; i <= o.switches; i++) {
    s.addDevice({
      id: `sw${i}`,
      model: 't-switch',
      location: { kind: 'rack', rack: 'R1', u: u++, side: 'rear' },
      powerButton: true,
    });
    power(`sw${i}`);
  }
  for (const [id, octet] of Object.entries(o.hosts ?? {})) {
    s.addDevice({
      id,
      model: 't-server',
      location: { kind: 'rack', rack: 'R1', u, side: 'front' },
      powerButton: true,
      ips: octet === null ? [] : [{ iface: 'eth0', addr: `10.0.0.${octet}`, prefix: 24 }],
      trafficFps: o.trafficFps ?? 0,
    });
    u += 2;
    power(id);
  }
  o.leads.forEach(([a, b], i) =>
    s.addCable({ id: `lead${i + 1}`, model: 'cat6a-5m', a: swPort(a), b: swPort(b) }),
  );
  s.done();
  return e;
}

/** How many of `count` pings came back. */
export function replies(e: Engine, from: string, ip: string, count = 3): number {
  const r = e.ping(from, ip, count);
  if (!r.ok || r.value.kind === 'no-route') return 0;
  return r.value.probes.filter((p) => p.rttMs !== null).length;
}
