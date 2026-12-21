/**
 * The one shared scene: campus, Hall A, racks, devices, LEDs and cables. Built procedurally
 * from the catalogue and site data. Models are full 3D, so the walkable world (Phase 4) can
 * reuse them unchanged.
 */
import { useEffect, useMemo } from 'react';
import {
  CatmullRomCurve3,
  Color,
  DoubleSide,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Object3D,
  PlaneGeometry,
  RepeatWrapping,
  TubeGeometry,
  Vector3,
  type Material,
} from 'three';
import type { Site } from '../../../content/schema';
import type { DeviceState, Vec3 } from '../../engine';
import {
  facePoint,
  portPlacement,
  MANAGER_OFFSET_M,
  RACK_UNIT_M,
  RAIL_INSET_M,
  uBottomY,
} from '../../game/geometry';
import type { GameSession } from '../../game/session';
import { useGame } from '../../ui/hooks';
import { rackHeightM } from '../levels';
import { cartPosition } from '../targets/build';
import { canvasTexture, faceTexture, floorTexture, textTexture } from './textures';
import { devicePlacement } from './placement';

const lambert = (color: string, extra: Partial<{ transparent: boolean; opacity: number }> = {}) =>
  new MeshLambertMaterial({ color, ...extra });

/** A flat text label. `facing` is the direction the readable side faces. */
function Label(props: {
  text: string;
  position: [number, number, number];
  height: number;
  facing: 'up' | 'front' | 'rear';
  colour?: string;
  background?: string;
}) {
  const { texture, aspect } = useMemo(
    () =>
      textTexture(props.text, {
        size: 64,
        colour: props.colour ?? '#ffffff',
        ...(props.background ? { background: props.background } : {}),
      }),
    [props.text, props.colour, props.background],
  );
  const rotation: [number, number, number] =
    props.facing === 'up'
      ? [-Math.PI / 2, 0, 0]
      : props.facing === 'rear'
        ? [0, Math.PI, 0]
        : [0, 0, 0];
  return (
    <mesh position={props.position} rotation={rotation} renderOrder={2}>
      <planeGeometry args={[props.height * aspect, props.height]} />
      <meshBasicMaterial map={texture} transparent depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

function Campus({ site, hideHall }: { site: Site; hideHall: boolean }) {
  const colours: Record<string, string> = {
    'data-hall': '#5b6b80',
    plant: '#6b6458',
    noc: '#57707a',
    security: '#6a5f6e',
    loading: '#6e6a5b',
    office: '#5f6b73',
  };
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]}>
        <planeGeometry args={[400, 400]} />
        <meshLambertMaterial color="#7d8466" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]}>
        <planeGeometry args={[site.campus.width, site.campus.depth]} />
        <meshLambertMaterial color="#9a9d97" />
      </mesh>
      {site.campus.buildings.map((b) => {
        const open = !!b.room;
        if (hideHall && b.room) return null;
        return (
          <group key={b.id}>
            <mesh position={[b.x, b.height / 2, b.z]}>
              <boxGeometry args={[b.w, b.height, b.d]} />
              <meshLambertMaterial color={open ? '#3f7ad1' : (colours[b.kind] ?? '#666')} />
            </mesh>
            <Label
              text={b.name}
              position={[b.x, b.height + 0.05, b.z]}
              height={Math.min(2.4, b.d / 4)}
              facing="up"
              colour={open ? '#ffffff' : '#d9dde3'}
            />
            {!open && b.opensInAct !== undefined && (
              <Label
                text={`Act ${b.opensInAct}`}
                position={[b.x, b.height + 0.05, b.z + Math.min(2.4, b.d / 4) * 1.3]}
                height={Math.min(1.6, b.d / 6)}
                facing="up"
                colour="#f3c969"
              />
            )}
          </group>
        );
      })}
    </group>
  );
}

function Hall({ site }: { site: Site }) {
  const room = site.rooms[0];
  const tiles = useMemo(() => {
    const t = floorTexture().clone();
    t.wrapS = RepeatWrapping;
    t.wrapT = RepeatWrapping;
    if (room) t.repeat.set(room.w / 0.6, room.d / 0.6);
    t.needsUpdate = true;
    return t;
  }, [room]);
  if (!room) return null;
  const wallH = 3.4;
  const t = 0.2;
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[room.x, 0, room.z]}>
        <planeGeometry args={[room.w, room.d]} />
        <meshLambertMaterial map={tiles} />
      </mesh>
      {[
        { p: [room.x, wallH / 2, room.z - room.d / 2] as const, s: [room.w, wallH, t] as const },
        { p: [room.x, wallH / 2, room.z + room.d / 2] as const, s: [room.w, wallH, t] as const },
        { p: [room.x - room.w / 2, wallH / 2, room.z] as const, s: [t, wallH, room.d] as const },
        { p: [room.x + room.w / 2, wallH / 2, room.z] as const, s: [t, wallH, room.d] as const },
      ].map((w, i) => (
        <mesh key={i} position={[...w.p]}>
          <boxGeometry args={[...w.s]} />
          <meshLambertMaterial color="#dfe3e8" />
        </mesh>
      ))}
      {room.coldAisles.map((a, i) => (
        <group key={`c${i}`}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[a.x, 0.004, a.z]}>
            <planeGeometry args={[a.w, a.d]} />
            <meshBasicMaterial color="#3a86e0" transparent opacity={0.28} depthWrite={false} />
          </mesh>
          <Label
            text="COLD AISLE"
            position={[a.x + a.w / 2 + 1.4, 0.01, a.z]}
            height={0.45}
            facing="up"
            colour="#1f5fae"
          />
        </group>
      ))}
      {room.hotAisles.map((a, i) => (
        <group key={`h${i}`}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[a.x, 0.004, a.z]}>
            <planeGeometry args={[a.w, a.d]} />
            <meshBasicMaterial color="#e0573a" transparent opacity={0.28} depthWrite={false} />
          </mesh>
          <Label
            text="HOT AISLE"
            position={[a.x + a.w / 2 + 1.3, 0.01, a.z]}
            height={0.45}
            facing="up"
            colour="#b23a1f"
          />
        </group>
      ))}
      {/* Stock shelf */}
      <mesh position={[room.shelf.x, 0.9, room.shelf.z]}>
        <boxGeometry args={[2, 1.8, 0.5]} />
        <meshLambertMaterial color="#8a6f4a" />
      </mesh>
      <Label text="STOCK" position={[room.shelf.x, 1.82, room.shelf.z]} height={0.35} facing="up" />
      {/* Door */}
      <mesh position={[room.door.x + 0.05, 1.05, room.door.z]}>
        <boxGeometry args={[0.12, 2.1, 1.2]} />
        <meshLambertMaterial color="#4a5563" />
      </mesh>
      <Label
        text="DOOR"
        position={[room.door.x + 0.9, 0.01, room.door.z]}
        height={0.35}
        facing="up"
        colour="#4a5563"
      />
    </group>
  );
}

const POST = 0.03;
const RAIL_X = 0.2413;

function Racks({ session }: { session: GameSession }) {
  const site = session.site;
  return (
    <group>
      {Object.values(site.layout.racks).map((r) => {
        const H = rackHeightM(r) + 0.04;
        const locked = site.lockedRacks.includes(r.id);
        const hw = r.widthM / 2;
        const hd = r.depthM / 2;
        const frame = locked ? '#2b2f36' : '#1c1f24';
        return (
          <group key={r.id}>
            {/* corner posts */}
            {[
              [-1, -1],
              [-1, 1],
              [1, -1],
              [1, 1],
            ].map(([sx, sz], i) => (
              <mesh
                key={i}
                position={[
                  r.x + (sx ?? 0) * (hw - POST / 2),
                  H / 2,
                  r.z + (sz ?? 0) * (hd - POST / 2),
                ]}
              >
                <boxGeometry args={[POST, H, POST]} />
                <meshLambertMaterial color={frame} />
              </mesh>
            ))}
            {/* top and plinth */}
            <mesh position={[r.x, H + 0.01, r.z]}>
              <boxGeometry args={[r.widthM, 0.02, r.depthM]} />
              <meshLambertMaterial color={locked ? '#3a4048' : '#24539a'} />
            </mesh>
            <mesh position={[r.x, r.baseM / 2, r.z]}>
              <boxGeometry args={[r.widthM, r.baseM, r.depthM]} />
              <meshLambertMaterial color="#15171b" />
            </mesh>
            {/* side panels */}
            {[-1, 1].map((sx) => (
              <mesh key={sx} position={[r.x + sx * (hw - 0.005), H / 2, r.z]}>
                <boxGeometry args={[0.01, H, r.depthM - 0.02]} />
                <meshLambertMaterial color="#262a31" />
              </mesh>
            ))}
            {locked ? (
              <>
                {[1, -1].map((sz) => (
                  <mesh key={sz} position={[r.x, H / 2, r.z + sz * (hd - 0.01)]}>
                    <boxGeometry args={[r.widthM - 0.04, H - 0.04, 0.012]} />
                    <meshLambertMaterial color="#3a4048" />
                  </mesh>
                ))}
                <Label
                  text="LOCKED"
                  position={[r.x, H * 0.55, r.z + hd + 0.002]}
                  height={0.09}
                  facing="front"
                  colour="#f3c969"
                />
                <Label
                  text="LOCKED"
                  position={[r.x, H * 0.55, r.z - hd - 0.002]}
                  height={0.09}
                  facing="rear"
                  colour="#f3c969"
                />
              </>
            ) : (
              <>
                {/* EIA mounting rails, front and rear */}
                {[1, -1].flatMap((sz) =>
                  [-1, 1].map((sx) => (
                    <mesh
                      key={`${sz}${sx}`}
                      position={[
                        r.x + sx * (RAIL_X + 0.008),
                        r.baseM + (H - r.baseM) / 2,
                        r.z + sz * (hd - RAIL_INSET_M + 0.004),
                      ]}
                    >
                      <boxGeometry args={[0.016, H - r.baseM - 0.02, 0.008]} />
                      <meshLambertMaterial color="#8d949d" />
                    </mesh>
                  )),
                )}
                {/* vertical cable managers */}
                {[1, -1].flatMap((sz) =>
                  [-1, 1].map((sx) => (
                    <mesh
                      key={`m${sz}${sx}`}
                      position={[
                        r.x + sx * MANAGER_OFFSET_M,
                        r.baseM + (H - r.baseM) / 2,
                        r.z + sz * (hd - 0.07),
                      ]}
                    >
                      <boxGeometry args={[0.035, H - r.baseM - 0.02, 0.1]} />
                      <meshLambertMaterial color="#202329" transparent opacity={0.55} />
                    </mesh>
                  )),
                )}
                <UMarks rack={r.id} x={r.x} z={r.z} hd={hd} baseM={r.baseM} heightU={r.heightU} />
              </>
            )}
            <Label
              text={r.id}
              position={[r.x, H + 0.025, r.z + r.depthM / 4 + 0.05]}
              height={0.2}
              facing="up"
              colour={locked ? '#9aa3ad' : '#ffffff'}
            />
            <Label
              text={r.id}
              position={[r.x, H + 0.1, r.z + hd + 0.002]}
              height={0.12}
              facing="front"
              colour={locked ? '#6b7480' : '#0f2a4a'}
            />
            <Label
              text={r.id}
              position={[r.x, H + 0.1, r.z - hd - 0.002]}
              height={0.12}
              facing="rear"
              colour={locked ? '#6b7480' : '#0f2a4a'}
            />
          </group>
        );
      })}
    </group>
  );
}

/** U numbers printed beside the rails, every U, front and rear. */
function UMarks(props: {
  rack: string;
  x: number;
  z: number;
  hd: number;
  baseM: number;
  heightU: number;
}) {
  const { texture } = useMemo(() => {
    const c = document.createElement('canvas');
    const pxPerU = 32;
    c.width = 32;
    c.height = props.heightU * pxPerU;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#c8ced6';
      ctx.font = '600 18px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let u = 1; u <= props.heightU; u++) {
        const y = c.height - (u - 0.5) * pxPerU;
        ctx.fillText(String(u), 16, y);
        ctx.fillRect(4, c.height - (u - 1) * pxPerU - 1, 6, 1);
      }
    }
    return { texture: canvasTexture(c) };
  }, [props.heightU]);
  const h = props.heightU * RACK_UNIT_M;
  const y = props.baseM + h / 2;
  return (
    <group>
      <mesh position={[props.x - RAIL_X - 0.028, y, props.z + props.hd - RAIL_INSET_M + 0.01]}>
        <planeGeometry args={[0.024, h]} />
        <meshBasicMaterial map={texture} transparent toneMapped={false} />
      </mesh>
      <mesh
        position={[props.x + RAIL_X + 0.028, y, props.z - props.hd + RAIL_INSET_M - 0.01]}
        rotation={[0, Math.PI, 0]}
      >
        <planeGeometry args={[0.024, h]} />
        <meshBasicMaterial map={texture} transparent toneMapped={false} />
      </mesh>
    </group>
  );
}

function Device({ session, dev }: { session: GameSession; dev: DeviceState }) {
  const model = session.engine.catalogue.devices[dev.model];
  const place = devicePlacement(session, dev);
  const materials = useMemo(() => {
    if (!model) return [];
    const side = lambert('#2a2e35');
    const front = new MeshLambertMaterial({ map: faceTexture(model, 'front', dev.hostname) });
    const back = new MeshLambertMaterial({ map: faceTexture(model, 'back', dev.hostname) });
    return [side, side, side, side, front, back] as Material[];
  }, [model, dev.hostname]);
  if (!model || !place) return null;
  return (
    <mesh
      position={[place.pos.x, place.pos.y, place.pos.z]}
      rotation={[0, place.rotY, 0]}
      material={materials}
    >
      <boxGeometry args={place.size} />
    </mesh>
  );
}

function Devices({ session, rev }: { session: GameSession; rev: number }) {
  const devices = useMemo(
    () => Object.values(session.engine.state.devices).filter((d) => d.location.kind !== 'store'),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [session, rev],
  );
  return (
    <group>
      {devices.map((d) => (
        <Device key={`${d.id}:${JSON.stringify(d.location)}`} session={session} dev={d} />
      ))}
    </group>
  );
}

function Rails({ session, rev }: { session: GameSession; rev: number }) {
  const rails = useMemo(
    () => Object.values(session.engine.state.rails),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [session, rev],
  );
  return (
    <group>
      {rails.map((r) => {
        const rack = session.site.layout.racks[r.rack];
        if (!rack) return null;
        const y = uBottomY(rack, r.u) + 0.012;
        const depth = rack.depthM - 2 * RAIL_INSET_M;
        return [-1, 1].map((sx) => (
          <mesh key={`${r.id}${sx}`} position={[rack.x + sx * (RAIL_X - 0.012), y, rack.z]}>
            <boxGeometry args={[0.018, 0.02, depth]} />
            <meshLambertMaterial color="#b8bec6" />
          </mesh>
        ));
      })}
    </group>
  );
}

const LED_OFF = new Color('#1a1d22');
const LED_GREEN = new Color('#38d36a');
const LED_AMBER = new Color('#f2b233');

/** All port, PSU and power LEDs in one instanced mesh, coloured from engine state. */
function Leds({ session, rev }: { session: GameSession; rev: number }) {
  const mesh = useMemo(() => {
    const { engine } = session;
    const items: { pos: Vec3; rotY: number; colour: Color; size: [number, number] }[] = [];
    for (const dev of Object.values(engine.state.devices)) {
      const model = engine.catalogue.devices[dev.model];
      const loc = dev.location;
      if (!model || loc.kind === 'store') continue;
      const rack = session.site.layout.racks[loc.rack];
      if (!rack) continue;
      for (const p of model.ports) {
        let colour: Color | null = null;
        if (p.role === 'network' || p.role === 'mgmt') {
          const link = engine.state.links[`${dev.id}:${p.name}`];
          colour = link?.up ? (link.errorRate > 0 ? LED_AMBER : LED_GREEN) : LED_OFF;
        } else if (p.role === 'power-in' && p.psu !== undefined) {
          colour = dev.psuLive[String(p.psu)] ? LED_GREEN : LED_OFF;
        }
        if (!colour) continue;
        const xMm = p.xMm - p.wMm * 0.32;
        const yMm = p.yMm + p.hMm * 0.42;
        const fp = facePoint(rack, model, dev, p.face, xMm, yMm);
        if (!fp) continue;
        const n = fp.side === 'front' ? 1 : -1;
        items.push({
          pos: { ...fp.position, z: fp.position.z + n * 0.0012 },
          rotY: n > 0 ? 0 : Math.PI,
          colour,
          size: [0.0025, 0.0018],
        });
      }
      if (model.button) {
        const fp = facePoint(
          rack,
          model,
          dev,
          model.button.face,
          model.button.xMm,
          model.button.yMm - 9,
        );
        if (fp) {
          const n = fp.side === 'front' ? 1 : -1;
          const colour = dev.powered ? LED_GREEN : dev.powerButton ? LED_AMBER : LED_OFF;
          items.push({
            pos: { ...fp.position, z: fp.position.z + n * 0.0012 },
            rotY: n > 0 ? 0 : Math.PI,
            colour,
            size: [0.003, 0.003],
          });
        }
      }
    }
    const m = new InstancedMesh(
      new PlaneGeometry(1, 1),
      new MeshBasicMaterial({ toneMapped: false, side: DoubleSide }),
      Math.max(1, items.length),
    );
    const o = new Object3D();
    items.forEach((it, i) => {
      o.position.set(it.pos.x, it.pos.y, it.pos.z);
      o.rotation.set(0, it.rotY, 0);
      o.scale.set(it.size[0], it.size[1], 1);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      m.setColorAt(i, it.colour);
    });
    m.count = items.length;
    if (items.length === 0) m.setMatrixAt(0, new Matrix4().makeScale(0, 0, 0));
    return m;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, rev]);
  useEffect(
    () => () => {
      mesh.geometry.dispose();
      (mesh.material as Material).dispose();
    },
    [mesh],
  );
  return <primitive object={mesh} />;
}

/**
 * Round a route's corners: each corner becomes two points a short way either side of it, so the
 * smooth curve through them bends tightly at the corner instead of swinging wide past it.
 */
function filleted(points: readonly Vec3[], radius = 0.03): Vec3[] {
  if (points.length < 3) return [...points];
  const out: Vec3[] = [points[0] as Vec3];
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i] as Vec3;
    const a = points[i - 1] as Vec3;
    const b = points[i + 1] as Vec3;
    const la = Math.hypot(p.x - a.x, p.y - a.y, p.z - a.z);
    const lb = Math.hypot(b.x - p.x, b.y - p.y, b.z - p.z);
    if (la < 1e-6 || lb < 1e-6) continue;
    const r = Math.min(radius, la * 0.45, lb * 0.45);
    out.push(
      {
        x: p.x + ((a.x - p.x) * r) / la,
        y: p.y + ((a.y - p.y) * r) / la,
        z: p.z + ((a.z - p.z) * r) / la,
      },
      {
        x: p.x + ((b.x - p.x) * r) / lb,
        y: p.y + ((b.y - p.y) * r) / lb,
        z: p.z + ((b.z - p.z) * r) / lb,
      },
    );
  }
  out.push(points[points.length - 1] as Vec3);
  return out;
}

function tube(points: Vec3[], radius: number): TubeGeometry {
  const pts = filleted(points);
  const curve = new CatmullRomCurve3(
    pts.map((p) => new Vector3(p.x, p.y, p.z)),
    false,
    'centripetal',
  );
  return new TubeGeometry(curve, Math.max(16, pts.length * 8), radius, 6, false);
}

const tubeCaches = new WeakMap<GameSession, Map<string, TubeGeometry>>();

function tubeCache(session: GameSession): Map<string, TubeGeometry> {
  let c = tubeCaches.get(session);
  if (!c) {
    c = new Map();
    tubeCaches.set(session, c);
  }
  return c;
}

/** Cables along the engine's routes, cable ends in hand, plugs and the permanent-link bundle. */
function Cables({ session, rev }: { session: GameSession; rev: number }) {
  // Tube geometry is the costly part, so it is kept per cable and route and only rebuilt for the
  // cables that moved. Plugging one lead then rebuilds one tube, not all of them.
  const items = useMemo(() => {
    const cache = tubeCache(session);
    const { engine } = session;
    const used = new Set<string>();
    const tubeOf = (key: string, points: Vec3[], radius: number): TubeGeometry => {
      const k = `${key}|${radius}|${points.map((p) => `${p.x.toFixed(4)},${p.y.toFixed(4)},${p.z.toFixed(4)}`).join(';')}`;
      used.add(k);
      let g = cache.get(k);
      if (!g) {
        g = tube(points, radius);
        cache.set(k, g);
      }
      return g;
    };
    const out: { key: string; geo: TubeGeometry; colour: string }[] = [];
    const plugs: { key: string; pos: Vec3; n: number; colour: string; power: boolean }[] = [];
    for (const c of Object.values(engine.state.cables)) {
      const model = engine.catalogue.cables[c.model];
      if (!model) continue;
      const power = model.kind === 'power';
      const radius = power ? 0.0042 : 0.0032;
      const route = engine.cableRoute(c.id);
      if (route) {
        out.push({ key: c.id, geo: tubeOf(c.id, route.points, radius), colour: model.colour });
      }
      for (const end of ['a', 'b'] as const) {
        const ref = c.ends[end];
        if (!ref) continue;
        const place = portPlacement(engine.state, engine.catalogue, engine.layout, ref);
        if (!place) continue;
        const at = place.position;
        const n = place.normal.z;
        plugs.push({ key: `${c.id}${end}`, pos: at, n, colour: model.colour, power });
        if (!route) {
          // One end plugged, the other in hand: the lead runs out towards the player, drooping a
          // little. Seen face-on it is a short stub that leaves the ports below it clear.
          const tail = [
            at,
            { ...at, z: at.z + n * 0.04 },
            { ...at, y: at.y - 0.012, z: at.z + n * 0.12 },
            { ...at, y: at.y - 0.03, z: at.z + n * 0.22 },
          ];
          out.push({
            key: `${c.id}-tail`,
            geo: tubeOf(`${c.id}-tail`, tail, radius),
            colour: model.colour,
          });
        }
      }
    }
    // Permanent links: one bundle per pair of panels, through the overhead tray.
    const bundles = new Map<string, { a: string; b: string }>();
    for (const l of engine.state.permanentLinks) {
      const a = l.a.split(':')[0] ?? '';
      const b = l.b.split(':')[0] ?? '';
      bundles.set([a, b].sort().join('|'), { a, b });
    }
    for (const [key, { a, b }] of bundles) {
      const pa = backOfDevice(session, a);
      const pb = backOfDevice(session, b);
      const rowTray = trayHeight(session, a);
      if (!pa || !pb || rowTray === null) continue;
      const pts = [
        pa,
        { ...pa, y: rowTray - 0.05, z: pa.z * 0.5 },
        { x: pa.x, y: rowTray + 0.03, z: 0 },
        { x: pb.x, y: rowTray + 0.03, z: 0 },
        { ...pb, y: rowTray - 0.05, z: pb.z * 0.5 },
        pb,
      ];
      out.push({ key: `pl-${key}`, geo: tubeOf(`pl-${key}`, pts, 0.014), colour: '#4f6d8f' });
    }
    // Free the tubes no longer drawn.
    for (const [k, g] of cache) {
      if (!used.has(k)) {
        g.dispose();
        cache.delete(k);
      }
    }
    return { out, plugs };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, rev]);
  useEffect(
    () => () => {
      const cache = tubeCaches.get(session);
      if (!cache) return;
      for (const g of cache.values()) g.dispose();
      tubeCaches.delete(session);
    },
    [session],
  );
  return (
    <group>
      {items.out.map((t) => (
        <mesh key={t.key} geometry={t.geo}>
          <meshLambertMaterial color={t.colour} />
        </mesh>
      ))}
      {items.plugs.map((p) => (
        <mesh key={p.key} position={[p.pos.x, p.pos.y, p.pos.z + p.n * (p.power ? 0.016 : 0.012)]}>
          <boxGeometry args={p.power ? [0.022, 0.016, 0.032] : [0.0115, 0.0085, 0.024]} />
          <meshLambertMaterial color={p.power ? '#111214' : p.colour} />
        </mesh>
      ))}
    </group>
  );
}

/** Things clipped onto the kit: certifier units in panel ports and printed labels. */
function Fixtures({ session, rev }: { session: GameSession; rev: number }) {
  const items = useMemo(() => {
    const { engine } = session;
    const out: {
      key: string;
      pos: Vec3;
      size: [number, number, number];
      colour: string;
    }[] = [];
    const at = (ref: string) => portPlacement(engine.state, engine.catalogue, engine.layout, ref);
    // Certifier units: a chunky handset (main) and a smaller remote, plugged straight in.
    for (const unit of ['main', 'remote'] as const) {
      const ref = session.state.certifier[unit];
      const p = ref ? at(ref) : null;
      if (!p) continue;
      const n = p.normal.z;
      const big = unit === 'main';
      out.push({
        key: `cert-${unit}`,
        pos: { ...p.position, y: p.position.y - (big ? 0.02 : 0.012), z: p.position.z + n * 0.03 },
        size: big ? [0.05, 0.075, 0.04] : [0.032, 0.05, 0.035],
        colour: big ? '#f0c419' : '#f28c28',
      });
    }
    // Labels: a white flag just behind each labelled plug, and a strip on each labelled device.
    for (const c of Object.values(engine.state.cables)) {
      for (const end of ['a', 'b'] as const) {
        const ref = c.ends[end];
        if (!ref || engine.labelsOn({ kind: 'cable-end', cable: c.id, end }).length === 0) continue;
        const p = at(ref);
        if (!p) continue;
        const n = p.normal.z;
        out.push({
          key: `lbl-${c.id}${end}`,
          pos: { ...p.position, y: p.position.y - 0.008, z: p.position.z + n * 0.05 },
          size: [0.002, 0.01, 0.022],
          colour: '#f5f5f0',
        });
      }
    }
    for (const dev of Object.values(engine.state.devices)) {
      if (engine.labelsOn({ kind: 'device', device: dev.id }).length === 0) continue;
      const model = engine.catalogue.devices[dev.model];
      const loc = dev.location;
      if (!model || loc.kind !== 'rack') continue;
      const rack = session.site.layout.racks[loc.rack];
      const hMm = model.heightU * 44.45;
      const fp = rack ? facePoint(rack, model, dev, 'front', 60, hMm - 7) : null;
      if (!fp) continue;
      const n = fp.side === 'front' ? 1 : -1;
      out.push({
        key: `lbl-${dev.id}`,
        pos: { ...fp.position, z: fp.position.z + n * 0.001 },
        size: [0.07, 0.009, 0.001],
        colour: '#f5f5f0',
      });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, rev]);
  return (
    <group>
      {items.map((it) => (
        <mesh key={it.key} position={[it.pos.x, it.pos.y, it.pos.z]}>
          <boxGeometry args={it.size} />
          <meshLambertMaterial color={it.colour} />
        </mesh>
      ))}
    </group>
  );
}

function backOfDevice(session: GameSession, deviceId: string): Vec3 | null {
  const dev = session.engine.device(deviceId);
  if (!dev) return null;
  const place = devicePlacement(session, dev);
  if (!place) return null;
  const n = place.rotY === 0 ? -1 : 1;
  return { x: place.pos.x, y: place.pos.y, z: place.pos.z + (n * place.size[2]) / 2 };
}

function trayHeight(session: GameSession, deviceId: string): number | null {
  const loc = session.engine.device(deviceId)?.location;
  if (!loc || loc.kind === 'store') return null;
  const rack = session.site.layout.racks[loc.rack];
  return rack ? (session.site.layout.rows[rack.row]?.trayM ?? null) : null;
}

function Trays({ site, hidden }: { site: Site; hidden: boolean }) {
  if (hidden) return null;
  return (
    <group>
      {Object.values(site.layout.rows).map((row) => {
        const racks = row.racks.map((id) => site.layout.racks[id]).filter((r) => !!r);
        if (racks.length === 0) return null;
        const minX = Math.min(...racks.map((r) => r.x - r.widthM / 2));
        const maxX = Math.max(...racks.map((r) => r.x + r.widthM / 2));
        const z = racks[0]?.z ?? 0;
        const len = maxX - minX;
        const cx = (minX + maxX) / 2;
        return (
          <group key={row.id}>
            <mesh position={[cx, row.trayM, z]}>
              <boxGeometry args={[len, 0.008, 0.3]} />
              <meshLambertMaterial color="#9aa3ad" />
            </mesh>
            {[-1, 1].map((s) => (
              <mesh key={s} position={[cx, row.trayM + 0.05, z + s * 0.15]}>
                <boxGeometry args={[len, 0.1, 0.006]} />
                <meshLambertMaterial color="#aab2bb" transparent opacity={0.85} />
              </mesh>
            ))}
            {[minX + 0.1, maxX - 0.1].map((x) => (
              <mesh key={x} position={[x, (row.trayM + 3.4) / 2, z]}>
                <boxGeometry args={[0.01, 3.4 - row.trayM, 0.01]} />
                <meshLambertMaterial color="#6b737d" />
              </mesh>
            ))}
          </group>
        );
      })}
    </group>
  );
}

function Cart({ session, rev }: { session: GameSession; rev: number }) {
  const room = session.site.rooms[0];
  const pos = cartPosition({
    site: session.site,
    cartAt: session.state.cart.at,
    cartParked: room?.cart.parked ?? null,
  });
  const onCart = useMemo(
    () => session.cartDevices(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [session, rev],
  );
  return (
    <group position={[pos.x, 0, pos.z]}>
      <mesh position={[0, 0.45, 0]}>
        <boxGeometry args={[0.9, 0.04, 0.56]} />
        <meshLambertMaterial color="#5d6670" />
      </mesh>
      <mesh position={[0, 0.12, 0]}>
        <boxGeometry args={[0.9, 0.03, 0.56]} />
        <meshLambertMaterial color="#5d6670" />
      </mesh>
      {[
        [-0.42, -0.25],
        [0.42, -0.25],
        [-0.42, 0.25],
        [0.42, 0.25],
      ].map(([x, z], i) => (
        <mesh key={i} position={[x ?? 0, 0.3, z ?? 0]}>
          <boxGeometry args={[0.025, 0.6, 0.025]} />
          <meshLambertMaterial color="#3d444c" />
        </mesh>
      ))}
      {onCart.map((id, i) => (
        <mesh key={id} position={[0, 0.52 + i * 0.09, 0]}>
          <boxGeometry args={[0.44, 0.088, 0.5]} />
          <meshLambertMaterial color="#2d3340" />
        </mesh>
      ))}
      {session.state.cart.rails.map((k, i) => (
        <mesh key={`${k}${i}`} position={[0.3, 0.16 + i * 0.03, 0]}>
          <boxGeometry args={[0.05, 0.02, 0.5]} />
          <meshLambertMaterial color="#b8bec6" />
        </mesh>
      ))}
      <Label
        text="CART"
        position={[0, onCart.length > 0 ? 0.62 : 0.48, 0]}
        height={0.16}
        facing="up"
      />
    </group>
  );
}

export function Scene() {
  const session = useGame((s) => s.session);
  const rev = useGame((s) => s.rev);
  const level = useGame((s) => s.nav[s.nav.length - 1]?.level ?? 'site');
  if (!session) return null;
  return (
    <>
      <ambientLight intensity={1.4} />
      <hemisphereLight args={['#e8eef7', '#3a3f46', 0.8]} />
      <directionalLight position={[4, 10, 7]} intensity={1.6} />
      <directionalLight position={[-4, 6, -7]} intensity={0.7} />
      <Campus site={session.site} hideHall={level !== 'site'} />
      <Hall site={session.site} />
      {/* The tray would hide the racks on the floor plan. */}
      <Trays site={session.site} hidden={level === 'site' || level === 'room'} />
      <Racks session={session} />
      <Rails session={session} rev={rev} />
      <Devices session={session} rev={rev} />
      <Leds session={session} rev={rev} />
      <Cables session={session} rev={rev} />
      <Fixtures session={session} rev={rev} />
      <Cart session={session} rev={rev} />
    </>
  );
}
