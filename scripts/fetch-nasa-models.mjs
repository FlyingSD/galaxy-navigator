#!/usr/bin/env node
/**
 * Download and optimize NASA 3D spacecraft models (public domain).
 *
 * Downloads GLB files from NASA's GitHub repo and science.nasa.gov,
 * then optimizes them (simplify + resize textures + Draco compress).
 *
 * Usage:  node scripts/fetch-nasa-models.mjs
 * Deps:   @gltf-transform/cli (npx, no install needed)
 */

import { mkdirSync, existsSync, writeFileSync, readFileSync, statSync, rmSync } from 'fs';
import { execFileSync } from 'child_process';
import { join } from 'path';

const OUT_DIR = join(process.cwd(), 'public', 'models', 'spacecraft');
const TEMP_DIR = join(process.cwd(), '.tmp-models');

// ── NASA models: name → { url, simplifyRatio, maxTextureSize } ──
const MODELS = [
  {
    name: 'hubble',
    url: 'https://raw.githubusercontent.com/nasa/NASA-3D-Resources/master/3D%20Models/Hubble%20Space%20Telescope%20(A)/Hubble%20Space%20Telescope%20(A).glb',
    simplifyRatio: 0.3,
    maxTexture: 512,
  },
  {
    name: 'parker-solar-probe',
    url: 'https://raw.githubusercontent.com/nasa/NASA-3D-Resources/master/3D%20Models/Parker%20Solar%20Probe/Parker%20Solar%20Probe.glb',
    simplifyRatio: 0.5,
    maxTexture: 512,
  },
  {
    name: 'juno',
    url: 'https://raw.githubusercontent.com/nasa/NASA-3D-Resources/master/3D%20Models/Juno%20(B)/Juno%20(B).glb',
    simplifyRatio: 0.5,
    maxTexture: 512,
  },
  {
    name: 'cassini',
    url: 'https://raw.githubusercontent.com/nasa/NASA-3D-Resources/master/3D%20Models/Cassini-Huygens%20(B)/Cassini-Huygens%20(B).glb',
    simplifyRatio: 0.5,
    maxTexture: 512,
  },
  {
    name: 'voyager',
    url: 'https://raw.githubusercontent.com/nasa/NASA-3D-Resources/master/3D%20Models/Voyager%20Probe%20(A)/Voyager%20Probe%20(A).glb',
    simplifyRatio: 0.5,
    maxTexture: 512,
  },
  {
    name: 'new-horizons',
    url: 'https://assets.science.nasa.gov/content/dam/science/psd/solar/2023/09/n/New_Horizons.glb',
    simplifyRatio: 0.1,
    maxTexture: 512,
  },
];

function fileSize(path) {
  const bytes = statSync(path).size;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function gltfTransform(args) {
  try {
    execFileSync('npx', ['@gltf-transform/cli', ...args], { stdio: 'pipe' });
    return true;
  } catch (e) {
    console.error(`  ✗ gltf-transform ${args[0]} failed: ${e.stderr?.toString().trim().slice(0, 200) || e.message}`);
    return false;
  }
}

async function downloadFile(url, dest) {
  console.log(`  ↓ Downloading...`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  const buffer = Buffer.from(await res.arrayBuffer());
  writeFileSync(dest, buffer);
  console.log(`    ${fileSize(dest)}`);
}

async function processModel(model) {
  const rawPath = join(TEMP_DIR, `${model.name}_raw.glb`);
  const simpPath = join(TEMP_DIR, `${model.name}_simp.glb`);
  const resizePath = join(TEMP_DIR, `${model.name}_resized.glb`);
  const outPath = join(OUT_DIR, `${model.name}.glb`);

  if (existsSync(outPath)) {
    console.log(`  ✓ Already exists (${fileSize(outPath)}), skipping`);
    return true;
  }

  // 1. Download
  try {
    await downloadFile(model.url, rawPath);
  } catch (e) {
    console.error(`  ✗ Download failed: ${e.message}`);
    return false;
  }

  // 2. Simplify geometry
  console.log(`  ⚙ Simplifying (ratio=${model.simplifyRatio})...`);
  const simplified = gltfTransform([
    'simplify', rawPath, simpPath,
    '--ratio', String(model.simplifyRatio),
    '--error', '0.01',
  ]);
  const stepInput = simplified ? simpPath : rawPath;

  // 3. Resize textures
  console.log(`  ⚙ Resizing textures (max ${model.maxTexture}px)...`);
  const resized = gltfTransform([
    'resize', stepInput, resizePath,
    '--width', String(model.maxTexture),
    '--height', String(model.maxTexture),
  ]);
  const dracoInput = resized ? resizePath : stepInput;

  // 4. Draco compress
  console.log(`  ⚙ Draco compressing...`);
  const compressed = gltfTransform(['draco', dracoInput, outPath]);

  if (!compressed) {
    // Fallback: copy without Draco
    console.log(`  ⚠ Draco failed, copying as-is...`);
    writeFileSync(outPath, readFileSync(dracoInput));
  }

  console.log(`  ✓ Final: ${fileSize(outPath)}`);
  return true;
}

async function main() {
  console.log('NASA 3D Model Downloader + Optimizer');
  console.log('─'.repeat(45));

  mkdirSync(OUT_DIR, { recursive: true });
  mkdirSync(TEMP_DIR, { recursive: true });

  let success = 0;
  for (const model of MODELS) {
    console.log(`\n[${model.name}]`);
    const ok = await processModel(model);
    if (ok) success++;
  }

  // Cleanup temp
  try {
    rmSync(TEMP_DIR, { recursive: true, force: true });
  } catch {
    console.log('\n⚠ Could not clean temp dir, remove manually:', TEMP_DIR);
  }

  console.log(`\n${'─'.repeat(45)}`);
  console.log(`Done: ${success}/${MODELS.length} models → ${OUT_DIR}`);

  // Summary
  if (existsSync(OUT_DIR)) {
    console.log('\nFinal sizes:');
    for (const model of MODELS) {
      const p = join(OUT_DIR, `${model.name}.glb`);
      if (existsSync(p)) {
        console.log(`  ${model.name.padEnd(22)} ${fileSize(p)}`);
      }
    }
  }
}

main().catch((e) => {
  console.error('Fatal:', e);
  process.exit(1);
});
