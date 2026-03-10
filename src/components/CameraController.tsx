import { useRef, useEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { CameraControls } from '@react-three/drei';
import * as THREE from 'three';
import { useAppStore } from '../stores/useAppStore';
import { computeGalaxyZoom, computePlanetZoom, CAMERA_PLANES } from '../core/ZoomLevelManager';
import { galaxyUniforms } from '../core/galaxyRefs';
import { setCameraControlsRef } from '../core/cameraRef';

type CameraState = 'idle' | 'flying' | 'orbiting' | 'returning';

const OVERVIEW_POS = new THREE.Vector3(0, 20, 80);
const CENTER = new THREE.Vector3(0, 0, 0);

// Module-level scratch vectors — zero allocations in useFrame
const _delta = new THREE.Vector3();

// FOV targets per zoom level
const FOV_BY_LEVEL: Record<number, number> = {
  0: 60,
  1: 50,
  2: 45,
  3: 45,
  4: 45,
};

export function CameraController() {
  const controlsRef = useRef<CameraControls>(null);
  const cameraState = useRef<CameraState>('idle');
  const isDragging = useRef(false);
  const lastTarget = useRef(new THREE.Vector3());
  const { camera } = useThree();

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

  // Configure controls on mount + expose ref globally
  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return () => {};
    setCameraControlsRef(controls);

    // Infinite range — no orbit lock
    controls.minDistance = 0;
    controls.maxDistance = Infinity;
    controls.dollyToCursor = true;
    controls.infinityDolly = true;

    // Smooth damping
    controls.smoothTime = 0.2;
    controls.draggingSmoothTime = 0.08;
    controls.dollySpeed = 10.0;
    controls.truckSpeed = 4.0;
    controls.azimuthRotateSpeed = 1.5;
    controls.polarRotateSpeed = 1.5;

    return () => setCameraControlsRef(null);
  }, []);

  useFrame((state, dt) => {
    const controls = controlsRef.current;
    if (!controls) return;
    const cam = state.camera as THREE.PerspectiveCamera;

    const { cameraTarget, zoomLevel, setZoomLevel } = useAppStore.getState();

    // Delta-based damping factor (frame-rate independent)
    const factor = 1 - Math.pow(0.001, dt);

    // --- Zoom level computation ---
    let newLevel = zoomLevel;

    if (cameraTarget) {
      const distToPlanet = cam.position.distanceTo(cameraTarget.position);
      newLevel = computePlanetZoom(distToPlanet, zoomLevel);
    } else {
      const distFromOrigin = cam.position.distanceTo(CENTER);
      newLevel = computeGalaxyZoom(distFromOrigin, zoomLevel);
    }

    if (newLevel !== zoomLevel) {
      setZoomLevel(newLevel);
      const planes = CAMERA_PLANES[newLevel];
      cam.near = planes.near;
      cam.far = planes.far;
      cam.updateProjectionMatrix();
    }

    // --- FOV lerp ---
    const targetFov = FOV_BY_LEVEL[zoomLevel] ?? 45;
    if (Math.abs(cam.fov - targetFov) > 0.1) {
      cam.fov += (targetFov - cam.fov) * factor;
      cam.updateProjectionMatrix();
    }

    // --- Star opacity ---
    const distFromOrigin = cam.position.distanceTo(CENTER);
    const starOpacity = THREE.MathUtils.clamp((distFromOrigin - 30) / 70, 0.4, 1.0);
    galaxyUniforms.starOpacity.value = starOpacity;

    // --- Fly-to-planet ---
    if (cameraTarget) {
      const t = cameraTarget.position;

      if (cameraState.current === 'orbiting' && lastTarget.current.distanceTo(t) > 3) {
        cameraState.current = 'flying';
      }

      if (cameraState.current === 'idle' || cameraState.current === 'returning') {
        cameraState.current = 'flying';
      }

      if (cameraState.current === 'flying') {
        const offset = cameraTarget.radius * 4 + 2;
        const px = t.x + offset * 0.5;
        const py = t.y + offset * 0.4;
        const pz = t.z + offset * 0.7;

        // Smooth fly-to using CameraControls
        void controls.setLookAt(px, py, pz, t.x, t.y, t.z, true);
        cameraState.current = 'orbiting';
      } else if (cameraState.current === 'orbiting') {
        // Follow planet movement — update orbit target
        if (!isDragging.current) {
          _delta.subVectors(t, lastTarget.current);
          if (_delta.lengthSq() > 0.0001) {
            void controls.setTarget(t.x, t.y, t.z, false);
            // Shift camera by same delta to maintain relative position
            const p = cam.position;
            void controls.setPosition(p.x + _delta.x, p.y + _delta.y, p.z + _delta.z, false);
          }
        }
      }

      lastTarget.current.copy(t);
    } else if (cameraState.current === 'flying' || cameraState.current === 'orbiting') {
      cameraState.current = 'returning';
    }

    if (cameraState.current === 'returning') {
      // Fly to solar system overview, not galaxy — keeps planets visible
      void controls.setLookAt(
        OVERVIEW_POS.x,
        OVERVIEW_POS.y,
        OVERVIEW_POS.z,
        CENTER.x,
        CENTER.y,
        CENTER.z,
        true,
      );
      cameraState.current = 'idle';
    }
  });

  return <CameraControls ref={controlsRef} camera={camera} makeDefault />;
}
