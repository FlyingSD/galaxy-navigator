import { useCallback } from 'react';
import { Text, Billboard } from '@react-three/drei';
import { BRIGHT_STARS } from '../data/brightStars';
import { dragState, DRAG_THRESHOLD } from '../core/floatingOrigin';

export function StarLabels() {
  const handleClick = useCallback((position: [number, number, number]) => {
    if (dragState.distance > DRAG_THRESHOLD) return;
    // Fly-to not yet adapted for floating origin — TODO
    void position;
  }, []);

  return (
    <group>
      {BRIGHT_STARS.map((star) => (
        <Billboard
          key={star.name}
          position={[star.position[0], star.position[1] + 20, star.position[2]]}
          follow={true}
        >
          <Text
            fontSize={30}
            color="#c8d4e8"
            anchorX="center"
            anchorY="bottom"
            fillOpacity={0.7}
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
