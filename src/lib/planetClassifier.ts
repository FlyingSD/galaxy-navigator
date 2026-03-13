// Planet visual classifier — determines rendering approach per exoplanet
// Uses real NASA data (mass, radius, temperature, habitability) to classify
// Adapted from CosmosJourneyer procedural generation (AGPLv3)

import type { Exoplanet } from '../data/starSystems';
import { createRng, randRange } from './seededRandom';

/**
 * Visual type determines which shader/material to use.
 * - 'gasGiant': procedural cloud bands (CosmosJourneyer gas planet shader)
 * - 'iceGiant': blue-tinted gas shader with less banding
 * - 'rocky': texture-mapped from HuggingFace collection (cratered/grey)
 * - 'earthlike': texture-mapped (blue/green, may have clouds)
 * - 'lava': texture-mapped (red/orange volcanic)
 * - 'icy': texture-mapped (white/blue frozen)
 * - 'desert': texture-mapped (tan/brown)
 */
export type PlanetVisualType =
  | 'gasGiant'
  | 'iceGiant'
  | 'rocky'
  | 'earthlike'
  | 'lava'
  | 'icy'
  | 'desert';

export interface PlanetVisualProfile {
  type: PlanetVisualType;
  /** For gas/ice giants: 3 HSV-derived RGB colors for cloud bands */
  gasPalette?: {
    color1: [number, number, number];
    color2: [number, number, number];
    color3: [number, number, number];
    sharpness: number;
  };
  /** For textured planets: path to texture file */
  texturePath?: string;
  /** Color tint multiplier for variation */
  tint: [number, number, number];
  /** UV offset for texture variation (0-1) */
  uvOffset: number;
  /** Whether to show atmosphere glow */
  hasAtmosphere: boolean;
  /** Atmosphere color */
  atmosphereColor: [number, number, number];
}

// --- Texture pools by type ---
// HuggingFace textures classified by filename keywords
const HF_BASE = '/textures/exoplanets/hf/';
const NASA_BASE = '/textures/exoplanets/';

// Pre-classified HuggingFace texture indices by visual type
const TEXTURE_POOLS: Record<string, string[]> = {
  gasGiant: [
    '006_A_vast_yellowish_gas_giant_with_noticeable_bands_',
    '015_A_gaseous_planet_with_twirling_storms_most_promin',
    '018_A_large_gas_planet_with_aqua-blue_clouds_and_high_',
    '025_The_surface_of_a_gas_giant_marked_with_prominent_',
  ].map((f) => `${HF_BASE}${f}.jpg`),

  iceGiant: [
    '016_A_planet_with_a_light_blue_methane_atmosphere_that',
    '021_A_planet_with_a_light_blue_methane_atmosphere_that',
    '002_A_planet_with_distinctive_ring_system_and_a_pale',
  ].map((f) => `${HF_BASE}${f}.jpg`),

  rocky: [
    '004_A_celestial_body_showcasing_a_dense_array_of_crate',
    '005_a_distressed_terrain_with_heavy_cratering_and_scar',
    '010_A_dark_grey_moon_heavily_scarred_with_craters_ch',
    '013_a_slightly_elongated_celestial_body_with_moderate_',
    '014_A_moon_showing_impact_cratering_and_a_moderately_d',
    '017_An_outer_celestial_object_with_deep_craters_and_gr',
    '022_a_nocturnally_cold_and_grey_surface_featuring_a_se',
    '027_A_dusty_and_rocky_celestial_object_featuring_a_lar',
  ].map((f) => `${HF_BASE}${f}.jpg`),

  earthlike: [
    '029_a_celestial_object_with_extensive_blue_water_bodie',
    `${NASA_BASE}Kepler-22_b`,
    `${NASA_BASE}Kepler-452_b`,
    `${NASA_BASE}Proxima_Cen_b`,
  ].map((f) => (f.endsWith('.jpg') ? f : `${f}.jpg`)),

  lava: [
    '011_A_slowly_rotating_celestial_object_exhibiting_a_pi',
    '028_A_planet_with_a_predominantly_red_surface_scatter',
    '009_a_moon_with_a_smooth_orangish_surface_covered_in_l',
  ].map((f) => `${HF_BASE}${f}.jpg`),

  icy: [
    '000_A_distant_celestial_object_with_an_icy_crust_disp',
    '001_A_dwarf_planet_with_a_reddish_surface_covered_in_',
    '019_A_dwarf_planet_with_a_light_pink_and_brown_surface',
    '020_A_large_celestial_object_with_a_mostly_frozen_wate',
    '024_a_terrain_filled_with_icy_stretches_disrupted_with',
    '026_a_smooth_and_plain_looking_celestial_body_with_a_',
  ].map((f) => `${HF_BASE}${f}.jpg`),

  desert: [
    '008_A_celestial_body_speckled_with_an_array_of_multico',
    '012_a_dwarf_planet_with_a_surface_obscured_by_a_tenuou',
    '023_a_planet_surface_dominated_by_an_uneven_terrain_wi',
  ].map((f) => `${HF_BASE}${f}.jpg`),

  // NASA named exoplanet textures
  namedExoplanets: [
    `${NASA_BASE}GJ_504_b.jpg`,
    `${NASA_BASE}HD_189733_b.jpg`,
    `${NASA_BASE}HAT-P-11_b.jpg`,
    `${NASA_BASE}Kepler-7_b.jpg`,
    `${NASA_BASE}OGLE-2005-BLG-390L_b.jpg`,
    `${NASA_BASE}YZ_Cet_d.jpg`,
  ],
};

/**
 * Deterministic seed from planet name.
 */
function planetSeed(name: string): number {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

/**
 * Classify an exoplanet into a visual type based on physical properties.
 */
function classifyPlanet(planet: Exoplanet): PlanetVisualType {
  const { mass, radius, habitable } = planet;
  const eqTemp = planet.eqTemp ?? estimateTemp(planet.orbitRadius);

  if (habitable) return 'earthlike';

  // Gas giants: mass > 50 Earth masses OR radius > 6 Earth radii
  if (mass > 50 || radius > 6) {
    // Ice giant if cooler
    if (eqTemp < 150) return 'iceGiant';
    return 'gasGiant';
  }

  // Hot rocky / lava worlds: close to star, high temp
  if (eqTemp > 1200) return 'lava';

  // Icy worlds: far from star, cold
  if (eqTemp < 200) return 'icy';

  // Desert: warm but not extreme, larger than Earth
  if (eqTemp > 400 && mass > 2) return 'desert';

  // Earth-like candidates: moderate temp, reasonable mass
  if (eqTemp >= 200 && eqTemp <= 400 && mass < 5) return 'earthlike';

  // Default: rocky
  return 'rocky';
}

function estimateTemp(orbitRadiusAU: number): number {
  // Very rough estimate: T ≈ 280 / sqrt(AU)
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
 * Generate a complete visual profile for an exoplanet.
 * Deterministic — same planet always gets same visuals.
 */
export function getPlanetVisualProfile(planet: Exoplanet): PlanetVisualProfile {
  const seed = planetSeed(planet.name);
  const rng = createRng(seed);
  const type = classifyPlanet(planet);

  // Check for named NASA textures first
  const normalizedName = planet.name.replace(/\s+/g, '_');
  const namedTexture = TEXTURE_POOLS.namedExoplanets.find((p) => p.includes(normalizedName));

  if (namedTexture) {
    return {
      type,
      texturePath: namedTexture,
      tint: [1, 1, 1],
      uvOffset: 0,
      hasAtmosphere: type === 'earthlike' || type === 'gasGiant',
      atmosphereColor: type === 'earthlike' ? [0.4, 0.6, 1.0] : [0.8, 0.7, 0.5],
    };
  }

  // Gas/Ice giants use procedural shader
  if (type === 'gasGiant' || type === 'iceGiant') {
    const hue1 =
      type === 'iceGiant'
        ? randRange(180, 240, rng, 70) // blue-cyan range
        : randRange(10, 60, rng, 70); // orange-brown range
    const hue2 = randRange(0, 360, rng, 72);
    const divergence = -180;

    return {
      type,
      gasPalette: {
        color1: hsvToRgb(hue1 % 360, randRange(0.4, 0.9, rng, 73), randRange(0.7, 0.9, rng, 74)),
        color2: hsvToRgb(hue2 % 360, randRange(0.6, 0.9, rng, 75), randRange(0.0, 0.3, rng, 76)),
        color3: hsvToRgb(
          (hue1 + divergence) % 360,
          randRange(0.4, 0.9, rng, 77),
          randRange(0.7, 0.9, rng, 78),
        ),
        sharpness: randRange(4.0, 8.0, rng, 80),
      },
      tint: [1, 1, 1],
      uvOffset: 0,
      hasAtmosphere: true,
      atmosphereColor: type === 'iceGiant' ? [0.4, 0.6, 0.9] : [0.8, 0.6, 0.4],
    };
  }

  // Textured planets: pick from pool with deterministic index + tint
  const pool = TEXTURE_POOLS[type] ?? TEXTURE_POOLS.rocky;
  const textureIndex = Math.abs(seed) % pool.length;

  // Slight color tint for variation
  const tintR = 0.85 + rng(90) * 0.3;
  const tintG = 0.85 + rng(91) * 0.3;
  const tintB = 0.85 + rng(92) * 0.3;

  // UV offset so same texture looks different
  const uvOffset = rng(95);

  const hasAtmo = type === 'earthlike' || (type === 'desert' && rng(100) > 0.5);
  const atmoColor: [number, number, number] =
    type === 'earthlike' ? [0.4, 0.6, 1.0] : type === 'lava' ? [1.0, 0.3, 0.1] : [0.6, 0.6, 0.8];

  return {
    type,
    texturePath: pool[textureIndex],
    tint: [tintR, tintG, tintB],
    uvOffset,
    hasAtmosphere: hasAtmo,
    atmosphereColor: atmoColor,
  };
}
