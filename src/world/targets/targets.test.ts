import { describe, expect, it } from 'vitest';
import { content } from '../../../content';
import { GameSession } from '../../game/session';
import { poseFor, type Viewport } from '../camera/math';
import { frameFor } from '../levels';
import { buildTargets, type TargetContext } from './build';
import { hitTest, layoutTargets, nextInDirection, zoomToFit } from './layout';

const site = content.sites[0]!;

function ctx(s: GameSession): TargetContext {
  const room = site.rooms[0]!;
  return {
    site,
    engine: s.engine,
    hand: s.hand,
    cartAt: s.state.cart.at,
    cartParked: room.cart!.parked,
  };
}

function session() {
  return GameSession.start(
    site,
    content.catalogue,
    { seed: 1, cartRails: ['kx-rails-2u'] },
    { now: () => 0 },
  );
}

const phone: Viewport = {
  w: 844,
  h: 390,
  insetTop: 0,
  insetBottom: 0,
  insetLeft: 0,
  insetRight: 0,
};

describe('targets per level', () => {
  it('site map: Hall A is open, the other buildings are locked', () => {
    const t = buildTargets({ level: 'site' }, ctx(session()));
    expect(t.find((x) => x.id === 'building:hall-a')?.disabled).toBe(false);
    expect(t.find((x) => x.id === 'building:hall-b')?.disabled).toBe(true);
  });

  it('floor plan: row, racks, cart and shelf', () => {
    const ids = buildTargets({ level: 'room', room: 'hall-a' }, ctx(session())).map((x) => x.id);
    expect(ids).toEqual(
      expect.arrayContaining(['row:A', 'rack:A01', 'rack:A02', 'rack:A06', 'cart', 'shelf']),
    );
  });

  it('rack rear: switch ports, PDU outlets and the server PSUs, but no front-only button', () => {
    const t = buildTargets({ level: 'rack', rack: 'A01', side: 'rear' }, ctx(session()));
    const ids = t.map((x) => x.id);
    expect(ids).toContain('port:a01-sw1:Ethernet1/5');
    expect(ids).toContain('port:a01-pdu-a:OUT06');
    expect(ids).toContain('port:srv-01:PSU1');
    expect(ids).not.toContain('button:srv-01');
    // Transceiver cages and the console port take plugs too.
    expect(ids).toContain('port:a01-sw1:Ethernet1/50');
    expect(ids).toContain('port:a01-sw1:console');
  });

  it('rack front: the server power button, no PDUs', () => {
    const ids = buildTargets({ level: 'rack', rack: 'A01', side: 'front' }, ctx(session())).map(
      (x) => x.id,
    );
    expect(ids).toContain('button:srv-01');
    expect(ids.some((id) => id.includes('pdu'))).toBe(false);
  });

  it('shows free slots only while holding something mountable', () => {
    const s = session();
    const rack = { level: 'rack', rack: 'A02', side: 'front' } as const;
    expect(buildTargets(rack, ctx(s)).some((x) => x.action.type === 'slot')).toBe(false);
    s.moveTo({ kind: 'room', room: 'hall-a' });
    s.moveTo({ kind: 'rack', rack: 'A02' });
    s.moveCart('A02');
    s.pickUp({ kind: 'rails', kit: 'kx-rails-2u' });
    const slots = buildTargets(rack, ctx(s)).filter((x) => x.action.type === 'slot');
    // 42U rack, U42 taken by the panel, a 2U kit fits with its bottom at U1..U40.
    expect(slots).toHaveLength(40);
    s.installRails('A02', 20);
    s.pickUp({ kind: 'device', device: 'srv-02' });
    const forServer = buildTargets(rack, ctx(s)).filter((x) => x.action.type === 'slot');
    expect(forServer.map((x) => x.id)).toEqual(['slot:A02:20']);
  });
});

describe('target layout and the minimum size', () => {
  it('ports are not tappable at the whole-rack view on a phone, but the zoom to fix that is known', () => {
    const s = session();
    const level = { level: 'rack', rack: 'A01', side: 'rear' } as const;
    const frame = frameFor(level, site, s.engine)!;
    const cam = poseFor(frame, phone);
    const targets = buildTargets(level, ctx(s));
    const laid = layoutTargets(targets, cam, phone, 44);
    const port = laid.find((x) => x.target.id === 'port:a01-sw1:Ethernet1/5')!;
    expect(port.active).toBe(false);
    const zoom = zoomToFit(port.target, 44);
    const zoomed = layoutTargets(targets, { ...cam, zoom, target: port.target.center }, phone, 44);
    const p2 = zoomed.find((x) => x.target.id === 'port:a01-sw1:Ethernet1/5')!;
    expect(p2.active).toBe(true);
    expect(Math.min(p2.rect.w, p2.rect.h)).toBeGreaterThanOrEqual(44);
    // Every active target meets the minimum.
    for (const t of zoomed.filter((x) => x.active))
      expect(Math.min(t.rect.w, t.rect.h)).toBeGreaterThanOrEqual(43.5);
    // A port wins over the device under it.
    const hit = hitTest(zoomed, p2.rect.x + p2.rect.w / 2, p2.rect.y + p2.rect.h / 2);
    expect(hit?.target.id).toBe('port:a01-sw1:Ethernet1/5');
  });

  it('moves between targets with the arrow keys', () => {
    const s = session();
    const level = { level: 'row', row: 'A', side: 'front' } as const;
    const frame = frameFor(level, site, s.engine)!;
    const laid = layoutTargets(buildTargets(level, ctx(s)), poseFor(frame, phone), phone, 44);
    const a01 = laid.find((x) => x.target.id === 'rack:A01')!;
    expect(nextInDirection(laid, a01, 'right')?.target.id).toBe('rack:A02');
    expect(nextInDirection(laid, a01, 'up')?.target.id).toBe('tray:A');
  });
});
