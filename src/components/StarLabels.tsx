import { useMemo, useEffect } from 'react';
import { Text, Billboard } from '@react-three/drei';
import { BRIGHT_STARS } from '../data/brightStars';

// Font size as fraction of star distance — screen-constant angular size
// 0.015 ≈ 14px on 1080p with FOV 60°
const FONT_SCALE = 0.015;
// Label offset above star as fraction of distance
const OFFSET_SCALE = 0.012;

export function StarLabels() {
  // Reset cursor on unmount — prevents stuck 'pointer' when SpaceBackdrop
  // unmounts during scene swap while hovering a star label (BUG #19)
  useEffect(() => {
    return () => {
      document.body.style.cursor = 'default';
    };
  }, []);

  // Pre-compute distance-scaled font sizes and offsets
  const starsWithLayout = useMemo(
    () =>
      BRIGHT_STARS.map((star) => {
        const [x, y, z] = star.position;
        const dist = Math.sqrt(x * x + y * y + z * z);
        return {
          ...star,
          fontSize: Math.min(30, Math.max(3, dist * FONT_SCALE)),
          offsetY: Math.min(25, Math.max(2, dist * OFFSET_SCALE)),
        };
      }),
    [],
  );

  return (
    <group>
      {starsWithLayout.map((star) => (
        <Billboard
          key={star.name}
          position={[star.position[0], star.position[1] + star.offsetY, star.position[2]]}
          follow={true}
        >
          <Text
            fontSize={star.fontSize}
            color="#c8d4e8"
            anchorX="center"
            anchorY="bottom"
            fillOpacity={0.7}
            outlineWidth={0.02}
            outlineColor="#000000"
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
