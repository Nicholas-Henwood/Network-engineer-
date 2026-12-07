/**
 * Space the HUD takes at each edge, which the camera keeps content clear of: the top bar, the
 * hand bar at the bottom and the column of view controls in the bottom-left corner. In landscape
 * the controls take a strip down the left; in portrait, where width is scarce, they take a
 * strip across the bottom instead.
 */
export const HUD_TOP_PX = 56;
export const HUD_BOTTOM_PX = 56;
export const HUD_CONTROLS_W_PX = 56;
export const HUD_CONTROLS_H_PX = 4 * 44 + 3 * 8 + 16;

export function hudInsets(
  w: number,
  h: number,
): { insetTop: number; insetBottom: number; insetLeft: number; insetRight: number } {
  const portrait = h > w;
  return {
    insetTop: HUD_TOP_PX,
    insetBottom: portrait ? Math.max(HUD_BOTTOM_PX, HUD_CONTROLS_H_PX) : HUD_BOTTOM_PX,
    insetLeft: portrait ? 0 : HUD_CONTROLS_W_PX,
    insetRight: 0,
  };
}
