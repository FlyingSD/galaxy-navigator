#!/usr/bin/env node
/**
 * Convert all JPG/PNG textures in public/textures/ to KTX2 (ETC1S).
 *
 * Usage:
 *   node scripts/convert-to-ktx2.mjs
 *   node scripts/convert-to-ktx2.mjs --uastc   # higher quality, bigger files
 *
 * Requires: sharp, ktx2-encoder (devDependencies)
 */
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join, basename, extname } from 'node:path';
import sharp from 'sharp';
import { encodeToKTX2 } from 'ktx2-encoder';

const TEXTURES_DIR = join(import.meta.dirname, '..', 'public', 'textures');
const useUASTC = process.argv.includes('--uastc');

// Only convert the multi-res variants we actually use (256 + 1k)
const files = readdirSync(TEXTURES_DIR).filter((f) => {
  const ext = extname(f).toLowerCase();
  if (ext !== '.jpg' && ext !== '.png') return false;
  // Skip originals without size suffix — we only use _256 and _1k variants
  if (!f.includes('_256') && !f.includes('_1k')) return false;
  return true;
});

console.log(`Converting ${files.length} textures to KTX2 (${useUASTC ? 'UASTC' : 'ETC1S'})...\n`);

let converted = 0;
let totalSavedBytes = 0;

for (const file of files) {
  const inputPath = join(TEXTURES_DIR, file);
  const outputName = basename(file, extname(file)) + '.ktx2';
  const outputPath = join(TEXTURES_DIR, outputName);

  try {
    // Decode to raw RGBA with sharp
    const { data, info } = await sharp(inputPath)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    const rgbaBuffer = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);

    // Encode to KTX2
    const ktx2Data = await encodeToKTX2(rgbaBuffer, {
      isUASTC: useUASTC,
      isKTX2File: true,
      generateMipmap: true,
      isPerceptual: true,
      isSetKTX2SRGBTransferFunc: true,
      qualityLevel: useUASTC ? undefined : 128, // ETC1S quality 1-255, 128 = good balance
      type: 1, // SourceType.RASTER_RGBA
      imageDecoder: async (buffer) => ({
        width: info.width,
        height: info.height,
        data: buffer,
      }),
    });

    writeFileSync(outputPath, ktx2Data);

    const originalSize = readFileSync(inputPath).byteLength;
    const ktx2Size = ktx2Data.byteLength;
    const saved = originalSize - ktx2Size;
    totalSavedBytes += saved;
    converted++;

    const ratio = ((ktx2Size / originalSize) * 100).toFixed(0);
    console.log(
      `  ✓ ${file} → ${outputName}  (${(originalSize / 1024).toFixed(0)}KB → ${(ktx2Size / 1024).toFixed(0)}KB, ${ratio}%)`,
    );
  } catch (err) {
    console.error(`  ✗ ${file}: ${err.message}`);
  }
}

console.log(
  `\nDone: ${converted}/${files.length} converted, ${(totalSavedBytes / 1024).toFixed(0)}KB total saved on disk`,
);
console.log('Note: VRAM savings are much larger — KTX2 stays compressed on GPU (4-8× less VRAM)');
