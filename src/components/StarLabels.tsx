import { useRef, useCallback } from 'react';
import { useFrame } from '@react-three/fiber';
import { Text, Billboard } from '@react-three/drei';
import * as THREE from 'three';
import { BRIGHT_STARS } from '../data/brightStars';
import { flyToTarget } from '../core/flyTo';

const _pos = new THREE.Vector3();
const _starPos = new THREE.Vector3();

// Show label only within this distance from camera
const FADE_START = 300;
const FADE_END = 1200;

export function StarLabels() {
  const groupRef = useRef<THREE.Group>(null);

  const handleClick = useCallback((position: [number, number, number]) => {
    _pos.set(position[0], position[1], position[2]);
    // Stop 40 units in front of the star, looking at it
    const starPos = _pos.clone();
    const offset = starPos.clone().normalize().multiplyScalar(-40);
    flyToTarget({
      position: starPos.clone().add(offset),
      lookAt: starPos,
      label: '',
    });
  }, []);

  // Update label visibility based on camera distance
  useFrame(({ camera }) => {
    if (!groupRef.current) return;
    const children = groupRef.current.children;
    for (let i = 0; i < children.length; i++) {
      const star = BRIGHT_STARS[i];
      if (!star) continue;
      _starPos.set(star.position[0], star.position[1], star.position[2]);
      const dist = camera.position.distanceTo(_starPos);

      // Fade in when close, invisible when far
      if (dist > FADE_END) {
        children[i].visible = false;
      } else {
        children[i].visible = true;
        const opacity =
          dist < FADE_START ? 0.9 : 0.9 * (1 - (dist - FADE_START) / (FADE_END - FADE_START));
        const text = children[i].children[0] as THREE.Mesh;
        if (text?.material && 'opacity' in text.material) {
          text.material.opacity = opacity;
        }
      }
    }
  });

  return (
    <group ref={groupRef}>
      {BRIGHT_STARS.map((star) => (
        <Billboard
          key={star.name}
          position={[star.position[0], star.position[1] + 4, star.position[2]]}
          follow={true}
        >
          <Text
            fontSize={6}
            color="#c8d4e8"
            anchorX="center"
            anchorY="bottom"
            fillOpacity={0.9}
            outlineWidth={0.02}
            outlineColor="#000000"
            onClick={() => handleClick(star.position)}
            onPointerOver={() => {
              document.body.style.cursor = 'pointer';
            }}
            onPointerOut={() => {
              document.body.style.cursor = 'default';
            }}
          >
            {star.nameBg}
          </Text>
        </Billboard>
      ))}
    </group>
  );
}
