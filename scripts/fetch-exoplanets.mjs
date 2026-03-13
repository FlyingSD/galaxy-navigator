#!/usr/bin/env node
// Fetches confirmed exoplanet data from NASA Exoplanet Archive TAP API
// and generates a JSON file for the app to consume at runtime.
//
// Usage: node scripts/fetch-exoplanets.mjs
// Output: public/data/exoplanets.json

const TAP_BASE = 'https://exoplanetarchive.ipac.caltech.edu/TAP/sync';

const QUERY = `
SELECT
  pl_name, hostname, pl_masse, pl_rade, pl_orbper, pl_orbsmax,
  pl_eqt, pl_bmasse, pl_bmassprov,
  pl_orbincl, pl_orbeccen, pl_orblper,
  st_teff, st_mass, st_rad, st_spectype, st_met,
  ra, dec, sy_dist, sy_bmag, sy_vmag,
  disc_year, disc_facility
FROM pscomppars
WHERE pl_controv_flag = 0
ORDER BY hostname, pl_orbsmax
`.trim().replace(/\n/g, ' ');

const url = `${TAP_BASE}?query=${encodeURIComponent(QUERY)}&format=json`;

console.log('Fetching exoplanet data from NASA TAP API...');
console.log(`Query: ${QUERY}\n`);

const res = await fetch(url);
if (!res.ok) {
  console.error(`HTTP ${res.status}: ${await res.text()}`);
  process.exit(1);
}

const rows = await res.json();
console.log(`Received ${rows.length} planet entries`);

// Group planets by host star → star systems
const systemsMap = new Map();

for (const row of rows) {
  const hostname = row.hostname;
  if (!hostname) continue;

  if (!systemsMap.has(hostname)) {
    // Compute B-V from B and V magnitudes
    const bv =
      row.sy_bmag != null && row.sy_vmag != null
        ? Math.round((row.sy_bmag - row.sy_vmag) * 100) / 100
        : null;

    systemsMap.set(hostname, {
      id: slugify(hostname),
      name: hostname,
      ra: row.ra ?? null, // degrees (J2000)
      dec: row.dec ?? null, // degrees (J2000)
      distance: row.sy_dist ?? null, // parsecs
      distanceLy: row.sy_dist != null ? Math.round(row.sy_dist * 3.26156 * 100) / 100 : null,
      star: {
        name: hostname,
        type: row.st_spectype?.trim() || null,
        temperature: row.st_teff ?? null,
        mass: row.st_mass ?? null,
        radius: row.st_rad ?? null,
        bv,
      },
      planets: [],
    });
  }

  const system = systemsMap.get(hostname);

  // Determine if planet is in habitable zone (rough: equilibrium temp 180-310 K)
  const eqTemp = row.pl_eqt;
  const habitable = eqTemp != null ? eqTemp >= 180 && eqTemp <= 310 : false;

  // Use best mass estimate
  const mass = row.pl_masse ?? row.pl_bmasse ?? null;

  system.planets.push({
    name: row.pl_name,
    mass, // Earth masses
    radius: row.pl_rade ?? null, // Earth radii
    orbitRadius: row.pl_orbsmax ?? null, // AU
    orbitPeriod: row.pl_orbper ?? null, // days
    eqTemp: eqTemp ?? null, // K
    habitable,
    inclination: row.pl_orbincl ?? null, // degrees
    eccentricity: row.pl_orbeccen ?? null, // 0-1
    longPericenter: row.pl_orblper ?? null, // degrees
    discoveryYear: row.disc_year ?? null,
    facility: row.disc_facility ?? null,
  });
}

const systems = [...systemsMap.values()];

// Sort: systems with more planets first, then by distance
systems.sort((a, b) => {
  const diff = b.planets.length - a.planets.length;
  if (diff !== 0) return diff;
  if (a.distance == null) return 1;
  if (b.distance == null) return -1;
  return a.distance - b.distance;
});

// Stats
const totalPlanets = systems.reduce((s, sys) => s + sys.planets.length, 0);
const withDistance = systems.filter((s) => s.distance != null).length;
const withCoords = systems.filter((s) => s.ra != null && s.dec != null).length;
const multiPlanet = systems.filter((s) => s.planets.length >= 2).length;
const habitablePlanets = systems.reduce(
  (s, sys) => s + sys.planets.filter((p) => p.habitable).length,
  0,
);

console.log(`\nGenerated ${systems.length} star systems with ${totalPlanets} planets`);
console.log(`  Multi-planet systems: ${multiPlanet}`);
console.log(`  Systems with distance: ${withDistance}`);
console.log(`  Systems with RA/Dec: ${withCoords}`);
console.log(`  Potentially habitable planets: ${habitablePlanets}`);

// Write output
const fs = await import('fs');
const path = await import('path');

const outDir = path.join(process.cwd(), 'public', 'data');
fs.mkdirSync(outDir, { recursive: true });

const outPath = path.join(outDir, 'exoplanets.json');
fs.writeFileSync(outPath, JSON.stringify(systems));

const sizeMB = (Buffer.byteLength(JSON.stringify(systems)) / 1024 / 1024).toFixed(2);
console.log(`\nWritten to ${outPath} (${sizeMB} MB)`);

function slugify(name) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}
