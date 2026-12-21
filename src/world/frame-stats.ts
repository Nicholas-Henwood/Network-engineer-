/**
 * Frames actually drawn, for the developer fps readout and the idle-frames check, plus three.js's
 * own counts of geometries and textures in GPU memory (read by the performance run).
 */
export const frameStats = { frames: 0, geometries: 0, textures: 0, calls: 0 };

/**
 * Main-thread time of each drawn frame in ms, from the first frame callback to the end of the
 * render call. This is the work the page does per frame; the GPU then finishes the frame on its
 * own. Kept to the last 1000 frames; the performance run takes and clears it.
 */
export const frameWork: number[] = [];

export function recordFrameWork(ms: number): void {
  frameWork.push(ms);
  if (frameWork.length > 1000) frameWork.splice(0, frameWork.length - 1000);
}

export function takeFrameWork(): number[] {
  return frameWork.splice(0, frameWork.length);
}
