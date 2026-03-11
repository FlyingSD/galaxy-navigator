import { useRef, useEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { CameraControls } from '@react-three/drei';
import * as THREE from 'three';

// camera-controls ACTION enum values (avoid direct import that causes WebGL issues)
const ACTION_NONE = 0;
import { useAppStore } from '../stores/useAppStore';
import { setCameraControlsRef } from '../core/cameraRef';
import { sCurve } from '../core/sCurve';
import type { CameraState } from '../core/types';

// Module-level scratch vectors — zero allocations in useFrame
const _delta = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _camPos = new THREE.Vector3();
const _camTarget = new THREE.Vector3();

// Scratch vectors for flight interpolation
const _flightStart = new THREE.Vector3();
const _flightEnd = new THREE.Vector3();
const _flightCurrent = new THREE.Vector3();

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

    const canvas = document.querySelector('canvas');
    if (!canvas) return () => setCameraControlsRef(null);

    // --- Wheel: fly forward/backward ---
    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();

      camera.getWorldDirection(_forward);
      controls.getPosition(_camPos);
      controls.getTarget(_camTarget);

      // Normalize deltaY (Windows = ±100+, Mac = ±1-3) then scale
      const raw = Math.sign(e.deltaY) * Math.min(Math.abs(e.deltaY), 150);
      const speed = raw * -0.15;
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
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        const store = useAppStore.getState();
        if (store.selectedPlanet) store.selectPlanet(null);
        if (store.flyTarget) store.setFlyTarget(null);
        cameraState.current = 'idle';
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
    if (flyTarget && cameraState.current === 'idle') {
      const cam = state.camera;
      flightProgress.current = 0;
      flightStartPos.current.copy(cam.position);
      flightEndPos.current.copy(flyTarget.position);

      const distance = flightStartPos.current.distanceTo(flightEndPos.current);
      const raw = Math.log10(distance + 1) * 1.5;
      flightDuration.current = Math.max(0.8, Math.min(4.0, raw));

      cameraState.current = 'flying';
    }

    if (cameraState.current === 'flying' && flyTarget) {
      flightProgress.current += dt / flightDuration.current;
      const t = Math.min(flightProgress.current, 1);
      const eased = sCurve(t);

      _flightStart.copy(flightStartPos.current);
      _flightEnd.copy(flightEndPos.current);
      _flightCurrent.lerpVectors(_flightStart, _flightEnd, eased);

      void controls.setLookAt(
        _flightCurrent.x,
        _flightCurrent.y,
        _flightCurrent.z,
        flyTarget.position.x,
        flyTarget.position.y,
        flyTarget.position.z,
        false,
      );

      if (t >= 1) {
        setFlyTarget(null);
        cameraState.current = 'idle';
      }
    }

    // --- Planet-following logic ---
    if (cameraTarget) {
      const tp = cameraTarget.position;

      if (cameraState.current === 'orbiting' && lastTarget.current.distanceTo(tp) > 3) {
        cameraState.current = 'flying';
      }

      if (cameraState.current === 'idle' || cameraState.current === 'returning') {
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
  });

  return <CameraControls ref={controlsRef} camera={camera} makeDefault />;
}
