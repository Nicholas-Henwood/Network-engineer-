import { describe, expect, it } from 'vitest';
import {
  clampCam,
  fitZoom,
  poseFor,
  project,
  quatFromView,
  slerp,
  unproject,
  v,
  viewFromQuat,
  zoomAt,
  type Frame,
} from './math';
import { CameraRig } from './rig';

const rackFront: Frame = {
  center: v(0, 1, 0.6),
  dir: v(0, 0, -1),
  up: v(0, 1, 0),
  width: 0.9,
  height: 2.1,
  panW: 0.55,
  panH: 1.1,
  maxZoom: 4500,
  distance: 0.35,
};
const vp = { w: 844, h: 390, insetTop: 0, insetBottom: 0, insetLeft: 0, insetRight: 0 };

const close = (a: number, b: number) => expect(a).toBeCloseTo(b, 6);

describe('camera maths', () => {
  it('fits a frame to the viewport', () => {
    close(fitZoom(rackFront, vp), (390 * 0.92) / 2.1);
    const cam = poseFor(rackFront, vp);
    const c = project(cam, rackFront.center, vp);
    close(c.x, 422);
    close(c.y, 195);
  });

  it('centres between HUD bars', () => {
    const withHud = { ...vp, insetTop: 60, insetBottom: 20 };
    const cam = poseFor(rackFront, withHud);
    const c = project(cam, rackFront.center, withHud);
    close(c.y, (60 + 390 - 20) / 2);
  });

  it('round-trips project and unproject', () => {
    const cam = poseFor(rackFront, vp);
    const p = unproject(cam, 100, 50, vp);
    const s = project(cam, p, vp);
    close(s.x, 100);
    close(s.y, 50);
  });

  it('keeps the point under the cursor fixed when zooming', () => {
    const cam = poseFor(rackFront, vp);
    const before = unproject(cam, 600, 100, vp);
    const zoomed = zoomAt(cam, 3, 600, 100, vp);
    const after = project(zoomed, before, vp);
    close(after.x, 600);
    close(after.y, 100);
  });

  it('limits zoom and panning', () => {
    const cam = poseFor(rackFront, vp);
    const far = clampCam({ ...cam, zoom: 99999, target: v(50, 50, 0.6) }, rackFront, vp);
    expect(far.zoom).toBe(4500);
    expect(Math.abs(far.target.x)).toBeLessThanOrEqual(0.55);
    const small = clampCam({ ...cam, zoom: 1 }, rackFront, vp);
    expect(small.zoom).toBeGreaterThan(100);
  });

  it('turns a half-turn around the vertical axis when flipping', () => {
    const a = quatFromView(v(0, 0, -1), v(0, 1, 0));
    const b = quatFromView(v(0, 0, 1), v(0, 1, 0));
    const mid = viewFromQuat(slerp(a, b, 0.5));
    close(mid.up.y, 1);
    close(Math.abs(mid.dir.x), 1);
    const end = viewFromQuat(slerp(a, b, 1));
    close(end.dir.z, 1);
  });

  it('tilts from top-down to side-on', () => {
    const top = quatFromView(v(0, -1, 0), v(0, 0, -1));
    const side = quatFromView(v(0, 0, -1), v(0, 1, 0));
    const r = viewFromQuat(top);
    close(r.dir.y, -1);
    close(r.up.z, -1);
    const end = viewFromQuat(slerp(top, side, 1));
    close(end.dir.z, -1);
    close(end.up.y, 1);
  });
});

describe('camera rig', () => {
  it('animates to a new level and settles exactly on its pose', () => {
    let t = 0;
    const rig = new CameraRig(() => t);
    rig.setViewport(vp);
    rig.goTo(rackFront, false);
    const flipped: Frame = { ...rackFront, center: v(0, 1, -0.6), dir: v(0, 0, 1) };
    rig.goTo(flipped, true);
    expect(rig.animating).toBe(true);
    t = 200;
    expect(rig.step()).toBe(true);
    t = 1000;
    expect(rig.step()).toBe(false);
    expect(rig.cam).toEqual(poseFor(flipped, vp));
  });

  it('cuts instead of animating with reduced motion', () => {
    const rig = new CameraRig(() => 0);
    rig.setViewport(vp);
    rig.reducedMotion = true;
    rig.goTo(rackFront, true);
    expect(rig.animating).toBe(false);
  });

  it('notifies listeners on pan and zoom', () => {
    const rig = new CameraRig(() => 0);
    rig.setViewport(vp);
    rig.goTo(rackFront, false);
    let n = 0;
    rig.subscribe(() => n++);
    rig.zoomBy(2);
    rig.pan(10, 0);
    expect(n).toBe(2);
  });
});
