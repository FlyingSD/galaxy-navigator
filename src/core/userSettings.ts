/**
 * User settings — persisted to localStorage.
 * Audio + visual preferences, shared across components.
 * Components subscribe via useSyncExternalStore pattern.
 */

const SETTINGS_KEY = 'galactic-navigator:user-settings';

export interface UserSettings {
  // Audio
  musicEnabled: boolean;
  // Visual (override auto-detection)
  bloom: boolean;
  starLabels: boolean;
  constellationLines: boolean;
  postProcessing: boolean;
}

const _defaults: UserSettings = {
  musicEnabled: true,
  bloom: true,
  starLabels: true,
  constellationLines: true,
  postProcessing: true,
};

const _settings: UserSettings = { ..._defaults };
const _listeners = new Set<() => void>();

// Load from localStorage
try {
  const raw = localStorage.getItem(SETTINGS_KEY);
  if (raw) {
    const parsed = JSON.parse(raw) as Partial<UserSettings>;
    for (const key of Object.keys(_defaults) as (keyof UserSettings)[]) {
      if (parsed[key] != null) {
        (_settings as unknown as Record<string, unknown>)[key] = parsed[key];
      }
    }
  }
} catch { /* ignore */ }

function save(): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(_settings));
  } catch { /* ignore */ }
  _listeners.forEach(fn => fn());
}

// ── Getters ──

export function getUserSettings(): UserSettings {
  return _settings;
}

export function isMusicEnabled(): boolean {
  return _settings.musicEnabled;
}

// ── Setters ──

export function setMusicEnabled(enabled: boolean): void {
  _settings.musicEnabled = enabled;
  save();
}

export function setSetting<K extends keyof UserSettings>(key: K, value: UserSettings[K]): void {
  _settings[key] = value;
  save();
}

// ── Subscribe (for useSyncExternalStore) ──

export function subscribeSettings(fn: () => void): () => void {
  _listeners.add(fn);
  return () => _listeners.delete(fn);
}
