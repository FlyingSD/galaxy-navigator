/**
 * Simulation time engine.
 *
 * Two modes:
 *  - SIMULATION (default): planets orbit at fiction speed (TIME_SCALE=8).
 *    Speed controls multiply this base. Calendar shows date but at adapted precision.
 *  - LIVE: planets at real orbital positions for a chosen date.
 *    Speed controls set how fast time moves from that date (1× = real, 100× = fast).
 *    Calendar/events can jump to dates.
 *
 * Both modes share: simTime, simSpeed, jumpToDate, lerp transitions.
 *
 * Math:
 *   keplerPosition uses: M = M0 + n * t, where n = (2π/periodDays) * TIME_SCALE
 *   For real position at D days after JPL epoch: t = D / TIME_SCALE
 */

import { TIME_SCALE } from '../data/planets';

// JPL Horizons orbital elements epoch (meanAnomalyDeg reference date)
const JPL_EPOCH_MS = Date.UTC(2025, 0, 1); // 1 Jan 2025 00:00 UTC

/** Convert a Date to simTime value. */
function dateToSimTime(d: Date | number): number {
  const ms = typeof d === 'number' ? d : d.getTime();
  return (ms - JPL_EPOCH_MS) / 86_400_000 / TIME_SCALE;
}

/** Current real-time simTime value (where planets actually are right now). */
function realTimeNow(): number {
  return dateToSimTime(Date.now());
}

// Initialize at correct positions for today
let simTime = realTimeNow();
let simSpeed = 1;
let liveMode = false;

// Speed before pause — restored when unpausing
let speedBeforePause = 1;

// ── Transition (lerp) state ──
let transitioning = false;
let transitionTarget = 0;
let transitionStart = 0;
let transitionDuration = 2.0;
let transitionElapsed = 0;
let transitionCallback: (() => void) | null = null;

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function startTransition(target: number, duration: number, onComplete?: () => void): void {
  transitionStart = simTime;
  transitionTarget = target;
  transitionDuration = duration;
  transitionElapsed = 0;
  transitionCallback = onComplete ?? null;
  transitioning = true;
}

// ── Getters ──

/** Current simulation time in seconds (fed to keplerPosition). */
export function getSimTime(): number {
  return simTime;
}

/** Current sim speed multiplier. In LIVE: real speed. In SIM: fiction speed. */
export function getSimSpeed(): number {
  if (transitioning) return 0;
  return simSpeed;
}

/** Whether LIVE mode is active. */
export function isLiveMode(): boolean {
  return liveMode;
}

/** Whether planets are currently transitioning (lerping to a date). */
export function isTransitioning(): boolean {
  return transitioning;
}

/** Effective days-per-second for adaptive date display.
 *  SIM mode: TIME_SCALE * simSpeed (e.g. 8*20 = 160 days/sec)
 *  LIVE mode: simSpeed (e.g. 100 = 100 days/sec, 1 = 1 day/sec)
 */
export function getEffectiveDaysPerSec(): number {
  if (liveMode) return simSpeed;
  return TIME_SCALE * simSpeed;
}

// ── Setters ──

/** Set speed multiplier. Works in both modes. */
export function setSimSpeed(speed: number): void {
  simSpeed = speed;
  if (speed !== 0) speedBeforePause = speed;
}

/** Pause (speed=0). Remembers previous speed. */
export function pause(): void {
  if (simSpeed !== 0) speedBeforePause = simSpeed;
  simSpeed = 0;
}

/** Unpause — restore previous speed. */
export function unpause(): void {
  simSpeed = speedBeforePause || 1;
}

/** Toggle pause. */
export function togglePause(): void {
  if (simSpeed === 0) unpause();
  else pause();
}

/** Switch to LIVE mode. Animates planets to real positions for today. */
export function enterLiveMode(): void {
  if (liveMode) return;
  liveMode = true;
  // Animate to today's real positions, then pause for user to pick date
  startTransition(realTimeNow(), 2.0, () => {
    pause();
  });
}

/** Switch to SIMULATION mode. Resumes fiction vroom vroom from current position. */
export function enterSimMode(): void {
  if (!liveMode) return;
  liveMode = false;
  // Resume fiction speed from wherever we are
  simSpeed = 1;
  speedBeforePause = 1;
}

/**
 * Called once per frame by SimTimeTick.
 */
export function tickSimTime(delta: number): void {
  if (transitioning) {
    transitionElapsed += delta;
    const progress = Math.min(transitionElapsed / transitionDuration, 1);
    const eased = easeInOutCubic(progress);

    simTime = transitionStart + (transitionTarget - transitionStart) * eased;

    if (progress >= 1) {
      transitioning = false;
      simTime = transitionTarget;
      if (transitionCallback) {
        transitionCallback();
        transitionCallback = null;
      }
    }
    return;
  }

  if (liveMode) {
    // LIVE: 1 real second = simSpeed days of orbital movement
    // Convert days to simTime units: days / TIME_SCALE
    simTime += delta * simSpeed / TIME_SCALE;
  } else {
    // SIMULATION: fiction speed, TIME_SCALE already baked into orbitSpeedFromPeriod
    simTime += delta * simSpeed;
  }
}

// ── Calendar ──

/** Get the simulated calendar date. */
export function getSimDate(): Date {
  const elapsedDays = simTime * TIME_SCALE;
  return new Date(JPL_EPOCH_MS + elapsedDays * 86_400_000);
}

/** Jump to a specific calendar date with smooth animation. Pauses after arriving. */
export function jumpToDate(target: Date): void {
  const targetT = dateToSimTime(target);
  startTransition(targetT, 1.5, () => {
    pause();
  });
}

/** Jump to today's date with smooth animation. */
export function jumpToToday(): void {
  jumpToDate(new Date());
}

/**
 * Format date with adaptive precision based on speed.
 * Fast speed → less precision (no odometer effect).
 */
export function formatAdaptiveDate(d: Date, daysPerSec: number): string {
  const abs = Math.abs(daysPerSec);
  const MONTHS = ['ЯНУ','ФЕВ','МАР','АПР','МАЙ','ЮНИ','ЮЛИ','АВГ','СЕП','ОКТ','НОЕ','ДЕК'];
  if (abs > 365)  return `${d.getFullYear()}`;
  if (abs > 30)   return `${MONTHS[d.getMonth()]}  ${d.getFullYear()}`;
  return `${d.getDate()}  ${MONTHS[d.getMonth()]}  ${d.getFullYear()}`;
}
