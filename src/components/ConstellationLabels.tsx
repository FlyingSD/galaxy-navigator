import { useMemo, useCallback } from 'react';
import { Text, Billboard } from '@react-three/drei';
import { computeConstellationCenters, type ConstellationCenter } from '../data/constellationNames';
import { useAppStore } from '../stores/useAppStore';
import { dragState, DRAG_THRESHOLD } from '../core/floatingOrigin';
import * as THREE from 'three';

const _pos = new THREE.Vector3();
const _lookAt = new THREE.Vector3();

export function ConstellationLabels() {
  const centers = useMemo(() => computeConstellationCenters(), []);

  const handleClick = useCallback((center: ConstellationCenter) => {
    // Ignore clicks that are actually drags (Billboard follows camera → fools R3F)
    if (dragState.distance > DRAG_THRESHOLD) return;

    // Fly toward constellation center — set flyTarget for floating origin
    _pos.set(center.center[0] * 0.55, center.center[1] * 0.55, center.center[2] * 0.55);
    _lookAt.set(center.center[0], center.center[1], center.center[2]);
    useAppStore.getState().setFlyTarget({
      position: _pos.clone(),
      lookAt: _lookAt.clone(),
      label: center.nameBg,
      constellationAbbr: center.abbr,
    });
  }, []);

  return (
    <group>
      {centers.map((c) => (
        <Billboard key={c.abbr} position={c.center} follow={true}>
          <Text
            fontSize={80}
            color="#6688bb"
            anchorX="center"
            anchorY="middle"
            fillOpacity={0.4}
            outlineWidth={0.04}
            outlineColor="#000000"
            onClick={() => handleClick(c)}
            onPointerOver={() => {
              document.body.style.cursor = 'pointer';
            }}
            onPointerOut={() => {
              document.body.style.cursor = 'default';
            }}
          >
            {c.nameBg}
          </Text>
        </Billboard>
      ))}
    </group>
  );
}
