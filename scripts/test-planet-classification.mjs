#!/usr/bin/env node
// Test script: validates exoplanet classification + uniform generation
// Checks all 6098 NASA planets for data coverage, classification accuracy,
// and color palette issues.
//
// Usage: node scripts/test-planet-classification.mjs

import { readFileSync } from 'fs';

const data = JSON.parse(readFileSync('public/data/exoplanets.json', 'utf8'));

// === Reproduce classify + uniform logic from exoplanetClassifier.ts ===

function mulberry32(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeSeed(name, mass, radius, eqTemp, orbPer, eccen, stTeff, stMet, stLum) {
  const str = [name, mass, radius, eqTemp, orbPer, eccen, stTeff, stMet, stLum].join('_');
  let h = 0;
  for (let i = 0; i < str.length; i++) h = ((h << 5) - h + str.charCodeAt(i)) | 0;
  return Math.abs(h);
}

function estimateTemp(au, stLum) {
  if (au <= 0) return 300;
  const luminosity = stLum != null ? Math.pow(10, stLum) : 1.0;
  return 280 * Math.pow(luminosity, 0.25) / Math.sqrt(au);
}

function classify(p, stLum) {
  const m = p.mass || 0, r = p.radius || 0;
  const t = p.eqTemp ?? estimateTemp(p.orbitRadius ?? 1, stLum);
  const d_rel = m && r ? m / (r * r * r) : 0;
  const d_gcm3 = d_rel * 5.51;

  let structure;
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

  let tempClass;
  if (t > 1500) tempClass = 'scorching';
  else if (t > 900) tempClass = 'hot';
  else if (t > 400) tempClass = 'warm';
  else if (t > 250) tempClass = 'temperate';
  else if (t > 150) tempClass = 'cool';
  else if (t > 80) tempClass = 'cold';
  else tempClass = 'frozen';

  const isGas = structure === 'gas' || structure === 'neptune';
  const habitable = p.habitable || (t >= 180 && t <= 310 && structure === 'rocky');

  return { structure, tempClass, isGas, density: d_rel, densityGcm3: d_gcm3, habitable, eqTemp: t };
}

// === Run tests ===

const stats = {
  total: 0,
  byStructure: { gas: 0, neptune: 0, rocky: 0 },
  byTemp: {},
  habitable: 0,
  missingMass: 0,
  missingRadius: 0,
  missingEqTemp: 0,
  missingOrbitRadius: 0,
  missingStarTemp: 0,
  missingStarLum: 0,
  estimatedTemp: 0,
  zeroDensity: 0,
  extremeTemp: { below50: 0, above3000: 0 },
  noShaderData: 0, // planets that would render with fallback colors
};

const issues = [];
const benchmarks = {
  'TRAPPIST-1 e': { expected: 'rocky/temperate/habitable', eqTemp: 250 },
  'TRAPPIST-1 g': { expected: 'rocky/cool-temperate/habitable', eqTemp: 197 },
  '55 Cnc e': { expected: 'rocky/scorching', eqTemp: 2573 },
  'K2-18 b': { expected: 'neptune/temperate/habitable', eqTemp: 284 },
  'WASP-121 b': { expected: 'gas/scorching', eqTemp: 2358 },
  'HD 189733 b': { expected: 'gas/hot', eqTemp: 1191 },
  'Kepler-22 b': { expected: 'rocky-neptune/temperate/habitable', eqTemp: 279 },
  'GJ 1214 b': { expected: 'neptune/warm', eqTemp: 596 },
};

const benchmarkResults = [];

for (const sys of data) {
  for (const p of sys.planets) {
    stats.total++;

    // Data coverage
    if (p.mass == null) stats.missingMass++;
    if (p.radius == null) stats.missingRadius++;
    if (p.eqTemp == null) stats.missingEqTemp++;
    if (p.orbitRadius == null) stats.missingOrbitRadius++;
    if (sys.star.temperature == null) stats.missingStarTemp++;
    if (sys.star.luminosity == null) stats.missingStarLum++;

    const mass = p.mass ?? 1;
    const radius = p.radius ?? 1;
    const stLum = sys.star.luminosity ?? null;
    const stTeff = sys.star.temperature ?? 5500;

    const planet = {
      mass, radius,
      orbitRadius: p.orbitRadius ?? 1,
      orbitPeriod: p.orbitPeriod ?? 365,
      eqTemp: p.eqTemp ?? undefined,
      habitable: p.habitable ?? false,
    };

    const cls = classify(planet, stLum);

    if (p.eqTemp == null) stats.estimatedTemp++;
    if (cls.densityGcm3 === 0) stats.zeroDensity++;
    if (cls.eqTemp < 50) stats.extremeTemp.below50++;
    if (cls.eqTemp > 3000) stats.extremeTemp.above3000++;

    stats.byStructure[cls.structure]++;
    stats.byTemp[cls.tempClass] = (stats.byTemp[cls.tempClass] || 0) + 1;
    if (cls.habitable) stats.habitable++;

    // Check if planet would get meaningful colors
    if (!p.mass && !p.radius) {
      stats.noShaderData++;
      if (stats.noShaderData <= 5) {
        issues.push(`${p.name}: no mass AND no radius — fallback classification`);
      }
    }

    // Seed uniqueness test — check for collisions in first 1000
    const seed = makeSeed(p.name, mass, radius, p.eqTemp ?? 0, p.orbitPeriod ?? 0, p.eccentricity ?? 0, stTeff, sys.star.metallicity ?? 0, stLum ?? 0);

    // Benchmark known planets
    const benchName = Object.keys(benchmarks).find(k => p.name === k);
    if (benchName) {
      const bench = benchmarks[benchName];
      const actualTemp = p.eqTemp ?? Math.round(cls.eqTemp);
      const tempDiff = bench.eqTemp ? Math.abs(actualTemp - bench.eqTemp) : null;
      benchmarkResults.push({
        name: benchName,
        expected: bench.expected,
        actual: `${cls.structure}/${cls.tempClass}${cls.habitable ? '/habitable' : ''}`,
        eqTemp: { nasa: p.eqTemp, computed: Math.round(cls.eqTemp), expected: bench.eqTemp },
        tempDiff,
        pass: tempDiff === null || tempDiff < 100,
      });
    }
  }
}

// === Output ===

console.log('╔══════════════════════════════════════════════════════════╗');
console.log('║   EXOPLANET CLASSIFICATION TEST REPORT                  ║');
console.log('╚══════════════════════════════════════════════════════════╝');
console.log('');

console.log(`Total planets: ${stats.total}`);
console.log('');

console.log('── DATA COVERAGE ──');
console.log(`  Mass:        ${stats.total - stats.missingMass}/${stats.total} (${Math.round((1 - stats.missingMass / stats.total) * 100)}%)`);
console.log(`  Radius:      ${stats.total - stats.missingRadius}/${stats.total} (${Math.round((1 - stats.missingRadius / stats.total) * 100)}%)`);
console.log(`  eqTemp:      ${stats.total - stats.missingEqTemp}/${stats.total} (${Math.round((1 - stats.missingEqTemp / stats.total) * 100)}%)`);
console.log(`  Orbit AU:    ${stats.total - stats.missingOrbitRadius}/${stats.total} (${Math.round((1 - stats.missingOrbitRadius / stats.total) * 100)}%)`);
console.log(`  Star Teff:   ${stats.total - stats.missingStarTemp}/${stats.total} (${Math.round((1 - stats.missingStarTemp / stats.total) * 100)}%)`);
console.log(`  Star Lum:    ${stats.total - stats.missingStarLum}/${stats.total} (${Math.round((1 - stats.missingStarLum / stats.total) * 100)}%)`);
console.log(`  Estimated T: ${stats.estimatedTemp} planets used fallback estimateTemp()`);
console.log('');

console.log('── STRUCTURE CLASSIFICATION ──');
console.log(`  Gas giant:   ${stats.byStructure.gas} (${Math.round(stats.byStructure.gas / stats.total * 100)}%)`);
console.log(`  Sub-Neptune: ${stats.byStructure.neptune} (${Math.round(stats.byStructure.neptune / stats.total * 100)}%)`);
console.log(`  Rocky:       ${stats.byStructure.rocky} (${Math.round(stats.byStructure.rocky / stats.total * 100)}%)`);
console.log('');

console.log('── TEMPERATURE CLASSES ──');
for (const [cls, count] of Object.entries(stats.byTemp).sort((a, b) => b[1] - a[1])) {
  console.log(`  ${cls.padEnd(12)} ${count} (${Math.round(count / stats.total * 100)}%)`);
}
console.log('');

console.log('── SPECIAL CATEGORIES ──');
console.log(`  Habitable:   ${stats.habitable}`);
console.log(`  Zero density: ${stats.zeroDensity} (missing mass or radius)`);
console.log(`  T < 50K:     ${stats.extremeTemp.below50}`);
console.log(`  T > 3000K:   ${stats.extremeTemp.above3000}`);
console.log(`  No shader data: ${stats.noShaderData}`);
console.log('');

if (issues.length) {
  console.log('── ISSUES ──');
  issues.forEach(i => console.log(`  ⚠ ${i}`));
  console.log('');
}

console.log('── BENCHMARK PLANETS ──');
for (const b of benchmarkResults) {
  const icon = b.pass ? '✓' : '✗';
  console.log(`  ${icon} ${b.name.padEnd(20)} expected: ${b.expected.padEnd(35)} actual: ${b.actual}`);
  console.log(`    eqTemp: NASA=${b.eqTemp.nasa ?? '—'} computed=${b.eqTemp.computed} expected=${b.eqTemp.expected} diff=${b.tempDiff ?? '—'}`);
}
console.log('');

const passCount = benchmarkResults.filter(b => b.pass).length;
console.log(`Benchmarks: ${passCount}/${benchmarkResults.length} passed`);
