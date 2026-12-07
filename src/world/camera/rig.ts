/**
 * The camera rig: one orthographic camera with a pose per navigation level, animated moves
 * between levels (a cut when reduced motion is on), and pan and zoom within limits.
 * Pure TypeScript; the React side copies `cam` and `distance` onto the three.js camera.
 */
import {
  clampCam,
  easeInOut,
  focusOn,
  panBy,
  poseFor,
  quatFromView,
  safeCentre,
  slerp,
  viewFromQuat,
  zoomAt,
  type Cam,
  type Frame,
  type Viewport,
} from './math';

interface Anim {
  from: Cam;
  to: Cam;
  fromDist: number;
  toDist: number;
  start: number;
  duration: number;
}

export const TRANSITION_MS = 450;

export class CameraRig {
  cam: Cam;
  distance: number;
  frame: Frame | null = null;
  vp: Viewport = { w: 1, h: 1, insetTop: 0, insetBottom: 0, insetLeft: 0, insetRight: 0 };
  reducedMotion = false;
  private anim: Anim | null = null;
  private readonly listeners = new Set<() => void>();
  /** Increments whenever the view changes; the target layer re-projects on change. */
  version = 0;

  constructor(now: () => number = () => performance.now()) {
    this.now = now;
    this.cam = {
      target: { x: 0, y: 0, z: 0 },
      dir: { x: 0, y: -1, z: 0 },
      up: { x: 0, y: 0, z: -1 },
      zoom: 10,
    };
    this.distance = 50;
  }

  private readonly now: () => number;

  get animating(): boolean {
    return this.anim !== null;
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(): void {
    this.version += 1;
    for (const fn of this.listeners) fn();
  }

  setViewport(vp: Viewport): void {
    const a = this.vp;
    const changed =
      vp.w !== a.w ||
      vp.h !== a.h ||
      vp.insetTop !== a.insetTop ||
      vp.insetBottom !== a.insetBottom ||
      vp.insetLeft !== a.insetLeft ||
      vp.insetRight !== a.insetRight;
    if (!changed) return;
    const first = this.vp.w <= 1;
    this.vp = vp;
    if (this.frame) {
      if (first) this.cam = poseFor(this.frame, vp);
      else this.cam = clampCam(this.cam, this.frame, vp);
    }
    this.emit();
  }

  /** Move to a level's frame. */
  goTo(frame: Frame, animate = true): void {
    const to = poseFor(frame, this.vp);
    this.frame = frame;
    if (!animate || this.reducedMotion || this.vp.w <= 1) {
      this.anim = null;
      this.cam = to;
      this.distance = frame.distance;
    } else {
      this.anim = {
        from: this.cam,
        to,
        fromDist: this.distance,
        toDist: frame.distance,
        start: this.now(),
        duration: TRANSITION_MS,
      };
    }
    this.emit();
  }

  /** Advance any animation. Returns true while still animating. */
  step(): boolean {
    const a = this.anim;
    if (!a) return false;
    const t = Math.min(1, (this.now() - a.start) / a.duration);
    const k = easeInOut(t);
    const q = slerp(quatFromView(a.from.dir, a.from.up), quatFromView(a.to.dir, a.to.up), k);
    const { dir, up } = viewFromQuat(q);
    const lerp = (x: number, y: number) => x + (y - x) * k;
    this.cam = {
      target: {
        x: lerp(a.from.target.x, a.to.target.x),
        y: lerp(a.from.target.y, a.to.target.y),
        z: lerp(a.from.target.z, a.to.target.z),
      },
      dir,
      up,
      zoom: Math.exp(lerp(Math.log(a.from.zoom), Math.log(a.to.zoom))),
    };
    this.distance = lerp(a.fromDist, a.toDist);
    if (t >= 1) {
      this.cam = a.to;
      this.distance = a.toDist;
      this.anim = null;
    }
    this.emit();
    return this.anim !== null;
  }

  private settle(next: Cam): void {
    if (this.anim || !this.frame) return;
    this.cam = clampCam(next, this.frame, this.vp);
    this.emit();
  }

  pan(dxPx: number, dyPx: number): void {
    this.settle(panBy(this.cam, dxPx, dyPx));
  }

  zoomAt(factor: number, px: number, py: number): void {
    this.settle(zoomAt(this.cam, factor, px, py, this.vp));
  }

  zoomBy(factor: number): void {
    const c = safeCentre(this.vp);
    this.zoomAt(factor, c.x, c.y);
  }

  /** Centre on a world point at (at least) a zoom, animated unless reduced motion. */
  focus(p: { x: number; y: number; z: number }, zoom: number): void {
    if (!this.frame) return;
    const to = clampCam(focusOn(this.cam, p, zoom, this.vp), this.frame, this.vp);
    if (this.reducedMotion) {
      this.cam = to;
    } else {
      this.anim = {
        from: this.cam,
        to,
        fromDist: this.distance,
        toDist: this.distance,
        start: this.now(),
        duration: 300,
      };
    }
    this.emit();
  }

  /** Back to the level's starting view. */
  reset(): void {
    if (this.frame) this.goTo(this.frame, true);
  }
}
