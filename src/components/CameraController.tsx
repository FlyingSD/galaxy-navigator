import { useRef, useEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { cameraStore } from '../stores/cameraStore';

interface OrbitControlsLike {
  target: THREE.Vector3;
  update: () => void;
}

interface CameraControllerProps {
  controlsRef: React.RefObject<OrbitControlsLike | null>;
}

const OVERVIEW_POS = new THREE.Vector3(0, 30, 60);
const CENTER = new THREE.Vector3(0, 0, 0);

export function CameraController({ controlsRef }: CameraControllerProps) {
  const { camera } = useThree();
  const isReturning = useRef(false);
  const isDragging = useRef(false);
  const arrivedAtPlanet = useRef(false);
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

  useFrame(() => {
    if (!controlsRef.current) return;
    const controls = controlsRef.current;

    if (cameraStore.hasTarget) {
      const t = cameraStore.targetPosition;

      // Detect planet switch — if target jumped far, re-fly
      if (arrivedAtPlanet.current && lastTarget.current.distanceTo(t) > 3) {
        arrivedAtPlanet.current = false;
      }

      // Only auto-fly if we haven't arrived yet
      if (!arrivedAtPlanet.current) {
        const r = cameraStore.targetRadius;
        const offset = r * 4 + 2;

        const desiredPos = new THREE.Vector3(
          t.x + offset * 0.5,
          t.y + offset * 0.4,
          t.z + offset * 0.7,
        );

        camera.position.lerp(desiredPos, 0.05);
        controls.target.lerp(t, 0.05);
        controls.update();

        // Check if we've arrived close enough
        if (camera.position.distanceTo(desiredPos) < 0.5) {
          arrivedAtPlanet.current = true;
        }
      } else {
        // We've arrived — only update the orbit center to follow the planet
        // Don't touch camera position — let OrbitControls handle it
        if (!isDragging.current) {
          // Smoothly move the orbit center to follow the moving planet
          const delta = new THREE.Vector3().subVectors(t, lastTarget.current);
          camera.position.add(delta);
        }
        controls.target.copy(t);
        controls.update();
      }

      lastTarget.current.copy(t);
      isReturning.current = true;
    } else if (isReturning.current) {
      // Fly back to overview
      arrivedAtPlanet.current = false;
      camera.position.lerp(OVERVIEW_POS, 0.03);
      controls.target.lerp(CENTER, 0.03);
      controls.update();

      if (camera.position.distanceTo(OVERVIEW_POS) < 1) {
        isReturning.current = false;
      }
    }
  });

  return null;
}
