import { useRef, useMemo, useCallback } from 'react';
import { useFrame } from '@react-three/fiber';
import { Text, Billboard } from '@react-three/drei';
import * as THREE from 'three';
import { computeConstellationCenters, type ConstellationCenter } from '../data/constellationNames';
import { flyToTarget } from '../core/flyTo';

const _pos = new THREE.Vector3();
const _labelPos = new THREE.Vector3();

// Show constellation label within this distance
const FADE_START = 300;
const FADE_END = 800;

export function ConstellationLabels() {
  const groupRef = useRef<THREE.Group>(null);
  const centers = useMemo(() => computeConstellationCenters(), []);

  const handleClick = useCallback((center: ConstellationCenter) => {
    _pos.set(center.center[0], center.center[1], center.center[2]);
    flyToTarget({
      position: _pos.clone(),
      label: center.nameBg,
    });
  }, []);

  // Distance-based visibility
  useFrame(({ camera }) => {
    if (!groupRef.current) return;
    const children = groupRef.current.children;
    for (let i = 0; i < children.length; i++) {
      const c = centers[i];
      if (!c) continue;
      _labelPos.set(c.center[0], c.center[1], c.center[2]);
      const dist = camera.position.distanceTo(_labelPos);

      if (dist > FADE_END) {
        children[i].visible = false;
      } else {
        children[i].visible = true;
        const opacity =
          dist < FADE_START ? 0.4 : 0.4 * (1 - (dist - FADE_START) / (FADE_END - FADE_START));
        const text = children[i].children[0] as THREE.Mesh;
        if (text?.material && 'opacity' in text.material) {
          (text.material).opacity = opacity;
        }
      }
    }
  });

  return (
    <group ref={groupRef}>
      {centers.map((c) => (
        <Billboard key={c.abbr} position={c.center} follow={true}>
          <Text
            fontSize={8}
            color="#6678a0"
            anchorX="center"
            anchorY="middle"
            fillOpacity={0.4}
            outlineWidth={0.03}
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
