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

// ── Stars + octree — populated by worker, awaited via top-level await ──
const stars: StarPosition[] = [];
const octree = new OctreeNode(0, 0, 0, HALF_SIZE, 0);

// Worker fetches binary in parallel with other module loading.
// Top-level await blocks THIS module until worker responds,
// but the fetch itself runs on a separate thread.
// Timeout + onerror ensure the app starts even if star data fails.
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

    const msg = e.data as {
      error?: string;
      floats: Float32Array;
      starCount: number;
      strData: { names: Record<string, string>; constell: Record<string, string> };
    };

    // Worker sends { error } on fetch/parse failure
    if (msg.error) {
      console.error('[stars]', msg.error, '— starting with 0 stars');
      worker.terminate();
      resolve();
      return;
    }

    const { floats, starCount, strData } = msg as {
      floats: Float32Array;
      starCount: number;
      strData: { names: Record<string, string>; constell: Record<string, string> };
    };

    for (let i = 0; i < starCount; i++) {
      const o = i * FIELDS_PER_STAR;
      const flags = floats[o + 9];

      stars.push({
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
      });
    }

    // Build octree (sync, ~150ms — but binary fetch already done in parallel)
    for (const star of stars) {
      octree.insert(star, 8, 6);
    }

    worker.terminate();
    resolve();
  };
});

const STAR_COUNT = stars.length;

/** Recover real distance in light-years from a star position. */
function starDistanceLy(star: StarPosition): number {
  const dist = Math.sqrt(star.x * star.x + star.y * star.y + star.z * star.z);
  const parsecs = dist / PARSEC_TO_UNIT;
  return parsecs * 3.26156;
}

export { stars, octree, STAR_COUNT, starDistanceLy };
