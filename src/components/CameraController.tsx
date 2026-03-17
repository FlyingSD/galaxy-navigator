import { useRef, useEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { CameraControls } from '@react-three/drei';
import * as THREE from 'three';

// camera-controls ACTION enum values (avoid direct import that causes WebGL issues)
const ACTION_NONE = 0;
const ACTION_DOLLY = 8;
const ACTION_ROTATE = 1; // left-button rotate (used to disable in viewing)
import { useAppStore } from '../stores/useAppStore';
import { cameraTelemetry } from '../core/galaxyRefs';
import { setCameraControlsRef } from '../core/cameraRef';
import { sCurve } from '../core/sCurve';
import { MAX_CAMERA_DIST } from '../core/scaleConstants';
import { floatingOrigin } from '../core/FloatingOrigin';
import { getWorldGroupRef } from '../core/worldGroupRef';
import { computeConstellationCenters } from '../data/constellationNames';
import type { CameraState } from '../core/types';

// Rebase camera to origin when it drifts beyond this distance (Float32 precision guard)
const REBASE_THRESHOLD = 100;

// Pre-compute constellation centers for camera restore
const constellationCentersMap = new Map<string, [number, number, number]>();
for (const c of computeConstellationCenters()) {
  constellationCentersMap.set(c.abbr, c.center);
}

// Module-level scratch vectors — zero allocations in useFrame
const _delta = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _camPos = new THREE.Vector3();
const _camTarget = new THREE.Vector3();

// Scratch vectors for flight interpolation
const _flightStart = new THREE.Vector3();
const _flightEnd = new THREE.Vector3();
const _flightCurrent = new THREE.Vector3();

// Scratch vectors for look-at interpolation during flight
const _lookStart = new THREE.Vector3();
const _lookEnd = new THREE.Vector3();
const _lookCurrent = new THREE.Vector3();

// Viewing mode look-at target (persists between frames)
const _viewLookAt = new THREE.Vector3();

export function CameraController() {
  const controlsRef = useRef<CameraControls>(null);
  const cameraState = useRef<CameraState>('idle');
  const isDragging = useRef(false);
  const lastTarget = useRef(new THREE.Vector3());
  const { camera } = useThree();

  // Flight animation refs
  const flightProgress = useRef(0);
  const flightDuration = useRef(2.0);
  const flightStartPos = useRef(new THREE.Vector3());
  const flightEndPos = useRef(new THREE.Vector3());
  const flightStartLookAt = useRef(new THREE.Vector3());
  const flightLookAt = useRef<THREE.Vector3 | null>(null);

  // Track pointer drag state
  useEffect(() => {
    const canvas = document.querySelector('canvas');
    if (!canvas) return;

    const onDown = () => {
      isDragging.current = true;
    };
    const onUp = () => {
      isDragging.current = false;
    };

    canvas.addEventListener('pointerdown', onDown);
    window.addEventListener('pointerup', onUp);
    return () => {
      canvas.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
    };
  }, []);

  // Configure controls + wheel + keyboard — ALL in one useEffect
  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return () => {};
    setCameraControlsRef(controls);

    controls.minDistance = 0;
    controls.maxDistance = Infinity;
    controls.dollyToCursor = false;
    controls.infinityDolly = false;

    // Smooth damping
    controls.smoothTime = 0.25;
    controls.draggingSmoothTime = 0.08;
    controls.truckSpeed = 4.0;
    controls.azimuthRotateSpeed = 1.5;
    controls.polarRotateSpeed = 1.5;

    // DISABLE default scroll zoom — we override it with fly-through
    controls.mouseButtons.wheel = ACTION_NONE;
    controls.touches.three = ACTION_NONE;

    // Restore camera to constellation position after returning from detail — free flight
    const store = useAppStore.getState();
    if (store.returnToConstellation) {
      const center = constellationCentersMap.get(store.returnToConstellation);
      if (center) {
        const px = center[0] * 0.55;
        const py = center[1] * 0.55;
        const pz = center[2] * 0.55;
        void controls.setLookAt(px, py, pz, center[0], center[1], center[2], false);
      }
      cameraState.current = 'idle';
      store.setReturnToConstellation(null);
      store.setFocusedConstellation(null);
    }

    const canvas = document.querySelector('canvas');
    if (!canvas) return () => setCameraControlsRef(null);

    // Switch to viewing mode controls — zoom only, no orbit
    const _enterViewingMode = (lookAt: THREE.Vector3) => {
      controls.mouseButtons.wheel = ACTION_DOLLY; // scroll = zoom
      controls.mouseButtons.left = ACTION_NONE; // disable orbit drag
      controls.mouseButtons.right = ACTION_NONE; // disable pan
      controls.touches.one = ACTION_NONE; // disable touch orbit
      controls.touches.two = ACTION_DOLLY; // pinch = zoom
      controls.minDistance = 50;
      controls.maxDistance = 400;
      void controls.setTarget(lookAt.x, lookAt.y, lookAt.z, false);
    };

    // Switch back to free flight controls
    const exitViewingMode = () => {
      controls.mouseButtons.wheel = ACTION_NONE; // our custom fly-through
      controls.mouseButtons.left = ACTION_ROTATE; // restore orbit
      controls.mouseButtons.right = 2; // restore pan (TRUCK=2)
      controls.touches.one = ACTION_ROTATE; // restore touch orbit
      controls.touches.two = ACTION_DOLLY;
      controls.minDistance = 0;
      controls.maxDistance = Infinity;
    };

    // --- Wheel: fly forward/backward (only in idle mode) ---
    const handleWheel = (e: WheelEvent) => {
      // In viewing mode, let CameraControls handle dolly natively
      if (cameraState.current === 'viewing') return;

      e.preventDefault();

      camera.getWorldDirection(_forward);
      controls.getPosition(_camPos);
      controls.getTarget(_camTarget);

      // Normalize deltaY (Windows = ±100+, Mac = ±1-3) then scale
      const raw = Math.sign(e.deltaY) * Math.min(Math.abs(e.deltaY), 150);
      // Adaptive speed: slow near planets, fast in deep space
      const distFromOrigin = _camPos.length();
      const speedScale = Math.max(1, Math.min(distFromOrigin * 0.02, 60));
      let speed = raw * -0.15 * speedScale;

      // Soft boundary: resist outward movement past limit
      if (distFromOrigin > MAX_CAMERA_DIST && speed > 0) {
        const fade = 1 - Math.min((distFromOrigin - MAX_CAMERA_DIST) / 500, 1);
        speed *= fade;
      }

      _camPos.addScaledVector(_forward, speed);
      _camTarget.addScaledVector(_forward, speed);

      // Use false (no transition) to avoid bounce from mid-transition reads
      void controls.setLookAt(
        _camPos.x,
        _camPos.y,
        _camPos.z,
        _camTarget.x,
        _camTarget.y,
        _camTarget.z,
        false,
      );
    };

    // --- Keyboard: ESC ---
    // If CameraController has something active to clear, it handles ESC
    // and stops propagation so parent scene handlers don't fire.
    // If already idle → propagation continues → parent can exit scene.
    const handleKeyDown = (e: KeyboardEvent) => {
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

        if (cameraState.current === 'viewing' || cameraState.current === 'flying') {
          exitViewingMode();
          handled = true;
        }

        cameraState.current = 'idle';

        // Stop propagation only if we handled something —
        // allows parent scene ESC handlers to fire when camera is idle
        if (handled) {
          e.stopImmediatePropagation();
        }
      }
    };

    canvas.addEventListener('wheel', handleWheel, { passive: false });
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      canvas.removeEventListener('wheel', handleWheel);
      window.removeEventListener('keydown', handleKeyDown);
      setCameraControlsRef(null);
    };
  }, [camera]);

  useFrame((state, dt) => {
    const controls = controlsRef.current;
    if (!controls) return;

    const { cameraTarget, flyTarget, setFlyTarget } = useAppStore.getState();

    // --- S-curve flight animation ---
    if (flyTarget && (cameraState.current === 'idle' || cameraState.current === 'viewing')) {
      // Exit viewing mode if starting a new flight
      if (cameraState.current === 'viewing') {
        controls.mouseButtons.wheel = ACTION_NONE;
        controls.mouseButtons.left = ACTION_ROTATE;
        controls.mouseButtons.right = 2; // TRUCK
        controls.touches.one = ACTION_ROTATE;
        controls.minDistance = 0;
        controls.maxDistance = Infinity;
      }

      const cam = state.camera;
      flightProgress.current = 0;
      flightStartPos.current.copy(cam.position);
      flightEndPos.current.copy(flyTarget.position);
      flightLookAt.current = flyTarget.lookAt ?? null;

      // Save current look-at so we can interpolate smoothly (no snap)
      controls.getTarget(flightStartLookAt.current);

      const distance = flightStartPos.current.distanceTo(flightEndPos.current);
      const raw = Math.log10(distance + 1) * 2.5;
      flightDuration.current = Math.max(1.0, Math.min(8.0, raw));

      cameraState.current = 'flying';
    }

    if (cameraState.current === 'flying' && flyTarget) {
      flightProgress.current += dt / flightDuration.current;
      const t = Math.min(flightProgress.current, 1);
      const eased = sCurve(t);

      // Interpolate camera position
      _flightStart.copy(flightStartPos.current);
      _flightEnd.copy(flightEndPos.current);
      _flightCurrent.lerpVectors(_flightStart, _flightEnd, eased);

      // Interpolate look-at: smoothly turn from where we were looking → destination
      const finalLook = flyTarget.lookAt ?? flyTarget.position;
      _lookStart.copy(flightStartLookAt.current);
      _lookEnd.copy(finalLook);
      _lookCurrent.lerpVectors(_lookStart, _lookEnd, eased);

      void controls.setLookAt(
        _flightCurrent.x,
        _flightCurrent.y,
        _flightCurrent.z,
        _lookCurrent.x,
        _lookCurrent.y,
        _lookCurrent.z,
        false,
      );

      if (t >= 1) {
        if (flyTarget.constellationAbbr && flyTarget.lookAt) {
          // Constellation landing → viewing mode (zoom only, no orbit)
          _viewLookAt.copy(flyTarget.lookAt);
          cameraState.current = 'viewing';

          controls.mouseButtons.wheel = ACTION_DOLLY;
          controls.mouseButtons.left = ACTION_NONE;
          controls.mouseButtons.right = ACTION_NONE;
          controls.touches.one = ACTION_NONE;
          controls.touches.two = ACTION_DOLLY;
          controls.minDistance = 50;
          controls.maxDistance = 400;
          void controls.setTarget(_viewLookAt.x, _viewLookAt.y, _viewLookAt.z, false);

          useAppStore.getState().setFocusedConstellation(flyTarget.constellationAbbr);
          setFlyTarget(null);
        } else {
          // Star/other landing → idle (free flight resumes)
          cameraState.current = 'idle';
          setFlyTarget(null);
        }
      }
    }

    // --- Viewing mode: nothing to do, CameraControls handles orbit+dolly ---

    // --- Planet-following logic ---
    if (cameraTarget) {
      const tp = cameraTarget.position;

      if (cameraState.current === 'orbiting' && lastTarget.current.distanceTo(tp) > 3) {
        cameraState.current = 'flying';
      }

      if (cameraState.current === 'idle' || cameraState.current === 'viewing') {
        // Exit viewing mode for planet selection
        if (cameraState.current === 'viewing') {
          controls.mouseButtons.wheel = ACTION_NONE;
          controls.mouseButtons.left = ACTION_ROTATE;
          controls.mouseButtons.right = 2; // TRUCK
          controls.touches.one = ACTION_ROTATE;
          controls.minDistance = 0;
          controls.maxDistance = Infinity;
        }
        cameraState.current = 'flying';
      }

      if (cameraState.current === 'flying' && !flyTarget) {
        const offset = cameraTarget.radius * 4 + 2;
        const px = tp.x + offset * 0.5;
        const py = tp.y + offset * 0.4;
        const pz = tp.z + offset * 0.7;

        void controls.setLookAt(px, py, pz, tp.x, tp.y, tp.z, true);
        cameraState.current = 'orbiting';
      } else if (cameraState.current === 'orbiting') {
        if (!isDragging.current) {
          _delta.subVectors(tp, lastTarget.current);
          if (_delta.lengthSq() > 0.0001) {
            const cam = state.camera;
            void controls.setTarget(tp.x, tp.y, tp.z, false);
            const p = cam.position;
            void controls.setPosition(p.x + _delta.x, p.y + _delta.y, p.z + _delta.z, false);
          }
        }
      }

      lastTarget.current.copy(tp);
    } else if (cameraState.current === 'orbiting') {
      // Planet deselected while orbiting — just go idle, stay where you are
      cameraState.current = 'idle';
    }

    // --- Floating origin rebase ---
    // Only rebase when idle or viewing (not during flight/orbit/drag)
    // to avoid fighting CameraControls' internal damping state.
    const cam = state.camera;
    const worldGroup = getWorldGroupRef();

    if (worldGroup) {
      const canRebase =
        !isDragging.current &&
        cameraState.current !== 'flying' &&
        cameraState.current !== 'orbiting';

      if (canRebase) {
        controls.getPosition(_camPos);

        if (_camPos.length() > REBASE_THRESHOLD) {
          // Accumulate camera displacement into floating origin (Float64)
          floatingOrigin.realPosition.x += _camPos.x;
          floatingOrigin.realPosition.y += _camPos.y;
          floatingOrigin.realPosition.z += _camPos.z;

          // Target relative to camera (preserve look direction)
          controls.getTarget(_camTarget);
          _camTarget.sub(_camPos);

          // Reset camera to origin — instant, flush damping
          void controls.setPosition(0, 0, 0, false);
          void controls.setTarget(_camTarget.x, _camTarget.y, _camTarget.z, false);
          // Flush CameraControls internal interpolation so it doesn't fight the reset
          controls.update(0);
        }
      }

      // Always move world group to match floating origin
      floatingOrigin.update(worldGroup);
    }

    // Dynamic far plane from store
    const storeFar = useAppStore.getState().cameraFar;
    if (cam.far !== storeFar) {
      cam.far = storeFar;
      cam.updateProjectionMatrix();
    }

    // Update telemetry — real position = floating origin + local camera offset
    cameraTelemetry.position.x = floatingOrigin.realPosition.x + cam.position.x;
    cameraTelemetry.position.y = floatingOrigin.realPosition.y + cam.position.y;
    cameraTelemetry.position.z = floatingOrigin.realPosition.z + cam.position.z;
    cameraTelemetry.distFromOrigin = Math.sqrt(
      cameraTelemetry.position.x ** 2 +
      cameraTelemetry.position.y ** 2 +
      cameraTelemetry.position.z ** 2,
    );
    const dir = cam.getWorldDirection(_camPos);
    cameraTelemetry.lookDir.x = dir.x;
    cameraTelemetry.lookDir.y = dir.y;
    cameraTelemetry.lookDir.z = dir.z;
  });

  return <CameraControls ref={controlsRef} camera={camera} makeDefault />;
}
