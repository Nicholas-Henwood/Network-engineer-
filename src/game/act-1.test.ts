/** Headless runs of Missions 1.4–1.6 (1.1–1.3 are in missions.test.ts). */
import { describe, expect, it } from 'vitest';
import {
  begin,
  cli,
  failing,
  finishWell,
  HALL,
  labelCable,
  must,
  rack,
  say,
  sayRight,
  takeStock,
} from './testing/play';

const FULL = { total: 100, mastered: true, penalty: 0 };

describe('Mission 1.4: Layer by layer', () => {
  const ALL = ['no-light', 'crc', 'mac', 'ping', 'port', 'page', 'tcpip'];

  it('can be played start to finish for full marks', () => {
    const s = begin('1.4');
    sayRight(s, ...ALL);
    expect(failing(s)).toEqual({});
    expect(finishWell(s)).toMatchObject(FULL);
  });

  it('teaches the cause-or-detection difference at the CRC card', () => {
    const s = begin('1.4');
    expect(say(s, 'crc', 'l1')).toBe(false);
    expect(s.mentorLines).toHaveLength(1);
    sayRight(s, ...ALL);
    expect(failing(s)).toEqual({ 'first-try': 'not-first-try' });
  });
});

describe('Mission 1.5: Cable audit', () => {
  it('starts with a long unlabelled lead and a lead to nowhere', () => {
    const s = begin('1.5');
    expect(failing(s)).toEqual({
      notice: 'not-answered',
      order: 'no-evidence',
      orphan: 'still-in-service',
      tidy: 'lead-too-long',
      labelled: 'lead-not-labelled',
    });
  });

  it('can be played start to finish for full marks', () => {
    const s = begin('1.5');
    sayRight(s, 'notice');
    must(s.moveTo(rack('A01')));
    must(s.inspect('a01-sw1:Ethernet1/12'));
    must(s.unplug('a01-sw1:Ethernet1/12'));
    must(s.discard());
    must(s.moveTo(rack('A02')));
    must(s.unplug('srv-02:eth0'));
    must(s.unplug('a02-pp1:P05'));
    must(s.discard());
    const lead = takeStock(s, 'cat6a-2m');
    expect(must(s.testLead()).pass).toBe(true);
    must(s.moveTo(rack('A02')));
    must(s.connect('srv-02:eth0', 'a02-pp1:P05'));
    labelCable(s, lead, 'A02-U20-ETH0 / A02-U42-P05');
    cli(s, 'srv-02', 'ping -c 4 10.20.0.11');
    expect(s.mentorLines).toHaveLength(1);
    expect(failing(s)).toEqual({});
    expect(finishWell(s)).toMatchObject(FULL);
  });

  it('marks down swapping the live lead before telling anyone', () => {
    const s = begin('1.5');
    must(s.moveTo(rack('A02')));
    must(s.unplug('srv-02:eth0'));
    must(s.plug('srv-02:eth0'));
    sayRight(s, 'notice');
    expect(failing(s)).toMatchObject({ order: 'too-late' });
  });
});

describe('Mission 1.6: Two languages', () => {
  const ALL = ['eni', 'md', 'zd', 'eo', 'class', 'pl'];

  it('can be played start to finish for full marks', () => {
    const s = begin('1.6');
    sayRight(s, ...ALL);
    expect(failing(s)).toEqual({});
    expect(finishWell(s)).toMatchObject(FULL);
  });

  it('corrects Category 6 for a Class EA channel', () => {
    const s = begin('1.6');
    must(s.moveTo(HALL));
    expect(say(s, 'class', 'cat6')).toBe(false);
    expect(s.mentorLines).toHaveLength(1);
    expect(failing(s)).toMatchObject({ class: 'wrong-answer' });
  });
});
