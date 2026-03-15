/**
 * Fetch real orbital elements + physical data for planets and major moons
 * from JPL Horizons API. No API key needed.
 *
 * Usage: node scripts/fetch-solar-system.mjs
 * Output: public/data/solar-system-orbits.json
 */

import { writeFileSync } from 'fs';

const HORIZONS_API = 'https://ssd.jpl.nasa.gov/api/horizons.api';

// Bodies to fetch: { name, nameBg, id, center, parent }
// center: '10' = Sun (for planets), 'X99' = planet center (for moons)
const BODIES = [
  // --- Planets (orbit around Sun) ---
  { name: 'Mercury', nameBg: 'Меркурий', id: '199', center: '10', parent: null },
  { name: 'Venus', nameBg: 'Венера', id: '299', center: '10', parent: null },
  { name: 'Earth', nameBg: 'Земя', id: '399', center: '10', parent: null },
  { name: 'Mars', nameBg: 'Марс', id: '499', center: '10', parent: null },
  { name: 'Jupiter', nameBg: 'Юпитер', id: '599', center: '10', parent: null },
  { name: 'Saturn', nameBg: 'Сатурн', id: '699', center: '10', parent: null },
  { name: 'Uranus', nameBg: 'Уран', id: '799', center: '10', parent: null },
  { name: 'Neptune', nameBg: 'Нептун', id: '899', center: '10', parent: null },

  // --- Earth's moon ---
  { name: 'Moon', nameBg: 'Луна', id: '301', center: '399', parent: 'Earth' },

  // --- Mars moons ---
  { name: 'Phobos', nameBg: 'Фобос', id: '401', center: '499', parent: 'Mars' },
  { name: 'Deimos', nameBg: 'Деймос', id: '402', center: '499', parent: 'Mars' },

  // --- Jupiter Galilean moons ---
  { name: 'Io', nameBg: 'Йо', id: '501', center: '599', parent: 'Jupiter' },
  { name: 'Europa', nameBg: 'Европа', id: '502', center: '599', parent: 'Jupiter' },
  { name: 'Ganymede', nameBg: 'Ганимед', id: '503', center: '599', parent: 'Jupiter' },
  { name: 'Callisto', nameBg: 'Калисто', id: '504', center: '599', parent: 'Jupiter' },

  // --- Saturn major moons ---
  { name: 'Mimas', nameBg: 'Мимас', id: '601', center: '699', parent: 'Saturn' },
  { name: 'Enceladus', nameBg: 'Енцелад', id: '602', center: '699', parent: 'Saturn' },
  { name: 'Tethys', nameBg: 'Тетис', id: '603', center: '699', parent: 'Saturn' },
  { name: 'Dione', nameBg: 'Диона', id: '604', center: '699', parent: 'Saturn' },
  { name: 'Rhea', nameBg: 'Рея', id: '605', center: '699', parent: 'Saturn' },
  { name: 'Titan', nameBg: 'Титан', id: '606', center: '699', parent: 'Saturn' },
  { name: 'Iapetus', nameBg: 'Япет', id: '608', center: '699', parent: 'Saturn' },

  // --- Uranus major moons ---
  { name: 'Miranda', nameBg: 'Миранда', id: '701', center: '799', parent: 'Uranus' },
  { name: 'Ariel', nameBg: 'Ариел', id: '702', center: '799', parent: 'Uranus' },
  { name: 'Umbriel', nameBg: 'Умбриел', id: '703', center: '799', parent: 'Uranus' },
  { name: 'Titania', nameBg: 'Титания', id: '704', center: '799', parent: 'Uranus' },
  { name: 'Oberon', nameBg: 'Оберон', id: '705', center: '799', parent: 'Uranus' },

  // --- Neptune moon ---
  { name: 'Triton', nameBg: 'Тритон', id: '801', center: '899', parent: 'Neptune' },

  // --- Dwarf planets / Kuiper belt objects ---
  { name: 'Pluto', nameBg: 'Плутон', id: '999', center: '10', parent: null, type: 'dwarf' },
  { name: 'Charon', nameBg: 'Харон', id: '901', center: '999', parent: 'Pluto' },
  { name: 'Ceres', nameBg: 'Церес', id: '2000001', center: '10', parent: null, type: 'dwarf' },
  { name: 'Eris', nameBg: 'Ерида', id: '136199', center: '10', parent: null, type: 'dwarf' },
  { name: 'Haumea', nameBg: 'Хаумеа', id: '136108', center: '10', parent: null, type: 'dwarf' },
  { name: 'Makemake', nameBg: 'Макемаке', id: '136472', center: '10', parent: null, type: 'dwarf' },
];

const KM_PER_AU = 149_597_870.7;

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

/**
 * Parse orbital elements from $$SOE / $$EOE block.
 * Format: JDTDB, date, EC, QR, IN, OM, W, Tp, N, MA, TA, A, AD, PR
 */
function parseElements(result) {
  const soeIdx = result.indexOf('$$SOE');
  const eoeIdx = result.indexOf('$$EOE');
  if (soeIdx === -1 || eoeIdx === -1) return null;

  const block = result.slice(soeIdx + 5, eoeIdx).trim();
  // Take only FIRST epoch (first set of elements before second JDTDB line)
  const lines = block.split('\n');
  let firstEpochBlock = '';
  let foundFirstDate = false;
  for (const line of lines) {
    if (line.match(/^\d{7}\.\d+/)) {
      if (foundFirstDate) break; // second epoch, stop
      foundFirstDate = true;
    }
    firstEpochBlock += line + '\n';
  }

  // Parse key=value pairs (EC= 1.23E-02, QR= 1.47E+08, A = 1.49E+08, etc.)
  // Note: single-letter keys like A, N, W have space before =
  const vals = {};
  for (const match of firstEpochBlock.matchAll(/\b([A-Z]{1,2})\s*=\s*([0-9.eE+-]+)/g)) {
    vals[match[1]] = parseFloat(match[2]);
  }

  return {
    semiMajorAxisKm: vals.A || 0,
    semiMajorAxisAU: (vals.A || 0) / KM_PER_AU,
    eccentricity: vals.EC || 0,
    inclinationDeg: vals.IN || 0,
    longitudeAscNodeDeg: vals.OM || 0,
    argPerihelionDeg: vals.W || 0,
    meanAnomalyDeg: vals.MA || 0,
    trueAnomalyDeg: vals.TA || 0,
    orbitalPeriodDays: (vals.PR || 0) / 86400,
    meanMotionDegPerDay: (vals.N || 0) * 86400,
    periapsisKm: vals.QR || 0,
    apoapsisKm: vals.AD || 0,
  };
}

/**
 * Parse physical data from the header text (before $$SOE).
 * Looks for mean radius, mass, rotation period, density, GM.
 */
function parsePhysical(result) {
  const physical = {};

  // Mean radius (km) — multiple patterns
  const radiusMatch =
    result.match(/Mean\s+radius\s*\(?km\)?\s*[=:]\s*([\d.]+)/i) ||
    result.match(/Radius\s*\(?km\)?\s*[=:]\s*([\d.]+)/i) ||
    result.match(/Vol\.\s*mean\s*radius\s*\(?km\)?\s*[=:]\s*([\d.]+)/i) ||
    result.match(/RAD\s*=\s*([\d.]+)/i);
  if (radiusMatch) physical.radiusKm = parseFloat(radiusMatch[1]);

  // Mass — look for mass coefficient and exponent
  const massMatch =
    result.match(/Mass\s*(?:x\s*)?10\^(\d+)\s*\(?kg\)?\s*[=:]\s*([\d.]+)/i) ||
    result.match(/Mass\s*\(?10\^(\d+)\s*kg\)?\s*[=:]\s*([\d.]+)/i);
  if (massMatch) {
    physical.massKg = parseFloat(massMatch[2]) * Math.pow(10, parseInt(massMatch[1]));
  }

  // GM (km^3/s^2)
  const gmMatch = result.match(/GM\s*\(?km\^?3\/?s\^?2\)?\s*[=:]\s*([\d.]+)/i);
  if (gmMatch) physical.gmKm3s2 = parseFloat(gmMatch[1]);

  // Rotation period (hours or days)
  const rotMatch =
    result.match(/Rot\.\s*Rate\s*\(rad\/s\)\s*[=:]\s*([\d.eE+-]+)/i) ||
    result.match(/Sidereal\s+rot\.\s*period\s*[=:]\s*([\d.]+)\s*(hr|d)/i);
  if (rotMatch) {
    if (rotMatch[2] === 'hr') {
      physical.rotationPeriodHours = parseFloat(rotMatch[1]);
    } else if (rotMatch[2] === 'd') {
      physical.rotationPeriodHours = parseFloat(rotMatch[1]) * 24;
    } else {
      // rad/s → hours
      const radPerSec = parseFloat(rotMatch[1]);
      if (radPerSec > 0) {
        physical.rotationPeriodHours = (2 * Math.PI) / radPerSec / 3600;
      }
    }
  }

  // Density (g/cm^3)
  const densityMatch = result.match(/Density\s*\(?g\/?cm\^?3\)?\s*[=:]\s*([\d.]+)/i);
  if (densityMatch) physical.densityGcm3 = parseFloat(densityMatch[1]);

  // Geometric albedo
  const albedoMatch = result.match(/Geometric\s*[Aa]lbedo\s*[=:]\s*([\d.]+)/i);
  if (albedoMatch) physical.geometricAlbedo = parseFloat(albedoMatch[1]);

  return physical;
}

async function fetchBody(body) {
  // Manual URL — URLSearchParams breaks quotes and spaces for Horizons API
  const url =
    `${HORIZONS_API}?format=json` +
    `&COMMAND='${body.id}'` +
    `&OBJ_DATA='YES'` +
    `&MAKE_EPHEM='YES'` +
    `&EPHEM_TYPE='ELEMENTS'` +
    `&CENTER='${body.center}'` +
    `&START_TIME='2025-01-01'` +
    `&STOP_TIME='2025-01-02'` +
    `&STEP_SIZE='1 d'`;
  console.log(`  Fetching ${body.name} (${body.id})...`);

  const res = await fetch(url);
  if (!res.ok) {
    console.error(`  ✗ HTTP ${res.status} for ${body.name}`);
    return null;
  }

  const json = await res.json();
  if (!json.result) {
    console.error(`  ✗ No result for ${body.name}`, JSON.stringify(json).slice(0, 200));
    return null;
  }

  const elements = parseElements(json.result);
  const physical = parsePhysical(json.result);

  if (!elements) {
    // Debug: show around $$SOE marker
    const soeIdx = json.result.indexOf('$$SOE');
    if (soeIdx === -1) {
      console.error(`  ✗ No $$SOE marker for ${body.name}. Response snippet:`, json.result.slice(-300));
    } else {
      console.error(`  ✗ Parse failed for ${body.name}. SOE block:`, json.result.slice(soeIdx, soeIdx + 300));
    }
    return null;
  }

  console.log(
    `  ✓ ${body.name}: a=${elements.semiMajorAxisAU.toFixed(4)} AU, e=${elements.eccentricity.toFixed(4)}, P=${elements.orbitalPeriodDays.toFixed(2)} d` +
      (physical.radiusKm ? `, R=${physical.radiusKm} km` : ''),
  );

  return {
    name: body.name,
    nameBg: body.nameBg,
    id: body.id,
    parent: body.parent,
    type: body.parent ? 'moon' : (body.type === 'dwarf' ? 'dwarf-planet' : 'planet'),
    orbit: elements,
    physical,
  };
}

async function main() {
  console.log(`Fetching orbital data for ${BODIES.length} bodies from JPL Horizons...\n`);

  const results = [];
  let success = 0;
  let failed = 0;

  for (const body of BODIES) {
    const data = await fetchBody(body);
    if (data) {
      results.push(data);
      success++;
    } else {
      failed++;
    }
    await sleep(500); // Be polite to JPL
  }

  // Structure: { planets: [...], moons: [...] }
  const output = {
    fetchedAt: new Date().toISOString(),
    source: 'JPL Horizons API (ssd.jpl.nasa.gov)',
    epoch: '2025-01-01 (J2000)',
    planets: results.filter((r) => r.type === 'planet'),
    dwarfPlanets: results.filter((r) => r.type === 'dwarf-planet'),
    moons: results.filter((r) => r.type === 'moon'),
  };

  const outPath = 'public/data/solar-system-orbits.json';
  writeFileSync(outPath, JSON.stringify(output, null, 2));
  console.log(`\n✓ Wrote ${outPath}: ${success} bodies (${failed} failed)`);
}

main().catch(console.error);
