/**
 * Orthographic camera maths for the 2.5D views. Pure functions, no three.js, so they can be
 * unit-tested and shared by the camera rig, the target layer and the input controller.
 *
 * A camera looks along `dir` with `up` as screen-up; `right = dir × up` is screen-right.
 * `zoom` is CSS pixels per metre.
 */
import type { Vec3 } from '../../engine';

export interface Cam {
  target: Vec3;
  dir: Vec3;
  up: Vec3;
  zoom: number;
}

export interface Frame {
  /** Point the view centres on. */
  center: Vec3;
  dir: Vec3;
  up: Vec3;
  /** World size to fit on screen (along right and up). */
  width: number;
  height: number;
  /** How far the view may pan from the centre (half extents, along right and up). */
  panW: number;
  panH: number;
  /** Most pixels per metre allowed. */
  maxZoom: number;
  /** How far in front of the target the camera sits (anything closer is clipped away). */
  distance: number;
}

export interface Viewport {
  w: number;
  h: number;
  /** Space taken by HUD bars and controls, so fitting and focusing leave room for them. */
  insetTop: number;
  insetBottom: number;
  insetLeft: number;
  insetRight: number;
}

/** The part of the viewport not covered by the HUD. */
export function safeSize(vp: Viewport): { w: number; h: number } {
  return {
    w: Math.max(1, vp.w - vp.insetLeft - vp.insetRight),
    h: Math.max(1, vp.h - vp.insetTop - vp.insetBottom),
  };
}

export const v = (x: number, y: number, z: number): Vec3 => ({ x, y, z });
export const add = (a: Vec3, b: Vec3): Vec3 => v(a.x + b.x, a.y + b.y, a.z + b.z);
export const sub = (a: Vec3, b: Vec3): Vec3 => v(a.x - b.x, a.y - b.y, a.z - b.z);
export const scale = (a: Vec3, s: number): Vec3 => v(a.x * s, a.y * s, a.z * s);
export const dot = (a: Vec3, b: Vec3): number => a.x * b.x + a.y * b.y + a.z * b.z;
export const cross = (a: Vec3, b: Vec3): Vec3 =>
  v(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);

export function rightOf(cam: Pick<Cam, 'dir' | 'up'>): Vec3 {
  return cross(cam.dir, cam.up);
}

export function fitZoom(frame: Frame, vp: Viewport, margin = 0.92): number {
  const { w, h } = safeSize(vp);
  return Math.min((w * margin) / frame.width, (h * margin) / frame.height);
}

/** The lowest zoom allowed in a frame: a little below "fit". */
export function minZoom(frame: Frame, vp: Viewport): number {
  return fitZoom(frame, vp) * 0.8;
}

/** Screen-space offset of the visible area's centre from the viewport's centre. */
function insetShift(vp: Viewport): { x: number; y: number } {
  return { x: (vp.insetLeft - vp.insetRight) / 2, y: (vp.insetTop - vp.insetBottom) / 2 };
}

/** Where the camera must aim so that `p` sits in the middle of the area the HUD leaves free. */
export function aimFor(p: Vec3, dir: Vec3, up: Vec3, zoom: number, vp: Viewport): Vec3 {
  const s = insetShift(vp);
  const right = cross(dir, up);
  return add(p, add(scale(up, s.y / zoom), scale(right, -s.x / zoom)));
}

/** The screen point at the middle of the area the HUD leaves free. */
export function safeCentre(vp: Viewport): { x: number; y: number } {
  const s = insetShift(vp);
  return { x: vp.w / 2 + s.x, y: vp.h / 2 + s.y };
}

export function poseFor(frame: Frame, vp: Viewport): Cam {
  const zoom = Math.min(fitZoom(frame, vp), frame.maxZoom);
  const target = aimFor(frame.center, frame.dir, frame.up, zoom, vp);
  return { target, dir: frame.dir, up: frame.up, zoom };
}

/** Keep zoom within limits and the view within the frame's pan area. */
export function clampCam(cam: Cam, frame: Frame, vp: Viewport): Cam {
  const zoom = Math.min(frame.maxZoom, Math.max(minZoom(frame, vp), cam.zoom));
  const right = rightOf(cam);
  const rel = sub(cam.target, frame.center);
  const safe = safeSize(vp);
  const halfW = safe.w / 2 / zoom;
  const halfH = safe.h / 2 / zoom;
  const limitX = Math.max(0, frame.panW - halfW);
  const limitY = Math.max(0, frame.panH - halfH);
  const s = insetShift(vp);
  const sx = -s.x / zoom;
  const sy = s.y / zoom;
  const x = Math.min(limitX + sx, Math.max(-limitX + sx, dot(rel, right)));
  const y = Math.min(limitY + sy, Math.max(-limitY + sy, dot(rel, cam.up)));
  const depth = dot(rel, cam.dir);
  const target = add(
    frame.center,
    add(add(scale(right, x), scale(cam.up, y)), scale(cam.dir, depth)),
  );
  return { ...cam, zoom, target };
}

export function project(
  cam: Cam,
  p: Vec3,
  vp: Pick<Viewport, 'w' | 'h'>,
): { x: number; y: number } {
  const rel = sub(p, cam.target);
  return {
    x: vp.w / 2 + dot(rel, rightOf(cam)) * cam.zoom,
    y: vp.h / 2 - dot(rel, cam.up) * cam.zoom,
  };
}

/** The world point under a screen position, in the plane through the camera target. */
export function unproject(cam: Cam, px: number, py: number, vp: Pick<Viewport, 'w' | 'h'>): Vec3 {
  const dx = (px - vp.w / 2) / cam.zoom;
  const dy = (vp.h / 2 - py) / cam.zoom;
  return add(cam.target, add(scale(rightOf(cam), dx), scale(cam.up, dy)));
}

export function panBy(cam: Cam, dxPx: number, dyPx: number): Cam {
  const move = add(scale(rightOf(cam), -dxPx / cam.zoom), scale(cam.up, dyPx / cam.zoom));
  return { ...cam, target: add(cam.target, move) };
}

/** Zoom by a factor, keeping the world point under (px, py) where it is on screen. */
export function zoomAt(
  cam: Cam,
  factor: number,
  px: number,
  py: number,
  vp: Pick<Viewport, 'w' | 'h'>,
): Cam {
  const p = unproject(cam, px, py, vp);
  const zoom = cam.zoom * factor;
  const rel = sub(cam.target, p);
  const target = add(p, scale(rel, cam.zoom / zoom));
  return { ...cam, zoom, target };
}

/** Centre the view on a point at a given zoom (in the area the HUD leaves free, given a viewport). */
export function focusOn(cam: Cam, p: Vec3, zoom: number, vp?: Viewport): Cam {
  const depth = dot(sub(cam.target, p), cam.dir);
  const aim = vp ? aimFor(p, cam.dir, cam.up, zoom, vp) : p;
  return { ...cam, zoom, target: add(aim, scale(cam.dir, depth)) };
}

export function easeInOut(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

// ---------------------------------------------------------------------------
// Orientation interpolation (quaternions), for smooth turns between views.
// ---------------------------------------------------------------------------

export interface Quat {
  x: number;
  y: number;
  z: number;
  w: number;
}

function normalise(a: Vec3): Vec3 {
  const l = Math.hypot(a.x, a.y, a.z) || 1;
  return scale(a, 1 / l);
}

/** Quaternion for a camera basis: columns right, up, back (= -dir). */
export function quatFromView(dir: Vec3, up: Vec3): Quat {
  const r = normalise(cross(dir, up));
  const u = normalise(up);
  const b = scale(normalise(dir), -1);
  const m00 = r.x,
    m01 = u.x,
    m02 = b.x;
  const m10 = r.y,
    m11 = u.y,
    m12 = b.y;
  const m20 = r.z,
    m21 = u.z,
    m22 = b.z;
  const trace = m00 + m11 + m22;
  if (trace > 0) {
    const s = 0.5 / Math.sqrt(trace + 1);
    return { w: 0.25 / s, x: (m21 - m12) * s, y: (m02 - m20) * s, z: (m10 - m01) * s };
  }
  if (m00 > m11 && m00 > m22) {
    const s = 2 * Math.sqrt(1 + m00 - m11 - m22);
    return { w: (m21 - m12) / s, x: 0.25 * s, y: (m01 + m10) / s, z: (m02 + m20) / s };
  }
  if (m11 > m22) {
    const s = 2 * Math.sqrt(1 + m11 - m00 - m22);
    return { w: (m02 - m20) / s, x: (m01 + m10) / s, y: 0.25 * s, z: (m12 + m21) / s };
  }
  const s = 2 * Math.sqrt(1 + m22 - m00 - m11);
  return { w: (m10 - m01) / s, x: (m02 + m20) / s, y: (m12 + m21) / s, z: 0.25 * s };
}

function rotate(q: Quat, p: Vec3): Vec3 {
  // p' = q p q*
  const ix = q.w * p.x + q.y * p.z - q.z * p.y;
  const iy = q.w * p.y + q.z * p.x - q.x * p.z;
  const iz = q.w * p.z + q.x * p.y - q.y * p.x;
  const iw = -q.x * p.x - q.y * p.y - q.z * p.z;
  return v(
    ix * q.w + iw * -q.x + iy * -q.z - iz * -q.y,
    iy * q.w + iw * -q.y + iz * -q.x - ix * -q.z,
    iz * q.w + iw * -q.z + ix * -q.y - iy * -q.x,
  );
}

export function viewFromQuat(q: Quat): { dir: Vec3; up: Vec3 } {
  return { dir: normalise(rotate(q, v(0, 0, -1))), up: normalise(rotate(q, v(0, 1, 0))) };
}

export function slerp(a: Quat, b: Quat, t: number): Quat {
  let bx = b.x,
    by = b.y,
    bz = b.z,
    bw = b.w;
  let cos = a.x * bx + a.y * by + a.z * bz + a.w * bw;
  if (cos < 0) {
    cos = -cos;
    bx = -bx;
    by = -by;
    bz = -bz;
    bw = -bw;
  }
  if (cos > 0.9995) {
    const q = {
      x: a.x + (bx - a.x) * t,
      y: a.y + (by - a.y) * t,
      z: a.z + (bz - a.z) * t,
      w: a.w + (bw - a.w) * t,
    };
    const l = Math.hypot(q.x, q.y, q.z, q.w);
    return { x: q.x / l, y: q.y / l, z: q.z / l, w: q.w / l };
  }
  const theta = Math.acos(cos);
  const sin = Math.sin(theta);
  const wa = Math.sin((1 - t) * theta) / sin;
  const wb = Math.sin(t * theta) / sin;
  return {
    x: a.x * wa + bx * wb,
    y: a.y * wa + by * wb,
    z: a.z * wa + bz * wb,
    w: a.w * wa + bw * wb,
  };
}
