#!/usr/bin/env node
/**
 * Convert BabylonJS .env skybox to 6 cubemap face JPGs for Three.js CubeTextureLoader
 *
 * BabylonJS RGBD decode (from helperFunctions.fx):
 *   rgb_linear = toLinearSpace(rgbd.rgb) / rgbd.a
 *
 * toLinearSpace = pow(x, 2.2)   (sRGB gamma → linear)
 * Then we tone-map back to LDR and re-apply gamma for JPG output.
 */

import fs from 'fs';
import path from 'path';
import { createCanvas, loadImage } from '@napi-rs/canvas';

const ENV_PATH = path.resolve('public/textures/cosmos/milkyway.env');
const OUT_DIR = path.resolve('public/textures/cosmos/skybox');

fs.mkdirSync(OUT_DIR, { recursive: true });

const buf = fs.readFileSync(ENV_PATH);

// Skip 8-byte magic
let offset = 8;
let jsonEnd = offset;
while (jsonEnd < buf.length && buf[jsonEnd] !== 0) jsonEnd++;
const header = JSON.parse(buf.slice(offset, jsonEnd).toString('utf8'));
const dataStart = jsonEnd + 1;
const faceSize = header.width; // 512

console.log(`Face size: ${faceSize}×${faceSize}`);

// BabylonJS face order matches Three.js: +X, +Y, +Z, -X, -Y, -Z
// Three.js CubeTextureLoader expects: px, nx, py, ny, pz, nz
const BABYLON_TO_THREE = [
  { bIdx: 0, name: 'px' },  // +X
  { bIdx: 3, name: 'nx' },  // -X
  { bIdx: 1, name: 'py' },  // +Y
  { bIdx: 4, name: 'ny' },  // -Y
  { bIdx: 2, name: 'pz' },  // +Z
  { bIdx: 5, name: 'nz' },  // -Z
];

// sRGB gamma to linear
function toLinearSpace(v) {
  return Math.pow(v, 2.2);
}

// Linear to sRGB gamma
function toGammaSpace(v) {
  return Math.pow(Math.max(v, 0), 1.0 / 2.2);
}

for (const { bIdx, name } of BABYLON_TO_THREE) {
  const mip = header.specular.mipmaps[bIdx];
  const start = dataStart + mip.position;
  const pngBuf = buf.slice(start, start + mip.length);

  const img = await loadImage(pngBuf);
  const canvas = createCanvas(faceSize, faceSize);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0);
  const imgData = ctx.getImageData(0, 0, faceSize, faceSize);
  const pixels = imgData.data;

  for (let j = 0; j < pixels.length; j += 4) {
    // Normalized [0,1]
    const r = pixels[j] / 255.0;
    const g = pixels[j + 1] / 255.0;
    const b = pixels[j + 2] / 255.0;
    const a = pixels[j + 3] / 255.0;

    // BabylonJS RGBD decode: toLinearSpace(rgb) / a
    const d = Math.max(a, 1.0 / 255.0); // avoid division by zero
    const linR = toLinearSpace(r) / d;
    const linG = toLinearSpace(g) / d;
    const linB = toLinearSpace(b) / d;

    // Tone map (Reinhard) to bring HDR → [0,1]
    const tmR = linR / (1.0 + linR);
    const tmG = linG / (1.0 + linG);
    const tmB = linB / (1.0 + linB);

    // Back to sRGB gamma for JPG
    pixels[j]     = Math.min(Math.round(toGammaSpace(tmR) * 255), 255);
    pixels[j + 1] = Math.min(Math.round(toGammaSpace(tmG) * 255), 255);
    pixels[j + 2] = Math.min(Math.round(toGammaSpace(tmB) * 255), 255);
    pixels[j + 3] = 255;
  }

  ctx.putImageData(imgData, 0, 0);

  const outPath = path.join(OUT_DIR, `${name}.jpg`);
  const jpgBuf = canvas.toBuffer('image/jpeg', 95);
  fs.writeFileSync(outPath, jpgBuf);
  console.log(`${name}.jpg: ${(jpgBuf.length / 1024).toFixed(1)} KB`);
}

console.log(`\nOutput: ${OUT_DIR}/`);
console.log('Done!');
