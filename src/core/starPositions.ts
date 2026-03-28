import { OctreeNode } from './Octree';
import StarWorker from './starWorker?worker';

// Real proportional scale: 1 parsec = 200 Three.js units
export const PARSEC_TO_UNIT = 200;
const HALF_SIZE = 200_000;
const FIELDS_PER_STAR = 11;

export interface StarPosition {
  x: number;
  y: number;
  z: number;
  bv: number;
  mag: number;
  absMag: number;
  size: number;
  hr: number;
  hd: number;
  name?: string;
  constellation?: string;
  isConstellationStar: boolean;
  hasExoplanets: boolean;
}

// ── Stars + octree — populated by worker ──
const stars: StarPosition[] = [];
let octree: OctreeNode | null = null;
let octreeReady = false;

// ── GPU-ready arrays — pre-computed by worker (BV→RGB off main thread) ──
let gpuPositions: Float32Array<ArrayBufferLike> = new Float32Array(0);
let gpuColors: Float32Array<ArrayBufferLike> = new Float32Array(0);
let gpuAbsMags: Float32Array<ArrayBufferLike> = new Float32Array(0);

// Mutable — initially set after Wave 1, updated after Wave 2
let STAR_COUNT = 0;

interface WorkerMessage {
  error?: string;
  floats: Float32Array;
  starCount: number;
  strData: { names: Record<string, string>; constell: Record<string, string> };
  positions: Float32Array;
  colors: Float32Array;
  absMags: Float32Array;
}

// ── Pending data for deferred processing (Wave 2 + Octree) ──
// Saved by worker.onmessage, consumed by startDeferredProcessing()
let _pendingFloats: Float32Array | null = null;
let _pendingStarCount = 0;
let _pendingStrData: { names: Record<string, string>; constell: Record<string, string> } | null = null;

// ── Wave 2 + Octree: deferred processing ──
// Small chunks + delay between them to avoid frame drops during intro fly-in
const CHUNK_SIZE = 5_000;
const CHUNK_DELAY_MS = 80;

function createStar(
  floats: Float32Array,
  i: number,
  strData: { names: Record<string, string>; constell: Record<string, string> },
): StarPosition {
  const o = i * FIELDS_PER_STAR;
  const flags = floats[o + 9];
  return {
    x: floats[o + 0],
    y: floats[o + 1],
    z: floats[o + 2],
    bv: floats[o + 3],
    mag: floats[o + 4],
    absMag: floats[o + 5],
    size: floats[o + 6],
    hr: floats[o + 7],
    hd: floats[o + 8],
    name: strData.names[i],
    constellation: strData.constell[i],
    isConstellationStar: (flags & 1) !== 0,
    hasExoplanets: (flags & 2) !== 0,
  };
}

/** Schedule remaining (non-HR) star object creation in chunks, then build Octree. */
function scheduleRemainingStars(
  floats: Float32Array,
  starCount: number,
  strData: { names: Record<string, string>; constell: Record<string, string> },
) {
  let cursor = 0;

  function processChunk() {
    const end = Math.min(cursor + CHUNK_SIZE, starCount);
    for (let i = cursor; i < end; i++) {
      const hr = floats[i * FIELDS_PER_STAR + 7];
      if (hr > 0) continue; // Already created in Wave 1
      stars.push(createStar(floats, i, strData));
    }
    cursor = end;

    if (cursor < starCount) {
      setTimeout(processChunk, CHUNK_DELAY_MS);
    } else {
      // Wave 2 complete — update count
      STAR_COUNT = stars.length;
      // Schedule Octree build in idle time (Task 4)
      scheduleOctreeBuild();
    }
  }

  setTimeout(processChunk, 0);
}

/** Build Octree in small chunks with explicit yield — no frame drops. */
function scheduleOctreeBuild() {
  const tree = new OctreeNode(0, 0, 0, HALF_SIZE, 0);
  let cursor = 0;
  const OCTREE_CHUNK = 3_000;

  function buildChunk() {
    const end = Math.min(cursor + OCTREE_CHUNK, stars.length);
    while (cursor < end) {
      tree.insert(stars[cursor], 8, 6);
      cursor++;
    }

    if (cursor < stars.length) {
      setTimeout(buildChunk, CHUNK_DELAY_MS);
    } else {
      octree = tree;
      octreeReady = true;
    }
  }

  setTimeout(buildChunk, CHUNK_DELAY_MS);
}

// ── Worker startup ──
const WORKER_TIMEOUT_MS = 15_000;
const worker = new StarWorker();
worker.postMessage('start');

await new Promise<void>((resolve) => {
  const timeout = setTimeout(() => {
    console.error('[stars] worker timeout after %dms — starting with 0 stars', WORKER_TIMEOUT_MS);
    worker.terminate();
    resolve();
  }, WORKER_TIMEOUT_MS);

  worker.onerror = (ev) => {
    clearTimeout(timeout);
    console.error('[stars] worker error:', ev.message, '— starting with 0 stars');
    worker.terminate();
    resolve();
  };

  worker.onmessage = (e: MessageEvent) => {
    clearTimeout(timeout);

    const msg = e.data as WorkerMessage;

    if (msg.error) {
      console.error('[stars]', msg.error, '— starting with 0 stars');
      worker.terminate();
      resolve();
      return;
    }

    const { floats, starCount, strData, positions, colors, absMags } = msg;

    // ── GPU arrays (instant — zero processing) ──
    gpuPositions = positions;
    gpuColors = colors;
    gpuAbsMags = absMags;

    // ── WAVE 1: HR star objects only (sync, ~3ms) ──
    // Needed by: constellation lines, bright star labels, star names
    for (let i = 0; i < starCount; i++) {
      const hr = floats[i * FIELDS_PER_STAR + 7];
      if (hr <= 0) continue;
      stars.push(createStar(floats, i, strData));
    }

    STAR_COUNT = stars.length;
    worker.terminate();

    // Save data for deferred processing — started by startDeferredProcessing()
    // We DON'T start Wave 2 here: LandingPage must stay smooth.
    _pendingFloats = floats;
    _pendingStarCount = starCount;
    _pendingStrData = strData;

    resolve(); // ← Module unblocks: HR stars + GPU arrays ready, zero bg work
  };
});

/**
 * Start Wave 2 (remaining star objects) + Octree build.
 * Called from App.tsx when user clicks "Започни" — NOT during LandingPage.
 * This keeps LandingPage 100% smooth with zero background processing.
 */
function startDeferredProcessing() {
  if (!_pendingFloats || !_pendingStrData) return;
  const floats = _pendingFloats;
  const strData = _pendingStrData;
  const starCount = _pendingStarCount;
  _pendingFloats = null;
  _pendingStrData = null;
  scheduleRemainingStars(floats, starCount, strData);
}

/** Recover real distance in light-years from a star position. */
function starDistanceLy(star: StarPosition): number {
  const dist = Math.sqrt(star.x * star.x + star.y * star.y + star.z * star.z);
  const parsecs = dist / PARSEC_TO_UNIT;
  return parsecs * 3.26156;
}

export { stars, octree, octreeReady, STAR_COUNT, starDistanceLy, gpuPositions, gpuColors, gpuAbsMags, startDeferredProcessing };
