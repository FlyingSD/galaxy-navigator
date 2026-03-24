/**
 * Runtime octree-based star streaming.
 *
 * Loads octree/index.json once, then fetches/disposes chunk .bin files
 * based on camera proximity. Each chunk stores stars with positions
 * relative to its center (Float32 precision preserved everywhere).
 *
 * Chunk format: 16 bytes/star [relX(f32), relY(f32), relZ(f32), mag(f16), bpRp(f16)]
 */

const BYTES_PER_STAR = 16;
const LOAD_RADIUS = 3000;    // parsecs — load chunks within this
const UNLOAD_RADIUS = 4000;  // parsecs — unload chunks beyond this
const MAX_LOADED_CHUNKS = 200; // memory cap
const UPDATE_INTERVAL = 300;   // ms between LOD updates

export interface ChunkMeta {
  id: string;
  cx: number;
  cy: number;
  cz: number;
  half: number;
  depth: number;
  stars: number;
  file: string;
}

export interface LoadedChunk {
  meta: ChunkMeta;
  positions: Float32Array;  // relative to chunk center
  colors: Float32Array;
  sizes: Float32Array;
  count: number;
}

/** Convert BP-RP color index to RGB triple */
function bpRpToRgb(bpRp: number): [number, number, number] {
  const t = Math.max(-0.5, Math.min(4.0, bpRp));
  if (t < 0.0) return [0.7, 0.8, 1.0];
  if (t < 0.5) return [0.95, 0.95, 1.0];
  if (t < 1.0) {
    const f = (t - 0.5) * 2;
    return [1.0, 0.95 - f * 0.1, 0.85 - f * 0.15];
  }
  if (t < 2.0) {
    const f = t - 1.0;
    return [1.0, 0.85 - f * 0.25, 0.7 - f * 0.25];
  }
  const f = Math.min((t - 2.0) / 2, 1);
  return [1.0, 0.55 - f * 0.15, 0.4 - f * 0.1];
}

/** Convert magnitude to point size (brighter = bigger) */
function magToSize(mag: number): number {
  if (mag < 2) return 10 - mag * 2;
  if (mag < 6) return 5 - mag * 0.5;
  if (mag < 10) return 2.5 - mag * 0.15;
  return Math.max(0.8, 1.5 - mag * 0.05);
}

/** IEEE 754 half-float (uint16) → float */
function halfToFloat(h: number): number {
  const sign = (h & 0x8000) >> 15;
  const exp = (h & 0x7C00) >> 10;
  const frac = h & 0x03FF;

  if (exp === 0) {
    if (frac === 0) return sign ? -0 : 0;
    // Subnormal
    let val = frac / 1024;
    return (sign ? -1 : 1) * val * Math.pow(2, -14);
  }
  if (exp === 31) {
    return frac ? NaN : (sign ? -Infinity : Infinity);
  }

  return (sign ? -1 : 1) * Math.pow(2, exp - 15) * (1 + frac / 1024);
}

type Listener = (chunks: Map<string, LoadedChunk>) => void;

class StarOctreeLoader {
  private index: ChunkMeta[] = [];
  private loaded = new Map<string, LoadedChunk>();
  private loading = new Set<string>();
  private ready = false;
  private lastUpdate = 0;
  private listeners: Listener[] = [];

  /** Call once at app startup */
  async init(): Promise<void> {
    try {
      const resp = await fetch('/data/octree/index.json');
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      this.index = await resp.json();
      this.ready = true;
      console.log(`StarOctree: loaded index with ${this.index.length} chunks`);
    } catch (e) {
      console.warn('StarOctree: index not available', e);
    }
  }

  /** Subscribe to chunk changes */
  onChange(fn: Listener): () => void {
    this.listeners.push(fn);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== fn);
    };
  }

  private notify(): void {
    for (const fn of this.listeners) fn(this.loaded);
  }

  /** Call every frame with camera real position (Float64 parsecs) */
  update(camX: number, camY: number, camZ: number): void {
    if (!this.ready) return;

    const now = performance.now();
    if (now - this.lastUpdate < UPDATE_INTERVAL) return;
    this.lastUpdate = now;

    // Determine which chunks should be loaded
    const shouldLoad: ChunkMeta[] = [];
    const loadRadSq = LOAD_RADIUS * LOAD_RADIUS;
    const unloadRadSq = UNLOAD_RADIUS * UNLOAD_RADIUS;

    for (const meta of this.index) {
      // Distance from camera to nearest point on chunk AABB
      const dx = Math.max(0, Math.abs(camX - meta.cx) - meta.half);
      const dy = Math.max(0, Math.abs(camY - meta.cy) - meta.half);
      const dz = Math.max(0, Math.abs(camZ - meta.cz) - meta.half);
      const distSq = dx * dx + dy * dy + dz * dz;

      if (distSq <= loadRadSq) {
        if (!this.loaded.has(meta.id) && !this.loading.has(meta.id)) {
          shouldLoad.push(meta);
        }
      }
    }

    // Unload distant chunks
    for (const [id, chunk] of this.loaded) {
      const dx = camX - chunk.meta.cx;
      const dy = camY - chunk.meta.cy;
      const dz = camZ - chunk.meta.cz;
      const distSq = dx * dx + dy * dy + dz * dz;

      if (distSq > unloadRadSq) {
        this.loaded.delete(id);
      }
    }

    // Sort by distance (nearest first) and cap loading
    shouldLoad.sort((a, b) => {
      const da = (camX - a.cx) ** 2 + (camY - a.cy) ** 2 + (camZ - a.cz) ** 2;
      const db = (camX - b.cx) ** 2 + (camY - b.cy) ** 2 + (camZ - b.cz) ** 2;
      return da - db;
    });

    // Load up to 5 chunks per update tick (don't flood network)
    const toLoad = shouldLoad.slice(0, 5);
    for (const meta of toLoad) {
      if (this.loaded.size + this.loading.size >= MAX_LOADED_CHUNKS) break;
      this.loadChunk(meta);
    }

    // Notify if chunks changed
    if (toLoad.length > 0 || this.loaded.size !== this.loaded.size) {
      this.notify();
    }
  }

  private async loadChunk(meta: ChunkMeta): Promise<void> {
    this.loading.add(meta.id);

    try {
      const resp = await fetch(`/data/octree/${meta.file}`);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const buffer = await resp.arrayBuffer();

      const count = Math.floor(buffer.byteLength / BYTES_PER_STAR);
      const view = new DataView(buffer);

      const positions = new Float32Array(count * 3);
      const colors = new Float32Array(count * 3);
      const sizes = new Float32Array(count);

      for (let i = 0; i < count; i++) {
        const off = i * BYTES_PER_STAR;
        positions[i * 3] = view.getFloat32(off, true);
        positions[i * 3 + 1] = view.getFloat32(off + 4, true);
        positions[i * 3 + 2] = view.getFloat32(off + 8, true);

        const mag = halfToFloat(view.getUint16(off + 12, true));
        const bpRp = halfToFloat(view.getUint16(off + 14, true));

        sizes[i] = magToSize(mag);

        const [r, g, b] = bpRpToRgb(bpRp);
        colors[i * 3] = r;
        colors[i * 3 + 1] = g;
        colors[i * 3 + 2] = b;
      }

      this.loaded.set(meta.id, { meta, positions, colors, sizes, count });
      this.notify();
    } catch (e) {
      console.warn(`StarOctree: failed to load ${meta.file}`, e);
    } finally {
      this.loading.delete(meta.id);
    }
  }

  /** Get all currently loaded chunks */
  getLoaded(): Map<string, LoadedChunk> {
    return this.loaded;
  }

  /** Is any data loaded? */
  isReady(): boolean {
    return this.ready;
  }

  /** Stats for debugging */
  getStats(): { loaded: number; loading: number; totalStars: number } {
    let totalStars = 0;
    for (const chunk of this.loaded.values()) {
      totalStars += chunk.count;
    }
    return {
      loaded: this.loaded.size,
      loading: this.loading.size,
      totalStars,
    };
  }
}

/** Singleton */
export const starOctreeLoader = new StarOctreeLoader();
