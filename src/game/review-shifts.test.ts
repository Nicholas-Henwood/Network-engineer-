/** Each review shift can be finished with every check passing, and starts with its fault. */
import { describe, expect, it } from 'vitest';
import { reviews } from '../../content/reviews';
import type { GameSession } from './session';
import { begin, cli, config, failing, finishWell, HALL, must, rack } from './testing/play';

const FULL = { total: 100, mastered: true, penalty: 0 };

/** Light source at A01-SW1's end of a fibre run, meter at A02-SW1's; `between` runs mid-test. */
function vfl(s: GameSession, port: number, between: () => void) {
  const [a, b] = [`a01-sw1:Ethernet1/${port}`, `a02-sw1:Ethernet1/${port}`];
  must(s.moveTo(rack('A01')));
  must(s.unplug(a));
  must(s.lightOnLead('source', 'a'));
  must(s.moveTo(rack('A02')));
  must(s.unplug(b));
  must(s.lightOnLead('meter', 'a'));
  const first = must(s.testLight('vfl'));
  between();
  const second = must(s.testLight('vfl'));
  must(s.moveTo(rack('A02')));
  must(s.collectLight('meter'));
  must(s.plug(b));
  must(s.moveTo(rack('A01')));
  must(s.collectLight('source'));
  must(s.plug(a));
  return { first, second };
}

describe('review shifts', () => {
  it('each open after a mission that exists, with its own codex page', () => {
    expect(reviews.map((r) => r.id)).toHaveLength(7);
    for (const r of reviews) expect(begin(r.id).mission?.review, r.id).toBeTruthy();
  });

  it('hot swap: strap on, swap, both feeds', () => {
    const s = begin('review-hot-swap');
    expect(failing(s)).toMatchObject({ swapped: 'fault-present' });
    must(s.wearStrap(true));
    must(s.moveTo(rack('A02')));
    must(s.unplug('srv-02:PSU1'));
    must(s.swapPsu('srv-02', 1));
    must(s.plug('srv-02:PSU1'));
    expect(failing(s)).toEqual({});
    expect(finishWell(s)).toMatchObject(FULL);
  });

  it('blanking: look at the air, refit the blank, wait for it to cool', () => {
    const s = begin('review-blanking');
    s.tick(60_000);
    expect(s.engine.rackAir('A01')?.targetInletC).toBeGreaterThan(21);
    must(s.viewOverlay('air'));
    must(s.moveTo(HALL));
    must(s.pickUp({ kind: 'device', device: 'a01-blank-u30' }));
    must(s.moveTo(rack('A01')));
    must(s.mount('A01', 30, 'front'));
    s.tick(120_000);
    expect(failing(s)).toEqual({});
    expect(finishWell(s)).toMatchObject(FULL);
  });

  it('copper: evidence, replace the short lead, certify the channel, clean counters', () => {
    const s = begin('review-copper');
    s.tick(10_000);
    cli(s, 'a01-sw1', 'show interfaces ethernet 1/5');
    must(s.moveTo(rack('A01')));
    must(s.unplug('a01-sw1:Ethernet1/5'));
    must(s.unplug('a01-pp1:P05'));
    expect(must(s.testLead()).pass).toBe(false);
    must(s.discard());
    // The other lead on the channel needs a test too.
    must(s.moveTo(rack('A02')));
    must(s.unplug('srv-02:eth0'));
    must(s.unplug('a02-pp1:P05'));
    expect(must(s.testLead()).pass).toBe(true);
    must(s.connect('srv-02:eth0', 'a02-pp1:P05'));
    must(s.moveTo(HALL));
    must(s.pickUp({ kind: 'stock', model: 'cat6a-0_5m' }));
    expect(must(s.testLead()).pass).toBe(true);
    must(s.moveTo(rack('A01')));
    must(s.connect('a01-pp1:P05', 'a01-sw1:Ethernet1/5'));
    cli(s, 'a01-sw1', 'enable', 'clear counters ethernet 1/5');
    const v = must(s.verify());
    expect(v.results.filter((r) => !r.pass)).toEqual([]);
    expect(finishWell(s)).toMatchObject(FULL);
  });

  it('dirty fibre: scope and clean every end, then clean counters', () => {
    const s = begin('review-dirty-fibre');
    for (const [r, sw, panel] of [
      ['A01', 'a01-sw1:Ethernet1/49', 'a01-fp1:F01'],
      ['A02', 'a02-sw1:Ethernet1/49', 'a02-fp1:F01'],
    ] as const) {
      must(s.moveTo(rack(r)));
      must(s.unplug(sw));
      must(s.unplug(panel));
      for (const end of ['a', 'b'] as const) {
        for (let i = 0; i < 3 && !must(s.scopeEnd(end)).pass; i++) must(s.cleanEnd(end));
        expect(must(s.scopeEnd(end)).pass).toBe(true);
      }
      must(s.connect(sw, panel));
    }
    cli(s, 'a01-sw1', 'enable', 'clear counters ethernet 1/49');
    const v = must(s.verify());
    expect(v.results.filter((r) => !r.pass)).toEqual([]);
    expect(finishWell(s)).toMatchObject(FULL);
  });

  it('polarity: red light, flip the reversed lead, link up', () => {
    const s = begin('review-polarity');
    expect(s.engine.link('a01-sw1:Ethernet1/51')).toMatchObject({ up: false, reason: 'polarity' });
    const { first, second } = vfl(s, 51, () => {
      must(s.moveTo(rack('A01')));
      must(s.unplug('a01-fp1:F03'));
      must(s.flipLead('b'));
      must(s.plug('a01-fp1:F03'));
    });
    expect(first.pass).toBe(false);
    expect(second.pass).toBe(true);
    expect(failing(s)).toEqual({});
    expect(finishWell(s)).toMatchObject(FULL);
  });

  it('wrong VLAN: look, fix, ping, save', () => {
    const s = begin('review-wrong-vlan');
    expect(failing(s)).toMatchObject({ vlan: 'wrong-vlan', ping: 'ping-failed' });
    cli(s, 'a02-sw1', 'show vlan brief');
    config(s, 'a02-sw1', 'enable', 'configure terminal', 'interface ethernet 1/10');
    config(s, 'a02-sw1', 'switchport access vlan 30', 'end', 'write memory');
    cli(s, 'led-02', 'ping -c 4 10.30.0.11');
    expect(failing(s)).toEqual({});
    expect(finishWell(s)).toMatchObject(FULL);
  });

  it('wrong VLAN: changing the port without looking costs the method marks', () => {
    const s = begin('review-wrong-vlan');
    config(s, 'a02-sw1', 'enable', 'configure terminal', 'interface ethernet 1/10');
    config(s, 'a02-sw1', 'switchport access vlan 30', 'end', 'write memory');
    expect(failing(s)).toEqual({ method: 'no-evidence' });
  });

  it('loop: counters, pull the lead, spanning tree on, save', () => {
    const s = begin('review-loop');
    s.tick(5000);
    cli(s, 'a01-sw1', 'show interfaces counters');
    must(s.moveTo(rack('A01')));
    must(s.unplug('a01-sw1:Ethernet1/21'));
    must(s.unplug('a01-sw1:Ethernet1/22'));
    must(s.discard());
    config(
      s,
      'a01-sw1',
      'enable',
      'configure terminal',
      'spanning-tree mode rapid',
      'end',
      'write memory',
    );
    expect(failing(s)).toEqual({});
    expect(finishWell(s)).toMatchObject(FULL);
  });
});
