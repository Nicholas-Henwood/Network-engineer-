/**
 * Transient view state for the 2.5D world: the info card, open panels, hover, focus and the
 * patch-drag line. Not saved. The camera rig lives here too, so HUD buttons can zoom.
 */
import { createStore } from 'zustand/vanilla';
import { useStore } from 'zustand';
import { CameraRig } from './camera/rig';
import type { ScreenTarget } from './targets/layout';
import type { ToolId } from '../game/state';
import type { Overlay } from './overlays';

export interface DragLine {
  fromId: string;
  x0: number;
  y0: number;
  x: number;
  y: number;
}

export interface WorldUi {
  /** Info card for a target, anchored at a screen point. */
  /** `hover`: opened by resting the mouse on a target, not by a tap or long-press. */
  info: { id: string; x: number; y: number; keyboard?: boolean; hover?: boolean } | null;
  panel: 'cart' | 'shelf' | null;
  /** The point whose question is open. */
  point: string | null;
  /** Floor-plan overlay. */
  overlay: Overlay;
  /** Cables and permanent links the packet tracer lights up. */
  lit: readonly string[];
  /** The tool panel open beside the view (tablet, laptop, certifier, label maker). */
  tool: ToolId | null;
  hoverId: string | null;
  focusId: string | null;
  drag: DragLine | null;
  /** Laid-out targets for the current view (updated when the camera settles). */
  laid: ScreenTarget[];
  animating: boolean;
}

export const worldUi = createStore<WorldUi>()(() => ({
  info: null,
  panel: null,
  point: null,
  overlay: 'none',
  lit: [],
  tool: null,
  hoverId: null,
  focusId: null,
  drag: null,
  laid: [],
  animating: false,
}));

export function useWorldUi<T>(selector: (s: WorldUi) => T): T {
  return useStore(worldUi, selector);
}

/** The one camera rig. */
export const rig = new CameraRig();

export function closeOverlays(): void {
  worldUi.setState({ info: null, panel: null, point: null, drag: null });
}
