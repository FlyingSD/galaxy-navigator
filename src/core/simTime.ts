/**
 * Module-level simulation time accumulator.
 *
 * Instead of reading clock.getElapsedTime() (wall-clock),
 * components read getSimTime() which respects sim speed / pause.
 *
 * SimTimeTick (a useFrame component) calls tickSimTime(delta) every frame.
 *
 * Calendar: simTime * TIME_SCALE = simulated days elapsed since epoch (today).
 */

import { TIME_SCALE } from '../data/planets';

let simTime = 0;
let simSpeed = 1; // 1 = normal, 0 = paused, 10 = 10× fast, -1 = reverse

// Epoch = page load time (today). Calendar advances from here.
const EPOCH_MS = Date.now();

/** Current simulation time in seconds (affected by simSpeed). */
export function getSimTime(): number {
  return simTime;
}

/** Current sim speed multiplier. */
export function getSimSpeed(): number {
  return simSpeed;
}

/** Set the speed multiplier. 0 = pause, negative = reverse. */
export function setSimSpeed(speed: number): void {
  simSpeed = speed;
}

/** Advance sim time by delta * simSpeed. Called once per frame by SimTimeTick. */
export function tickSimTime(delta: number): void {
  simTime += delta * simSpeed;
}

/** Reset sim time to zero (e.g. scene swap). */
export function resetSimTime(): void {
  simTime = 0;
}

/** Get the simulated calendar date as a Date object. */
export function getSimDate(): Date {
  const elapsedDays = simTime * TIME_SCALE;
  return new Date(EPOCH_MS + elapsedDays * 86_400_000);
}

/** Jump to a specific calendar date (sets simTime accordingly). */
export function jumpToDate(target: Date): void {
  const diffMs = target.getTime() - EPOCH_MS;
  const diffDays = diffMs / 86_400_000;
  simTime = diffDays / TIME_SCALE;
}

/** Reset to today's date. */
export function jumpToToday(): void {
  const diffMs = Date.now() - EPOCH_MS;
  const diffDays = diffMs / 86_400_000;
  simTime = diffDays / TIME_SCALE;
}
