/**
 * Rooms on the floor plan: floor, walls and furniture, the points where the player decides
 * something, the plant room's equipment, and the overlays (air temperature, security zones).
 */
import { useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { RepeatWrapping } from 'three';
import type { Site } from '../../../content/schema';
import type { GameSession } from '../../game/session';
import { useGame } from '../../ui/hooks';
import { rackHeightM } from '../levels';
import { useWorldUi } from '../ui-store';
import { rackTemps, tempColour, ZONE_COLOUR } from '../overlays';
import { PLANT_COLOUR, plantState } from '../plant';
import { Label } from './Label';
import { floorTexture } from './textures';

type RoomData = Site['rooms'][number];

const WALL_H = 3.4;
const WALL_T = 0.2;

function FlatArea(props: {
  x: number;
  y: number;
  z: number;
  w: number;
  d: number;
  colour: string;
  opacity: number;
}) {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[props.x, props.y, props.z]}>
      <planeGeometry args={[props.w, props.d]} />
      <meshBasicMaterial
        color={props.colour}
        transparent
        opacity={props.opacity}
        depthWrite={false}
      />
    </mesh>
  );
}

export function Room({ room }: { room: RoomData }) {
  const tiles = useMemo(() => {
    const t = floorTexture().clone();
    t.wrapS = RepeatWrapping;
    t.wrapT = RepeatWrapping;
    t.repeat.set(room.w / 0.6, room.d / 0.6);
    t.needsUpdate = true;
    return t;
  }, [room]);
  const { x, z, w, d } = room;
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[x, 0, z]}>
        <planeGeometry args={[w, d]} />
        <meshLambertMaterial map={tiles} />
      </mesh>
      {[
        { p: [x, WALL_H / 2, z - d / 2] as const, s: [w, WALL_H, WALL_T] as const },
        { p: [x, WALL_H / 2, z + d / 2] as const, s: [w, WALL_H, WALL_T] as const },
        { p: [x - w / 2, WALL_H / 2, z] as const, s: [WALL_T, WALL_H, d] as const },
        { p: [x + w / 2, WALL_H / 2, z] as const, s: [WALL_T, WALL_H, d] as const },
      ].map((wall, i) => (
        <mesh key={i} position={[...wall.p]}>
          <boxGeometry args={[...wall.s]} />
          <meshLambertMaterial color="#dfe3e8" />
        </mesh>
      ))}
      {room.coldAisles.map((a, i) => (
        <group key={`c${i}`}>
          <FlatArea {...a} y={0.004} colour="#3a86e0" opacity={0.28} />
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
          <FlatArea {...a} y={0.004} colour="#e0573a" opacity={0.28} />
          <Label
            text="HOT AISLE"
            position={[a.x + a.w / 2 + 1.3, 0.01, a.z]}
            height={0.45}
            facing="up"
            colour="#b23a1f"
          />
        </group>
      ))}
      {room.shelf && (
        <>
          <mesh position={[room.shelf.x, 0.9, room.shelf.z]}>
            <boxGeometry args={[2, 1.8, 0.5]} />
            <meshLambertMaterial color="#8a6f4a" />
          </mesh>
          <Label
            text="STOCK"
            position={[room.shelf.x, 1.82, room.shelf.z]}
            height={0.35}
            facing="up"
          />
        </>
      )}
      {(room.props ?? []).map((p, i) => (
        <group key={`p${i}`}>
          <mesh position={[p.x, p.h / 2, p.z]}>
            <boxGeometry args={[p.w, p.h, p.d]} />
            <meshLambertMaterial color={p.colour} />
          </mesh>
          {p.label && (
            <Label
              text={p.label}
              position={[p.x, p.h + 0.02, p.z]}
              height={Math.min(0.4, p.d * 0.5)}
              facing="up"
            />
          )}
        </group>
      ))}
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

/** Label text size that fits a block of this width. */
const fitText = (text: string, w: number, d: number) =>
  Math.max(0.16, Math.min(0.42, d * 0.5, (w * 1.25) / Math.max(4, text.length) / 0.6));

export function Points({ session, room }: { session: GameSession; room: string }) {
  useGame((s) => s.rev);
  return (
    <group>
      {session.points
        .filter((p) => p.room === room)
        .map((p) => {
          const done = session.pointDone(p);
          const text = p.hidden && !done ? '?' : done ? `✓ ${p.name}` : p.name;
          const colour = done ? '#2f8f5b' : p.colour;
          const top = p.h ?? 0.01;
          return (
            <group key={p.id}>
              {p.h ? (
                <mesh position={[p.x, p.h / 2, p.z]}>
                  <boxGeometry args={[p.w, p.h, p.d]} />
                  <meshLambertMaterial color={colour} />
                </mesh>
              ) : (
                <FlatArea
                  x={p.x}
                  y={0.008}
                  z={p.z}
                  w={p.w}
                  d={p.d}
                  colour={colour}
                  opacity={0.85}
                />
              )}
              <Label
                text={text}
                position={[p.x, top + 0.02, p.z]}
                height={text === '?' ? 0.9 : fitText(text, p.w, p.d)}
                facing="up"
              />
            </group>
          );
        })}
    </group>
  );
}

export function Plant({ session, room }: { session: GameSession; room: string }) {
  useGame((s) => s.rev);
  const units = (session.site.plant ?? []).filter((u) => u.room === room);
  return (
    <group>
      {units.map((u, i) => {
        const state = plantState(session, u);
        const next = units[i + 1];
        return (
          <group key={u.id}>
            {next && next.z === u.z && (
              <FlatArea
                x={(u.x + next.x) / 2}
                y={0.006}
                z={u.z}
                w={Math.abs(next.x - u.x)}
                d={0.18}
                colour="#5d6670"
                opacity={0.9}
              />
            )}
            <mesh position={[u.x, u.h / 2, u.z]}>
              <boxGeometry args={[u.w, u.h, u.d]} />
              <meshLambertMaterial color={PLANT_COLOUR[state.tone]} />
            </mesh>
            <Label
              text={u.name}
              position={[u.x, u.h + 0.02, u.z]}
              height={fitText(u.name, u.w, u.d)}
              facing="up"
            />
          </group>
        );
      })}
    </group>
  );
}

/** Rack intake and exhaust temperatures: colour plus a number, so colour is never alone. */
function AirOverlay({ session }: { session: GameSession }) {
  const invalidate = useThree((s) => s.invalidate);
  // The clock moves the temperatures; redraw only when a shown number changes.
  const shown = useGame(() =>
    rackTemps(session)
      .map((r) => `${r.rack}:${r.inlet}:${r.exhaust}`)
      .join('|'),
  );
  useEffect(() => {
    invalidate();
  }, [shown, invalidate]);
  return (
    <group>
      {rackTemps(session).map((t) => {
        const r = session.site.layout.racks[t.rack];
        if (!r) return null;
        const y = rackHeightM(r) + 0.16;
        return (
          <group key={t.rack}>
            {(
              [
                [t.inlet, r.z + r.depthM / 2 + 0.45],
                [t.exhaust, r.z - r.depthM / 2 - 0.45],
              ] as const
            ).map(([temp, z]) => (
              <group key={z}>
                <FlatArea
                  x={r.x}
                  y={y}
                  z={z}
                  w={r.widthM - 0.04}
                  d={0.8}
                  colour={tempColour(temp)}
                  opacity={0.92}
                />
                <Label
                  text={`${temp}°`}
                  position={[r.x, y + 0.01, z]}
                  height={0.3}
                  facing="up"
                  colour="#0b1220"
                />
              </group>
            ))}
          </group>
        );
      })}
    </group>
  );
}

function ZonesOverlay({ site, room }: { site: Site; room: string | null }) {
  const zones = (site.zones ?? []).filter((z) => z.room === room);
  // Above the buildings on the site map, and just above the floor in a room.
  const y = room === null ? 9.5 : 0.02;
  return (
    <group>
      {zones.map((z) => (
        <group key={z.name}>
          <FlatArea
            x={z.x}
            y={y}
            z={z.z}
            w={z.w}
            d={z.d}
            colour={ZONE_COLOUR[z.level]}
            opacity={0.45}
          />
          <Label
            text={z.name}
            position={[z.x, y + 0.05, z.z + z.d / 2 - Math.min(1, z.d / 8)]}
            height={Math.min(z.d / 6, (z.w * 1.4) / z.name.length)}
            facing="up"
            colour="#0b1220"
          />
        </group>
      ))}
    </group>
  );
}

export function Overlays({ session, room }: { session: GameSession; room: string | null }) {
  const overlay = useWorldUi((s) => s.overlay);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    invalidate();
  }, [overlay, invalidate]);
  if (overlay === 'zones') return <ZonesOverlay site={session.site} room={room} />;
  if (overlay === 'air' && room !== null) return <AirOverlay session={session} />;
  return null;
}
