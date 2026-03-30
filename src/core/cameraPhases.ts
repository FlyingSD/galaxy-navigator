/**
 * Camera phase handlers — extracted from CameraController.tsx
 *
 * Each function handles one phase of the camera state machine.
 * Called in order from a single useFrame callback.
 * All share the same CameraRefs object (mutable refs).
 */

import * as THREE from 'three';
import { useAppStore } from '../stores/useAppStore';
import {
  worldOffset,
  cameraQuat,
  lastFlightDirection,
  saveGalaxyCamera,
  isGalaxyCameraSaved,
  flightState,
  flightQuat,
  loadingGate,
} from './floatingOrigin';
import { sCurve } from './sCurve';
import { debugLog } from './debugLog';
import type { CameraState } from './types';

// ── Scratch vectors (zero allocations) ──
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3();
const _flightStart = new THREE.Vector3();
const _flightEnd = new THREE.Vector3();
const _flightCurrent = new THREE.Vector3();
const _lookStart = new THREE.Quaternion();
const _lookEnd = new THREE.Quaternion();
const _lookDir = new THREE.Vector3();
const _tmpMat = new THREE.Matrix4();
const _sceneOrigin = new THREE.Vector3();
const _orbitTarget = new THREE.Vector3();
const _blendQuat = new THREE.Quaternion();
const _v3Zero = new THREE.Vector3();
const _v3Up = new THREE.Vector3(0, 1, 0);
const _tmpQuat = new THREE.Quaternion();

// ── Shared refs type ──
export interface CameraRefs {
  cameraState: React.RefObject<CameraState>;
  isPointerDown: React.RefObject<boolean>;
  keysDown: React.RefObject<Set<string>>;
  flightProgress: React.RefObject<number>;
  flightDuration: React.RefObject<number>;
  flightStartPos: React.RefObject<THREE.Vector3>;
  flightEndPos: React.RefObject<THREE.Vector3>;
  flightStartQuat: React.RefObject<THREE.Quaternion>;
  flightEndQuat: React.RefObject<THREE.Quaternion>;
  alignProgress: React.RefObject<number>;
  alignStartQuat: React.RefObject<THREE.Quaternion>;
  alignEndQuat: React.RefObject<THREE.Quaternion>;
  pauseProgress: React.RefObject<number>;
  swapDone: React.RefObject<boolean>;
  followInitialized: React.RefObject<boolean>;
  followDistance: React.RefObject<number>;
  followTheta: React.RefObject<number>;
  followPhi: React.RefObject<number>;
  followBlend: React.RefObject<number>;
  followStartPos: React.RefObject<THREE.Vector3>;
  followStartQuat: React.RefObject<THREE.Quaternion>;
}

// ── Constants ──
const ALIGN_DURATION = 1.5;
const PAUSE_MIN = 0.8;
const MOVE_SPEED = 15;
const ROLL_SPEED = 1.5;

/** Distance from camera to scene center (galaxy origin or star position) */
export function localDistance(): number {
  const scene = useAppStore.getState().activeScene;
  if (scene.type === 'star-detail') {
    _sceneOrigin.set(...scene.galaxyPosition);
  } else {
    _sceneOrigin.set(0, 0, 0);
  }
  return _sceneOrigin.distanceTo(worldOffset);
}

// ── Phase 0: Flight Init ──
export function handleFlightInit(refs: CameraRefs): void {
  const { flyTarget } = useAppStore.getState();
  const isInitReady =
    refs.cameraState.current !== 'flying' &&
    refs.cameraState.current !== 'aligning' &&
    refs.cameraState.current !== 'pausing';

  if (!flyTarget || !isInitReady) return;

  // Pre-save galaxy camera
  if (flyTarget.systemId && !isGalaxyCameraSaved()) {
    const { activeScene } = useAppStore.getState();
    if (activeScene.type === 'galaxy') {
      saveGalaxyCamera();
    }
  }

  // Prepare flight data
  refs.flightProgress.current = 0;
  refs.flightStartPos.current.copy(worldOffset);
  refs.flightEndPos.current.copy(flyTarget.position);
  refs.flightStartQuat.current.copy(cameraQuat);

  // Compute end orientation
  if (flyTarget.lookAt) {
    _lookDir.copy(flyTarget.lookAt).sub(flyTarget.position).normalize();
  } else {
    _lookDir.copy(flyTarget.position).negate().normalize();
  }
  _v3Zero.set(0, 0, 0);
  _v3Up.set(0, 1, 0);
  _tmpMat.lookAt(_v3Zero, _lookDir, _v3Up);
  refs.flightEndQuat.current.setFromRotationMatrix(_tmpMat);

  const distance = refs.flightStartPos.current.distanceTo(refs.flightEndPos.current);
  const raw = Math.log10(distance + 1) * 4.5;
  refs.flightDuration.current = Math.max(4.0, Math.min(18.0, raw));

  // Pre-mount content for shader compilation
  refs.swapDone.current = false;
  if (!flyTarget.isApproach) {
    const needsCompile = !!(flyTarget.systemId || flyTarget.constellationAbbr);
    loadingGate.ready = !needsCompile;

    if (flyTarget.systemId) {
      const store = useAppStore.getState();
      const gp = flyTarget.galaxyPosition ?? ([0, 0, 0] as [number, number, number]);
      const alreadyMounted =
        store.viewingStar === flyTarget.systemId || store.pendingStarSystem === flyTarget.systemId;

      if (!alreadyMounted) {
        if (store.activeScene.type === 'galaxy') {
          store.setViewingStar(flyTarget.systemId, gp);
        } else if (store.activeScene.type === 'star-detail') {
          const activeId = store.activeScene.systemId;
          if (store.viewingStar !== activeId) {
            store.setViewingStar(flyTarget.systemId, gp);
          } else {
            store.setPendingStarSystem(flyTarget.systemId, gp);
          }
        }
        debugLog(`pre-mount → ${flyTarget.systemId}`);
      }
    }

    if (flyTarget.constellationAbbr) {
      const store = useAppStore.getState();
      if (store.viewingConstellation !== flyTarget.constellationAbbr) {
        store.setViewingConstellation(flyTarget.constellationAbbr);
        debugLog(`pre-mount → constellation ${flyTarget.constellationAbbr}`);
      }
    }
  }

  // Instant teleport: jump directly, skip animation
  if (flyTarget.instant) {
    // Trigger DOM flash overlay (CSS animation, no React re-render)
    const flash = document.getElementById('teleport-flash');
    if (flash) {
      flash.classList.remove('active');
      // Force reflow so re-adding the class restarts the animation
      void flash.offsetWidth;
      flash.classList.add('active');
      flash.addEventListener('animationend', () => flash.classList.remove('active'), { once: true });
    }

    worldOffset.copy(refs.flightEndPos.current);
    cameraQuat.copy(refs.flightEndQuat.current);
    flightState.intensity = 0;
    flightState.active = false;
    refs.cameraState.current = 'idle';
    refs.swapDone.current = true;
    loadingGate.ready = true;

    // Complete scene swap if needed (star-detail or constellation-detail)
    const store = useAppStore.getState();
    if (flyTarget.systemId) {
      const gp = flyTarget.galaxyPosition ?? [0, 0, 0] as [number, number, number];
      store.swapToStarSystem(flyTarget.systemId, gp);
    } else if (flyTarget.constellationAbbr) {
      store.swapToConstellation(flyTarget.constellationAbbr);
    } else if (flyTarget.returnToGalaxy) {
      store.returnToGalaxyMidFlight();
    }

    store.setFlyTarget(null);
    debugLog(`teleport → ${flyTarget.label}`);
    return;
  }

  // Start flight
  const label = flyTarget.label ?? flyTarget.systemId ?? 'target';
  if (flyTarget.isApproach) {
    flightState.intensity = 1;
    flightQuat.copy(cameraQuat);
    refs.cameraState.current = 'flying';
    debugLog(`approach → ${label} (${refs.flightDuration.current.toFixed(1)}s)`);
  } else {
    _lookDir.copy(flyTarget.position).sub(worldOffset).normalize();
    _v3Zero.set(0, 0, 0);
    _v3Up.set(0, 1, 0);
    _tmpMat.lookAt(_v3Zero, _lookDir, _v3Up);
    refs.alignStartQuat.current.copy(cameraQuat);
    refs.alignEndQuat.current.setFromRotationMatrix(_tmpMat);
    flightQuat.setFromRotationMatrix(_tmpMat);
    refs.alignProgress.current = 0;
    refs.cameraState.current = 'aligning';
    debugLog(`aligning → ${label} (${refs.flightDuration.current.toFixed(1)}s)`);
  }
}

// ── Phase 1: Aligning ──
export function handleAligning(refs: CameraRefs, dt: number): void {
  const { flyTarget } = useAppStore.getState();
  if (refs.cameraState.current !== 'aligning' || !flyTarget) return;

  refs.alignProgress.current += dt / ALIGN_DURATION;
  const at = Math.min(refs.alignProgress.current, 1);
  const eased = sCurve(at);

  if (!refs.isPointerDown.current) {
    _lookStart.copy(refs.alignStartQuat.current);
    _lookEnd.copy(refs.alignEndQuat.current);
    cameraQuat.slerpQuaternions(_lookStart, _lookEnd, eased);
  }

  if (at >= 1) {
    refs.flightStartQuat.current.copy(cameraQuat);
    refs.pauseProgress.current = 0;
    refs.cameraState.current = 'pausing';
    debugLog('pausing');
  }
}

// ── Phase 2: Pausing ──
export function handlePausing(refs: CameraRefs, dt: number): void {
  const { flyTarget } = useAppStore.getState();
  if (refs.cameraState.current !== 'pausing' || !flyTarget) return;

  refs.pauseProgress.current += dt;
  if (refs.pauseProgress.current >= PAUSE_MIN && loadingGate.ready) {
    refs.cameraState.current = 'flying';
    debugLog('flying (warp)');
  } else if (refs.pauseProgress.current > 3) {
    console.warn(
      '[flight] pause stuck! loadingGate.ready=',
      loadingGate.ready,
      'pause=',
      refs.pauseProgress.current.toFixed(1),
    );
    loadingGate.ready = true;
  }
}

// ── Phase 3: Flying ──
export function handleFlying(refs: CameraRefs, dt: number, camera: THREE.Camera): void {
  const { flyTarget, setFlyTarget } = useAppStore.getState();
  if (refs.cameraState.current !== 'flying' || !flyTarget) return;

  refs.flightProgress.current += dt / refs.flightDuration.current;
  const t = Math.min(refs.flightProgress.current, 1);
  const eased = sCurve(t);

  // Warp intensity curve
  const rampFrac = Math.max(0.1, Math.min(0.3, 2.0 / refs.flightDuration.current));
  const CRUISE_TIME = 3.0;
  const swapFrac = Math.min(0.5, rampFrac + CRUISE_TIME / refs.flightDuration.current);

  if (flyTarget.isApproach) {
    flightState.intensity = sCurve(1 - t);
  } else if (t < rampFrac) {
    flightState.intensity = sCurve(t / rampFrac);
  } else if (t > 0.8) {
    flightState.intensity = sCurve((1 - t) / 0.2);
  } else {
    flightState.intensity = 1;
  }

  // Interpolate position
  _flightStart.copy(refs.flightStartPos.current);
  _flightEnd.copy(refs.flightEndPos.current);
  _flightCurrent.lerpVectors(_flightStart, _flightEnd, eased);
  worldOffset.copy(_flightCurrent);

  // Telemetry for WarpTelemetry HUD — continuous progress across swap phases
  const totalDist = _flightStart.distanceTo(_flightEnd);
  flightState.active = true;
  // If we have a progressOffset (post-swap approach), map eased into remaining range
  if (flightState.progressOffset > 0) {
    flightState.progress = flightState.progressOffset + (1 - flightState.progressOffset) * eased;
  } else {
    flightState.progress = eased;
  }
  flightState.totalDistance = totalDist;
  flightState.remainingDistance = totalDist * (1 - eased);
  // True instantaneous speed: distance moved this frame / dt
  const frameDist = _flightCurrent.distanceTo(worldOffset.lengthSq() > 0 ? worldOffset : _flightCurrent);
  // We already copied _flightCurrent → worldOffset above, so compute from previous frame
  // Use derivative of eased position: totalDist * d(eased)/dt
  const prevEased = sCurve(Math.max(0, t - dt / refs.flightDuration.current));
  const deltaEased = eased - prevEased;
  const instantSpeed = dt > 0 ? (totalDist * deltaEased) / dt : 0;
  flightState.speed = instantSpeed;
  if (instantSpeed > flightState.peakSpeed) flightState.peakSpeed = instantSpeed;
  flightState.destinationLabel = flyTarget.label || flyTarget.systemId || '';

  // Interpolate rotation — only in the last 20% of flight (keep facing forward during warp)
  if (!refs.isPointerDown.current && t > 0.8) {
    const rotT = sCurve((t - 0.8) / 0.2); // 0→1 over last 20%
    _lookStart.copy(refs.flightStartQuat.current);
    _lookEnd.copy(refs.flightEndQuat.current);
    cameraQuat.slerpQuaternions(_lookStart, _lookEnd, rotT);
  }

  // Star system swap
  if (flyTarget.systemId && !refs.swapDone.current && t >= swapFrac) {
    const store = useAppStore.getState();
    const alreadyActive =
      store.activeScene.type === 'star-detail' && store.activeScene.systemId === flyTarget.systemId;

    if (!alreadyActive) {
      lastFlightDirection.copy(flyTarget.position).sub(refs.flightStartPos.current).normalize();
      const gp = flyTarget.galaxyPosition ?? ([0, 0, 0] as [number, number, number]);
      debugLog(`swap → star-detail ${flyTarget.systemId}`);
      // Preserve telemetry across swap — don't reset active/progress
      flightState.progressOffset = flightState.progress;
      flightState.swapFraction = t;
      store.swapToStarSystem(flyTarget.systemId, gp);
      refs.cameraState.current = 'idle';
      camera.position.set(0, 0, 0);
      camera.quaternion.copy(cameraQuat);
      refs.swapDone.current = true;
      return;
    }
    refs.swapDone.current = true;
  }

  // Galaxy return swap (from star-detail → solar system planet/sun)
  if (flyTarget.returnToGalaxy && !refs.swapDone.current && t >= swapFrac) {
    lastFlightDirection.copy(flyTarget.position).sub(refs.flightStartPos.current).normalize();
    const store = useAppStore.getState();
    debugLog(`swap → galaxy (return mid-flight)`);
    store.returnToGalaxyMidFlight();
    refs.swapDone.current = true;
    // Continue flight — don't return, don't set idle (unlike star-detail swap)
  }

  // Constellation swap
  if (flyTarget.constellationAbbr && !refs.swapDone.current && t >= swapFrac) {
    const store = useAppStore.getState();
    const alreadyActive =
      store.activeScene.type === 'constellation-detail' &&
      store.activeScene.abbr === flyTarget.constellationAbbr;

    if (!alreadyActive) {
      debugLog(`swap → constellation-detail ${flyTarget.constellationAbbr}`);
      // Reset flightState BEFORE swap — swapToConstellation guards against active flight
      flightState.active = false;
      flightState.intensity = 0;
      store.swapToConstellation(flyTarget.constellationAbbr);
      setFlyTarget(null);
      flightState.progressOffset = 0;
      flightState.peakSpeed = 0;
      refs.cameraState.current = 'idle';
      camera.position.set(0, 0, 0);
      camera.quaternion.copy(cameraQuat);
      refs.swapDone.current = true;
      return;
    }
    refs.swapDone.current = true;
  }

  // Flight complete
  if (t >= 1) {
    debugLog('arrived (idle)');
    setFlyTarget(null);
    refs.cameraState.current = 'idle';
    flightState.intensity = 0;
    flightState.active = false;
    flightState.progressOffset = 0;
    flightState.peakSpeed = 0;
  }
}

// ── Planet Follow ──
export function handleFollow(refs: CameraRefs, dt: number): void {
  const { cameraTarget } = useAppStore.getState();

  if (cameraTarget && refs.cameraState.current === 'idle') {
    const tp = cameraTarget.position;
    const r = cameraTarget.radius;
    const orbitDist = r >= 0.3 ? r * 4 + 2 : r * 3;

    // Re-init blend if target jumped significantly (planet switch via context bar)
    if (refs.followInitialized.current) {
      const jumpDist = _orbitTarget.distanceTo(tp);
      if (jumpDist > orbitDist * 2) {
        refs.followInitialized.current = false;
      }
    }

    if (!refs.followInitialized.current) {
      refs.followDistance.current = orbitDist;
      refs.followBlend.current = 0;
      refs.followStartPos.current.copy(worldOffset);
      refs.followStartQuat.current.copy(cameraQuat);
      _lookDir.copy(worldOffset).sub(tp);
      if (_lookDir.lengthSq() < 0.001) _lookDir.set(0.5, 0.4, 0.7);
      refs.followTheta.current = Math.atan2(_lookDir.x, _lookDir.z);
      refs.followPhi.current = Math.acos(Math.max(-1, Math.min(1, _lookDir.y / _lookDir.length())));
      refs.followInitialized.current = true;
    }

    const sinPhi = Math.sin(refs.followPhi.current);
    _orbitTarget.set(
      tp.x + refs.followDistance.current * sinPhi * Math.sin(refs.followTheta.current),
      tp.y + refs.followDistance.current * Math.cos(refs.followPhi.current),
      tp.z + refs.followDistance.current * sinPhi * Math.cos(refs.followTheta.current),
    );

    _lookDir.copy(tp).sub(_orbitTarget).normalize();
    _v3Zero.set(0, 0, 0);
    _v3Up.set(0, 1, 0);
    _tmpMat.lookAt(_v3Zero, _lookDir, _v3Up);
    _blendQuat.setFromRotationMatrix(_tmpMat);

    if (refs.followBlend.current < 1) {
      const BLEND_SPEED = 1.5;
      refs.followBlend.current = Math.min(1, refs.followBlend.current + dt * BLEND_SPEED);
      const b = sCurve(refs.followBlend.current);
      worldOffset.lerpVectors(refs.followStartPos.current, _orbitTarget, b);
      cameraQuat.slerpQuaternions(refs.followStartQuat.current, _blendQuat, b);
    } else {
      // Delta-based damping — smooths out 1-frame lag from update order
      // (CameraController useFrame runs before Planet useFrame)
      const factor = 1 - Math.exp(-20 * dt);
      worldOffset.lerp(_orbitTarget, factor);
      cameraQuat.slerp(_blendQuat, factor);
    }
  } else {
    refs.followInitialized.current = false;
  }
}

// ── WASD + Space/Shift ──
export function handleWASD(refs: CameraRefs, dt: number): void {
  // Skip movement when typing in input fields
  const active = document.activeElement;
  if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.tagName === 'SELECT')) {
    refs.keysDown.current.clear();
    return;
  }

  const { cameraTarget } = useAppStore.getState();
  const keys = refs.keysDown.current;
  const isFollowing = cameraTarget && refs.followInitialized.current;

  if (
    isFollowing ||
    !(
      keys.has('KeyW') ||
      keys.has('KeyS') ||
      keys.has('KeyA') ||
      keys.has('KeyD') ||
      keys.has('Space') ||
      keys.has('ShiftLeft') ||
      keys.has('ShiftRight')
    )
  )
    return;

  const speedScale = Math.max(1, Math.min(localDistance() * 0.002, 50));
  const speed = MOVE_SPEED * speedScale * dt;

  if (keys.has('KeyW') || keys.has('KeyS')) {
    _forward.set(0, 0, -1).applyQuaternion(cameraQuat);
    const dir = keys.has('KeyW') ? 1 : -1;
    worldOffset.addScaledVector(_forward, dir * speed);
  }

  if (keys.has('KeyA') || keys.has('KeyD')) {
    _right.set(1, 0, 0).applyQuaternion(cameraQuat);
    const dir = keys.has('KeyD') ? 1 : -1;
    worldOffset.addScaledVector(_right, dir * speed);
  }

  if (keys.has('Space') || keys.has('ShiftLeft') || keys.has('ShiftRight')) {
    _up.set(0, 1, 0).applyQuaternion(cameraQuat);
    const dir = keys.has('Space') ? 1 : -1;
    worldOffset.addScaledVector(_up, dir * speed);
  }

  const newDist = worldOffset.length();
  if (newDist > 400_000) {
    worldOffset.multiplyScalar(400_000 / newDist);
  }
}

// ── Q/E Roll ──
export function handleRoll(refs: CameraRefs, dt: number): void {
  const keys = refs.keysDown.current;
  // Skip when typing
  const active = document.activeElement;
  if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.tagName === 'SELECT')) return;
  if (!keys.has('KeyQ') && !keys.has('KeyE')) return;

  const rollDir = keys.has('KeyQ') ? -1 : 1;
  _forward.set(0, 0, -1).applyQuaternion(cameraQuat);
  _tmpQuat.setFromAxisAngle(_forward, rollDir * ROLL_SPEED * dt);
  cameraQuat.premultiply(_tmpQuat);
  cameraQuat.normalize();
}
