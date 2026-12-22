import { describe, expect, it } from 'vitest';
import { Engine } from '../engine';
import type { EnvSpec } from '../types';
import { makeNetworkEngine, testCatalogue, testLayout } from '../testing/fixtures';
import { makeFibreEngine } from '../testing/fibre';
import { makeSwitchedEngine } from '../testing/switched';
import { applyFault, faultPresent, type Fault } from './faults';

/** Apply a fault, see it, fix it, and see it gone. */
function cycle(e: Engine, f: Fault, fix: (e: Engine) => void, symptom?: (e: Engine) => boolean) {
  expect(faultPresent(e, f)).toBe(false);
  if (symptom) expect(symptom(e)).toBe(false);
  applyFault(e, f);
  e.setup.done();
  expect(faultPresent(e, f)).toBe(true);
  if (symptom) expect(symptom(e)).toBe(true);
  fix(e);
  expect(faultPresent(e, f)).toBe(false);
  if (symptom) expect(symptom(e)).toBe(false);
}

const envSpec: EnvSpec = {
  supplyC: 22,
  openUPerKwC: 0.2,
  maxRecirculationC: 8,
  reversedPerKwC: 12,
  maxReversedC: 14,
  exhaustPerKwC: 4,
  settleMs: 120_000,
};

describe('fault library', () => {
  it('split pair: cleared by taking the lead out', () => {
    cycle(makeNetworkEngine(), { kind: 'split-pair', cable: 'lead-srv2' }, (e) => {
      e.unplug('lead-srv2', 'a');
      e.unplug('lead-srv2', 'b');
    });
  });

  it('dirty end face: cleared by cleaning it', () => {
    const f: Fault = { kind: 'dirty-end', cable: 'lead-a', end: 'b', soil: 'oil' };
    cycle(makeFibreEngine(), f, (e) => {
      e.unplug('lead-a', 'b');
      e.cleanEnd('lead-a', 'b');
      e.cleanEnd('lead-a', 'b');
      e.plug('lead-a', 'b', 'fp1:P01');
    });
  });

  it('reversed polarity: no link until the lead is flipped back', () => {
    const f: Fault = { kind: 'polarity', cable: 'lead-b', port: 'fs1:Ethernet1/1' };
    cycle(
      makeFibreEngine(),
      f,
      (e) => {
        e.unplug('lead-b', 'b');
        e.flipLead('lead-b', 'b');
        e.plug('lead-b', 'b', 'fp2:P01');
      },
      (e) => e.link('fs1:Ethernet1/1')?.up !== true,
    );
  });

  it('failing transceiver: cleared by swapping it', () => {
    const f: Fault = { kind: 'failing-optic', port: 'fs1:Ethernet1/1', fadedDb: 7 };
    cycle(makeFibreEngine(), f, (e) => {
      e.unplug('lead-a', 'a');
      e.removeOptic('fs1:Ethernet1/1', 'bin');
      const o = e.createOptic('sr', 'hand');
      if (!o.ok) throw new Error(o.reason);
      e.fitOptic(o.value, 'fs1:Ethernet1/1');
      e.plug('lead-a', 'a', 'fs1:Ethernet1/1');
    });
  });

  it('wrong VLAN: cleared by putting the port back', () => {
    const e = makeSwitchedEngine({ switches: 1, hosts: { h1: 11 }, leads: [['h1', 'sw1/1']] });
    const f: Fault = { kind: 'wrong-vlan', port: 'sw1:Ethernet1/1', vlan: 20, right: 1 };
    cycle(e, f, () => {
      e.configure('sw1', { kind: 'switchport', port: 'Ethernet1/1', set: { access: 1 } });
    });
  });

  it('loop: needs the lead out and spanning tree back on', () => {
    const e = makeSwitchedEngine({ switches: 2, leads: [['sw1/1', 'sw2/1']] });
    const f: Fault = {
      kind: 'loop',
      cable: 'stray',
      model: 'cat6a-5m',
      a: 'sw1:Ethernet1/2',
      b: 'sw2:Ethernet1/2',
      stpOff: ['sw1', 'sw2'],
    };
    cycle(
      e,
      f,
      () => {
        e.unplug('stray', 'a');
        expect(faultPresent(e, f)).toBe(true);
        for (const sw of ['sw1', 'sw2']) e.configure(sw, { kind: 'stp', enabled: true });
      },
      () => (e.state.fabric?.storm.length ?? 0) > 0,
    );
  });

  it('failed power supply: dark until swapped, with its cord out first', () => {
    const f: Fault = { kind: 'failed-psu', device: 'srv2', psu: 1 };
    cycle(
      makeNetworkEngine(),
      f,
      (e) => {
        expect(e.swapPsu('srv2', 2)).toMatchObject({ reason: 'psu-works' });
        expect(e.swapPsu('srv2', 1)).toMatchObject({ reason: 'cord-attached' });
        const plug = e.port('srv2:PSU1')?.plug;
        const cable = e.state.cables[plug?.cable ?? ''];
        e.unplug(plug?.cable ?? '', plug?.end ?? 'a');
        expect(e.swapPsu('srv2', 1).ok).toBe(true);
        // Back in without the reach check, which is not what this test is about.
        const p = e.port('srv2:PSU1');
        if (p && cable && plug) {
          p.plug = plug;
          cable.ends[plug.end] = 'srv2:PSU1';
        }
        e.commit();
      },
      (e) => e.device('srv2')?.psuLive['1'] !== true,
    );
  });

  it('missing blanking panel and backwards server: both warm the rack', () => {
    const e = Engine.create({ catalogue: testCatalogue, layout: testLayout }, 1);
    const s = e.setup;
    s.addDevice({
      id: 'pdu',
      model: 't-pdu',
      location: { kind: 'zero-u', rack: 'R1', position: 'left' },
    });
    s.addDevice({
      id: 'srv',
      model: 't-server',
      location: { kind: 'rack', rack: 'R1', u: 1, side: 'front' },
      powerButton: true,
    });
    s.addDevice({
      id: 'blank',
      model: 't-blank-10u',
      location: { kind: 'rack', rack: 'R1', u: 10, side: 'front' },
    });
    s.addCable({ model: 'power-2m', a: 'srv:PSU1', b: 'pdu:OUT1' });
    s.addEnvironment(envSpec);
    const cool = e.rackAir('R1')?.targetInletC ?? 0;
    const hot = () => (e.rackAir('R1')?.targetInletC ?? 0) > cool;
    cycle(
      e,
      { kind: 'missing-blank', device: 'blank', place: 'cart' },
      () => e.mount('blank', 'R1', 10, 'front'),
      hot,
    );
    cycle(
      e,
      { kind: 'backwards', device: 'srv' },
      () => {
        s.moveDevice('srv', { kind: 'rack', rack: 'R1', u: 1, side: 'front' });
        s.done();
      },
      hot,
    );
  });

  it('refuses a fault the scenario has no place for', () => {
    const e = makeNetworkEngine();
    expect(() => {
      applyFault(e, { kind: 'failed-psu', device: 'nope', psu: 1 });
    }).toThrow(/nope/);
    expect(() => {
      applyFault(e, { kind: 'failing-optic', port: 'sw1:Ethernet1/1', fadedDb: 5 });
    }).toThrow(/transceiver/);
  });
});
