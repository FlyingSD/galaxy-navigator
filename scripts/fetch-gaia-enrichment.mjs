#!/usr/bin/env node
// Fetches Gaia DR3 astrophysical parameters for exoplanet host stars.
// Enriches our data with age, metallicity, alpha-elements, chromospheric activity.
//
// Usage: node scripts/fetch-gaia-enrichment.mjs
// Output: public/data/gaia-enrichment.json
//
// Source: ESA Gaia DR3 Archive (https://gea.esac.esa.int/archive/)

import { readFileSync, writeFileSync } from 'fs';

const GAIA_TAP = 'https://gea.esac.esa.int/tap-server/tap/sync';
const BATCH_SIZE = 500;
const DELAY_MS = 1000; // polite delay between batches
const OUTPUT_PATH = 'public/data/gaia-enrichment.json';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Query Gaia DR3 astrophysical_parameters for a batch of source_ids.
 * @param {string[]} sourceIds
 * @returns {Promise<object[]>}
 */
async function queryGaiaBatch(sourceIds) {
  const query = `SELECT source_id, teff_gspphot, logg_gspphot, mh_gspphot,
    distance_gspphot, radius_gspphot,
    age_flame, age_flame_lower, age_flame_upper,
    mass_flame, evolstage_flame,
    activityindex_espcs,
    alphafe_gspspec,
    fem_gspspec, sife_gspspec, mgfe_gspspec, cafe_gspspec
    FROM gaiadr3.astrophysical_parameters
    WHERE source_id IN (${sourceIds.join(',')})`;

  const params = new URLSearchParams({
    REQUEST: 'doQuery',
    LANG: 'ADQL',
    FORMAT: 'json',
    QUERY: query,
  });

  const res = await fetch(GAIA_TAP, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'User-Agent': 'MilkyWayExplorer/1.0',
    },
    body: params.toString(),
  });

  if (!res.ok) {
    console.error(`  HTTP ${res.status}`);
    return [];
  }

  const data = await res.json();
  if (!data.data) return [];

  // Convert array rows to objects
  return data.data.map((row) => {
    const obj = {};
    data.metadata.forEach((m, i) => {
      obj[m.name] = row[i];
    });
    return obj;
  });
}

/**
 * Generate enrichment facts from Gaia data.
 * @param {object} gaia - Gaia astrophysical parameters
 * @param {object} system - Original NASA system data
 * @returns {string[]}
 */
function generateGaiaFacts(gaia, system) {
  const facts = [];

  // Age facts
  if (gaia.age_flame != null) {
    const age = gaia.age_flame;
    const sunAge = 4.6;
    if (age > 10) {
      facts.push(
        `Според Gaia звездата е на ${age.toFixed(1)} милиарда години — повече от два пъти възрастта на Слънцето.`,
      );
    } else if (age > 8) {
      facts.push(
        `На ${age.toFixed(1)} милиарда години, тази звезда е значително по-стара от Слънцето (4,6 млрд.).`,
      );
    } else if (age < 1) {
      facts.push(
        `Много млада звезда — едва на ${(age * 1000).toFixed(0)} милиона години.`,
      );
    } else if (age < 2) {
      facts.push(
        `На ${age.toFixed(1)} милиарда години, тази звезда е по-млада от половината възраст на Слънцето.`,
      );
    } else if (Math.abs(age - sunAge) < 1) {
      facts.push(
        `Звездата е приблизително на възрастта на Слънцето — около ${age.toFixed(1)} милиарда години.`,
      );
    }
  }

  // Metallicity facts
  if (gaia.mh_gspphot != null) {
    const mh = gaia.mh_gspphot;
    if (mh > 0.2) {
      facts.push(
        `Звездата е богата на метали ([M/H] = ${mh.toFixed(2)}) — това увеличава вероятността за скалисти планети с железни ядра.`,
      );
    } else if (mh < -0.5) {
      facts.push(
        `Звездата е бедна на метали ([M/H] = ${mh.toFixed(2)}) — формирала се е от първичен газ с малко тежки елементи.`,
      );
    }
  }

  // Alpha-element enrichment
  if (gaia.alphafe_gspspec != null) {
    const alpha = gaia.alphafe_gspspec;
    if (alpha > 0.2) {
      facts.push(
        `Богата на алфа-елементи ([α/Fe] = ${alpha.toFixed(2)}) — вероятно се е формирала в район, обогатен от свръхнови.`,
      );
    }
  }

  // Chromospheric activity
  if (gaia.activityindex_espcs != null) {
    const act = gaia.activityindex_espcs;
    if (act > 0.3) {
      facts.push(
        'Звездата показва висока хромосферна активност — честите изригвания може да лишат планетите от атмосфери.',
      );
    } else if (act > 0.1) {
      facts.push(
        'Звездата показва умерена хромосферна активност — произвежда редовни изригвания и звезден вятър.',
      );
    }
  }

  // Individual element abundances
  if (gaia.sife_gspspec != null && gaia.sife_gspspec > 0.15) {
    facts.push(
      `Обогатена със силиций ([Si/Fe] = ${gaia.sife_gspspec.toFixed(2)}) — градивен материал за скалисти планети.`,
    );
  }
  if (gaia.mgfe_gspspec != null && gaia.mgfe_gspspec > 0.15) {
    facts.push(
      `Обогатена с магнезий ([Mg/Fe] = ${gaia.mgfe_gspspec.toFixed(2)}) — признак за дебели планетни мантии.`,
    );
  }

  // Evolutionary stage
  if (gaia.evolstage_flame != null) {
    const stage = gaia.evolstage_flame;
    if (stage >= 800) {
      facts.push(
        'Според Gaia тази звезда вече е напуснала главната последователност — изчерпала е водорода в ядрото си.',
      );
    } else if (stage >= 600) {
      facts.push(
        'Тази звезда скоро ще напусне главната последователност — водородът в ядрото ѝ привършва.',
      );
    }
  }

  return facts;
}

async function main() {
  console.log('=== Gaia DR3 Enrichment Fetcher ===\n');

  // Read exoplanet systems
  const systems = JSON.parse(readFileSync('public/data/exoplanets.json', 'utf8'));

  // Build map: gaia_source_id → system_id
  const gaiaToSystem = new Map();
  const systemGaiaIds = [];

  for (const sys of systems) {
    if (sys.gaia) {
      const sourceId = sys.gaia.replace('Gaia DR3 ', '');
      if (sourceId && /^\d+$/.test(sourceId)) {
        gaiaToSystem.set(sourceId, sys.id);
        systemGaiaIds.push(sourceId);
      }
    }
  }

  console.log(`Systems with Gaia DR3 IDs: ${systemGaiaIds.length}/${systems.length}`);

  // Batch query Gaia
  const totalBatches = Math.ceil(systemGaiaIds.length / BATCH_SIZE);
  console.log(`Batches: ${totalBatches} (${BATCH_SIZE} per batch)\n`);

  const enrichment = {};
  let totalFacts = 0;
  let enrichedCount = 0;

  for (let i = 0; i < systemGaiaIds.length; i += BATCH_SIZE) {
    const batchNum = Math.floor(i / BATCH_SIZE) + 1;
    const batch = systemGaiaIds.slice(i, i + BATCH_SIZE);

    process.stdout.write(`  Batch ${batchNum}/${totalBatches} (${batch.length} IDs)... `);

    try {
      const rows = await queryGaiaBatch(batch);
      let batchFacts = 0;

      for (const row of rows) {
        const sourceId = String(row.source_id);
        // Gaia returns BigInt-truncated source_ids, find match
        const systemId = findSystemId(sourceId, batch, gaiaToSystem);
        if (!systemId) continue;

        // Check if any useful data
        const hasData =
          row.age_flame != null ||
          row.mh_gspphot != null ||
          row.alphafe_gspspec != null ||
          row.activityindex_espcs != null;

        if (!hasData) continue;

        const system = systems.find((s) => s.id === systemId);
        const facts = generateGaiaFacts(row, system);

        if (facts.length > 0) {
          enrichment[systemId] = {
            gaiaSourceId: row.source_id,
            teff: row.teff_gspphot,
            logg: row.logg_gspphot,
            metallicity: row.mh_gspphot,
            radius: row.radius_gspphot,
            age: row.age_flame,
            ageLower: row.age_flame_lower,
            ageUpper: row.age_flame_upper,
            mass: row.mass_flame,
            evolStage: row.evolstage_flame,
            activity: row.activityindex_espcs,
            alphaFe: row.alphafe_gspspec,
            siFe: row.sife_gspspec,
            mgFe: row.mgfe_gspspec,
            caFe: row.cafe_gspspec,
            feFe: row.fem_gspspec,
            facts,
          };
          totalFacts += facts.length;
          enrichedCount++;
          batchFacts += facts.length;
        }
      }

      console.log(`${rows.length} rows, ${batchFacts} new facts`);
    } catch (err) {
      console.log(`ERROR: ${err.message}`);
    }

    if (i + BATCH_SIZE < systemGaiaIds.length) {
      await sleep(DELAY_MS);
    }
  }

  // Save output
  const output = {
    _meta: {
      generatedAt: new Date().toISOString(),
      source: 'ESA Gaia DR3 (gea.esac.esa.int)',
      totalQueried: systemGaiaIds.length,
      totalEnriched: enrichedCount,
      totalFacts,
    },
    systems: enrichment,
  };

  writeFileSync(OUTPUT_PATH, JSON.stringify(output, null, 2));
  const sizeKB = Math.round(Buffer.byteLength(JSON.stringify(output)) / 1024);

  console.log('\n=== Done ===');
  console.log(`Queried: ${systemGaiaIds.length} systems`);
  console.log(`Enriched: ${enrichedCount} systems with Gaia data`);
  console.log(`Total facts: ${totalFacts}`);
  console.log(`Output: ${OUTPUT_PATH} (${sizeKB} KB)`);

  // Show examples
  console.log('\n--- Examples ---');
  const examples = Object.entries(enrichment).slice(0, 3);
  for (const [id, data] of examples) {
    console.log(`\n[${id}] age=${data.age?.toFixed(1) || '?'}Gyr, [M/H]=${data.metallicity?.toFixed(2) || '?'}`);
    data.facts.forEach((f) => console.log(`  - ${f}`));
  }
}

/**
 * Find system ID from a Gaia source_id (handles BigInt truncation).
 */
function findSystemId(sourceId, batchIds, gaiaToSystem) {
  // Direct match
  const direct = gaiaToSystem.get(sourceId);
  if (direct) return direct;

  // Gaia returns truncated BigInts, try matching by prefix
  for (const batchId of batchIds) {
    if (sourceId.startsWith(batchId.substring(0, 15))) {
      return gaiaToSystem.get(batchId);
    }
  }
  return null;
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
