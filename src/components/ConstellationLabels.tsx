import { useMemo, useCallback, useEffect } from 'react';
import { Text, Billboard } from '@react-three/drei';
import {
  computeConstellationCenters,
  CONSTELLATION_SKY_RADIUS,
  type ConstellationCenter,
} from '../data/constellationNames';
import { useAppStore } from '../stores/useAppStore';
import { dragState, DRAG_THRESHOLD } from '../core/floatingOrigin';
import * as THREE from 'three';

const _pos = new THREE.Vector3();
const _lookAt = new THREE.Vector3();

// Fly toward constellation center — 55% of the way from origin to sky sphere label
// This puts the camera among the real stars in that direction before swap
const FLY_SCALE = 0.55;

export function ConstellationLabels() {
  // Reset cursor on unmount — prevents stuck 'pointer' when SpaceBackdrop
  // unmounts during scene swap while hovering a constellation label (BUG #20)
  useEffect(() => {
    return () => {
      document.body.style.cursor = 'default';
    };
  }, []);

  const centers = useMemo(() => computeConstellationCenters(), []);

  const handleClick = useCallback((center: ConstellationCenter) => {
    // Ignore clicks that are actually drags (Billboard follows camera → fools R3F)
    if (dragState.distance > DRAG_THRESHOLD) return;

    // Fly toward constellation — position among the stars, look at sky sphere
    _pos.set(
      center.center[0] * FLY_SCALE,
      center.center[1] * FLY_SCALE,
      center.center[2] * FLY_SCALE,
    );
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
            fontSize={CONSTELLATION_SKY_RADIUS * 0.015}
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
