/**
 * GPU tier detection — runs once at module load, sets quality settings.
 * Uses detect-gpu (bundled with drei) to determine GPU capability.
 * Components read quality via useSyncExternalStore (subscribeQuality + getQuality).
 *
 * Starts with conservative defaults (tier 1). Upgrades after detection completes.
 * Detection is non-blocking — doesn't delay first render.
 */
import { getGPUTier } from 'detect-gpu';

export interface QualitySettings {
  tier: number;
  bloomIntensity: number;
  bloomThreshold: number;
  dprRange: [number, number];
}

const TIERS: QualitySettings[] = [
  // Tier 0 — blocklisted / not available
  { tier: 0, bloomIntensity: 0, bloomThreshold: 1.0, dprRange: [0.5, 0.5] },
  // Tier 1 — Intel UHD, old AMD integrated
  { tier: 1, bloomIntensity: 0.6, bloomThreshold: 0.8, dprRange: [0.5, 0.75] },
  // Tier 2 — AMD Radeon integrated (Ryzen), GTX 1650
  { tier: 2, bloomIntensity: 1.0, bloomThreshold: 0.7, dprRange: [0.5, 1.0] },
  // Tier 3 — RTX 3060+, RX 6700+
  { tier: 3, bloomIntensity: 1.5, bloomThreshold: 0.6, dprRange: [0.75, 1.5] },
];

// Conservative default until detection completes
let _quality: QualitySettings = TIERS[1];
const _listeners = new Set<() => void>();

function notify() {
  _listeners.forEach((fn) => fn());
}

// Start detection immediately (non-blocking)
void getGPUTier()
  .then((result) => {
    let tier = Math.min(3, Math.max(0, result.tier));
    // detect-gpu often misclassifies integrated GPUs as tier 3.
    // Clamp to tier 2 when the GPU string suggests integrated graphics.
    const gpu = (result.gpu ?? '').toLowerCase();
    if (tier === 3 && (/integrat|radeon(?!.*rx\s*[5-9]\d{3})|vega|intel/i.test(gpu))) {
      tier = 2;
      console.warn('[gpu] clamped tier 3→2 for integrated GPU: "%s"', result.gpu);
    }
    _quality = TIERS[tier];
    console.warn('[gpu] tier=%d gpu="%s" type=%s', tier, result.gpu ?? 'unknown', result.type);
    notify();
  })
  .catch(() => {
    console.warn('[gpu] detection failed — using tier 1 defaults');
    notify();
  });

/** Current quality settings (sync read) */
export function getQuality(): QualitySettings {
  return _quality;
}

/** Subscribe for useSyncExternalStore */
export function subscribeQuality(fn: () => void): () => void {
  _listeners.add(fn);
  return () => _listeners.delete(fn);
}
