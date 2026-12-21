/**
 * The 2.5D world: one R3F canvas with on-demand rendering, the camera rig, and the DOM
 * target layer on top that takes all pointer, keyboard and screen-reader input.
 */
import { addAfterEffect, Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { OrthographicCamera } from 'three';
import { effectivePreset, reducedMotion, renderSettings } from '../game/mode';
import {
  useDeviceEnv,
  useGame,
  useMinTarget,
  useMode,
  useSystemReducedMotion,
  useUiScale,
} from '../ui/hooks';
import { frameFor } from './levels';
import { Scene } from './scene/Scene';
import { InputSurface } from './input/InputSurface';
import { rig, worldUi } from './ui-store';
import { frameStats, recordFrameWork } from './frame-stats';
import { hudInsets } from './hud-insets';

function CameraSync({ maxFps }: { maxFps: number }) {
  const invalidate = useThree((s) => s.invalidate);

  useEffect(() => {
    let last = 0;
    let pending: number | null = null;
    const gap = 1000 / maxFps;
    const unsub = rig.subscribe(() => {
      const now = performance.now();
      if (now - last >= gap) {
        last = now;
        invalidate();
      } else if (pending === null) {
        pending = window.setTimeout(
          () => {
            pending = null;
            last = performance.now();
            invalidate();
          },
          gap - (now - last),
        );
      }
    });
    invalidate();
    return () => {
      unsub();
      if (pending !== null) window.clearTimeout(pending);
    };
  }, [invalidate, maxFps]);

  useFrame((state) => {
    if (rig.animating) rig.step();
    const camera = state.camera as OrthographicCamera;
    const c = rig.cam;
    camera.zoom = c.zoom;
    camera.up.set(c.up.x, c.up.y, c.up.z);
    camera.position.set(
      c.target.x - c.dir.x * rig.distance,
      c.target.y - c.dir.y * rig.distance,
      c.target.z - c.dir.z * rig.distance,
    );
    camera.near = 0.005;
    camera.far = rig.distance + 400;
    camera.lookAt(c.target.x, c.target.y, c.target.z);
    camera.updateProjectionMatrix();
    if (worldUi.getState().animating !== rig.animating)
      worldUi.setState({ animating: rig.animating });
  });
  return null;
}

/** Redraw when the game changes (LEDs, cables, devices). */
function InvalidateOnChange() {
  const invalidate = useThree((s) => s.invalidate);
  const rev = useGame((s) => s.rev);
  useEffect(() => {
    invalidate();
  }, [rev, invalidate]);
  return null;
}

/** Count drawn frames, for the developer fps readout and the idle-frames check. */
function FrameCounter() {
  const start = useRef(0);
  // Runs before every other frame callback, so the time covers the whole frame.
  useFrame(() => {
    start.current = performance.now();
  }, -1000);
  useEffect(
    () =>
      addAfterEffect(() => {
        if (start.current) recordFrameWork(performance.now() - start.current);
        start.current = 0;
      }),
    [],
  );
  useFrame(({ gl }) => {
    frameStats.frames += 1;
    frameStats.geometries = gl.info.memory.geometries;
    frameStats.textures = gl.info.memory.textures;
    frameStats.calls = gl.info.render.calls;
  });
  return null;
}

export function World() {
  const container = useRef<HTMLDivElement>(null);
  const session = useGame((s) => s.session);
  const nav = useGame((s) => s.nav);
  const settings = useGame((s) => s.settings);
  const mode = useMode();
  const env = useDeviceEnv();
  const minPx = useMinTarget();
  const uiScale = useUiScale();
  const systemReduced = useSystemReducedMotion();
  const preset = effectivePreset(settings, mode);
  const rs = renderSettings(preset, mode, window.devicePixelRatio || 1);
  const [hidden, setHidden] = useState(document.visibilityState === 'hidden');
  const level = nav[nav.length - 1];
  const firstFrame = useRef(true);

  const reduce = reducedMotion(settings, systemReduced);
  useEffect(() => {
    rig.reducedMotion = reduce;
  }, [reduce]);

  // Track the viewport.
  useLayoutEffect(() => {
    const el = container.current;
    if (!el) return;
    const update = () => {
      rig.setViewport({
        w: el.clientWidth,
        h: el.clientHeight,
        ...hudInsets(el.clientWidth, el.clientHeight, uiScale),
      });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => {
      ro.disconnect();
    };
  }, [env.width, env.height, uiScale]);

  // Move the camera when the level changes.
  const levelKey = JSON.stringify(level);
  useEffect(() => {
    if (!session || !level) return;
    const frame = frameFor(level, session.site, session.engine);
    if (!frame) return;
    rig.goTo(frame, !firstFrame.current);
    firstFrame.current = false;
    worldUi.setState({ info: null, panel: null, point: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [levelKey, session]);

  // Pause rendering while the tab is hidden.
  useEffect(() => {
    const on = () => {
      setHidden(document.visibilityState === 'hidden');
    };
    document.addEventListener('visibilitychange', on);
    return () => {
      document.removeEventListener('visibilitychange', on);
    };
  }, []);

  if (!session) return null;
  return (
    <div
      ref={container}
      className="absolute inset-0 overflow-hidden bg-[#0b1220]"
      data-testid="world"
    >
      <Canvas
        key={rs.antialias ? 'aa' : 'no-aa'}
        orthographic
        frameloop={hidden ? 'never' : 'demand'}
        dpr={rs.dpr}
        gl={{
          antialias: rs.antialias,
          powerPreference: 'high-performance',
          preserveDrawingBuffer: __E2E__,
        }}
        camera={{ zoom: 10, position: [0, 50, 0], near: 0.005, far: 500 }}
        style={{ position: 'absolute', inset: 0 }}
        aria-hidden="true"
      >
        <color attach="background" args={['#0b1220']} />
        <CameraSync maxFps={rs.maxFps} />
        <InvalidateOnChange />
        <FrameCounter />
        <Scene />
      </Canvas>
      <InputSurface minPx={minPx} />
    </div>
  );
}
