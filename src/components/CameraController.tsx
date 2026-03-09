import { useRef, useEffect } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useAppStore } from '../stores/useAppStore';
import { computeGalaxyZoom, computePlanetZoom, CAMERA_PLANES } from '../core/ZoomLevelManager';

interface OrbitControlsLike {
  target: THREE.Vector3;
  update: () => void;
}

interface CameraControllerProps {
  controlsRef: React.RefObject<OrbitControlsLike | null>;
}

type CameraState = 'idle' | 'flying' | 'orbiting' | 'returning';

const GALAXY_POS = new THREE.Vector3(0, 100, 300);
const OVERVIEW_POS = new THREE.Vector3(0, 30, 60);
const CENTER = new THREE.Vector3(0, 0, 0);

// Module-level scratch vectors — reused every frame, no allocations in useFrame
const _desiredPos = new THREE.Vector3();
const _delta = new THREE.Vector3();

export function CameraController({ controlsRef }: CameraControllerProps) {
  const cameraState = useRef<CameraState>('idle');
  const isDragging = useRef(false);
  const lastTarget = useRef(new THREE.Vector3());

  // Track when user is manually controlling camera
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

  useFrame((state, dt) => {
    if (!controlsRef.current) return;
    const controls = controlsRef.current;
    const cam = state.camera as THREE.PerspectiveCamera;

    const { cameraTarget, zoomLevel, setZoomLevel } = useAppStore.getState();

    // Delta-based damping factor (frame-rate independent)
    const factor = 1 - Math.pow(0.001, dt);

    // --- Zoom level computation ---
    let newLevel = zoomLevel;

    if (cameraTarget) {
      // Planet selected: compute planet zoom (L2/L3/L4)
      const distToPlanet = cam.position.distanceTo(cameraTarget.position);
      newLevel = computePlanetZoom(distToPlanet, zoomLevel);
    } else {
      // No planet: compute galaxy zoom (L0/L1/L2) from origin distance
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

    // --- Camera movement ---
    if (cameraTarget) {
      const t = cameraTarget.position;

      // Detect planet switch — if target jumped far, re-fly
      if (cameraState.current === 'orbiting' && lastTarget.current.distanceTo(t) > 3) {
        cameraState.current = 'flying';
      }

      // Start flying when target appears and we're idle or returning
      if (cameraState.current === 'idle' || cameraState.current === 'returning') {
        cameraState.current = 'flying';
      }

      if (cameraState.current === 'flying') {
        const offset = cameraTarget.radius * 4 + 2;

        _desiredPos.set(t.x + offset * 0.5, t.y + offset * 0.4, t.z + offset * 0.7);

        cam.position.lerp(_desiredPos, factor);
        controls.target.lerp(t, factor);
        controls.update();

        // Check if we've arrived close enough
        if (cam.position.distanceTo(_desiredPos) < 0.5) {
          cameraState.current = 'orbiting';
        }
      } else if (cameraState.current === 'orbiting') {
        // We've arrived — only update the orbit center to follow the planet
        // Don't touch camera position — let OrbitControls handle it
        if (!isDragging.current) {
          // Smoothly move the orbit center to follow the moving planet
          _delta.subVectors(t, lastTarget.current);
          cam.position.add(_delta);
        }
        controls.target.copy(t);
        controls.update();
      }

      lastTarget.current.copy(t);
    } else if (cameraState.current === 'flying' || cameraState.current === 'orbiting') {
      // Planet deselected — start returning
      cameraState.current = 'returning';
    }

    if (cameraState.current === 'returning') {
      // Fly back: choose target based on how far away we are
      const distFromOrigin = cam.position.distanceTo(CENTER);
      const flyTarget = distFromOrigin > 160 ? GALAXY_POS : OVERVIEW_POS;

      cam.position.lerp(flyTarget, factor);
      controls.target.lerp(CENTER, factor);
      controls.update();

      if (cam.position.distanceTo(flyTarget) < 1) {
        cameraState.current = 'idle';
      }
    }
  });

  return null;
}
