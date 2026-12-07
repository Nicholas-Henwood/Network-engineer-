import { describe, expect, it } from 'vitest';
import { hash32, nextFloat, nextInt, seedPrng } from './prng';
import { err, ok } from './result';

describe('seeded PRNG', () => {
  it('produces the same sequence for the same seed', () => {
    const a = seedPrng(1234);
    const b = seedPrng(1234);
    const seqA = Array.from({ length: 20 }, () => nextFloat(a));
    const seqB = Array.from({ length: 20 }, () => nextFloat(b));
    expect(seqA).toEqual(seqB);
  });

  it('produces different sequences for different seeds', () => {
    const a = seedPrng(1);
    const b = seedPrng(2);
    expect(nextFloat(a)).not.toEqual(nextFloat(b));
  });

  it('stays in [0, 1) and spreads values', () => {
    const st = seedPrng(99);
    let below = 0;
    for (let i = 0; i < 2000; i++) {
      const v = nextFloat(st);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
      if (v < 0.5) below++;
    }
    expect(below).toBeGreaterThan(900);
    expect(below).toBeLessThan(1100);
  });

  it('nextInt stays in range', () => {
    const st = seedPrng(7);
    for (let i = 0; i < 500; i++) {
      const v = nextInt(st, 6);
      expect(Number.isInteger(v)).toBe(true);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(6);
    }
  });

  it('state survives a JSON round trip', () => {
    const st = seedPrng(5);
    nextFloat(st);
    const copy = JSON.parse(JSON.stringify(st)) as typeof st;
    expect(nextFloat(copy)).toEqual(nextFloat(st));
  });

  it('hash32 is stable', () => {
    expect(hash32('srv-01/eth0')).toBe(hash32('srv-01/eth0'));
    expect(hash32('a')).not.toBe(hash32('b'));
  });
});

describe('results', () => {
  it('builds ok and err values', () => {
    expect(ok(3)).toEqual({ ok: true, value: 3 });
    expect(err('u-occupied', { u: 4 })).toEqual({
      ok: false,
      reason: 'u-occupied',
      detail: { u: 4 },
    });
    expect(err('port-empty')).toEqual({ ok: false, reason: 'port-empty' });
  });
});
