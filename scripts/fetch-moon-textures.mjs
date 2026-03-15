#!/usr/bin/env node
/**
 * Download moon/dwarf planet texture maps from NASA/USGS Astrogeology.
 * Resizes to 1K (1024x512) + 256 (256x128) JPG variants.
 *
 * Sources: USGS Astrogeology (public domain), Steve Albers (NASA-derived),
 *          NASA JPL Photojournal (public domain)
 *
 * Usage: node scripts/fetch-moon-textures.mjs
 * Requires: sharp (devDependency)
 * Output: public/textures/moons/<name>_1k.jpg, <name>_256.jpg
 */
import { mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

const OUT_DIR = join(import.meta.dirname, '..', 'public', 'textures', 'moons');
mkdirSync(OUT_DIR, { recursive: true });

// Each entry: { name, sources: [url, ...fallbacks] }
// Primary: USGS planetarymaps.usgs.gov (TIF mosaics, will be converted)
// Secondary: Steve Albers processed JPGs (already equirectangular)
// All sources are public domain (US Government / NASA)
const MOONS = [
  // --- Jupiter Galilean moons ---
  {
    name: 'io',
    sources: [
      'https://stevealbers.net/albers/sos/jupiter/io/io_rgb_cyl.jpg',
      'https://planetarymaps.usgs.gov/mosaic/Io_GalileoSSI-Voyager_Global_Mosaic_ClrMerge_1km.tif',
    ],
  },
  {
    name: 'europa',
    sources: [
      'https://stevealbers.net/albers/sos/jupiter/europa/europa_rgb_cyl_juno.png',
      'https://planetarymaps.usgs.gov/mosaic/Europa_Voyager_GalileoSSI_global_mosaic_500m.tif',
    ],
  },
  {
    name: 'ganymede',
    sources: [
      'https://stevealbers.net/albers/sos/jupiter/ganymede/ganymede_4k.jpg',
      'https://planetarymaps.usgs.gov/mosaic/Ganymede_Voyager_GalileoSSI_Global_ClrMosaic_1435m.tif',
    ],
  },
  {
    name: 'callisto',
    sources: [
      'https://bjj.mmedia.is/data/callisto/callisto.jpg',
      'https://planetarymaps.usgs.gov/cgi-bin/mapserv?map=/maps/jupiter/callisto_simp_cyl.map&service=WMS&request=GetMap&VERSION=1.3.0&layers=GALILEO_VOYAGER&styles=&CRS=EPSG:4326&bbox=-90,-180,90,180&width=4096&height=2048&format=image/jpeg',
    ],
  },

  // --- Saturn moons ---
  {
    name: 'mimas',
    sources: [
      'https://stevealbers.net/albers/sos/saturn/mimas/mimas_rgb_cyl_www.jpg',
      'https://assets.science.nasa.gov/content/dam/science/psd/photojournal/pia/pia17/pia17214/PIA17214.tif',
    ],
  },
  {
    name: 'enceladus',
    sources: [
      'https://stevealbers.net/albers/sos/saturn/enceladus/enceladus_rgb_cyl_www.jpg',
      'https://planetarymaps.usgs.gov/mosaic/Enceladus_Cassini_mosaic_global_110m.tif',
    ],
  },
  {
    name: 'tethys',
    sources: [
      'https://stevealbers.net/albers/sos/saturn/tethys/tethys_rgb_cyl_www.jpg',
      'https://planetarymaps.usgs.gov/mosaic/Tethys_Cassini_mosaic_global_293m.tif',
    ],
  },
  {
    name: 'dione',
    sources: [
      'https://stevealbers.net/albers/sos/saturn/dione/dione_rgb_cyl_www.jpg',
      'https://planetarymaps.usgs.gov/mosaic/Dione_Cassini_Voyager_mosaic_global_154m.tif',
    ],
  },
  {
    name: 'rhea',
    sources: [
      'https://stevealbers.net/albers/sos/saturn/rhea/rhea_rgb_cyl_www.jpg',
      'https://planetarymaps.usgs.gov/mosaic/Rhea_Voyager_mosaic_global_833m.tif',
    ],
  },
  {
    name: 'titan',
    sources: [
      'https://stevealbers.net/albers/sos/saturn/titan/titan_rgb_cyl_www.jpg',
      'https://planetarymaps.usgs.gov/mosaic/Titan_ISS_P19658_Mosaic_Global_4km.tif',
    ],
  },
  {
    name: 'iapetus',
    sources: [
      'https://stevealbers.net/albers/sos/saturn/iapetus/iapetus_rgb_cyl_www.jpg',
      'https://planetarymaps.usgs.gov/mosaic/Iapetus_Cassini_Voyager_mosaic_global_783m.tif',
    ],
  },

  // --- Uranus moons (partial coverage — Voyager 2 + gap-fill) ---
  {
    name: 'miranda',
    sources: [
      'https://stevealbers.net/albers/sos/uranus/miranda/miranda_rgb_cyl_www.jpg',
    ],
  },
  {
    name: 'ariel',
    sources: [
      'https://stevealbers.net/albers/sos/uranus/ariel/ariel_rgb_cyl_www.jpg',
    ],
  },
  {
    name: 'umbriel',
    sources: [
      'https://stevealbers.net/albers/sos/uranus/umbriel/umbriel_rgb_cyl_www.jpg',
    ],
  },
  {
    name: 'titania',
    sources: [
      'https://stevealbers.net/albers/sos/uranus/titania/titania_rgb_cyl_www.jpg',
    ],
  },
  {
    name: 'oberon',
    sources: [
      'https://stevealbers.net/albers/sos/uranus/oberon/oberon_rgb_cyl_www.jpg',
    ],
  },

  // --- Neptune ---
  {
    name: 'triton',
    sources: [
      'https://stevealbers.net/albers/sos/neptune/triton/triton_rgb_cyl_www.jpg',
      'https://planetarymaps.usgs.gov/mosaic/Triton_Voyager2_ClrMosaic_GlobalFill_600m.tif',
    ],
  },

  // --- Mars moons ---
  {
    name: 'phobos',
    sources: [
      'https://stevealbers.net/albers/sos/mars/phobos/phobos_rgb_cyl_www.jpg',
      'https://planetarymaps.usgs.gov/mosaic/Phobos_ME_SRC_Mosaic_Global_16ppd.tif',
    ],
  },
  {
    name: 'deimos',
    sources: [
      'https://planetarymaps.usgs.gov/cgi-bin/mapserv?map=/maps/mars/deimos_simp_cyl.map&service=WMS&request=GetMap&VERSION=1.3.0&layers=VIKING&styles=&CRS=EPSG:4326&bbox=-90,-180,90,180&width=2048&height=1024&format=image/jpeg',
    ],
  },

  // --- Dwarf planets ---
  {
    name: 'pluto',
    sources: [
      'https://assets.science.nasa.gov/content/dam/science/psd/solar/2023/09/p/l/pluto_color_mapmosaic.jpg',
      'https://stevealbers.net/albers/sos/pluto/pluto_rgb_cyl_8k.png',
    ],
  },
  {
    name: 'charon',
    sources: [
      'https://stevealbers.net/albers/sos/pluto/charon/charon_rgb_cyl.jpg',
      'https://planetarymaps.usgs.gov/mosaic/Charon_NewHorizons_Global_Mosaic_300m_Jul2017_8bit.tif',
    ],
  },
  {
    name: 'ceres',
    sources: [
      'https://stevealbers.net/albers/sos/asteroids/ceres_rgb_cyl.png',
      'https://planetarymaps.usgs.gov/mosaic/Ceres_Dawn_FC_DLR_global_59ppd_Feb2016.tif',
    ],
  },
];

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

/**
 * Download a URL to a Buffer. Returns null on failure.
 * Skips TIF files larger than 50MB to avoid memory issues.
 */
async function downloadBuffer(url) {
  try {
    console.log(`    GET ${url}`);
    const res = await fetch(url, {
      headers: { 'User-Agent': 'MilkyWayExplorer/1.0 (educational project)' },
      signal: AbortSignal.timeout(120_000),
    });

    if (!res.ok) {
      console.log(`    ✗ HTTP ${res.status}`);
      return null;
    }

    // Check content-length for TIF files (can be 100MB+)
    const contentLength = parseInt(res.headers.get('content-length') || '0', 10);
    if (contentLength > 50 * 1024 * 1024) {
      console.log(`    ✗ Too large (${(contentLength / 1024 / 1024).toFixed(0)}MB), skipping`);
      return null;
    }

    const arrayBuf = await res.arrayBuffer();
    console.log(`    ✓ Downloaded ${(arrayBuf.byteLength / 1024).toFixed(0)}KB`);
    return Buffer.from(arrayBuf);
  } catch (err) {
    console.log(`    ✗ ${err.message}`);
    return null;
  }
}

/**
 * Resize buffer to 1024x512 (1K) and 256x128 (256) JPGs.
 */
async function processTexture(name, buffer) {
  const img = sharp(buffer);
  const meta = await img.metadata();
  console.log(`    Source: ${meta.width}x${meta.height} ${meta.format}`);

  // 1K variant (1024x512 equirectangular)
  const path1k = join(OUT_DIR, `${name}_1k.jpg`);
  await sharp(buffer)
    .resize(1024, 512, { fit: 'fill' })
    .jpeg({ quality: 90 })
    .toFile(path1k);

  // 256 variant (256x128)
  const path256 = join(OUT_DIR, `${name}_256.jpg`);
  await sharp(buffer)
    .resize(256, 128, { fit: 'fill' })
    .jpeg({ quality: 80 })
    .toFile(path256);

  console.log(`    ✓ Saved ${name}_1k.jpg + ${name}_256.jpg`);
}

async function main() {
  console.log(`Fetching textures for ${MOONS.length} moons/dwarf planets...\n`);

  let success = 0;
  let failed = 0;

  for (const moon of MOONS) {
    console.log(`  ${moon.name}:`);

    // Check if already downloaded
    const path1k = join(OUT_DIR, `${moon.name}_1k.jpg`);
    if (existsSync(path1k)) {
      console.log(`    ⊘ Already exists, skipping`);
      success++;
      continue;
    }

    let buffer = null;
    for (const url of moon.sources) {
      // Skip TIF sources initially — try lighter formats first
      if (url.endsWith('.tif') && moon.sources.length > 1) {
        continue;
      }
      buffer = await downloadBuffer(url);
      if (buffer) break;
    }

    // If no JPG/PNG worked, try TIF sources
    if (!buffer) {
      for (const url of moon.sources) {
        if (!url.endsWith('.tif')) continue;
        buffer = await downloadBuffer(url);
        if (buffer) break;
      }
    }

    if (!buffer) {
      console.log(`    ✗ FAILED — no source available`);
      failed++;
      await sleep(500);
      continue;
    }

    try {
      await processTexture(moon.name, buffer);
      success++;
    } catch (err) {
      console.log(`    ✗ Processing failed: ${err.message}`);
      failed++;
    }

    // Be polite to servers
    await sleep(1000);
  }

  console.log(`\n✓ Done: ${success} success, ${failed} failed`);
  console.log(`  Output: ${OUT_DIR}`);
}

main().catch(console.error);
