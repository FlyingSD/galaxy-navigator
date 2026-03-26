/* ═══════════════════════════════════════════════════════════
   SingularityAxis — Type Definitions
   Stack: React 19 · TypeScript · Zustand v5
   ═══════════════════════════════════════════════════════════ */

/** Generic tree node fed into the axis. Map your celestial store to this. */
export interface AxisNode {
  id: string;
  label: string;
  icon?: string;
  type?: string;   // "planet" | "star" | "moon" | "mission" | "dso" | "constellation" ...
  group?: string;   // for categorical grouping (e.g. "З"=zodiac, "С"=northern, "Ю"=southern)
  desc?: string;
  children?: AxisNode[];
}

/** Callbacks fired to sync with 3D scene, Globe, Codex */
export interface AxisCallbacks {
  /** Item scrolled into lens focus (center of arc). Fire camera soft-look. */
  onScrollFocus?: (item: AxisNode, depth: number) => void;
  /** Explicit click on item. Fire Codex open + camera lock. */
  onItemClick?: (item: AxisNode, depth: number) => void;
  /** Drill into children. Fire camera fly-to + globe drill. */
  onDrillDown?: (item: AxisNode, depth: number) => void;
  /** Clicked faded parent ring (spatial undo). Fire camera pull-back. */
  onBackStep?: (depth: number) => void;
  /** Hover on root-level item. Fire scene preview dim. */
  onHoverPreview?: (id: string | null) => void;
}

/** Arc geometry tuning — override via props if needed */
export interface ArcConfig {
  baseRadius: number;
  shrinkFactor: number;
  angularGap: number;
  maxAngle: number;
  friction: number;
  snapK: number;
  wheelSens: number;
}

/** Depth-based color theme */
export interface DepthColor {
  accent: string;
  ring: string;
  text: string;
  dim: string;
}
