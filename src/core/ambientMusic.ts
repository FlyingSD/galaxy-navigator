/**
 * Ambient background music — ultra-quiet atmospheric loop.
 *
 * Flow: user takes control → 10s silence → slow fade-in (6s) → crossfade between 3 tracks.
 * Runs on a single shared AudioContext (reuses landing audio's ctx if available).
 */

import { isMusicEnabled } from './userSettings';

const TRACKS = ['/audio/ambient-1.ogg', '/audio/ambient-2.ogg', '/audio/ambient-3.ogg'];

/** Target gain for ambient (very quiet background, not soundtrack) */
const AMBIENT_GAIN = 0.10;
/** Seconds of silence before first track starts */
const INITIAL_DELAY = 10;
/** Fade-in / crossfade duration in seconds */
const FADE_DURATION = 6;

let _ctx: AudioContext | null = null;
let _masterGain: GainNode | null = null;
let _currentSource: AudioBufferSourceNode | null = null;
let _currentGain: GainNode | null = null;
const _buffers: (AudioBuffer | null)[] = [null, null, null];
let _lastTrackIndex = -1;
let _started = false;
let _muted = false;
let _delayTimer: ReturnType<typeof setTimeout> | null = null;

/** Pick a random track index that isn't the same as the last one */
function pickNext(): number {
  if (TRACKS.length <= 1) return 0;
  let idx: number;
  do {
    idx = Math.floor(Math.random() * TRACKS.length);
  } while (idx === _lastTrackIndex);
  return idx;
}

/** Fetch + decode a single track */
async function loadTrack(ctx: AudioContext, index: number): Promise<AudioBuffer | null> {
  try {
    const resp = await fetch(TRACKS[index]);
    const buf = await resp.arrayBuffer();
    return await ctx.decodeAudioData(buf);
  } catch (err) {
    console.warn(`[ambient] Failed to load track ${index}:`, err);
    return null;
  }
}

/** Pre-fetch all tracks in background (non-blocking) */
function prefetchAll(ctx: AudioContext): void {
  for (let i = 0; i < TRACKS.length; i++) {
    if (!_buffers[i]) {
      void loadTrack(ctx, i).then((buf) => {
        _buffers[i] = buf;
      });
    }
  }
}

/** Start playing a track with fade-in, crossfading from current if any */
function playTrack(idx: number): void {
  if (!_ctx || !_masterGain) return;
  const buffer = _buffers[idx];
  if (!buffer) return;

  const ctx = _ctx;

  // Create new source + gain
  const newSource = ctx.createBufferSource();
  newSource.buffer = buffer;
  const newGain = ctx.createGain();
  newGain.gain.setValueAtTime(0, ctx.currentTime);
  newGain.gain.linearRampToValueAtTime(1, ctx.currentTime + FADE_DURATION);
  newSource.connect(newGain);
  newGain.connect(_masterGain);

  // Crossfade: fade out old source
  if (_currentSource && _currentGain) {
    const oldGain = _currentGain;
    const oldSource = _currentSource;
    oldGain.gain.linearRampToValueAtTime(0, ctx.currentTime + FADE_DURATION);
    setTimeout(() => {
      try { oldSource.stop(); } catch { /* already stopped */ }
      oldSource.disconnect();
      oldGain.disconnect();
    }, FADE_DURATION * 1000 + 200);
  }

  _currentSource = newSource;
  _currentGain = newGain;
  _lastTrackIndex = idx;

  // When track ends naturally → crossfade to next
  newSource.onended = () => {
    if (_currentSource === newSource && _started) {
      const next = pickNext();
      playTrack(next);
    }
  };

  newSource.start(0);
}

/**
 * Start the ambient music system.
 * Called once when the user takes control (first input in cosmos).
 * Waits INITIAL_DELAY seconds, then begins playing.
 */
export function startAmbientMusic(): void {
  if (_started) return;
  if (!isMusicEnabled()) return; // user disabled music in settings
  _started = true;

  // Reuse landing audio context if available, otherwise create new
  const landing = (window as unknown as Record<string, unknown>).__landingAudio as
    { ctx?: AudioContext } | undefined;
  _ctx = landing?.ctx && landing.ctx.state !== 'closed' ? landing.ctx : new AudioContext();

  // Ensure context is running — may be suspended after HDMI/Miracast display change
  if (_ctx.state === 'suspended') void _ctx.resume();

  // Resume audio when page becomes visible again (handles display/audio device changes)
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && _ctx && _ctx.state === 'suspended') {
      void _ctx.resume();
    }
  });

  _masterGain = _ctx.createGain();
  _masterGain.gain.setValueAtTime(_muted ? 0 : AMBIENT_GAIN, _ctx.currentTime);
  _masterGain.connect(_ctx.destination);

  // Pre-fetch all tracks during the silence period
  prefetchAll(_ctx);

  // Wait, then play first track
  _delayTimer = setTimeout(() => {
    _delayTimer = null;
    if (!_started) return;
    const idx = pickNext();
    playTrack(idx);
  }, INITIAL_DELAY * 1000);
}

/** Stop ambient music (e.g., on page unload) */
export function stopAmbientMusic(): void {
  _started = false;
  if (_delayTimer) {
    clearTimeout(_delayTimer);
    _delayTimer = null;
  }
  if (_currentSource) {
    try { _currentSource.stop(); } catch { /* already stopped */ }
    _currentSource = null;
  }
  _currentGain = null;
  _masterGain = null;
}

/** Toggle mute (preserves playback position) */
export function toggleAmbientMute(): boolean {
  _muted = !_muted;
  if (_masterGain && _ctx) {
    _masterGain.gain.linearRampToValueAtTime(
      _muted ? 0 : AMBIENT_GAIN,
      _ctx.currentTime + 0.3,
    );
  }
  return _muted;
}

/** Check if ambient is muted */
export function isAmbientMuted(): boolean {
  return _muted;
}
