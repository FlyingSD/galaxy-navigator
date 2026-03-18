// Science-based exoplanet classification and uniform generation.
// v2: High-entropy — uses metallicity, age, spectype, density for unique palettes.
// Sources: NASA Exoplanet Archive, Sudarsky et al. 2000, Chen & Kipping 2017, JWST

import type { Exoplanet } from '../data/starSystems';

// ═══════════════════════════════════════
// PRNG (Mulberry32 — same as standalone renderer)
// ═══════════════════════════════════════
function mulberry32(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeSeed(p: Exoplanet, stTeff: number, stMet: number, stLum: number): number {
  const str = [p.name, p.mass, p.radius, p.eqTemp ?? 0, p.orbitPeriod, p.eccentricity ?? 0, stTeff, stMet, stLum].join('_');
  let h = 0;
  for (let i = 0; i < str.length; i++) h = ((h << 5) - h + str.charCodeAt(i)) | 0;
  return Math.abs(h);
}

// ═══════════════════════════════════════
// Stellar context — all available data from NASA
// ═══════════════════════════════════════
export interface StellarContext {
  teff: number;       // star temperature K (default 5500)
  met: number;        // [Fe/H] dex (default 0)
  lum: number;        // log10(L/L☉) (default 0)
  age: number;        // Gyr (default 5)
  bv: number;         // B-V color index (default 0.65)
  spectype: string;   // spectral type string (default '')
  density: number;    // star density g/cm³ (default 0)
}

/** Build StellarContext with defaults for missing data */
export function makeStellarContext(
  teff?: number | null,
  met?: number | null,
  lum?: number | null,
  age?: number | null,
  bv?: number | null,
  spectype?: string | null,
  density?: number | null,
): StellarContext {
  return {
    teff: teff ?? 5500,
    met: met ?? 0,
    lum: lum ?? 0,
    age: age ?? 5,
    bv: bv ?? 0.65,
    spectype: spectype ?? '',
    density: density ?? 0,
  };
}

// ═══════════════════════════════════════
// Star color from effective temperature (Planck)
// ═══════════════════════════════════════
export function starColorFromTeff(teff: number): [number, number, number] {
  if (!teff || teff < 2000) return [1, 0.4, 0.15];
  if (teff < 3500) return [1, 0.39 + 0.21 * (teff - 2000) / 1500, 0.15 + 0.1 * (teff - 2000) / 1500];
  if (teff < 5000) return [1, 0.6 + 0.2 * (teff - 3500) / 1500, 0.25 + 0.35 * (teff - 3500) / 1500];
  if (teff < 6000) return [1, 0.96 + 0.04 * (teff - 5000) / 1000, 0.86 + 0.1 * (teff - 5000) / 1000];
  if (teff < 7500) return [0.86 + 0.14 * (7500 - teff) / 1500, 0.9 + 0.1 * (7500 - teff) / 1500, 1];
  return [0.71, 0.78, 1];
}

function thermalGlow(t: number): [number, number, number] {
  if (t < 798) return [0, 0, 0];
  if (t < 1000) return [0.55, 0, 0];
  if (t < 1200) return [1, 0.22, 0];
  if (t < 1500) return [1, 0.33, 0];
  if (t < 2000) return [1, 0.42, 0];
  if (t < 2500) return [1, 0.54, 0.07];
  if (t < 3000) return [1, 0.63, 0.28];
  return [1, 0.82, 0.42];
}

// ═══════════════════════════════════════
// Entropy helpers — physics-based modifiers from stellar data
// ═══════════════════════════════════════

/** Metallicity hue shift: high [Fe/H] → warmer/browner, low → bluer/cleaner.
 *  Range: met is typically -0.5 to +0.5 dex. Clamp to [-1, 1]. */
function metHueShift(met: number): { warm: number; cool: number } {
  const m = Math.max(-1, Math.min(1, met));
  // positive met → warm shift (more chromophores, tholin-like)
  // negative met → cool shift (cleaner atmospheres, more Rayleigh blue)
  return {
    warm: Math.max(0, m) * 0.15,  // 0 to +0.15 red/yellow shift
    cool: Math.max(0, -m) * 0.12, // 0 to +0.12 blue shift
  };
}

/** Age weathering: old systems → desaturated, eroded. Young → vivid, volcanic.
 *  age in Gyr, typical 0.1 to 12. */
function ageModifier(age: number): { saturation: number; erosion: number } {
  const a = Math.max(0.1, Math.min(12, age));
  // Young (<1 Gyr): vivid colors, active volcanism
  // Old (>8 Gyr): faded, weathered, thin atmospheres
  const saturation = a < 1 ? 1.3 : a < 3 ? 1.1 : a < 6 ? 1.0 : a < 9 ? 0.85 : 0.7;
  const erosion = a < 1 ? 0 : a < 3 ? 0.05 : a < 6 ? 0.1 : 0.2;
  return { saturation, erosion };
}

/** UV environment from spectral type: M-dwarfs → photochemistry → darker chromophores.
 *  F/A stars → more UV → bluer scattering. */
function uvChromophore(spectype: string): { darkening: number; blueBoost: number } {
  const sp = spectype.charAt(0).toUpperCase();
  if (sp === 'M') return { darkening: 0.12, blueBoost: 0 };   // tholins, dark photochemistry
  if (sp === 'K') return { darkening: 0.05, blueBoost: 0 };   // moderate
  if (sp === 'G') return { darkening: 0, blueBoost: 0 };      // Sun-like baseline
  if (sp === 'F') return { darkening: 0, blueBoost: 0.08 };   // more UV → Rayleigh
  if (sp === 'A') return { darkening: 0, blueBoost: 0.15 };   // strong UV
  if (sp === 'B' || sp === 'O') return { darkening: 0, blueBoost: 0.2 }; // extreme UV
  return { darkening: 0, blueBoost: 0 };
}

/** Apply metallicity + age shifts to a color triple (NO UV — UV is vegetation-only) */
function applyEntropyShift(
  c: [number, number, number],
  met: ReturnType<typeof metHueShift>,
  _uv: ReturnType<typeof uvChromophore>,
  ageMod: ReturnType<typeof ageModifier>,
): [number, number, number] {
  let [cr, cg, cb] = c;
  // Metallicity: warm shift adds to red, subtracts from blue. Cool does opposite.
  cr = cr + met.warm - met.cool * 0.5;
  cg = cg + met.warm * 0.3 - met.cool * 0.3;
  cb = cb - met.warm * 0.5 + met.cool;
  // F/A blue boost applies to atmospheres/gas, not rocky surfaces
  cb += _uv.blueBoost * 0.3;
  // Age: desaturation (lerp toward grey)
  const grey = (cr + cg + cb) / 3;
  cr = grey + (cr - grey) * ageMod.saturation;
  cg = grey + (cg - grey) * ageMod.saturation;
  cb = grey + (cb - grey) * ageMod.saturation;
  // Erosion: slight brightness reduction
  const e = 1 - ageMod.erosion;
  return [
    Math.max(0, Math.min(1, cr * e)),
    Math.max(0, Math.min(1, cg * e)),
    Math.max(0, Math.min(1, cb * e)),
  ];
}

// ═══════════════════════════════════════
// Classification
// ═══════════════════════════════════════
export type TempClass = 'scorching' | 'hot' | 'warm' | 'temperate' | 'cool' | 'cold' | 'frozen';
export type StructureClass = 'gas' | 'neptune' | 'rocky';

export interface ExoplanetClassification {
  structure: StructureClass;
  tempClass: TempClass;
  isGas: boolean;
  density: number;
  densityGcm3: number;
  tidallyLocked: boolean;
  habitable: boolean;
}

export function classifyExoplanet(p: Exoplanet, stLum?: number): ExoplanetClassification {
  const m = p.mass || 0, r = p.radius || 0, t = p.eqTemp ?? estimateTemp(p.orbitRadius, stLum);
  const d_rel = m && r ? m / (r * r * r) : 0;
  const d_gcm3 = d_rel * 5.51;

  let structure: StructureClass;
  if (m > 50 || r > 8) structure = 'gas';
  else if (r > 4) structure = 'gas';
  else if (r > 1.8 && r <= 2.0 && d_gcm3 > 4.0 && t > 1000) structure = 'rocky';
  else if (r > 1.8 && m <= 50) structure = m > 20 ? 'gas' : 'neptune';
  else if (d_gcm3 > 5.0 && r <= 1.8) structure = 'rocky';
  else if (d_gcm3 > 0 && d_gcm3 < 1.0 && m > 2) structure = 'gas';
  else if (m > 0 && m < 2) structure = 'rocky';
  else if (m >= 2 && m <= 20 && r <= 1.8) structure = 'rocky';
  else if (m > 20) structure = 'neptune';
  else if (!m && r <= 1.6) structure = 'rocky';
  else if (!m && r <= 4) structure = 'neptune';
  else if (!m) structure = 'gas';
  else structure = 'rocky';

  let tempClass: TempClass;
  if (t > 1500) tempClass = 'scorching';
  else if (t > 900) tempClass = 'hot';
  else if (t > 400) tempClass = 'warm';
  else if (t > 250) tempClass = 'temperate';
  else if (t > 150) tempClass = 'cool';
  else if (t > 80) tempClass = 'cold';
  else tempClass = 'frozen';

  const isGas = structure === 'gas' || structure === 'neptune';
  const tidallyLocked = !!(p.orbitPeriod && p.orbitPeriod < 10);
  const habitable = p.habitable || (t >= 180 && t <= 310 && structure === 'rocky');

  return { structure, tempClass, isGas, density: d_rel, densityGcm3: d_gcm3, tidallyLocked, habitable };
}

function estimateTemp(au: number, stLum?: number): number {
  if (au <= 0) return 300;
  const luminosity = stLum != null ? Math.pow(10, stLum) : 1.0;
  return 280 * Math.pow(luminosity, 0.25) / Math.sqrt(au);
}

// ═══════════════════════════════════════
// GAS UNIFORMS (Sudarsky + JWST + high entropy)
// ═══════════════════════════════════════
export interface GasUniforms {
  c1: [number, number, number];
  c2: [number, number, number];
  c3: [number, number, number];
  sharpness: number;
  atmosColor: [number, number, number];
  atmosDens: number;
  sunColor: [number, number, number];
  thermalGlowColor: [number, number, number];
  thermalStrength: number;
  rotOff: number;
  seed: number;
  hasRings: boolean;
  ringColor: [number, number, number];
  ringOpacity: number;
}

export function genGasUniforms(
  p: Exoplanet,
  cls: ExoplanetClassification,
  stTeff: number,
  stMet: number,
  stLum: number,
  ctx?: StellarContext,
): GasUniforms {
  const sc = ctx ?? makeStellarContext(stTeff, stMet, stLum);
  const s = makeSeed(p, stTeff, stMet, stLum);
  const r = mulberry32(s);
  const t = p.eqTemp ?? estimateTemp(p.orbitRadius, stLum);
  const isNeptune = cls.structure === 'neptune';

  // Entropy modifiers from stellar environment
  const met = metHueShift(sc.met);
  const uv = uvChromophore(sc.spectype);
  const ageMod = ageModifier(sc.age);

  let c1: [number, number, number], c2: [number, number, number], c3: [number, number, number];
  let sharpness: number;

  if (cls.tempClass === 'scorching') {
    if (isNeptune) {
      // LTT 9779b — metallic mirror clouds. Wide range: silvery to golden.
      c1 = [0.78 + r() * 0.2, 0.74 + r() * 0.2, 0.68 + r() * 0.2];
      c2 = [0.65 + r() * 0.2, 0.58 + r() * 0.2, 0.52 + r() * 0.2];
      c3 = [0.45 + r() * 0.25, 0.4 + r() * 0.2, 0.35 + r() * 0.2];
      sharpness = 1 + r() * 3;
    } else {
      // Ultra-hot Jupiter — near-black + thermal glow (TrES-2b, WASP-121b)
      c1 = [0.05 + r() * 0.15, 0.01 + r() * 0.05, 0.01 + r() * 0.03];
      c2 = [0.03 + r() * 0.1, 0.005 + r() * 0.03, 0.005 + r() * 0.02];
      c3 = [0.02 + r() * 0.08, 0.005 + r() * 0.02, 0.003 + r() * 0.01];
      sharpness = 0.5 + r() * 2;
    }
  } else if (cls.tempClass === 'hot') {
    // Sudarsky IV — Na/K absorption. Sub-types driven by metallicity + random.
    const subtype = r() + met.warm - met.cool; // metallicity pushes toward warm/cool sub-type
    if (subtype < 0.3) {
      // Cobalt blue (HD 189733b) — low metallicity favors this
      c1 = [0.06 + r() * 0.12, 0.12 + r() * 0.18, 0.35 + r() * 0.25];
      c2 = [0.04 + r() * 0.08, 0.08 + r() * 0.12, 0.25 + r() * 0.2];
      c3 = [0.02 + r() * 0.05, 0.03 + r() * 0.08, 0.1 + r() * 0.15];
      sharpness = 1 + r() * 3;
    } else if (subtype < 0.65) {
      // Dark brown-black (HD 209458b) — moderate metallicity
      c1 = [0.1 + r() * 0.15, 0.06 + r() * 0.1, 0.03 + r() * 0.06];
      c2 = [0.06 + r() * 0.1, 0.03 + r() * 0.06, 0.02 + r() * 0.04];
      c3 = [0.02 + r() * 0.06, 0.015 + r() * 0.03, 0.01 + r() * 0.02];
      sharpness = 1 + r() * 3;
    } else {
      // Purple-tinged (high metallicity, TiO/VO absorption)
      c1 = [0.15 + r() * 0.12, 0.05 + r() * 0.08, 0.12 + r() * 0.15];
      c2 = [0.1 + r() * 0.08, 0.03 + r() * 0.05, 0.08 + r() * 0.1];
      c3 = [0.04 + r() * 0.05, 0.015 + r() * 0.03, 0.04 + r() * 0.06];
      sharpness = 1.5 + r() * 2.5;
    }
  } else if (cls.tempClass === 'warm') {
    if (isNeptune) {
      // Warm sub-Neptunes — THE BIG CLASS (21.5%). 4 sub-types based on metallicity + random.
      const subtype = r() * 3 + met.warm * 2 - met.cool * 2;
      if (subtype < 0.8) {
        // Hazy cream (GJ 1214b) — high metallicity
        c1 = [0.75 + r() * 0.2, 0.7 + r() * 0.2, 0.6 + r() * 0.2];
        c2 = [0.6 + r() * 0.2, 0.55 + r() * 0.18, 0.45 + r() * 0.2];
        c3 = [0.45 + r() * 0.2, 0.4 + r() * 0.15, 0.3 + r() * 0.15];
        sharpness = 0.8 + r() * 2;
      } else if (subtype < 1.6) {
        // Blue-green (K2-18b style) — moderate
        c1 = [0.2 + r() * 0.15, 0.45 + r() * 0.2, 0.5 + r() * 0.25];
        c2 = [0.15 + r() * 0.12, 0.35 + r() * 0.2, 0.4 + r() * 0.25];
        c3 = [0.05 + r() * 0.1, 0.15 + r() * 0.15, 0.2 + r() * 0.2];
        sharpness = 1.5 + r() * 3;
      } else if (subtype < 2.4) {
        // Pale lavender (low metallicity, clean H/He envelope)
        c1 = [0.65 + r() * 0.2, 0.6 + r() * 0.2, 0.75 + r() * 0.2];
        c2 = [0.5 + r() * 0.2, 0.48 + r() * 0.2, 0.6 + r() * 0.2];
        c3 = [0.35 + r() * 0.15, 0.32 + r() * 0.15, 0.45 + r() * 0.2];
        sharpness = 1 + r() * 2.5;
      } else {
        // Golden-orange (very high metallicity, enhanced FeH)
        c1 = [0.8 + r() * 0.15, 0.6 + r() * 0.2, 0.3 + r() * 0.2];
        c2 = [0.65 + r() * 0.2, 0.45 + r() * 0.2, 0.2 + r() * 0.15];
        c3 = [0.5 + r() * 0.15, 0.3 + r() * 0.15, 0.1 + r() * 0.12];
        sharpness = 1.5 + r() * 3;
      }
    } else {
      // Warm gas giant — Sudarsky III: cloudless → Rayleigh blue, but with more variety
      const subtype = r() + met.warm;
      if (subtype < 0.5) {
        // Deep azure (low metallicity)
        c1 = [0.15 + r() * 0.2, 0.35 + r() * 0.25, 0.65 + r() * 0.25];
        c2 = [0.1 + r() * 0.15, 0.25 + r() * 0.2, 0.5 + r() * 0.25];
        c3 = [0.05 + r() * 0.1, 0.1 + r() * 0.15, 0.3 + r() * 0.2];
        sharpness = 0.8 + r() * 2;
      } else {
        // Teal-green (higher metallicity allows methane green tint)
        c1 = [0.1 + r() * 0.15, 0.4 + r() * 0.25, 0.5 + r() * 0.25];
        c2 = [0.08 + r() * 0.1, 0.3 + r() * 0.2, 0.4 + r() * 0.2];
        c3 = [0.03 + r() * 0.08, 0.15 + r() * 0.15, 0.25 + r() * 0.15];
        sharpness = 1 + r() * 2.5;
      }
    }
  } else if (cls.tempClass === 'temperate') {
    if (isNeptune) {
      // K2-18b style — blue-green with white clouds. More variety.
      c1 = [0.15 + r() * 0.2, 0.35 + r() * 0.25, 0.4 + r() * 0.3];
      c2 = [0.25 + r() * 0.2, 0.4 + r() * 0.25, 0.5 + r() * 0.25];
      c3 = [0.05 + r() * 0.1, 0.1 + r() * 0.15, 0.15 + r() * 0.2];
      sharpness = 1.5 + r() * 4;
    } else {
      // Sudarsky II — brilliant white water clouds. Subtle tints from metallicity.
      const tint = met.warm * 0.15; // high met → slightly yellow-white
      c1 = [0.85 + r() * 0.12 + tint, 0.85 + r() * 0.12, 0.88 + r() * 0.1];
      c2 = [0.78 + r() * 0.15, 0.8 + r() * 0.15, 0.82 + r() * 0.12];
      c3 = [0.55 + r() * 0.2, 0.6 + r() * 0.2, 0.7 + r() * 0.2];
      sharpness = 2 + r() * 5;
    }
  } else if (cls.tempClass === 'cool') {
    // Sudarsky I — Jupiter/Saturn: NH₃ + chromophores. Sub-types from metallicity.
    const subtype = r() + met.warm * 1.5;
    if (subtype > 0.7) {
      // Jupiter-like: strong bands, warm ochre/brown
      c1 = [0.7 + r() * 0.25, 0.6 + r() * 0.25, 0.45 + r() * 0.25];
      c2 = [0.5 + r() * 0.25, 0.3 + r() * 0.2, 0.15 + r() * 0.15];
      c3 = [0.8 + r() * 0.15, 0.75 + r() * 0.15, 0.65 + r() * 0.2];
      sharpness = 3 + r() * 6;
    } else if (subtype > 0.35) {
      // Saturn-like: paler, more yellow-gold
      c1 = [0.75 + r() * 0.2, 0.65 + r() * 0.2, 0.45 + r() * 0.2];
      c2 = [0.6 + r() * 0.2, 0.5 + r() * 0.2, 0.3 + r() * 0.2];
      c3 = [0.85 + r() * 0.12, 0.8 + r() * 0.12, 0.6 + r() * 0.2];
      sharpness = 2 + r() * 4;
    } else {
      // Pale ammonia (low metallicity, less chromophores)
      c1 = [0.85 + r() * 0.12, 0.85 + r() * 0.12, 0.8 + r() * 0.15];
      c2 = [0.75 + r() * 0.15, 0.73 + r() * 0.15, 0.65 + r() * 0.18];
      c3 = [0.9 + r() * 0.08, 0.88 + r() * 0.1, 0.82 + r() * 0.12];
      sharpness = 1.5 + r() * 3;
    }
  } else if (cls.tempClass === 'cold') {
    // Methane transition — Uranus/Neptune-like. Sub-types.
    const subtype = r();
    if (subtype > 0.6) {
      // Uranus-like: pale cyan, thick haze
      c1 = [0.55 + r() * 0.2, 0.72 + r() * 0.18, 0.78 + r() * 0.18];
      c2 = [0.4 + r() * 0.2, 0.58 + r() * 0.2, 0.65 + r() * 0.2];
      c3 = [0.3 + r() * 0.15, 0.45 + r() * 0.18, 0.55 + r() * 0.2];
      sharpness = 0.5 + r() * 2.5;
    } else if (subtype > 0.3) {
      // Neptune-like: deeper blue
      c1 = [0.15 + r() * 0.2, 0.35 + r() * 0.2, 0.6 + r() * 0.25];
      c2 = [0.1 + r() * 0.15, 0.25 + r() * 0.2, 0.5 + r() * 0.2];
      c3 = [0.05 + r() * 0.1, 0.15 + r() * 0.12, 0.35 + r() * 0.2];
      sharpness = 1 + r() * 3;
    } else {
      // Greenish-blue (methane + haze combination)
      c1 = [0.2 + r() * 0.15, 0.5 + r() * 0.2, 0.45 + r() * 0.2];
      c2 = [0.12 + r() * 0.1, 0.38 + r() * 0.18, 0.35 + r() * 0.18];
      c3 = [0.06 + r() * 0.08, 0.22 + r() * 0.12, 0.2 + r() * 0.15];
      sharpness = 1 + r() * 2;
    }
  } else {
    // Frozen — dark blue to grey. More variety.
    c1 = [0.1 + r() * 0.15, 0.15 + r() * 0.18, 0.35 + r() * 0.25];
    c2 = [0.06 + r() * 0.12, 0.1 + r() * 0.15, 0.25 + r() * 0.2];
    c3 = [0.04 + r() * 0.08, 0.08 + r() * 0.1, 0.18 + r() * 0.15];
    sharpness = 0.5 + r() * 2;
  }

  // Apply entropy shifts from stellar environment
  c1 = applyEntropyShift(c1, met, uv, ageMod);
  c2 = applyEntropyShift(c2, met, uv, ageMod);
  c3 = applyEntropyShift(c3, met, uv, ageMod);

  const stCol = starColorFromTeff(stTeff);
  const glow = thermalGlow(t);

  // Atmosphere color with metallicity influence
  const atmosHue: [number, number, number] =
    cls.tempClass === 'scorching' ? [0.6 + r() * 0.3 + met.warm * 0.1, 0.15 + r() * 0.2, 0.05 + r() * 0.05] :
    cls.tempClass === 'hot' ? [0.3 + r() * 0.3, 0.1 + r() * 0.15 + met.cool * 0.1, 0.05 + r() * 0.1 + met.cool * 0.15] :
    cls.tempClass === 'cold' || cls.tempClass === 'frozen' ? [0.2 + r() * 0.2, 0.4 + r() * 0.2, 0.6 + r() * 0.25] :
    [0.1 + r() * 0.25 + met.warm * 0.1, 0.25 + r() * 0.25, 0.5 + r() * 0.3 + met.cool * 0.1];

  // Rings — probability based on mass, temperature, and structure
  const ringProb = cls.structure === 'gas'
    ? (cls.tempClass === 'cool' || cls.tempClass === 'cold' ? 0.35 : cls.tempClass === 'temperate' ? 0.2 : 0.08)
    : cls.structure === 'neptune' ? 0.05 : 0;
  const hasRings = r() < ringProb;
  const ringHue = r();
  const ringColor: [number, number, number] = [
    0.6 + ringHue * 0.3 + met.warm * 0.1,
    0.55 + ringHue * 0.25,
    0.45 + ringHue * 0.2 - met.warm * 0.1,
  ];

  return {
    c1, c2, c3, sharpness,
    atmosColor: atmosHue,
    atmosDens: 0.1 + r() * 0.45,
    sunColor: stCol,
    thermalGlowColor: glow,
    thermalStrength: t > 798 ? Math.min((t - 798) / 2000, 1) : 0,
    rotOff: r() * Math.PI * 2,
    seed: s,
    hasRings,
    ringColor,
    ringOpacity: hasRings ? 0.3 + r() * 0.5 : 0,
  };
}

// ═══════════════════════════════════════
// ROCKY UNIFORMS (6-layer altitude + clouds + high entropy)
// ═══════════════════════════════════════
export interface RockyUniforms {
  waterDeep: [number, number, number];
  waterSurf: [number, number, number];
  sand: [number, number, number];
  vegetation: [number, number, number];
  rock: [number, number, number];
  ice: [number, number, number];
  atmosColor: [number, number, number];
  atmosDens: number;
  sunColor: [number, number, number];
  cloudDens: number;
  cloudScale: number;
  thermalGlowColor: [number, number, number];
  thermalStrength: number;
  noiseStr: number;
  terrScale: number;
  rotOff: number;
  seed: number;
}

export function genRockyUniforms(
  p: Exoplanet,
  cls: ExoplanetClassification,
  stTeff: number,
  stMet: number,
  stLum: number,
  ctx?: StellarContext,
): RockyUniforms {
  const sc = ctx ?? makeStellarContext(stTeff, stMet, stLum);
  const s = makeSeed(p, stTeff, stMet, stLum);
  const r = mulberry32(s);
  const t = p.eqTemp ?? estimateTemp(p.orbitRadius, stLum);

  const met = metHueShift(sc.met);
  const uv = uvChromophore(sc.spectype);
  const ageMod = ageModifier(sc.age);

  // Iron-rich indicator from planet density
  const ironRich = cls.densityGcm3 > 6.5;
  const lowDensity = cls.densityGcm3 > 0 && cls.densityGcm3 < 3.0;

  let wD: [number, number, number], wS: [number, number, number],
    sa: [number, number, number], tr: [number, number, number],
    rk: [number, number, number], ic: [number, number, number];

  if (cls.tempClass === 'scorching') {
    // Lava worlds — 55 Cnc e style. Iron-rich = more silvery, normal = orange lava.
    if (ironRich) {
      wD = [0.85 + r() * 0.15, 0.55 + r() * 0.2, 0.15 + r() * 0.15];
      wS = [0.9 + r() * 0.1, 0.7 + r() * 0.2, 0.3 + r() * 0.15];
      sa = [0.2 + r() * 0.1, 0.18 + r() * 0.08, 0.15 + r() * 0.08];
    } else {
      wD = [0.9 + r() * 0.1, 0.5 + r() * 0.25, 0.1 + r() * 0.15];
      wS = [0.95 + r() * 0.05, 0.65 + r() * 0.25, 0.2 + r() * 0.2];
      sa = [0.06 + r() * 0.1, 0.04 + r() * 0.06, 0.03 + r() * 0.04];
    }
    tr = [0.04 + r() * 0.06, 0.02 + r() * 0.04, 0.015 + r() * 0.02];
    rk = [0.03 + r() * 0.05, 0.02 + r() * 0.03, 0.015 + r() * 0.02];
    ic = [0.95 + r() * 0.05, 0.4 + r() * 0.2, 0.08 + r() * 0.12];
  } else if (cls.tempClass === 'hot') {
    // Dark bare rock — LHS 3844b style. Iron-rich = more metallic grey.
    const glowR = t > 798 ? Math.min((t - 798) / 500, 0.8) : 0;
    if (ironRich) {
      wD = [0.25 + r() * 0.1 + glowR * 0.25, 0.22 + r() * 0.08, 0.2 + r() * 0.08];
      wS = [0.2 + r() * 0.1 + glowR * 0.2, 0.18 + r() * 0.06, 0.16 + r() * 0.06];
    } else {
      wD = [0.12 + r() * 0.12 + glowR * 0.3, 0.1 + r() * 0.08, 0.08 + r() * 0.08];
      wS = [0.08 + r() * 0.1 + glowR * 0.2, 0.07 + r() * 0.06, 0.05 + r() * 0.06];
    }
    sa = [0.08 + r() * 0.12, 0.06 + r() * 0.08, 0.04 + r() * 0.08];
    tr = [0.05 + r() * 0.08, 0.03 + r() * 0.06, 0.02 + r() * 0.04];
    rk = [0.03 + r() * 0.06, 0.02 + r() * 0.04, 0.015 + r() * 0.03];
    ic = [0.15 + r() * 0.12 + glowR * 0.4, 0.05 + r() * 0.08, 0.02 + r() * 0.04];
  } else if (cls.tempClass === 'warm') {
    // Venus-like OR bare rock. Metallicity influences cloud chemistry.
    const hasAtmo = r() > 0.25 - met.warm * 0.1; // high metallicity → more likely to have atmosphere
    if (hasAtmo) {
      // Venus-like sulfuric clouds — metallicity shifts hue
      const sulfurShift = met.warm * 0.15;
      wD = [0.88 + r() * 0.1 + sulfurShift, 0.8 + r() * 0.12, 0.6 + r() * 0.2];
      wS = [0.9 + r() * 0.08 + sulfurShift, 0.85 + r() * 0.1, 0.65 + r() * 0.2];
      sa = [0.82 + r() * 0.12, 0.75 + r() * 0.12, 0.55 + r() * 0.2];
      tr = [0.78 + r() * 0.12, 0.7 + r() * 0.12, 0.5 + r() * 0.2];
      rk = [0.7 + r() * 0.15, 0.62 + r() * 0.15, 0.42 + r() * 0.2];
      ic = [0.92 + r() * 0.08, 0.9 + r() * 0.08, 0.7 + r() * 0.2];
    } else {
      // Bare rock — Mars-like to Mercury-like range
      wD = [0.15 + r() * 0.15, 0.12 + r() * 0.12, 0.1 + r() * 0.1];
      wS = [0.12 + r() * 0.15, 0.1 + r() * 0.1, 0.08 + r() * 0.08];
      sa = [0.1 + r() * 0.15, 0.08 + r() * 0.1, 0.06 + r() * 0.08];
      tr = [0.06 + r() * 0.1, 0.05 + r() * 0.06, 0.04 + r() * 0.05];
      rk = [0.04 + r() * 0.08, 0.03 + r() * 0.05, 0.025 + r() * 0.04];
      ic = [0.12 + r() * 0.12, 0.1 + r() * 0.1, 0.08 + r() * 0.1];
    }
  } else if (cls.habitable && (cls.tempClass === 'temperate' || cls.tempClass === 'cool')) {
    // Earth-like — ocean-dominant world with continents
    const vegDark = uv.darkening; // M-dwarf photosynthesis → darker, possibly black vegetation
    wD = [0.02 + r() * 0.04, 0.1 + r() * 0.1, 0.35 + r() * 0.2];   // deep ocean — visible blue
    wS = [0.04 + r() * 0.04, 0.15 + r() * 0.1, 0.45 + r() * 0.2];   // shallow water — brighter blue
    sa = [0.5 + r() * 0.2, 0.4 + r() * 0.15, 0.2 + r() * 0.12];     // sand/coast — tan
    // Vegetation: green baseline, but M-dwarf → dark red/black photosynthesis
    tr = [0.05 + r() * 0.1 + vegDark * 0.25, 0.15 + r() * 0.2 - vegDark * 0.1, 0.05 + r() * 0.06];
    rk = [0.15 + r() * 0.1, 0.12 + r() * 0.08, 0.1 + r() * 0.06];   // rock — grey-brown
    ic = [0.88 + r() * 0.1, 0.9 + r() * 0.08, 0.95 + r() * 0.05];   // ice caps — bright white
  } else if (cls.tempClass === 'temperate') {
    // Dry temperate — Mars-like deserts with wider variety
    wD = [0.2 + r() * 0.25, 0.12 + r() * 0.18, 0.06 + r() * 0.12];
    wS = [0.25 + r() * 0.25, 0.15 + r() * 0.2, 0.08 + r() * 0.12];
    sa = [0.35 + r() * 0.3, 0.25 + r() * 0.25, 0.1 + r() * 0.15];
    tr = [0.15 + r() * 0.2, 0.1 + r() * 0.15, 0.05 + r() * 0.1];
    rk = [0.1 + r() * 0.15, 0.06 + r() * 0.1, 0.04 + r() * 0.08];
    ic = [0.55 + r() * 0.25, 0.58 + r() * 0.25, 0.6 + r() * 0.25];
  } else if (cls.tempClass === 'cool') {
    // Cool rocky — iron oxide reds to dusty tans
    if (ironRich) {
      wD = [0.7 + r() * 0.2, 0.3 + r() * 0.15, 0.08 + r() * 0.1];
      wS = [0.65 + r() * 0.2, 0.25 + r() * 0.15, 0.06 + r() * 0.08];
    } else {
      wD = [0.65 + r() * 0.2, 0.4 + r() * 0.2, 0.1 + r() * 0.1];
      wS = [0.6 + r() * 0.2, 0.35 + r() * 0.2, 0.08 + r() * 0.1];
    }
    sa = [0.55 + r() * 0.25, 0.3 + r() * 0.2, 0.08 + r() * 0.12];
    tr = [0.25 + r() * 0.15, 0.3 + r() * 0.2, 0.12 + r() * 0.12];
    rk = [0.12 + r() * 0.12, 0.1 + r() * 0.1, 0.08 + r() * 0.1];
    ic = [0.88 + r() * 0.1, 0.9 + r() * 0.08, 0.92 + r() * 0.06];
  } else if (cls.tempClass === 'cold') {
    // Titan-like or icy. Sub-types.
    const subtype = r();
    if (subtype > 0.5) {
      // Titan-like: orange haze
      wD = [0.8 + r() * 0.15, 0.5 + r() * 0.2, 0.05 + r() * 0.1];
      wS = [0.7 + r() * 0.2, 0.45 + r() * 0.2, 0.04 + r() * 0.08];
      sa = [0.6 + r() * 0.2, 0.38 + r() * 0.18, 0.08 + r() * 0.1];
      tr = [0.45 + r() * 0.2, 0.28 + r() * 0.15, 0.05 + r() * 0.06];
      rk = [0.12 + r() * 0.12, 0.08 + r() * 0.08, 0.05 + r() * 0.06];
      ic = [0.3 + r() * 0.15, 0.25 + r() * 0.12, 0.15 + r() * 0.12];
    } else {
      // Icy: blue-grey
      wD = [0.4 + r() * 0.2, 0.48 + r() * 0.2, 0.55 + r() * 0.2];
      wS = [0.35 + r() * 0.2, 0.42 + r() * 0.18, 0.5 + r() * 0.18];
      sa = [0.5 + r() * 0.2, 0.55 + r() * 0.15, 0.6 + r() * 0.15];
      tr = [0.28 + r() * 0.15, 0.32 + r() * 0.15, 0.38 + r() * 0.15];
      rk = [0.15 + r() * 0.12, 0.18 + r() * 0.12, 0.22 + r() * 0.12];
      ic = [0.78 + r() * 0.15, 0.82 + r() * 0.12, 0.88 + r() * 0.1];
    }
  } else {
    // Frozen worlds — wider range
    if (lowDensity) {
      // Low density frozen = porous ice/volatile
      wD = [0.82 + r() * 0.15, 0.85 + r() * 0.12, 0.9 + r() * 0.08];
      wS = [0.6 + r() * 0.15, 0.68 + r() * 0.15, 0.8 + r() * 0.15];
    } else {
      wD = [0.85 + r() * 0.12, 0.85 + r() * 0.12, 0.88 + r() * 0.1];
      wS = [0.55 + r() * 0.2, 0.62 + r() * 0.2, 0.72 + r() * 0.2];
    }
    sa = [0.75 + r() * 0.15, 0.78 + r() * 0.12, 0.7 + r() * 0.15];
    tr = [0.2 + r() * 0.15, 0.08 + r() * 0.1, 0.03 + r() * 0.05];
    rk = [0.12 + r() * 0.12, 0.05 + r() * 0.08, 0.02 + r() * 0.04];
    ic = [0.9 + r() * 0.08, 0.92 + r() * 0.06, 0.94 + r() * 0.05];
  }

  // Apply entropy shifts
  wD = applyEntropyShift(wD, met, uv, ageMod);
  wS = applyEntropyShift(wS, met, uv, ageMod);
  sa = applyEntropyShift(sa, met, uv, ageMod);
  tr = applyEntropyShift(tr, met, uv, ageMod);
  rk = applyEntropyShift(rk, met, uv, ageMod);
  ic = applyEntropyShift(ic, met, uv, ageMod);

  const stCol = starColorFromTeff(stTeff);
  const atmosMass = Math.min((p.mass || 1) / 3, 1);
  const atmosBase: [number, number, number] =
    cls.habitable ? [0.03 + r() * 0.12, 0.2 + r() * 0.2, 0.7 + r() * 0.25] :
    cls.tempClass === 'scorching' ? [0.6 + r() * 0.2, 0.2 + r() * 0.1, 0.05 + r() * 0.05] :
    cls.tempClass === 'warm' ? [0.8 + r() * 0.15, 0.75 + r() * 0.15, 0.4 + r() * 0.25] :
    cls.tempClass === 'cold' ? [0.3 + r() * 0.15, 0.25 + r() * 0.15, 0.15 + r() * 0.1] :
    [stCol[0] * 0.2 + r() * 0.15, stCol[1] * 0.25 + r() * 0.15, stCol[2] * 0.4 + r() * 0.2];

  const cloudDens =
    cls.tempClass === 'scorching' ? r() * 0.2 :
    cls.tempClass === 'warm' ? 0.3 + r() * 0.45 :
    cls.habitable ? 0.2 + r() * 0.5 :
    cls.tempClass === 'cool' ? r() * 0.2 :
    0.05 + r() * 0.3;

  const glow = thermalGlow(t);

  return {
    waterDeep: wD, waterSurf: wS, sand: sa, vegetation: tr, rock: rk, ice: ic,
    atmosColor: atmosBase,
    atmosDens: 0.02 + atmosMass * 0.35 + r() * 0.12,
    sunColor: stCol,
    cloudDens,
    cloudScale: 0.3 + r() * 1.2,
    thermalGlowColor: glow,
    thermalStrength: t > 798 ? Math.min((t - 798) / 2000, 1) : 0,
    noiseStr: cls.tempClass === 'scorching' ? 0.15 + r() * 0.2
      : cls.habitable ? 0.15 + r() * 0.1  // jsulpis default=0.2, range 0-0.4
      : 0.1 + r() * 0.25,
    terrScale: cls.habitable ? 0.6 + r() * 0.4 : 0.3 + r() * 1.0,  // jsulpis default=0.8
    rotOff: r() * Math.PI * 2,
    seed: s,
  };
}
