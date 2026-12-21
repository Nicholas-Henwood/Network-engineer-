/**
 * Space the HUD takes at each edge, which the camera keeps content clear of: the top bar, the
 * hand bar at the bottom and the column of view controls in the bottom-left corner. In landscape
 * the controls take a strip down the left; in portrait, where width is scarce, they take a
 * strip across the bottom instead.
 */
// Sizes at the 16 px base; the HUD is sized in rem, so they grow with the interface scale.
export const HUD_TOP_PX = 56;
/** Below this width the current level gets its own row under the top bar (see the HUD). */
export const NARROW_PX = 520;
export const HUD_CRUMB_ROW_PX = 34;
export const HUD_BOTTOM_PX = 56;
export const HUD_CONTROLS_W_PX = 56;
export const HUD_CONTROLS_H_PX = 4 * 44 + 3 * 8 + 16;

export function hudInsets(
  w: number,
  h: number,
  scale = 1,
): { insetTop: number; insetBottom: number; insetLeft: number; insetRight: number } {
  const portrait = h > w;
  const s = (px: number) => Math.round(px * scale);
  return {
    insetTop: s(HUD_TOP_PX + (w < NARROW_PX ? HUD_CRUMB_ROW_PX : 0)),
    insetBottom: s(portrait ? Math.max(HUD_BOTTOM_PX, HUD_CONTROLS_H_PX) : HUD_BOTTOM_PX),
    insetLeft: portrait ? 0 : s(HUD_CONTROLS_W_PX),
    insetRight: 0,
  };
}
