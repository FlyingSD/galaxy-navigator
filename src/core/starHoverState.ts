import type { StarPosition } from './starPositions';

/** Module-level mutable hover state — written by StarInteraction, read by StarTooltip.
 *  No Zustand = no React re-renders on mouse movement. */
export const starHoverState = {
  active: false,
  star: null as StarPosition | null,
  screenX: 0,
  screenY: 0,
  /** Increments on every hover change — lets consumers detect updates cheaply. */
  version: 0,
};
