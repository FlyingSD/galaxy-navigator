// Science-based exoplanet classification and uniform generation.
// Ported from standalone WebGL2 renderer — Sudarsky classes, Chen & Kipping,
// JWST-informed colors, blackbody thermal glow.
// Sources: NASA Exoplanet Archive, Sudarsky et al. 2000, Chen & Kipping 2017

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
  else if (!m) structure = 'gas'; // r > 4 implied (previous branches cover r <= 4)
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
  // T_eq = 280K × (L/L☉)^0.25 / sqrt(a/AU)
  // stLum is log10(L/L☉) from NASA — convert to linear
  const luminosity = stLum != null ? Math.pow(10, stLum) : 1.0;
  return 280 * Math.pow(luminosity, 0.25) / Math.sqrt(au);
}

// ═══════════════════════════════════════
// GAS UNIFORMS (Sudarsky + JWST)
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
}

export function genGasUniforms(
  p: Exoplanet,
  cls: ExoplanetClassification,
  stTeff: number,
  stMet: number,
  stLum: number,
): GasUniforms {
  const s = makeSeed(p, stTeff, stMet, stLum);
  const r = mulberry32(s);
  const t = p.eqTemp ?? estimateTemp(p.orbitRadius, stLum);
  const isNeptune = cls.structure === 'neptune';

  let c1: [number, number, number], c2: [number, number, number], c3: [number, number, number];
  let sharpness: number;

  if (cls.tempClass === 'scorching') {
    if (isNeptune) {
      c1 = [0.86 + r() * 0.08, 0.84 + r() * 0.06, 0.78 + r() * 0.06];
      c2 = [0.75 + r() * 0.1, 0.7 + r() * 0.1, 0.65 + r() * 0.1];
      c3 = [0.6 + r() * 0.1, 0.55 + r() * 0.08, 0.5 + r() * 0.08];
      sharpness = 1.5 + r() * 2;
    } else {
      c1 = [0.12 + r() * 0.05, 0.02 + r() * 0.02, 0.02];
      c2 = [0.08 + r() * 0.04, 0.015 + r() * 0.015, 0.01];
      c3 = [0.04 + r() * 0.03, 0.01, 0.005];
      sharpness = 1 + r() * 1.5;
    }
  } else if (cls.tempClass === 'hot') {
    const isBluish = r() > 0.65;
    if (isBluish) {
      c1 = [0.12 + r() * 0.06, 0.2 + r() * 0.08, 0.47 + r() * 0.12];
      c2 = [0.08 + r() * 0.04, 0.15 + r() * 0.06, 0.35 + r() * 0.1];
      c3 = [0.03 + r() * 0.02, 0.06 + r() * 0.03, 0.15 + r() * 0.06];
      sharpness = 1.5 + r() * 2;
    } else {
      c1 = [0.16 + r() * 0.06, 0.1 + r() * 0.04, 0.06 + r() * 0.03];
      c2 = [0.1 + r() * 0.05, 0.06 + r() * 0.03, 0.04 + r() * 0.02];
      c3 = [0.04 + r() * 0.02, 0.025 + r() * 0.015, 0.02];
      sharpness = 1.5 + r() * 2;
    }
  } else if (cls.tempClass === 'warm') {
    if (isNeptune) {
      c1 = [0.82 + r() * 0.06, 0.78 + r() * 0.06, 0.72 + r() * 0.06];
      c2 = [0.75 + r() * 0.08, 0.7 + r() * 0.08, 0.65 + r() * 0.08];
      c3 = [0.6 + r() * 0.1, 0.55 + r() * 0.08, 0.5 + r() * 0.08];
      sharpness = 1 + r() * 1.5;
    } else {
      c1 = [0.31 + r() * 0.08, 0.51 + r() * 0.08, 0.78 + r() * 0.08];
      c2 = [0.25 + r() * 0.06, 0.42 + r() * 0.06, 0.68 + r() * 0.08];
      c3 = [0.12 + r() * 0.04, 0.2 + r() * 0.04, 0.45 + r() * 0.06];
      sharpness = 1 + r() * 1.5;
    }
  } else if (cls.tempClass === 'temperate') {
    if (isNeptune) {
      c1 = [0.24 + r() * 0.08, 0.47 + r() * 0.1, 0.55 + r() * 0.1];
      c2 = [0.35 + r() * 0.08, 0.55 + r() * 0.08, 0.65 + r() * 0.08];
      c3 = [0.08 + r() * 0.04, 0.15 + r() * 0.06, 0.25 + r() * 0.06];
      sharpness = 2 + r() * 3;
    } else {
      c1 = [0.94 + r() * 0.04, 0.94 + r() * 0.04, 0.96 + r() * 0.03];
      c2 = [0.88 + r() * 0.06, 0.9 + r() * 0.05, 0.92 + r() * 0.04];
      c3 = [0.7 + r() * 0.08, 0.78 + r() * 0.06, 0.86 + r() * 0.06];
      sharpness = 2 + r() * 4;
    }
  } else if (cls.tempClass === 'cool') {
    const isJupiterLike = r() > 0.4;
    if (isJupiterLike) {
      c1 = [0.82 + r() * 0.1, 0.75 + r() * 0.08, 0.63 + r() * 0.08];
      c2 = [0.67 + r() * 0.08, 0.43 + r() * 0.1, 0.25 + r() * 0.08];
      c3 = [0.92 + r() * 0.05, 0.88 + r() * 0.05, 0.82 + r() * 0.05];
      sharpness = 3 + r() * 5;
    } else {
      c1 = [0.86 + r() * 0.06, 0.78 + r() * 0.06, 0.63 + r() * 0.06];
      c2 = [0.75 + r() * 0.08, 0.67 + r() * 0.08, 0.51 + r() * 0.08];
      c3 = [0.92 + r() * 0.04, 0.88 + r() * 0.04, 0.76 + r() * 0.06];
      sharpness = 2 + r() * 3;
    }
  } else if (cls.tempClass === 'cold') {
    const thickHaze = r() > 0.5;
    if (thickHaze) {
      c1 = [0.67 + r() * 0.06, 0.82 + r() * 0.04, 0.86 + r() * 0.04];
      c2 = [0.55 + r() * 0.06, 0.71 + r() * 0.06, 0.78 + r() * 0.06];
      c3 = [0.45 + r() * 0.06, 0.6 + r() * 0.06, 0.7 + r() * 0.06];
      sharpness = 1 + r() * 2;
    } else {
      c1 = [0.31 + r() * 0.06, 0.51 + r() * 0.06, 0.78 + r() * 0.06];
      c2 = [0.2 + r() * 0.06, 0.4 + r() * 0.06, 0.65 + r() * 0.06];
      c3 = [0.12 + r() * 0.04, 0.25 + r() * 0.04, 0.5 + r() * 0.06];
      sharpness = 1.5 + r() * 2;
    }
  } else {
    c1 = [0.2 + r() * 0.06, 0.27 + r() * 0.06, 0.51 + r() * 0.06];
    c2 = [0.15 + r() * 0.05, 0.22 + r() * 0.05, 0.42 + r() * 0.06];
    c3 = [0.1 + r() * 0.04, 0.15 + r() * 0.04, 0.3 + r() * 0.05];
    sharpness = 1 + r() * 1.5;
  }

  const stCol = starColorFromTeff(stTeff);
  const glow = thermalGlow(t);
  const atmosHue: [number, number, number] =
    cls.tempClass === 'scorching' ? [0.7 + r() * 0.2, 0.24 + r() * 0.1, 0.08] :
    cls.tempClass === 'hot' ? [0.4 + r() * 0.2, 0.15 + r() * 0.1, 0.08 + r() * 0.05] :
    cls.tempClass === 'cold' || cls.tempClass === 'frozen' ? [0.31 + r() * 0.15, 0.51 + r() * 0.1, 0.78 + r() * 0.1] :
    [0.2 + r() * 0.15, 0.35 + r() * 0.15, 0.65 + r() * 0.15];

  return {
    c1, c2, c3, sharpness,
    atmosColor: atmosHue,
    atmosDens: 0.15 + r() * 0.35,
    sunColor: stCol,
    thermalGlowColor: glow,
    thermalStrength: t > 798 ? Math.min((t - 798) / 2000, 1) : 0,
    rotOff: r() * Math.PI * 2,
    seed: s,
  };
}

// ═══════════════════════════════════════
// ROCKY UNIFORMS (6-layer altitude + clouds)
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
): RockyUniforms {
  const s = makeSeed(p, stTeff, stMet, stLum);
  const r = mulberry32(s);
  const t = p.eqTemp ?? estimateTemp(p.orbitRadius, stLum);

  let wD: [number, number, number], wS: [number, number, number],
    sa: [number, number, number], tr: [number, number, number],
    rk: [number, number, number], ic: [number, number, number];

  if (cls.tempClass === 'scorching') {
    wD = [1, 0.63 + r() * 0.1, 0.16 + r() * 0.08];
    wS = [1, 0.78 + r() * 0.1, 0.31 + r() * 0.1];
    sa = [0.1 + r() * 0.06, 0.06 + r() * 0.04, 0.04 + r() * 0.02];
    tr = [0.06 + r() * 0.04, 0.03 + r() * 0.02, 0.02];
    rk = [0.04 + r() * 0.03, 0.025 + r() * 0.02, 0.02];
    ic = [1, 0.47 + r() * 0.12, 0.1 + r() * 0.08];
  } else if (cls.tempClass === 'hot') {
    const glowR = t > 798 ? Math.min((t - 798) / 500, 0.8) : 0;
    wD = [0.18 + r() * 0.06 + glowR * 0.3, 0.16 + r() * 0.04, 0.14 + r() * 0.04];
    wS = [0.14 + r() * 0.05 + glowR * 0.2, 0.12 + r() * 0.03, 0.1 + r() * 0.03];
    sa = [0.12 + r() * 0.06, 0.1 + r() * 0.04, 0.08 + r() * 0.04];
    tr = [0.08 + r() * 0.04, 0.06 + r() * 0.03, 0.05 + r() * 0.02];
    rk = [0.06 + r() * 0.03, 0.04 + r() * 0.02, 0.03 + r() * 0.02];
    ic = [0.2 + r() * 0.08 + glowR * 0.4, 0.08 + r() * 0.04, 0.04 + r() * 0.02];
  } else if (cls.tempClass === 'warm') {
    const hasAtmo = r() > 0.3;
    if (hasAtmo) {
      wD = [0.96 + r() * 0.03, 0.9 + r() * 0.04, 0.78 + r() * 0.06];
      wS = [0.98 + r() * 0.02, 0.94 + r() * 0.03, 0.82 + r() * 0.06];
      sa = [0.92 + r() * 0.04, 0.86 + r() * 0.04, 0.72 + r() * 0.06];
      tr = [0.88 + r() * 0.04, 0.82 + r() * 0.04, 0.68 + r() * 0.06];
      rk = [0.84 + r() * 0.04, 0.78 + r() * 0.04, 0.64 + r() * 0.06];
      ic = [1, 0.98 + r() * 0.02, 0.86 + r() * 0.06];
    } else {
      wD = [0.24 + r() * 0.06, 0.22 + r() * 0.04, 0.2 + r() * 0.04];
      wS = [0.2 + r() * 0.06, 0.18 + r() * 0.04, 0.16 + r() * 0.04];
      sa = [0.16 + r() * 0.06, 0.14 + r() * 0.04, 0.12 + r() * 0.04];
      tr = [0.12 + r() * 0.04, 0.1 + r() * 0.03, 0.08 + r() * 0.03];
      rk = [0.08 + r() * 0.04, 0.06 + r() * 0.03, 0.05 + r() * 0.02];
      ic = [0.2 + r() * 0.06, 0.18 + r() * 0.04, 0.16 + r() * 0.04];
    }
  } else if (cls.habitable && (cls.tempClass === 'temperate' || cls.tempClass === 'cool')) {
    wD = [0 + r() * 0.02, 0.08 + r() * 0.04, 0.35 + r() * 0.15];
    wS = [0.02 + r() * 0.02, 0.12 + r() * 0.06, 0.42 + r() * 0.15];
    sa = [0.47 + r() * 0.15, 0.39 + r() * 0.12, 0.24 + r() * 0.08];
    tr = [0.02 + r() * 0.08, 0.1 + r() * 0.15, 0.06 + r() * 0.04];
    rk = [0.15 + r() * 0.06, 0.12 + r() * 0.04, 0.12 + r() * 0.04];
    ic = [0.94 + r() * 0.04, 0.96 + r() * 0.03, 0.98 + r() * 0.02];
  } else if (cls.tempClass === 'temperate') {
    wD = [0.3 + r() * 0.15, 0.2 + r() * 0.1, 0.1 + r() * 0.06];
    wS = [0.35 + r() * 0.15, 0.25 + r() * 0.1, 0.12 + r() * 0.06];
    sa = [0.5 + r() * 0.2, 0.35 + r() * 0.15, 0.15 + r() * 0.08];
    tr = [0.25 + r() * 0.1, 0.18 + r() * 0.08, 0.1 + r() * 0.05];
    rk = [0.15 + r() * 0.08, 0.1 + r() * 0.05, 0.08 + r() * 0.03];
    ic = [0.7 + r() * 0.15, 0.72 + r() * 0.12, 0.75 + r() * 0.1];
  } else if (cls.tempClass === 'cool') {
    wD = [0.8 + r() * 0.1, 0.47 + r() * 0.1, 0.13 + r() * 0.06];
    wS = [0.75 + r() * 0.1, 0.42 + r() * 0.1, 0.1 + r() * 0.06];
    sa = [0.7 + r() * 0.12, 0.4 + r() * 0.1, 0.12 + r() * 0.06];
    tr = [0.33 + r() * 0.08, 0.42 + r() * 0.08, 0.18 + r() * 0.06];
    rk = [0.2 + r() * 0.06, 0.18 + r() * 0.04, 0.14 + r() * 0.04];
    ic = [0.96 + r() * 0.03, 0.96 + r() * 0.03, 0.96 + r() * 0.03];
  } else if (cls.tempClass === 'cold') {
    const hasTitanAtmo = r() > 0.6;
    if (hasTitanAtmo) {
      wD = [0.91 + r() * 0.04, 0.64 + r() * 0.06, 0.09 + r() * 0.04];
      wS = [0.85 + r() * 0.06, 0.58 + r() * 0.06, 0.07 + r() * 0.04];
      sa = [0.75 + r() * 0.08, 0.5 + r() * 0.08, 0.12 + r() * 0.04];
      tr = [0.6 + r() * 0.08, 0.4 + r() * 0.06, 0.08 + r() * 0.03];
      rk = [0.2 + r() * 0.06, 0.14 + r() * 0.04, 0.1 + r() * 0.03];
      ic = [0.4 + r() * 0.1, 0.35 + r() * 0.08, 0.25 + r() * 0.06];
    } else {
      wD = [0.55 + r() * 0.1, 0.6 + r() * 0.1, 0.65 + r() * 0.1];
      wS = [0.5 + r() * 0.1, 0.55 + r() * 0.08, 0.6 + r() * 0.08];
      sa = [0.65 + r() * 0.08, 0.68 + r() * 0.06, 0.72 + r() * 0.06];
      tr = [0.4 + r() * 0.08, 0.43 + r() * 0.06, 0.48 + r() * 0.06];
      rk = [0.25 + r() * 0.06, 0.28 + r() * 0.06, 0.32 + r() * 0.06];
      ic = [0.88 + r() * 0.06, 0.9 + r() * 0.05, 0.94 + r() * 0.04];
    }
  } else {
    wD = [0.91 + r() * 0.05, 0.91 + r() * 0.05, 0.94 + r() * 0.04];
    wS = [0.69 + r() * 0.08, 0.77 + r() * 0.06, 0.87 + r() * 0.06];
    sa = [0.88 + r() * 0.05, 0.88 + r() * 0.05, 0.82 + r() * 0.06];
    tr = [0.29 + r() * 0.08, 0.1 + r() * 0.06, 0.04 + r() * 0.03];
    rk = [0.2 + r() * 0.06, 0.08 + r() * 0.04, 0.03 + r() * 0.02];
    ic = [0.96 + r() * 0.03, 0.97 + r() * 0.02, 0.98 + r() * 0.02];
  }

  const stCol = starColorFromTeff(stTeff);
  const atmosMass = Math.min((p.mass || 1) / 3, 1);
  const atmosBase: [number, number, number] =
    cls.habitable ? [0.05 + r() * 0.1, 0.3 + r() * 0.1, 0.9] :
    cls.tempClass === 'scorching' ? [0.7, 0.24, 0.08] :
    cls.tempClass === 'warm' ? [0.9, 0.85, 0.6] :
    cls.tempClass === 'cold' ? [0.4, 0.35, 0.2] :
    [stCol[0] * 0.3, stCol[1] * 0.35, stCol[2] * 0.5];

  const cloudDens =
    cls.tempClass === 'scorching' ? r() * 0.15 :
    cls.tempClass === 'warm' ? 0.4 + r() * 0.3 :
    cls.habitable ? 0.25 + r() * 0.4 :
    cls.tempClass === 'cool' ? r() * 0.15 :
    0.1 + r() * 0.2;

  const glow = thermalGlow(t);

  return {
    waterDeep: wD, waterSurf: wS, sand: sa, vegetation: tr, rock: rk, ice: ic,
    atmosColor: atmosBase,
    atmosDens: 0.02 + atmosMass * 0.35 + r() * 0.08,
    sunColor: stCol,
    cloudDens,
    cloudScale: 0.5 + r() * 1,
    thermalGlowColor: glow,
    thermalStrength: t > 798 ? Math.min((t - 798) / 2000, 1) : 0,
    noiseStr: cls.tempClass === 'scorching' ? 0.15 + r() * 0.15 : 0.1 + r() * 0.2,
    terrScale: 0.4 + r() * 0.8,
    rotOff: r() * Math.PI * 2,
    seed: s,
  };
}
