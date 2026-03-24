#!/usr/bin/env node
/**
 * Build-time octree chunking of gaia_stars.bin
 *
 * Reads the flat binary (5×Float32 per star: x,y,z parsecs, mag, bp_rp),
 * builds a spatial octree, and writes each leaf as a separate binary chunk.
 * Also outputs index.json with node metadata for runtime streaming.
 *
 * Usage:  node scripts/build-star-octree.mjs
 * Output: public/data/octree/index.json + node_*.bin
 */

import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const INPUT = join(__dirname, '..', 'public', 'data', 'gaia_stars.bin');
const OUT_DIR = join(__dirname, '..', 'public', 'data', 'octree');

const BYTES_PER_STAR = 20;
const MAX_DEPTH = 6;            // max octree depth (half at depth 6 = 12000/64 = 187.5 pc)
const MAX_STARS_PER_LEAF = 8000; // split if more stars than this
const HALF_SIZE = 12000;         // root octree extent in parsecs

// Star stored as simple object during build
class OctreeBuilder {
  constructor(cx, cy, cz, half, depth = 0) {
    this.cx = cx;
    this.cy = cy;
    this.cz = cz;
    this.half = half;
    this.depth = depth;
    this.children = null;
    this.stars = []; // flat: [x, y, z, mag, bpRp, x, y, z, mag, bpRp, ...]
  }

  insert(x, y, z, mag, bpRp) {
    // Check bounds
    if (x < this.cx - this.half || x > this.cx + this.half ||
        y < this.cy - this.half || y > this.cy + this.half ||
        z < this.cz - this.half || z > this.cz + this.half) {
      return false;
    }

    if (this.children) {
      for (const child of this.children) {
        if (child.insert(x, y, z, mag, bpRp)) return true;
      }
      return false;
    }

    this.stars.push(x, y, z, mag, bpRp);

    // Split if too many stars and not at max depth
    if (this.stars.length / 5 > MAX_STARS_PER_LEAF && this.depth < MAX_DEPTH) {
      this.subdivide();
    }

    return true;
  }

  subdivide() {
    const h = this.half / 2;
    const d = this.depth + 1;
    this.children = [
      new OctreeBuilder(this.cx - h, this.cy - h, this.cz - h, h, d),
      new OctreeBuilder(this.cx + h, this.cy - h, this.cz - h, h, d),
      new OctreeBuilder(this.cx - h, this.cy + h, this.cz - h, h, d),
      new OctreeBuilder(this.cx + h, this.cy + h, this.cz - h, h, d),
      new OctreeBuilder(this.cx - h, this.cy - h, this.cz + h, h, d),
      new OctreeBuilder(this.cx + h, this.cy - h, this.cz + h, h, d),
      new OctreeBuilder(this.cx - h, this.cy + h, this.cz + h, h, d),
      new OctreeBuilder(this.cx + h, this.cy + h, this.cz + h, h, d),
    ];

    // Redistribute stars
    const data = this.stars;
    this.stars = [];
    for (let i = 0; i < data.length; i += 5) {
      let inserted = false;
      for (const child of this.children) {
        if (child.insert(data[i], data[i + 1], data[i + 2], data[i + 3], data[i + 4])) {
          inserted = true;
          break;
        }
      }
      if (!inserted) {
        // Edge case: star exactly on boundary, keep in parent
        this.stars.push(data[i], data[i + 1], data[i + 2], data[i + 3], data[i + 4]);
      }
    }
  }

  // Collect all leaf nodes with stars
  collectLeaves(result = []) {
    if (this.stars.length > 0) {
      result.push(this);
    }
    if (this.children) {
      for (const child of this.children) {
        child.collectLeaves(result);
      }
    }
    return result;
  }
}

function main() {
  console.log('Reading gaia_stars.bin...');
  const buf = readFileSync(INPUT);
  const totalStars = Math.floor(buf.byteLength / BYTES_PER_STAR);
  console.log(`  Total stars: ${totalStars.toLocaleString()}`);

  // Build octree
  console.log(`\nBuilding octree (half=${HALF_SIZE}, maxDepth=${MAX_DEPTH}, maxStars=${MAX_STARS_PER_LEAF})...`);
  const root = new OctreeBuilder(0, 0, 0, HALF_SIZE);

  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let inserted = 0;
  let skipped = 0;

  for (let i = 0; i < totalStars; i++) {
    const off = i * BYTES_PER_STAR;
    const x = view.getFloat32(off, true);
    const y = view.getFloat32(off + 4, true);
    const z = view.getFloat32(off + 8, true);
    const mag = view.getFloat32(off + 12, true);
    const bpRp = view.getFloat32(off + 16, true);

    if (root.insert(x, y, z, mag, bpRp)) {
      inserted++;
    } else {
      skipped++;
    }

    if (i % 500000 === 0 && i > 0) {
      console.log(`  Processed ${(i / 1000).toFixed(0)}K stars...`);
    }
  }

  console.log(`  Inserted: ${inserted.toLocaleString()}, Skipped (out of bounds): ${skipped.toLocaleString()}`);

  // Collect leaves
  const leaves = root.collectLeaves();
  console.log(`\nOctree leaves with stars: ${leaves.length}`);

  // Write chunks
  console.log('\nWriting octree chunks...');
  rmSync(OUT_DIR, { recursive: true, force: true });
  mkdirSync(OUT_DIR, { recursive: true });

  const index = [];
  let totalWritten = 0;
  let totalBytes = 0;

  for (let nodeIdx = 0; nodeIdx < leaves.length; nodeIdx++) {
    const node = leaves[nodeIdx];
    const starCount = node.stars.length / 5;
    const nodeId = `node_${String(nodeIdx).padStart(5, '0')}`;
    const fileName = `${nodeId}.bin`;

    // Write binary chunk: positions relative to node center for Float32 precision
    // Format: 16 bytes per star [relX, relY, relZ (Float32), mag (Float16 as UInt16), bpRp (Float16 as UInt16)]
    // Simpler: keep 20 bytes but with relative positions
    const chunkBuf = new ArrayBuffer(starCount * 16);
    const chunkView = new DataView(chunkBuf);

    for (let i = 0; i < starCount; i++) {
      const si = i * 5;
      const relX = node.stars[si] - node.cx;
      const relY = node.stars[si + 1] - node.cy;
      const relZ = node.stars[si + 2] - node.cz;
      const mag = node.stars[si + 3];
      const bpRp = node.stars[si + 4];

      const off = i * 16;
      chunkView.setFloat32(off, relX, true);
      chunkView.setFloat32(off + 4, relY, true);
      chunkView.setFloat32(off + 8, relZ, true);

      // Pack mag and bpRp as half-floats (16-bit)
      chunkView.setUint16(off + 12, floatToHalf(mag), true);
      chunkView.setUint16(off + 14, floatToHalf(bpRp), true);
    }

    writeFileSync(join(OUT_DIR, fileName), Buffer.from(chunkBuf));

    index.push({
      id: nodeId,
      cx: round4(node.cx),
      cy: round4(node.cy),
      cz: round4(node.cz),
      half: round4(node.half),
      depth: node.depth,
      stars: starCount,
      file: fileName,
    });

    totalWritten += starCount;
    totalBytes += chunkBuf.byteLength;
  }

  // Write index
  const indexJson = JSON.stringify(index);
  writeFileSync(join(OUT_DIR, 'index.json'), indexJson);

  const indexSizeKB = (indexJson.length / 1024).toFixed(1);
  const totalMB = (totalBytes / (1024 * 1024)).toFixed(2);
  console.log(`\nDone!`);
  console.log(`  Chunks: ${leaves.length}`);
  console.log(`  Stars written: ${totalWritten.toLocaleString()}`);
  console.log(`  Chunk data: ${totalMB} MB`);
  console.log(`  Index: ${indexSizeKB} KB`);
  console.log(`  Output: ${OUT_DIR}`);
}

function round4(n) {
  return Math.round(n * 10000) / 10000;
}

// IEEE 754 Float32 → Float16 conversion
function floatToHalf(val) {
  const f32 = new Float32Array(1);
  const u32 = new Uint32Array(f32.buffer);
  f32[0] = val;
  const bits = u32[0];

  const sign = (bits >> 16) & 0x8000;
  const exp = ((bits >> 23) & 0xFF) - 127 + 15;
  const frac = bits & 0x7FFFFF;

  if (exp <= 0) {
    // Subnormal or zero
    if (exp < -10) return sign; // too small
    const m = (frac | 0x800000) >> (1 - exp);
    return sign | (m >> 13);
  } else if (exp === 0xFF - 127 + 15) {
    // Inf/NaN
    return sign | 0x7C00 | (frac ? 0x200 : 0);
  } else if (exp > 30) {
    // Overflow → Inf
    return sign | 0x7C00;
  }

  return sign | (exp << 10) | (frac >> 13);
}

main();
