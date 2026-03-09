import { Text } from '@react-three/drei';
import * as THREE from 'three';
import { BRIGHT_STARS } from '../data/brightStars';

// Earth's axial tilt: 23.5° around Z axis (same as Starfield)
const EARTH_TILT_EULER = new THREE.Euler(0, 0, (23.5 * Math.PI) / 180);

// Offset labels slightly above star positions
const LABEL_OFFSET_Y = 3;

interface StarLabelsProps {
  visible: boolean;
}

export function StarLabels({ visible }: StarLabelsProps) {
  if (!visible) return null;

  return (
    <group rotation={EARTH_TILT_EULER}>
      {BRIGHT_STARS.map((star) => (
        <Text
          key={star.name}
          position={[star.position[0], star.position[1] + LABEL_OFFSET_Y, star.position[2]]}
          fontSize={3}
          color="#d1d9e6"
          anchorX="center"
          anchorY="bottom"
          fillOpacity={0.8}
        >
          {star.nameBg}
        </Text>
      ))}
    </group>
  );
}
