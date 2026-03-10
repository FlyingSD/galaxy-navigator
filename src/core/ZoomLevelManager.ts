export type ZoomLevel = 0 | 1 | 2 | 3 | 4;

// Distance thresholds with hysteresis to prevent flickering
// Galaxy thresholds: distance from origin
// Planet thresholds: distance from selected planet
const THRESHOLDS = {
  galaxyToConstellation: 300,
  constellationToGalaxy: 400,
  constellationToSystem: 120,
  systemToConstellation: 160,
  systemToApproach: 80,
  approachToSystem: 100,
  approachToPlanet: 8,
  planetToApproach: 12,
} as const;

// Near/far planes per zoom level
export const CAMERA_PLANES: Record<ZoomLevel, { near: number; far: number }> = {
  0: { near: 1, far: 3000 },
  1: { near: 0.5, far: 1500 },
  2: { near: 0.1, far: 500 },
  3: { near: 0.05, far: 200 },
  4: { near: 0.01, far: 50 },
};

/** Compute galaxy-level zoom (L0/L1/L2) based on distance from origin */
export function computeGalaxyZoom(distanceFromOrigin: number, currentLevel: ZoomLevel): ZoomLevel {
  switch (currentLevel) {
    case 0:
      if (distanceFromOrigin < THRESHOLDS.galaxyToConstellation) return 1;
      return 0;

    case 1:
      if (distanceFromOrigin > THRESHOLDS.constellationToGalaxy) return 0;
      if (distanceFromOrigin < THRESHOLDS.constellationToSystem) return 2;
      return 1;

    case 2:
      if (distanceFromOrigin > THRESHOLDS.systemToConstellation) return 1;
      return 2;

    default:
      return currentLevel;
  }
}

/** Compute planet-level zoom (L2/L3/L4) based on distance from planet */
export function computePlanetZoom(distanceFromPlanet: number, currentLevel: ZoomLevel): ZoomLevel {
  switch (currentLevel) {
    case 2:
      if (distanceFromPlanet < THRESHOLDS.systemToApproach) return 3;
      return 2;

    case 3:
      if (distanceFromPlanet > THRESHOLDS.approachToSystem) return 2;
      if (distanceFromPlanet < THRESHOLDS.approachToPlanet) return 4;
      return 3;

    case 4:
      if (distanceFromPlanet > THRESHOLDS.planetToApproach) return 3;
      return 4;

    default:
      return currentLevel;
  }
}
