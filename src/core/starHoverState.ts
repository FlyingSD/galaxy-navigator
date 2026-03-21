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
  /** The star currently under the cursor (null if no hover). Independent from selected. */
  hovered: null as StarPosition | null,
  hoveredScreenX: 0,
  hoveredScreenY: 0,
  /** Star locked by single click — stays highlighted until ESC or another click. */
  selected: null as StarPosition | null,
  /** Screen position of selected star. */
  selectedScreenX: 0,
  selectedScreenY: 0,
  /** Increments on select/deselect — lets info card detect changes. */
  selectVersion: 0,
};
