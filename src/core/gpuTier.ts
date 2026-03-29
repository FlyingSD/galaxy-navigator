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

const SETTINGS_KEY = 'galactic-navigator:graphics';

const TIER_LABELS = ['Минимално', 'Ниско', 'Средно', 'Високо'];

/** Hardware info gathered from detect-gpu + browser APIs */
export interface HardwareInfo {
  gpu: string;
  tier: number;
  tierLabel: string;
  ram: number | null;       // navigator.deviceMemory (GB, rounded)
  cores: number | null;     // navigator.hardwareConcurrency
  resolution: string;       // e.g. "1920×1080"
  dpr: number;              // devicePixelRatio
}

let _hwInfo: HardwareInfo = {
  gpu: 'Зареждане…',
  tier: 1,
  tierLabel: TIER_LABELS[1],
  ram: (navigator as unknown as Record<string, unknown>).deviceMemory as number | null ?? null,
  cores: navigator.hardwareConcurrency ?? null,
  resolution: `${screen.width}×${screen.height}`,
  dpr: window.devicePixelRatio,
};

/** Get detected hardware info (for settings display) */
export function getHardwareInfo(): HardwareInfo {
  return _hwInfo;
}

// Conservative default until detection completes
let _detectedTier = 1;
let _quality: QualitySettings = TIERS[1];
let _override: number | null = null; // null = auto
const _listeners = new Set<() => void>();

function notify() {
  _listeners.forEach((fn) => fn());
}

function applyQuality() {
  const tier = _override ?? _detectedTier;
  _quality = TIERS[Math.min(3, Math.max(0, tier))];
  notify();
}

// Load saved override from localStorage
try {
  const saved = localStorage.getItem(SETTINGS_KEY);
  if (saved) {
    const parsed = JSON.parse(saved) as { tier?: number };
    if (parsed.tier != null) _override = parsed.tier;
  }
} catch { /* ignore */ }

// Start detection immediately (non-blocking)
void getGPUTier()
  .then((result) => {
    let tier = Math.min(3, Math.max(0, result.tier));
    const gpu = (result.gpu ?? '').toLowerCase();
    if (tier === 3 && (/integrat|radeon(?!.*rx\s*[5-9]\d{3})|vega|intel/i.test(gpu))) {
      tier = 2;
      console.warn('[gpu] clamped tier 3→2 for integrated GPU: "%s"', result.gpu);
    }
    _detectedTier = tier;
    _hwInfo = { ..._hwInfo, gpu: result.gpu ?? 'Неизвестно', tier, tierLabel: TIER_LABELS[tier] };
    console.warn('[gpu] tier=%d gpu="%s" type=%s', tier, result.gpu ?? 'unknown', result.type);
    applyQuality();
  })
  .catch(() => {
    console.warn('[gpu] detection failed — using tier 1 defaults');
    applyQuality();
  });

// Apply initial quality (override or default)
applyQuality();

/** Current quality settings (sync read) */
export function getQuality(): QualitySettings {
  return _quality;
}

/** Subscribe for useSyncExternalStore */
export function subscribeQuality(fn: () => void): () => void {
  _listeners.add(fn);
  return () => _listeners.delete(fn);
}

/** Get current mode: null = auto, 0-3 = manual override */
export function getGraphicsOverride(): number | null {
  return _override;
}

/** Get the auto-detected tier */
export function getDetectedTier(): number {
  return _detectedTier;
}

/** Set manual override (null = back to auto). Persists to localStorage. */
export function setGraphicsOverride(tier: number | null): void {
  _override = tier;
  try {
    if (tier == null) {
      localStorage.removeItem(SETTINGS_KEY);
    } else {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify({ tier }));
    }
  } catch { /* ignore */ }
  applyQuality();
}
