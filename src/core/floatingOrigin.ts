import * as THREE from 'three';

/**
 * Floating Origin system.
 *
 * Camera is ALWAYS at (0,0,0). Instead of moving the camera,
 * we move the entire world in the opposite direction.
 * This prevents float32 precision issues at large distances.
 *
 * worldOffset = where the camera "would be" in world coordinates.
 * All world objects are rendered at (their real position - worldOffset).
 */

// World offset — the camera's "virtual" position in world space
// Intro fly-in start: high + diagonal, within SOLAR_SYSTEM_HIDE_DIST (350)
export const worldOffset = new THREE.Vector3(100, 80, 200);

// Camera look direction (quaternion for smooth rotation)
export const cameraQuat = new THREE.Quaternion();

// Initialize looking toward origin from intro start position
const _initDir = new THREE.Vector3(-100, -80, -200).normalize();
cameraQuat.setFromUnitVectors(new THREE.Vector3(0, 0, -1), _initDir);

// --- Galaxy save/restore for return trips ---
const galaxySavedOffset = new THREE.Vector3();
const galaxySavedQuat = new THREE.Quaternion();
let hasGalaxySave = false;

/** Save current camera as the galaxy return point. */
export function saveGalaxyCamera(): void {
  galaxySavedOffset.copy(worldOffset);
  galaxySavedQuat.copy(cameraQuat);
  hasGalaxySave = true;
}

/** Restore saved galaxy camera. Consumes the save (one-shot). */
export function restoreGalaxyCamera(): void {
  if (hasGalaxySave) {
    worldOffset.copy(galaxySavedOffset);
    cameraQuat.copy(galaxySavedQuat);
    hasGalaxySave = false; // consumed
  }
}

/** Check if a galaxy save already exists (to avoid overwriting at mid-flight). */
export function isGalaxyCameraSaved(): boolean {
  return hasGalaxySave;
}

/** Discard galaxy save without restoring — used when returning to galaxy mid-flight. */
export function discardGalaxySave(): void {
  hasGalaxySave = false;
}

// --- Flight direction at swap moment ---
export const lastFlightDirection = new THREE.Vector3(0, 0, -1);

// --- Flight state for warp particles + HUD telemetry ---
// Written by CameraController every frame, read by WarpParticles + WarpTelemetry
export const flightState = {
  intensity: 0,

  // Telemetry — updated by CameraController during flight
  /** 0→1 flight progress (combined across swap phases) */
  progress: 0,
  /** Total distance in Three.js units */
  totalDistance: 0,
  /** Distance remaining in Three.js units */
  remainingDistance: 0,
  /** Current speed in units/sec (instantaneous) */
  speed: 0,
  /** Peak speed reached during this flight */
  peakSpeed: 0,
  /** Destination label (Bulgarian) */
  destinationLabel: '',
  /** Whether a flight is actively happening */
  active: false,
  /** Progress offset — carries progress across scene swap phases */
  progressOffset: 0,
  /** Swap fraction — where the scene swap happens (for continuous progress calc) */
  swapFraction: 0,
};

// Flight orientation — fixed at flight start, tunnel stays aligned to this
export const flightQuat = new THREE.Quaternion();

// --- Drag detection: prevents Billboard onClick during camera drag ---
// CameraController resets on pointerdown, accumulates on pointermove.
// Click handlers check `dragState.distance > DRAG_THRESHOLD` to ignore drag-clicks.
export const dragState = { distance: 0 };
export const DRAG_THRESHOLD = 4;

/** Loading gate — written by SceneCompiler, read by CameraController in useFrame */
export const loadingGate = {
  ready: false,
};
