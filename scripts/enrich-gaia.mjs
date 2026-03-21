#!/usr/bin/env node
// Enriches gaia-enrichment.json with Gaia DR3 data for systems not yet covered.
//
// Strategy:
//   1. Systems WITH a "gaia" field in exoplanets.json → query gaiadr3.astrophysical_parameters
//      by source_id (batch of 500, same as fetch-gaia-enrichment.mjs)
//   2. Systems WITHOUT a "gaia" field → cone search on gaiadr3.gaia_source by RA/Dec (0.01°)
//
// The script is fully resumable: any system already present in gaia-enrichment.json is skipped.
//
// Usage:   node scripts/enrich-gaia.mjs
// Output:  public/data/gaia-enrichment.json  (merged in-place)
//
// Rate limit: 1 request per second (polite ESA policy).

import { readFileSync, writeFileSync } from 'fs';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const GAIA_TAP = 'https://gea.esac.esa.int/tap-server/tap/sync';
const EXOPLANETS_PATH = 'public/data/exoplanets.json';
const OUTPUT_PATH = 'public/data/gaia-enrichment.json';

/** How many source_id look-ups to pack into one ADQL IN() batch. */
const BATCH_SIZE = 500;

/** Cone-search radius in degrees for systems that lack a Gaia source_id. */
const CONE_RADIUS_DEG = 0.01;

/** Milliseconds to wait between HTTP requests (ESA requests polite clients). */
const DELAY_MS = 1000;

// ---------------------------------------------------------------------------
// Utilities
// ---------------------------------------------------------------------------

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * POST an ADQL query to the ESA Gaia TAP endpoint and return parsed rows as
 * an array of plain objects (column name → value).
 *
 * Returns [] on any network or HTTP error (logs the problem to stderr).
 *
 * @param {string} adql
 * @returns {Promise<object[]>}
 */
async function queryTap(adql) {
  const params = new URLSearchParams({
    REQUEST: 'doQuery',
    LANG: 'ADQL',
    FORMAT: 'json',
    QUERY: adql,
  });

  let res;
  try {
    res = await fetch(GAIA_TAP, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': 'MilkyWayExplorer/2.0 (enrich-gaia.mjs)',
      },
      body: params.toString(),
      signal: AbortSignal.timeout(30_000),
    });
  } catch (err) {
    process.stderr.write(`  [TAP fetch error] ${err.message}\n`);
    return [];
  }

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    process.stderr.write(`  [TAP HTTP ${res.status}] ${body.slice(0, 200)}\n`);
    return [];
  }

  let data;
  try {
    data = await res.json();
  } catch (err) {
    process.stderr.write(`  [TAP JSON parse error] ${err.message}\n`);
    return [];
  }

  if (!data.data || !data.metadata) return [];

  return data.data.map((row) => {
    /** @type {Record<string, unknown>} */
    const obj = {};
    data.metadata.forEach((m, i) => {
      obj[m.name] = row[i];
    });
    return obj;
  });
}

// ---------------------------------------------------------------------------
// Batch query — by source_id (for systems that already have a Gaia DR3 ID)
// ---------------------------------------------------------------------------

/**
 * Query gaiadr3.astrophysical_parameters for up to BATCH_SIZE source_ids.
 * Returns the same column set used by fetch-gaia-enrichment.mjs so the
 * generated enrichment entries are identical in structure.
 *
 * @param {string[]} sourceIds  Numeric string source_ids
 * @returns {Promise<object[]>}
 */
async function queryBySourceIds(sourceIds) {
  const adql = `SELECT source_id,
    teff_gspphot, logg_gspphot, mh_gspphot,
    distance_gspphot, radius_gspphot,
    age_flame, age_flame_lower, age_flame_upper,
    mass_flame, evolstage_flame,
    activityindex_espcs,
    alphafe_gspspec,
    fem_gspspec, sife_gspspec, mgfe_gspspec, cafe_gspspec
  FROM gaiadr3.astrophysical_parameters
  WHERE source_id IN (${sourceIds.join(',')})`;

  return queryTap(adql);
}

// ---------------------------------------------------------------------------
// Cone search — by RA/Dec (for systems without a known Gaia source_id)
// ---------------------------------------------------------------------------

/**
 * Query gaiadr3.gaia_source with a small cone around (ra, dec), taking the
 * brightest match that has a teff_gspphot value.
 *
 * The ADQL requested matches the user specification:
 *   SELECT source_id, teff_gspphot, logg_gspphot, mh_gspphot,
 *          radius_gspphot, mass_gspphot, lum_gspphot, age_flame
 *   FROM gaiadr3.gaia_source
 *   WHERE 1=CONTAINS(POINT(ra,dec), CIRCLE({ra},{dec},0.01))
 *     AND teff_gspphot IS NOT NULL
 *   ORDER BY phot_g_mean_mag ASC LIMIT 1
 *
 * We supplement with the extra astrophysical columns when available by then
 * doing a second look-up in astrophysical_parameters for the matched source_id.
 *
 * @param {number} ra   Right Ascension in decimal degrees (J2000)
 * @param {number} dec  Declination in decimal degrees (J2000)
 * @returns {Promise<object | null>}  Merged row or null if nothing matched
 */
async function queryByCone(ra, dec) {
  // --- Step 1: find the brightest Gaia source near this position ----
  const coneAdql =
    `SELECT source_id, teff_gspphot, logg_gspphot, mh_gspphot, ` +
    `radius_gspphot, mass_gspphot, lum_gspphot, age_flame ` +
    `FROM gaiadr3.gaia_source ` +
    `WHERE 1=CONTAINS(POINT(ra,dec), CIRCLE(${ra},${dec},${CONE_RADIUS_DEG})) ` +
    `AND teff_gspphot IS NOT NULL ` +
    `ORDER BY phot_g_mean_mag ASC LIMIT 1`;

  const coneRows = await queryTap(coneAdql);
  if (coneRows.length === 0) return null;

  const coneRow = coneRows[0];
  const sourceId = String(coneRow.source_id);

  // --- Step 2: enrich with astrophysical_parameters columns -----------
  const apRows = await queryBySourceIds([sourceId]);

  if (apRows.length === 0) {
    // Return just what the cone search found — we have at minimum teff.
    return {
      source_id: coneRow.source_id,
      teff_gspphot: coneRow.teff_gspphot,
      logg_gspphot: coneRow.logg_gspphot,
      mh_gspphot: coneRow.mh_gspphot,
      distance_gspphot: null,
      radius_gspphot: coneRow.radius_gspphot,
      age_flame: coneRow.age_flame,
      age_flame_lower: null,
      age_flame_upper: null,
      mass_flame: coneRow.mass_gspphot ?? null,
      evolstage_flame: null,
      activityindex_espcs: null,
      alphafe_gspspec: null,
      fem_gspspec: null,
      sife_gspspec: null,
      mgfe_gspspec: null,
      cafe_gspspec: null,
    };
  }

  // Merge: cone search may fill gaps the AP table misses (e.g. mass_gspphot).
  const ap = apRows[0];
  return {
    source_id: ap.source_id ?? coneRow.source_id,
    teff_gspphot: ap.teff_gspphot ?? coneRow.teff_gspphot,
    logg_gspphot: ap.logg_gspphot ?? coneRow.logg_gspphot,
    mh_gspphot: ap.mh_gspphot ?? coneRow.mh_gspphot,
    distance_gspphot: ap.distance_gspphot ?? null,
    radius_gspphot: ap.radius_gspphot ?? coneRow.radius_gspphot,
    age_flame: ap.age_flame ?? coneRow.age_flame,
    age_flame_lower: ap.age_flame_lower ?? null,
    age_flame_upper: ap.age_flame_upper ?? null,
    mass_flame: ap.mass_flame ?? coneRow.mass_gspphot ?? null,
    evolstage_flame: ap.evolstage_flame ?? null,
    activityindex_espcs: ap.activityindex_espcs ?? null,
    alphafe_gspspec: ap.alphafe_gspspec ?? null,
    fem_gspspec: ap.fem_gspspec ?? null,
    sife_gspspec: ap.sife_gspspec ?? null,
    mgfe_gspspec: ap.mgfe_gspspec ?? null,
    cafe_gspspec: ap.cafe_gspspec ?? null,
  };
}

// ---------------------------------------------------------------------------
// Bulgarian fact generation  (mirrors fetch-gaia-enrichment.mjs exactly)
// ---------------------------------------------------------------------------

/**
 * Generate a list of Bulgarian-language facts from raw Gaia row data.
 *
 * @param {object} gaia  Raw Gaia row (column names from TAP)
 * @returns {string[]}
 */
function generateGaiaFacts(gaia) {
  const facts = [];

  // --- Age ----------------------------------------------------------------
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

  // --- Metallicity --------------------------------------------------------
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

  // --- Alpha-element enrichment -------------------------------------------
  if (gaia.alphafe_gspspec != null) {
    const alpha = gaia.alphafe_gspspec;
    if (alpha > 0.2) {
      facts.push(
        `Богата на алфа-елементи ([α/Fe] = ${alpha.toFixed(2)}) — вероятно се е формирала в район, обогатен от свръхнови.`,
      );
    }
  }

  // --- Chromospheric activity ----------------------------------------------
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

  // --- Individual element abundances --------------------------------------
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

  // --- Evolutionary stage -------------------------------------------------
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

// ---------------------------------------------------------------------------
// Convert a raw Gaia row into the enrichment-entry shape used in the JSON
// ---------------------------------------------------------------------------

/**
 * Build one enrichment entry in the exact format of gaia-enrichment.json.
 *
 * @param {object} row    Raw Gaia TAP row
 * @returns {{ gaiaSourceId, teff, logg, metallicity, radius, age, ageLower,
 *             ageUpper, mass, evolStage, activity, alphaFe, siFe, mgFe,
 *             caFe, feFe, facts } | null}
 */
function buildEntry(row) {
  const hasData =
    row.age_flame != null ||
    row.mh_gspphot != null ||
    row.alphafe_gspspec != null ||
    row.activityindex_espcs != null;

  if (!hasData) return null;

  const facts = generateGaiaFacts(row);
  if (facts.length === 0) return null;

  return {
    gaiaSourceId: row.source_id,
    teff: row.teff_gspphot ?? null,
    logg: row.logg_gspphot ?? null,
    metallicity: row.mh_gspphot ?? null,
    radius: row.radius_gspphot ?? null,
    age: row.age_flame ?? null,
    ageLower: row.age_flame_lower ?? null,
    ageUpper: row.age_flame_upper ?? null,
    mass: row.mass_flame ?? null,
    evolStage: row.evolstage_flame ?? null,
    activity: row.activityindex_espcs ?? null,
    alphaFe: row.alphafe_gspspec ?? null,
    siFe: row.sife_gspspec ?? null,
    mgFe: row.mgfe_gspspec ?? null,
    caFe: row.cafe_gspspec ?? null,
    feFe: row.fem_gspspec ?? null,
    facts,
  };
}

// ---------------------------------------------------------------------------
// BigInt-aware source_id matching helper
// (Gaia TAP sometimes returns slightly truncated integers due to JSON float64)
// ---------------------------------------------------------------------------

/**
 * Given a source_id returned by Gaia (possibly float-truncated) and a list
 * of the original string IDs we sent, find the best match.
 *
 * @param {string} returnedId   String of the returned source_id value
 * @param {string[]} sentIds    The ids we sent in the IN() clause
 * @param {Map<string, string>} gaiaToSystem
 * @returns {string | undefined}
 */
function resolveSystemId(returnedId, sentIds, gaiaToSystem) {
  // Exact match first
  const direct = gaiaToSystem.get(returnedId);
  if (direct) return direct;

  // Gaia can lose the last 1-2 digits of a 19-digit BigInt due to float64.
  // Match by the first 15 significant digits.
  const prefix = returnedId.substring(0, 15);
  for (const sid of sentIds) {
    if (sid.startsWith(prefix)) {
      return gaiaToSystem.get(sid);
    }
  }
  return undefined;
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  console.log('=== Gaia DR3 Enrichment — cone-search extension ===\n');

  // --- Load exoplanets -----------------------------------------------------
  console.log(`Reading ${EXOPLANETS_PATH}…`);
  /** @type {Array<{ id: string, ra: number, dec: number, gaia?: string }>} */
  const systems = JSON.parse(readFileSync(EXOPLANETS_PATH, 'utf8'));
  console.log(`  Loaded ${systems.length} exoplanet systems.\n`);

  // --- Load existing enrichment -------------------------------------------
  console.log(`Reading ${OUTPUT_PATH}…`);
  let existing;
  try {
    existing = JSON.parse(readFileSync(OUTPUT_PATH, 'utf8'));
  } catch {
    existing = { _meta: {}, systems: {} };
  }

  /** @type {Record<string, object>} */
  const enrichment = existing.systems ?? {};
  const alreadyEnriched = new Set(Object.keys(enrichment));
  console.log(`  Existing entries: ${alreadyEnriched.size}\n`);

  // --- Partition systems into two work lists ------------------------------
  //
  // Group A: have a Gaia DR3 source_id AND not yet enriched → batch query
  // Group B: no Gaia DR3 source_id AND not yet enriched     → cone search

  /** @type {Array<{ systemId: string, sourceId: string }>} */
  const groupA = [];

  /** @type {Array<{ systemId: string, ra: number, dec: number }>} */
  const groupB = [];

  for (const sys of systems) {
    if (alreadyEnriched.has(sys.id)) continue; // already done
    if (sys.ra == null || sys.dec == null) continue; // can't do anything without coords

    if (sys.gaia) {
      const sourceId = sys.gaia.replace('Gaia DR3 ', '').trim();
      if (/^\d+$/.test(sourceId)) {
        groupA.push({ systemId: sys.id, sourceId });
      } else {
        // Malformed gaia field — fall back to cone search
        groupB.push({ systemId: sys.id, ra: sys.ra, dec: sys.dec });
      }
    } else {
      groupB.push({ systemId: sys.id, ra: sys.ra, dec: sys.dec });
    }
  }

  console.log(`To enrich via source_id (Group A): ${groupA.length}`);
  console.log(`To enrich via cone search (Group B): ${groupB.length}`);
  console.log(`Already done (skip):                ${alreadyEnriched.size}`);
  console.log('');

  let newEntries = 0;
  let newFacts = 0;

  // =========================================================================
  // Group A — batch lookup by Gaia source_id
  // =========================================================================

  if (groupA.length > 0) {
    // Build reverse map: sourceId → systemId
    /** @type {Map<string, string>} */
    const gaiaToSystem = new Map(groupA.map(({ sourceId, systemId }) => [sourceId, systemId]));
    const allSourceIds = groupA.map((g) => g.sourceId);

    const totalBatches = Math.ceil(allSourceIds.length / BATCH_SIZE);
    console.log(`--- Group A: ${groupA.length} systems, ${totalBatches} batches ---\n`);

    for (let i = 0; i < allSourceIds.length; i += BATCH_SIZE) {
      const batchNum = Math.floor(i / BATCH_SIZE) + 1;
      const batch = allSourceIds.slice(i, i + BATCH_SIZE);

      process.stdout.write(
        `  Batch ${String(batchNum).padStart(3)}/${totalBatches} (${batch.length} IDs)… `,
      );

      const rows = await queryBySourceIds(batch);
      let batchNew = 0;

      for (const row of rows) {
        const returnedId = String(row.source_id);
        const systemId = resolveSystemId(returnedId, batch, gaiaToSystem);
        if (!systemId) continue;
        if (enrichment[systemId]) continue; // another batch already wrote it

        const entry = buildEntry(row);
        if (!entry) continue;

        enrichment[systemId] = entry;
        newEntries++;
        newFacts += entry.facts.length;
        batchNew++;
      }

      console.log(`${rows.length} rows returned, ${batchNew} new entries`);

      if (i + BATCH_SIZE < allSourceIds.length) {
        await sleep(DELAY_MS);
      }
    }

    console.log('');
  }

  // =========================================================================
  // Group B — cone search by RA/Dec (one request per system)
  // =========================================================================

  if (groupB.length > 0) {
    console.log(`--- Group B: ${groupB.length} systems (cone search, ${DELAY_MS}ms apart) ---\n`);

    for (let i = 0; i < groupB.length; i++) {
      const { systemId, ra, dec } = groupB[i];

      const percent = (((i + 1) / groupB.length) * 100).toFixed(1);
      process.stdout.write(
        `  [${String(i + 1).padStart(4)}/${groupB.length}] ${percent}%  ${systemId.padEnd(30)} `,
      );

      // Two requests per cone (cone + AP lookup), but both count toward 1s delay
      const row = await queryByCone(ra, dec);

      if (!row) {
        console.log('no match');
      } else {
        const entry = buildEntry(row);
        if (!entry) {
          console.log('no useful data');
        } else {
          enrichment[systemId] = entry;
          newEntries++;
          newFacts += entry.facts.length;
          console.log(`✓ age=${entry.age?.toFixed(1) ?? '?'}Gyr  [M/H]=${entry.metallicity?.toFixed(2) ?? '?'}  ${entry.facts.length} fact(s)`);
        }
      }

      // Rate limit — also covers the second AP lookup inside queryByCone
      if (i < groupB.length - 1) {
        await sleep(DELAY_MS);
      }
    }

    console.log('');
  }

  // =========================================================================
  // Save output
  // =========================================================================

  const totalEnriched = Object.keys(enrichment).length;
  const totalFacts = Object.values(enrichment).reduce(
    (sum, e) => sum + (e.facts?.length ?? 0),
    0,
  );

  const output = {
    _meta: {
      generatedAt: new Date().toISOString(),
      source: 'ESA Gaia DR3 (gea.esac.esa.int)',
      // Carry forward totalQueried from the original script's perspective
      totalQueried: systems.length,
      totalEnriched,
      totalFacts,
    },
    systems: enrichment,
  };

  writeFileSync(OUTPUT_PATH, JSON.stringify(output, null, 2), 'utf8');
  const sizeKB = Math.round(Buffer.byteLength(JSON.stringify(output), 'utf8') / 1024);

  console.log('=== Done ===');
  console.log(`New entries added:    ${newEntries}`);
  console.log(`New facts generated:  ${newFacts}`);
  console.log(`Total enriched now:   ${totalEnriched} / ${systems.length}`);
  console.log(`Total facts now:      ${totalFacts}`);
  console.log(`Output: ${OUTPUT_PATH} (${sizeKB} KB)`);

  // Sample a few new entries for a sanity-check preview
  const newKeys = Object.keys(enrichment).filter((k) => !alreadyEnriched.has(k)).slice(0, 3);
  if (newKeys.length > 0) {
    console.log('\n--- Sample new entries ---');
    for (const k of newKeys) {
      const e = enrichment[k];
      console.log(`\n[${k}]`);
      console.log(`  age=${e.age?.toFixed(2) ?? '?'} Gyr  logg=${e.logg?.toFixed(2) ?? '?'}  [M/H]=${e.metallicity?.toFixed(2) ?? '?'}`);
      e.facts.forEach((f) => console.log(`  - ${f}`));
    }
  }
}

main().catch((err) => {
  process.stderr.write(`\nFatal error: ${err.stack ?? err.message}\n`);
  process.exit(1);
});
