#!/usr/bin/env node
/**
 * Optimize all GLB models in public/models/spacecraft/
 * Runs: simplify → resize textures → Draco compress
 *
 * Usage:
 *   node scripts/optimize-models.mjs                    # optimize all unoptimized
 *   node scripts/optimize-models.mjs --force            # re-optimize everything
 *   node scripts/optimize-models.mjs --only maven.glb   # optimize specific file
 */

import { readdirSync, readFileSync, existsSync, statSync, mkdirSync, copyFileSync, rmSync, writeFileSync } from 'fs';
import { execFileSync } from 'child_process';
import { join, basename } from 'path';

const MODELS_DIR = join(process.cwd(), 'public', 'models', 'spacecraft');
// Use short temp path to avoid spaces-in-path issues with npx + shell
const TEMP_DIR = join(process.env.TEMP || process.cwd(), 'glb-opt');
const MARKER_DIR = join(MODELS_DIR, '.optimized');

// Override optimization settings for known large models
const OVERRIDES = {
  'maven': { simplifyRatio: 0.3, maxTexture: 256 },
  'mars-odyssey': { simplifyRatio: 0.3, maxTexture: 256 },
  'perseverance': { simplifyRatio: 0.25, maxTexture: 512 },
  'jwst': { simplifyRatio: 0.3, maxTexture: 512 },
  'insight': { simplifyRatio: 0.4, maxTexture: 256 },
  'stardust': { simplifyRatio: 0.4, maxTexture: 256 },
  'magellan': { simplifyRatio: 0.4, maxTexture: 256 },
  'clementine': { simplifyRatio: 0.4, maxTexture: 256 },
};
const DEFAULTS = { simplifyRatio: 0.5, maxTexture: 256 };

function fileSize(path) {
  const bytes = statSync(path).size;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function fileSizeBytes(path) {
  return statSync(path).size;
}

function gltf(subcommand, inputPath, outputPath, extraArgs) {
  try {
    execFileSync('npx', [
      '@gltf-transform/cli', subcommand, inputPath, outputPath, ...extraArgs,
    ], { stdio: 'pipe', timeout: 120_000, shell: true });
    return true;
  } catch (e) {
    const msg = e.stderr?.toString().trim().slice(0, 200) || e.message;
    console.error(`    ✗ gltf-transform ${subcommand} failed: ${msg}`);
    return false;
  }
}

function isDracoCompressed(glbPath) {
  // Quick check: read first 4KB and look for Draco extension string
  const buf = readFileSync(glbPath, { length: 8192 });
  return buf.toString('utf8', 0, 8192).includes('KHR_draco_mesh_compression');
}

function optimizeModel(glbPath, opts) {
  const name = basename(glbPath, '.glb');
  const origSize = fileSizeBytes(glbPath);
  const backupPath = join(TEMP_DIR, `${name}_backup.glb`);
  const simpPath = join(TEMP_DIR, `${name}_simp.glb`);
  const resizePath = join(TEMP_DIR, `${name}_resized.glb`);
  const dracoPath = join(TEMP_DIR, `${name}_draco.glb`);

  // Skip tiny models (< 100KB) — not worth optimizing
  if (origSize < 100 * 1024) {
    console.log(`  ⏭ Skipping (${fileSize(glbPath)}, too small)`);
    return { saved: 0, skipped: true };
  }

  // Backup original
  copyFileSync(glbPath, backupPath);

  const hasDraco = isDracoCompressed(glbPath);

  if (hasDraco) {
    // Already Draco-compressed from NASA — simplify would decompress and bloat.
    // Pipeline: resize textures (decompresses Draco) → re-Draco compress.
    console.log(`    ℹ Already Draco-compressed, skipping simplify`);

    // 1. Resize textures (this decompresses Draco internally)
    console.log(`    ⚙ Resize textures (max ${opts.maxTexture}px)...`);
    const resized = gltf('resize', backupPath, resizePath, [
      '--width', String(opts.maxTexture), '--height', String(opts.maxTexture),
    ]);

    if (resized) {
      // 2. Re-Draco compress (resize decompressed it)
      console.log(`    ⚙ Re-Draco compress...`);
      const recompressed = gltf('draco', resizePath, dracoPath, []);

      if (recompressed) {
        const newSize = fileSizeBytes(dracoPath);
        if (newSize < origSize) {
          copyFileSync(dracoPath, glbPath);
          const saved = origSize - newSize;
          console.log(`    ✓ ${fileSize(backupPath)} → ${fileSize(glbPath)} (saved ${(saved / 1024).toFixed(0)} KB)`);
          return { saved, skipped: false };
        }
      }
    }

    console.log(`    ⚠ No improvement, keeping original`);
    return { saved: 0, skipped: false };
  }

  // Not Draco-compressed: full pipeline (simplify + resize + draco)

  // 1. Simplify
  console.log(`    ⚙ Simplify (ratio=${opts.simplifyRatio})...`);
  const simplified = gltf('simplify', backupPath, simpPath, [
    '--ratio', String(opts.simplifyRatio), '--error', '0.01',
  ]);
  let current = simplified ? simpPath : backupPath;

  // 2. Resize textures
  console.log(`    ⚙ Resize textures (max ${opts.maxTexture}px)...`);
  const resized = gltf('resize', current, resizePath, [
    '--width', String(opts.maxTexture), '--height', String(opts.maxTexture),
  ]);
  current = resized ? resizePath : current;

  // 3. Draco compress
  console.log(`    ⚙ Draco compress...`);
  const compressed = gltf('draco', current, dracoPath, []);

  if (compressed) {
    const newSize = fileSizeBytes(dracoPath);
    if (newSize < origSize) {
      copyFileSync(dracoPath, glbPath);
      const saved = origSize - newSize;
      console.log(`    ✓ ${fileSize(backupPath)} → ${fileSize(glbPath)} (saved ${(saved / 1024).toFixed(0)} KB)`);
      return { saved, skipped: false };
    } else {
      console.log(`    ⚠ Optimized is larger, keeping original`);
      return { saved: 0, skipped: false };
    }
  } else if (resized || simplified) {
    const newSize = fileSizeBytes(current);
    if (newSize < origSize) {
      copyFileSync(current, glbPath);
      const saved = origSize - newSize;
      console.log(`    ✓ ${fileSize(backupPath)} → ${fileSize(glbPath)} (saved ${(saved / 1024).toFixed(0)} KB, no Draco)`);
      return { saved, skipped: false };
    }
  }

  console.log(`    ⚠ No improvement, keeping original`);
  return { saved: 0, skipped: false };
}

function main() {
  const force = process.argv.includes('--force');
  const onlyIdx = process.argv.indexOf('--only');
  const onlyFile = onlyIdx !== -1 ? process.argv[onlyIdx + 1] : null;

  console.log('GLB Model Optimizer');
  console.log('═'.repeat(50));

  mkdirSync(TEMP_DIR, { recursive: true });
  mkdirSync(MARKER_DIR, { recursive: true });

  const files = readdirSync(MODELS_DIR)
    .filter(f => f.endsWith('.glb'))
    .filter(f => !onlyFile || f === onlyFile);

  console.log(`Found ${files.length} GLB files\n`);

  let totalSaved = 0;
  let optimized = 0;
  let skipped = 0;

  for (const file of files) {
    const name = basename(file, '.glb');
    const markerPath = join(MARKER_DIR, `${name}.done`);
    const glbPath = join(MODELS_DIR, file);

    console.log(`[${name}] (${fileSize(glbPath)})`);

    // Check if already optimized
    if (!force && existsSync(markerPath)) {
      console.log(`  ⏭ Already optimized, skipping (use --force to redo)`);
      skipped++;
      continue;
    }

    const opts = { ...DEFAULTS, ...(OVERRIDES[name] || {}) };
    const result = optimizeModel(glbPath, opts);

    if (result.skipped) {
      skipped++;
    } else {
      optimized++;
      totalSaved += result.saved;
    }

    // Mark as done
    writeFileSync(markerPath, 'done');
    console.log();
  }

  // Cleanup
  try { rmSync(TEMP_DIR, { recursive: true, force: true }); } catch { /* ignore */ }

  console.log('═'.repeat(50));
  console.log(`Optimized: ${optimized}, Skipped: ${skipped}`);
  console.log(`Total saved: ${(totalSaved / (1024 * 1024)).toFixed(1)} MB`);

  // Final summary
  let totalBytes = 0;
  for (const file of readdirSync(MODELS_DIR).filter(f => f.endsWith('.glb'))) {
    totalBytes += fileSizeBytes(join(MODELS_DIR, file));
  }
  console.log(`Total models size: ${(totalBytes / (1024 * 1024)).toFixed(1)} MB`);
}

main();
