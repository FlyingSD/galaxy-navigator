export type ZoomLevel = 2 | 3 | 4;

// Distance thresholds with ±15% hysteresis to prevent flickering
const THRESHOLDS = {
  systemToApproach: 80,
  approachToSystem: 100,
  approachToPlanet: 8,
  planetToApproach: 12,
} as const;

// Near/far planes per zoom level
export const CAMERA_PLANES: Record<ZoomLevel, { near: number; far: number }> = {
  2: { near: 0.1, far: 500 },
  3: { near: 0.05, far: 200 },
  4: { near: 0.01, far: 50 },
};

export function computeZoomLevel(cameraDistance: number, currentLevel: ZoomLevel): ZoomLevel {
  switch (currentLevel) {
    case 2:
      if (cameraDistance < THRESHOLDS.systemToApproach) return 3;
      return 2;

    case 3:
      if (cameraDistance > THRESHOLDS.approachToSystem) return 2;
      if (cameraDistance < THRESHOLDS.approachToPlanet) return 4;
      return 3;

    case 4:
      if (cameraDistance > THRESHOLDS.planetToApproach) return 3;
      return 4;

    default:
      return 2;
  }
}
