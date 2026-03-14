import { useRef, useEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useAppStore } from '../stores/useAppStore';
import {
  worldOffset,
  cameraQuat,
  lastFlightDirection,
  saveGalaxyCamera,
  isGalaxyCameraSaved,
  dragState,
  flightState,
  flightQuat,
} from '../core/floatingOrigin';
import { sCurve } from '../core/sCurve';
import { debugLog } from '../core/debugLog';
import type { CameraState } from '../core/types';

// Scratch vectors — zero allocations in useFrame
const _forward = new THREE.Vector3();
const _euler = new THREE.Euler();
const _flightStart = new THREE.Vector3();
const _flightEnd = new THREE.Vector3();
const _flightCurrent = new THREE.Vector3();
const _lookStart = new THREE.Quaternion();
const _lookEnd = new THREE.Quaternion();
const _lookDir = new THREE.Vector3();
const _tmpMat = new THREE.Matrix4();

// Mouse rotation sensitivity
const ROTATE_SPEED = 0.003;
// Q/E roll speed (radians per second)
const ROLL_SPEED = 1.5;

// Alignment phase: camera rotates to face target before moving
const ALIGN_DURATION = 0.6; // seconds

export function CameraController() {
  const { camera } = useThree();
  const cameraState = useRef<CameraState>('idle');

  // Mouse state
  const isPointerDown = useRef(false);
  const lastPointerX = useRef(0);
  const lastPointerY = useRef(0);

  // Key state for Q/E roll
  const keysDown = useRef(new Set<string>());

  // Flight animation refs
  const flightProgress = useRef(0);
  const flightDuration = useRef(2.0);
  const flightStartPos = useRef(new THREE.Vector3());
  const flightEndPos = useRef(new THREE.Vector3());
  const flightStartQuat = useRef(new THREE.Quaternion());
  const flightEndQuat = useRef(new THREE.Quaternion());

  // Alignment phase refs
  const alignProgress = useRef(0);
  const alignStartQuat = useRef(new THREE.Quaternion());
  const alignEndQuat = useRef(new THREE.Quaternion());

  // Pause phase ref (dramatic beat before warp)
  const pauseProgress = useRef(0);

  // Keep camera at origin and apply quaternion each frame
  useEffect(() => {
    camera.position.set(0, 0, 0);
    camera.quaternion.copy(cameraQuat);
  }, [camera]);

  // Input handlers
  useEffect(() => {
    const canvas = document.querySelector('canvas');
    if (!canvas) return;

    // --- Mouse drag: rotate camera ---
    const onPointerDown = (e: PointerEvent) => {
      if (e.button === 0) {
        isPointerDown.current = true;
        lastPointerX.current = e.clientX;
        lastPointerY.current = e.clientY;
        dragState.distance = 0; // reset drag tracking
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!isPointerDown.current) return;

      const dx = e.clientX - lastPointerX.current;
      const dy = e.clientY - lastPointerY.current;
      lastPointerX.current = e.clientX;
      lastPointerY.current = e.clientY;

      // Accumulate drag distance (used by Billboard click handlers)
      dragState.distance += Math.abs(dx) + Math.abs(dy);

      // Rotate camera quaternion — yaw around world Y, pitch around local X
      _euler.set(-dy * ROTATE_SPEED, -dx * ROTATE_SPEED, 0, 'YXZ');
      const dq = new THREE.Quaternion().setFromEuler(_euler);
      cameraQuat.multiply(dq);
      cameraQuat.normalize();
    };

    const onPointerUp = () => {
      isPointerDown.current = false;
    };

    // --- Scroll: fly forward/backward ---
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();

      // Get forward direction from camera quaternion
      _forward.set(0, 0, -1).applyQuaternion(cameraQuat);

      // Adaptive speed: faster when far from origin
      const distFromOrigin = worldOffset.length();
      const speedScale = Math.max(1, distFromOrigin * 0.02);
      const raw = Math.sign(e.deltaY) * Math.min(Math.abs(e.deltaY), 150);
      const speed = raw * -0.15 * speedScale;

      // Move world offset (camera moves forward = worldOffset increases along forward)
      worldOffset.addScaledVector(_forward, speed);
    };

    // --- Keyboard (use e.code for layout-independent physical keys) ---
    const onKeyDown = (e: KeyboardEvent) => {
      keysDown.current.add(e.code);

      if (e.key === 'Escape') {
        const store = useAppStore.getState();
        let handled = false;

        if (store.selectedPlanet) {
          store.selectPlanet(null);
          handled = true;
        }
        if (store.cameraTarget) {
          store.clearCameraTarget();
          handled = true;
        }
        if (store.flyTarget) {
          store.setFlyTarget(null);
          handled = true;
        }
        if (store.focusedConstellation) {
          store.setFocusedConstellation(null);
          handled = true;
        }

        if (
          cameraState.current === 'flying' ||
          cameraState.current === 'aligning' ||
          cameraState.current === 'pausing'
        ) {
          cameraState.current = 'idle';
          flightState.intensity = 0;
          handled = true;
        }

        if (handled) {
          e.stopImmediatePropagation();
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysDown.current.delete(e.code);
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    return () => {
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  useFrame((_state, dt) => {
    const { flyTarget, setFlyTarget, cameraTarget } = useAppStore.getState();

    // --- Init: prepare flight data when a new flyTarget arrives ---
    // Approach fly-tos skip alignment+pause (camera already facing the right way)
    const isInitReady =
      cameraState.current !== 'flying' &&
      cameraState.current !== 'aligning' &&
      cameraState.current !== 'pausing';

    if (flyTarget && isInitReady) {
      // Pre-save galaxy camera BEFORE flight starts (for correct return position)
      if (flyTarget.systemId && !isGalaxyCameraSaved()) {
        const { activeScene } = useAppStore.getState();
        if (activeScene.type === 'galaxy') {
          saveGalaxyCamera();
        }
      }

      // Prepare flight data
      flightProgress.current = 0;
      flightStartPos.current.copy(worldOffset);
      flightEndPos.current.copy(flyTarget.position);
      flightStartQuat.current.copy(cameraQuat);

      // Compute end orientation (look at the target from end position)
      if (flyTarget.lookAt) {
        _lookDir.copy(flyTarget.lookAt).sub(flyTarget.position).normalize();
      } else {
        _lookDir.copy(flyTarget.position).negate().normalize();
      }
      _tmpMat.lookAt(new THREE.Vector3(), _lookDir, new THREE.Vector3(0, 1, 0));
      flightEndQuat.current.setFromRotationMatrix(_tmpMat);

      const distance = flightStartPos.current.distanceTo(flightEndPos.current);
      // Longer flights for immersive warp: 4s (close) → 18s (far galaxy hops)
      const raw = Math.log10(distance + 1) * 4.5;
      flightDuration.current = Math.max(4.0, Math.min(18.0, raw));

      // Approach flights skip alignment+pause — straight to flying with deceleration
      const label = flyTarget.label ?? flyTarget.systemId ?? 'target';
      if (flyTarget.isApproach) {
        flightState.intensity = 1; // start at full warp, will ramp down
        flightQuat.copy(cameraQuat); // tunnel aligned to current camera direction
        cameraState.current = 'flying';
        debugLog(`approach → ${label} (${flightDuration.current.toFixed(1)}s)`);
      } else {
        // Normal flight: first align camera toward target
        _lookDir.copy(flyTarget.position).sub(worldOffset).normalize();
        _tmpMat.lookAt(new THREE.Vector3(), _lookDir, new THREE.Vector3(0, 1, 0));
        alignStartQuat.current.copy(cameraQuat);
        alignEndQuat.current.setFromRotationMatrix(_tmpMat);
        flightQuat.setFromRotationMatrix(_tmpMat); // tunnel aligned to flight direction
        alignProgress.current = 0;
        cameraState.current = 'aligning';
        debugLog(`aligning → ${label} (${flightDuration.current.toFixed(1)}s)`);
      }
    }

    // --- Phase 1: Alignment — slerp camera to face target, no movement ---
    if (cameraState.current === 'aligning' && flyTarget) {
      alignProgress.current += dt / ALIGN_DURATION;
      const at = Math.min(alignProgress.current, 1);
      const eased = sCurve(at);

      // Rotate camera toward target direction (no movement)
      if (!isPointerDown.current) {
        _lookStart.copy(alignStartQuat.current);
        _lookEnd.copy(alignEndQuat.current);
        cameraQuat.slerpQuaternions(_lookStart, _lookEnd, eased);
      }

      // Alignment done → pause before warp
      if (at >= 1) {
        flightStartQuat.current.copy(cameraQuat);
        pauseProgress.current = 0;
        cameraState.current = 'pausing';
        debugLog('pausing (0.6s)');
      }
    }

    // --- Phase 2: Pause — dramatic beat before warp jump (0.6s) ---
    if (cameraState.current === 'pausing' && flyTarget) {
      pauseProgress.current += dt / ALIGN_DURATION;
      if (pauseProgress.current >= 1) {
        cameraState.current = 'flying';
        debugLog('flying (warp)');
      }
    }

    // --- Phase 2: Flying — move toward target ---
    if (cameraState.current === 'flying' && flyTarget) {
      flightProgress.current += dt / flightDuration.current;
      const t = Math.min(flightProgress.current, 1);
      const eased = sCurve(t);

      // Warp particle intensity curve depends on flight type:
      // Normal (departure): 0→1→0 (ramp up, cruise, ramp down)
      // Approach (arrival):  1→0   (decelerate from warp)
      if (flyTarget.isApproach) {
        flightState.intensity = sCurve(1 - t);
      } else if (t < 0.3) {
        flightState.intensity = sCurve(t / 0.3);
      } else if (t > 0.8) {
        flightState.intensity = sCurve((1 - t) / 0.2);
      } else {
        flightState.intensity = 1;
      }

      // Interpolate world offset (= camera virtual position)
      _flightStart.copy(flightStartPos.current);
      _flightEnd.copy(flightEndPos.current);
      _flightCurrent.lerpVectors(_flightStart, _flightEnd, eased);
      worldOffset.copy(_flightCurrent);

      // Interpolate camera rotation (slerp) — only if NOT dragging
      // User can look around freely during flight (like a passenger)
      if (!isPointerDown.current) {
        _lookStart.copy(flightStartQuat.current);
        _lookEnd.copy(flightEndQuat.current);
        cameraQuat.slerpQuaternions(_lookStart, _lookEnd, eased);
      }

      // Scene swap via visibility toggle (no unmount/mount = no flash)
      // Check activeScene (not viewingStar) — viewingStar is set early for pre-mount
      if (flyTarget.systemId) {
        const store = useAppStore.getState();
        const alreadyActive =
          store.activeScene.type === 'star-detail' &&
          store.activeScene.systemId === flyTarget.systemId;

        if (!alreadyActive) {
          // Pre-mount StarDetail invisible for shader pre-compilation
          if (t >= 0.3 && store.activeScene.type === 'galaxy' && !store.viewingStar) {
            store.setViewingStar(flyTarget.systemId);
            debugLog(`pre-mount → ${flyTarget.systemId}`);
          }

          // Toggle visibility (galaxy hidden, star visible — no React unmount)
          if (t >= 0.5) {
            lastFlightDirection.copy(flyTarget.position).sub(flightStartPos.current).normalize();
            debugLog(`swap → star-detail ${flyTarget.systemId}`);
            store.swapToStarSystem(flyTarget.systemId);
            cameraState.current = 'idle';
            // Sync camera NOW — swapToStarSystem changed worldOffset/cameraQuat
            // Without this, camera renders 1 frame with old orientation + new world position
            camera.position.set(0, 0, 0);
            camera.quaternion.copy(cameraQuat);
            return;
          }
        }
      }

      if (t >= 1) {
        if (flyTarget.constellationAbbr) {
          useAppStore.getState().setFocusedConstellation(flyTarget.constellationAbbr);
        }
        debugLog('arrived (idle)');
        setFlyTarget(null);
        cameraState.current = 'idle';
        flightState.intensity = 0;
      }
    }

    // --- Planet follow (orbit camera around planet) ---
    if (cameraTarget && cameraState.current === 'idle') {
      const tp = cameraTarget.position;
      const offset = cameraTarget.radius * 4 + 2;
      // Position camera near the planet
      worldOffset.set(tp.x + offset * 0.5, tp.y + offset * 0.4, tp.z + offset * 0.7);
      // Look at planet
      _lookDir.copy(tp).sub(worldOffset).normalize();
      _tmpMat.lookAt(new THREE.Vector3(), _lookDir, new THREE.Vector3(0, 1, 0));
      cameraQuat.setFromRotationMatrix(_tmpMat);
    }

    // --- Q/E roll ---
    const keys = keysDown.current;
    if (keys.has('KeyQ') || keys.has('KeyE')) {
      const rollDir = keys.has('KeyQ') ? 1 : -1;
      _forward.set(0, 0, -1).applyQuaternion(cameraQuat);
      const rollQuat = new THREE.Quaternion().setFromAxisAngle(_forward, rollDir * ROLL_SPEED * dt);
      cameraQuat.premultiply(rollQuat);
      cameraQuat.normalize();
    }

    // --- Apply floating origin: camera always at (0,0,0) ---
    camera.position.set(0, 0, 0);
    camera.quaternion.copy(cameraQuat);
  });

  // No rendered element — pure logic
  return null;
}
