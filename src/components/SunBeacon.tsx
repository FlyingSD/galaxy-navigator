import { useMemo, useEffect, useCallback, useRef } from 'react';
import * as THREE from 'three';
import { flyToTarget } from '../core/flyTo';
import { useAppStore } from '../stores/useAppStore';
import { dragState, DRAG_THRESHOLD } from '../core/floatingOrigin';

const _sunPos = new THREE.Vector3(0, 5, 20);

/** Bright glowing point at the origin — marks the Sun's position at galaxy zoom levels. */
export function SunBeacon() {
  const pointsRef = useRef<THREE.Points>(null);

  const geometry = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0], 3));
    return geo;
  }, []);

  const material = useMemo(
    () =>
      new THREE.PointsMaterial({
        color: 0xffd700,
        size: 6,
        sizeAttenuation: false,
        transparent: true,
        opacity: 0.9,
        depthTest: false,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [],
  );

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  const handleClick = useCallback(() => {
    if (dragState.distance > DRAG_THRESHOLD) return;
    const store = useAppStore.getState();

    // If we're in a star system → swap back to galaxy canvas
    if (store.activeScene.type === 'star-detail') {
      store.swapToGalaxy();
      return;
    }

    // If in constellation detail → warp back
    if (store.viewingConstellation) {
      store.setSceneFading(true);
      setTimeout(() => {
        const s = useAppStore.getState();
        s.setViewingConstellation(null);
        s.setSceneFading(false);
      }, 500);
      return;
    }

    // Already in galaxy main scene → fly to Sun
    flyToTarget({
      position: _sunPos.clone(),
      label: 'Слънце',
    });
  }, []);

  const handlePointerOver = useCallback(() => {
    document.body.style.cursor = 'pointer';
    if (pointsRef.current) {
      (pointsRef.current.material as THREE.PointsMaterial).size = 9;
    }
  }, []);

  const handlePointerOut = useCallback(() => {
    document.body.style.cursor = 'auto';
    if (pointsRef.current) {
      (pointsRef.current.material as THREE.PointsMaterial).size = 6;
    }
  }, []);

  return (
    <points
      ref={pointsRef}
      geometry={geometry}
      material={material}
      onClick={handleClick}
      onPointerOver={handlePointerOver}
      onPointerOut={handlePointerOut}
    />
  );
}
