/**
 * GlobeBackdrop — Dark circular vignette behind the holographic globe.
 *
 * Separates the globe from the space scene behind it.
 * Radial gradient: dark center (25% opacity) → transparent edges.
 */
import { useMemo } from 'react';
import * as THREE from 'three';
import { useDispose } from '../hooks/useDispose';

const BACKDROP_SEGMENTS = 64;

interface GlobeBackdropProps {
  radius: number;
}

export function GlobeBackdrop({ radius }: GlobeBackdropProps) {
  const geo = useMemo(() => new THREE.CircleGeometry(radius * 1.5, BACKDROP_SEGMENTS), [radius]);
  useDispose(geo);

  const mat = useMemo(() => {
    // Custom shader for radial gradient
    return new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.NormalBlending,
      uniforms: {
        uOpacity: { value: 0.5 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uOpacity;
        varying vec2 vUv;
        void main() {
          float dist = length(vUv - 0.5) * 2.0;
          float alpha = uOpacity * smoothstep(1.0, 0.3, dist);
          gl_FragColor = vec4(0.0, 0.0, 0.02, alpha);
        }
      `,
    });
  }, []);
  useDispose(mat);

  return (
    <mesh geometry={geo} material={mat} position={[0, 0, -0.5]} renderOrder={1} raycast={() => null} />
  );
}
