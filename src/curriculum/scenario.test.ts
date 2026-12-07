import { describe, expect, it } from 'vitest';
import { catalogue, jnb1 } from '../../content';
import { buildEngine } from './scenario';

describe('scenario builder', () => {
  it('builds the JNB1 Hall A base state', () => {
    const e = buildEngine(jnb1, catalogue, [], 1);
    expect(e.device('a01-sw1')?.location).toMatchObject({ kind: 'rack', rack: 'A01', u: 42 });
    expect(e.device('srv-02')?.location).toEqual({ kind: 'store', place: 'cart-1' });
    expect(e.state.permanentLinks).toHaveLength(24);
    expect(e.farEnd('srv-01:PSU1')).toBe('a01-pdu-a:OUT06');
  });

  it('every pre-installed power cord fits its route', () => {
    const e = buildEngine(jnb1, catalogue, [], 1);
    for (const c of Object.values(e.state.cables)) {
      const model = catalogue.cables[c.model];
      const route = e.cableRoute(c.id);
      expect(route, c.id).not.toBeNull();
      expect(route!.lengthM, `${c.id} needs ${route!.lengthM.toFixed(2)} m`).toBeLessThanOrEqual(
        model!.lengthM,
      );
    }
  });

  it('applies mission set-up after the base', () => {
    const e = buildEngine(
      jnb1,
      catalogue,
      [
        {
          op: 'cable',
          id: 'lead-x',
          model: 'cat6a-2m',
          a: 'srv-01:eth0',
          b: 'a01-sw1:Ethernet1/1',
        },
      ],
      1,
    );
    expect(e.farEnd('a01-sw1:Ethernet1/1')).toBe('srv-01:eth0');
  });
});
