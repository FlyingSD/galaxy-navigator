// Planet visual classifier — determines rendering approach per exoplanet
// Uses real NASA data (mass, radius, temperature, habitability) to classify
// All planet types use procedural shaders (gas → gasPlanet.glsl, rocky → rockyPlanet.glsl)
// Classification based on Fulton gap, Chen & Kipping (2017), and CJ generation logic (AGPLv3)

import type { Exoplanet } from '../data/starSystems';
import { createRng, randRange } from './seededRandom';

/**
 * Visual type determines which procedural shader to use.
 * - 'gasGiant': procedural cloud bands (gasPlanet shader) — Jupiter/Saturn analogs
 * - 'iceGiant': blue-tinted gas shader — Neptune/Uranus analogs
 * - 'miniNeptune': smaller gas envelope — sub-Neptune worlds (2-4 R⊕)
 * - 'rocky': procedural noise surface (rockyPlanet shader, type 0)
 * - 'earthlike': procedural continents + oceans (rockyPlanet shader, type 1)
 * - 'lava': procedural cracks + emissive (rockyPlanet shader, type 2)
 * - 'icy': procedural fractures (rockyPlanet shader, type 3)
 * - 'desert': procedural dunes (rockyPlanet shader, type 4)
 */
export type PlanetVisualType =
  | 'gasGiant'
  | 'iceGiant'
  | 'miniNeptune'
  | 'rocky'
  | 'earthlike'
  | 'lava'
  | 'icy'
  | 'desert';

export interface PlanetVisualProfile {
  type: PlanetVisualType;
  /** Deterministic seed from planet name — unique per planet */
  seed: number;
  /** For gas/ice/miniNeptune: 3 HSV-derived RGB colors for cloud bands */
  gasPalette?: {
    color1: [number, number, number];
    color2: [number, number, number];
    color3: [number, number, number];
    sharpness: number;
  };
  /** For rocky types: procedural surface colors derived from NASA data */
  rockyPalette?: {
    c1: [number, number, number];
    c2: [number, number, number];
    polar: [number, number, number];
  };
  /** Color tint multiplier for variation */
  tint: [number, number, number];
  /** UV offset for texture variation (0-1) */
  uvOffset: number;
  /** Whether to show atmosphere glow */
  hasAtmosphere: boolean;
  /** Atmosphere color (RGB 0-1) */
  atmosphereColor: [number, number, number];
  /** Fresnel glow intensity (0-1) */
  atmosphereIntensity: number;
  /** Fresnel power (higher = thinner rim) */
  atmospherePower: number;
}

/**
 * Deterministic seed from planet name.
 * Uses FNV-1a for better bit avalanche — small name changes produce very different seeds.
 */
function planetSeed(name: string): number {
  let hash = 0x811c9dc5; // FNV offset basis
  for (let i = 0; i < name.length; i++) {
    hash ^= name.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193); // FNV prime
  }
  return (hash >>> 0); // unsigned 32-bit
}

/**
 * Classify an exoplanet using the Fulton radius gap and mass-radius diagram.
 *
 * Key boundaries (empirical, from Kepler statistics):
 * - Fulton gap: ~1.5-2.0 R⊕ — divides rocky super-Earths from sub-Neptunes
 * - Sub-Neptune to Neptune: ~4 R⊕ or ~10 M⊕
 * - Neptune to gas giant: ~6 R⊕ or ~50 M⊕ (approximate Jupiter/Saturn transition)
 *
 * Temperature thresholds based on equilibrium temperature physics:
 * - >1500K: lava (dayside molten, e.g. 55 Cancri e)
 * - >1000K: hot gas (hot Jupiters, ultra-hot sub-Neptunes)
 * - 200-400K: habitable zone range
 * - <150K: ice giant regime (methane clouds dominate)
 * - <100K: icy world (solid surface frozen)
 */
function classifyPlanet(planet: Exoplanet): PlanetVisualType {
  const { mass, radius, habitable } = planet;
  const eqTemp = planet.eqTemp ?? estimateTemp(planet.orbitRadius);

  // Habitable flag from NASA → always earthlike
  if (habitable) return 'earthlike';

  // === GAS ENVELOPE WORLDS (radius > Fulton gap OR mass > ~10 M⊕) ===

  // Full gas giant: Jupiter/Saturn class
  if (radius > 6 || mass > 50) {
    if (eqTemp < 150) return 'iceGiant';
    return 'gasGiant';
  }

  // Sub-Neptune / mini-Neptune: volatile-rich envelope
  // Fulton gap ~1.7 R⊕ — above this, planets retain H/He envelopes
  // Also catch by mass: >10 M⊕ with moderate radius = dense sub-Neptune
  if (radius > 2.0 || (mass > 10 && radius > 1.5)) {
    if (eqTemp < 150) return 'iceGiant';
    return 'miniNeptune';
  }

  // === ROCKY SURFACE WORLDS (below Fulton gap) ===

  // Ultra-hot: dayside molten rock
  if (eqTemp > 1500) return 'lava';

  // Hot rocky: lava with partially solidified surface
  if (eqTemp > 1000 && radius < 1.8) return 'lava';

  // Frozen worlds
  if (eqTemp < 150) return 'icy';

  // Cold rocky (Mars-like)
  if (eqTemp < 200) return 'icy';

  // Habitable zone candidates by temperature (even without NASA flag)
  if (eqTemp >= 200 && eqTemp <= 350 && mass < 5 && radius < 1.8) return 'earthlike';

  // Warm super-Earths: desert worlds
  if (eqTemp > 350 && mass > 1.5) return 'desert';

  // Warm but small: rocky
  if (eqTemp > 350) return 'rocky';

  // Moderate temperature, larger: desert
  if (mass > 3) return 'desert';

  // Default: rocky
  return 'rocky';
}

function estimateTemp(orbitRadiusAU: number): number {
  // T_eq ≈ 280K * (L/L☉)^0.25 / sqrt(a/AU)
  // Assuming solar luminosity host star
  if (orbitRadiusAU <= 0) return 300;
  return 280 / Math.sqrt(orbitRadiusAU);
}

/**
 * HSV to RGB conversion.
 */
function hsvToRgb(h: number, s: number, v: number): [number, number, number] {
  h = ((h % 360) + 360) % 360;
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let r = 0,
    g = 0,
    b = 0;
  if (h < 60) {
    r = c;
    g = x;
  } else if (h < 120) {
    r = x;
    g = c;
  } else if (h < 180) {
    g = c;
    b = x;
  } else if (h < 240) {
    g = x;
    b = c;
  } else if (h < 300) {
    r = x;
    b = c;
  } else {
    r = c;
    b = x;
  }
  return [r + m, g + m, b + m];
}

/**
 * Temperature-driven gas giant color palette.
 * Based on real atmospheric chemistry:
 * - >1500K (ultra-hot Jupiter): dark grey/blue — TiO/VO absorption, no clouds
 * - 1000-1500K (hot Jupiter): dark reddish — silicate clouds, iron rain
 * - 500-1000K (warm Jupiter): brown-orange — chromium clouds, alkali metals
 * - 250-500K (Jupiter-like): amber/tan bands — NH3 + NH4SH clouds
 * - 100-250K (cool gas giant): pale yellow-white — ammonia ice clouds
 * - <100K (ice giant): blue-cyan — methane absorption, H2 Rayleigh scattering
 */
function gasColorPalette(
  eqTemp: number,
  rng: (step: number) => number,
): { color1: [number, number, number]; color2: [number, number, number]; color3: [number, number, number]; sharpness: number } {
  let hue1: number, hue2: number, sat1: number, sat2: number, val1: number, val2: number;

  if (eqTemp > 1500) {
    // Ultra-hot: dark blue-grey, almost featureless
    hue1 = randRange(220, 260, rng, 70);
    sat1 = randRange(0.1, 0.3, rng, 73);
    val1 = randRange(0.3, 0.5, rng, 74);
    hue2 = randRange(0, 40, rng, 72);
    sat2 = randRange(0.1, 0.2, rng, 75);
    val2 = randRange(0.1, 0.2, rng, 76);
  } else if (eqTemp > 1000) {
    // Hot Jupiter: deep red/crimson + dark bands
    hue1 = randRange(0, 20, rng, 70);
    sat1 = randRange(0.5, 0.8, rng, 73);
    val1 = randRange(0.4, 0.6, rng, 74);
    hue2 = randRange(15, 40, rng, 72);
    sat2 = randRange(0.4, 0.7, rng, 75);
    val2 = randRange(0.1, 0.2, rng, 76);
  } else if (eqTemp > 500) {
    // Warm: brown-orange bands (like Jupiter)
    hue1 = randRange(20, 45, rng, 70);
    sat1 = randRange(0.5, 0.85, rng, 73);
    val1 = randRange(0.65, 0.85, rng, 74);
    hue2 = randRange(30, 55, rng, 72);
    sat2 = randRange(0.3, 0.6, rng, 75);
    val2 = randRange(0.15, 0.3, rng, 76);
  } else if (eqTemp > 250) {
    // Jupiter-like: amber/tan + cream
    hue1 = randRange(30, 50, rng, 70);
    sat1 = randRange(0.4, 0.7, rng, 73);
    val1 = randRange(0.7, 0.9, rng, 74);
    hue2 = randRange(35, 60, rng, 72);
    sat2 = randRange(0.2, 0.5, rng, 75);
    val2 = randRange(0.05, 0.2, rng, 76);
  } else if (eqTemp > 100) {
    // Cool: pale yellow-white ammonia clouds
    hue1 = randRange(40, 65, rng, 70);
    sat1 = randRange(0.2, 0.45, rng, 73);
    val1 = randRange(0.8, 0.95, rng, 74);
    hue2 = randRange(50, 80, rng, 72);
    sat2 = randRange(0.1, 0.3, rng, 75);
    val2 = randRange(0.05, 0.15, rng, 76);
  } else {
    // Ice giant: blue-cyan methane
    hue1 = randRange(190, 230, rng, 70);
    sat1 = randRange(0.4, 0.75, rng, 73);
    val1 = randRange(0.6, 0.85, rng, 74);
    hue2 = randRange(200, 250, rng, 72);
    sat2 = randRange(0.3, 0.6, rng, 75);
    val2 = randRange(0.1, 0.25, rng, 76);
  }

  const color1 = hsvToRgb(hue1 % 360, sat1, val1);
  const color2 = hsvToRgb(hue2 % 360, sat2, val2);
  const color3 = hsvToRgb(
    (hue1 + 180) % 360,
    randRange(0.3, 0.7, rng, 77),
    randRange(0.5, 0.8, rng, 78),
  );

  // Sharpness: hotter = smoother (fewer distinct bands), cooler = sharper bands
  const sharpness = eqTemp > 1000
    ? randRange(2.0, 4.0, rng, 80)
    : randRange(4.0, 8.0, rng, 80);

  return { color1, color2, color3, sharpness };
}

/**
 * Temperature-driven rocky planet color palette.
 * Each planet gets unique colors from its seed + physical properties.
 *
 * Rocky types by temperature:
 * - Lava (>1000K): dark basalt + glowing orange/red cracks
 * - Desert (400-1000K): tan/ochre/rust, varied by seed
 * - Earthlike (200-350K): green/brown land + blue ocean hint
 * - Icy (<200K): white/blue/grey ice + dark fractures
 * - Rocky (default): grey/brown cratered, Mercury-like
 */
function rockyColorPalette(
  type: PlanetVisualType,
  eqTemp: number,
  rng: (step: number) => number,
): { c1: [number, number, number]; c2: [number, number, number]; polar: [number, number, number] } {
  switch (type) {
    case 'lava': {
      // Dark basalt ground + hot crack color varies by temperature
      const heatFactor = Math.min(1, (eqTemp - 1000) / 2000); // 0 at 1000K, 1 at 3000K
      return {
        c1: [0.08 + rng(110) * 0.06, 0.05 + rng(111) * 0.04, 0.03 + rng(112) * 0.03],
        c2: [0.7 + heatFactor * 0.3, 0.15 + rng(113) * 0.15, 0.02 + rng(114) * 0.05],
        polar: [0.2 + rng(115) * 0.15, 0.08 + rng(116) * 0.1, 0.05],
      };
    }
    case 'earthlike': {
      // Land hue varies: some greener, some browner
      const greenShift = rng(110) * 0.2;
      return {
        c1: [0.1 + rng(111) * 0.1, 0.25 + greenShift, 0.08 + rng(112) * 0.08],
        c2: [0.35 + rng(113) * 0.15, 0.4 + greenShift * 0.5, 0.15 + rng(114) * 0.15],
        polar: [0.85 + rng(115) * 0.1, 0.9 + rng(116) * 0.08, 0.95 + rng(117) * 0.05],
      };
    }
    case 'desert': {
      // Warm hues: tan → ochre → rust, varied per seed
      const warmth = rng(110); // 0=pale tan, 1=deep rust
      return {
        c1: [0.55 + warmth * 0.25, 0.4 + rng(111) * 0.15, 0.2 + rng(112) * 0.12],
        c2: [0.7 + warmth * 0.15, 0.5 + rng(113) * 0.15, 0.25 + rng(114) * 0.1],
        polar: [0.5 + rng(115) * 0.15, 0.4 + rng(116) * 0.1, 0.25 + rng(117) * 0.1],
      };
    }
    case 'icy': {
      // Cool palette: blue-white to grey
      const blueShift = rng(110) * 0.15;
      return {
        c1: [0.6 + rng(111) * 0.15, 0.7 + rng(112) * 0.12, 0.8 + blueShift],
        c2: [0.4 + rng(113) * 0.15, 0.5 + rng(114) * 0.12, 0.7 + blueShift],
        polar: [0.9 + rng(115) * 0.08, 0.93 + rng(116) * 0.05, 0.97 + rng(117) * 0.03],
      };
    }
    default: {
      // Rocky: grey-brown, Mercury/Moon-like, varies by temperature
      const warmFactor = Math.min(1, eqTemp / 600); // warmer = slightly more brown
      return {
        c1: [0.25 + rng(110) * 0.15 + warmFactor * 0.1, 0.22 + rng(111) * 0.12, 0.18 + rng(112) * 0.1],
        c2: [0.4 + rng(113) * 0.2 + warmFactor * 0.1, 0.38 + rng(114) * 0.15, 0.32 + rng(115) * 0.12],
        polar: [0.6 + rng(116) * 0.15, 0.6 + rng(117) * 0.12, 0.6 + rng(118) * 0.1],
      };
    }
  }
}

/**
 * Generate a complete visual profile for an exoplanet.
 * Deterministic — same planet always gets same visuals.
 */
export function getPlanetVisualProfile(planet: Exoplanet): PlanetVisualProfile {
  const seed = planetSeed(planet.name);
  const rng = createRng(seed);
  const type = classifyPlanet(planet);
  const eqTemp = planet.eqTemp ?? estimateTemp(planet.orbitRadius);

  // Gas/Ice/miniNeptune giants use procedural gas shader
  if (type === 'gasGiant' || type === 'iceGiant' || type === 'miniNeptune') {
    const palette = gasColorPalette(eqTemp, rng);

    // Atmosphere appearance by type
    let atmoColor: [number, number, number];
    let atmoIntensity: number;
    let atmoPower: number;

    if (type === 'iceGiant') {
      atmoColor = [0.3, 0.55, 0.9];
      atmoIntensity = 1.0;
      atmoPower = 3.0;
    } else if (type === 'miniNeptune') {
      // Thicker visible atmosphere, slightly hazy
      atmoColor = eqTemp > 600
        ? [0.7, 0.5, 0.3]   // warm haze
        : [0.5, 0.6, 0.8];  // cool blue-grey
      atmoIntensity = 0.9;
      atmoPower = 3.5;
    } else {
      // Gas giant — subtle warm glow
      atmoColor = eqTemp > 1000
        ? [0.9, 0.4, 0.2]   // hot Jupiter red glow
        : [0.8, 0.65, 0.4]; // Jupiter-like warm
      atmoIntensity = 0.7;
      atmoPower = 4.0;
    }

    return {
      type,
      seed,
      gasPalette: palette,
      tint: [1, 1, 1],
      uvOffset: 0,
      hasAtmosphere: true,
      atmosphereColor: atmoColor,
      atmosphereIntensity: atmoIntensity,
      atmospherePower: atmoPower,
    };
  }

  // === Rocky types — per-planet unique colors from NASA data + seeded RNG ===
  const tintR = 0.8 + rng(90) * 0.4;
  const tintG = 0.8 + rng(91) * 0.4;
  const tintB = 0.8 + rng(92) * 0.4;
  const uvOffset = rng(95);

  // Generate unique rocky palette per planet from temperature + seeded variation
  const rockyPalette = rockyColorPalette(type, eqTemp, rng);

  // Atmosphere properties per rocky type
  let hasAtmo: boolean;
  let atmoColor: [number, number, number];
  let atmoIntensity: number;
  let atmoPower: number;

  switch (type) {
    case 'earthlike':
      hasAtmo = true;
      atmoColor = [0.4, 0.6, 1.0];
      atmoIntensity = 1.0;
      atmoPower = 3.0;
      break;
    case 'desert':
      hasAtmo = rng(100) > 0.3;
      atmoColor = [0.8, 0.65, 0.4];
      atmoIntensity = 0.5;
      atmoPower = 5.0;
      break;
    case 'lava':
      hasAtmo = true;
      atmoColor = [1.0, 0.35, 0.1];
      atmoIntensity = 0.6;
      atmoPower = 4.0;
      break;
    case 'icy':
      hasAtmo = rng(100) > 0.6;
      atmoColor = [0.6, 0.7, 0.9];
      atmoIntensity = 0.4;
      atmoPower = 5.0;
      break;
    default:
      hasAtmo = false;
      atmoColor = [0.5, 0.5, 0.5];
      atmoIntensity = 0.3;
      atmoPower = 6.0;
  }

  return {
    type,
    seed,
    rockyPalette,
    tint: [tintR, tintG, tintB],
    uvOffset,
    hasAtmosphere: hasAtmo,
    atmosphereColor: atmoColor,
    atmosphereIntensity: atmoIntensity,
    atmospherePower: atmoPower,
  };
}
