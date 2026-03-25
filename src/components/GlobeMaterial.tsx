/**
 * GlobeMaterial — Custom ShaderMaterial for the holographic globe.
 *
 * Uniforms:
 * - uTime: animation time
 * - uColor: level color (cyan for galaxy, amber for constellation, etc.)
 * - uDepth: drill depth (0=galaxy, 1=constellation, 2=system, 3=planet)
 *
 * Features: fresnel rim glow, lat/lon grid, scanlines, surface micro-stars, subtle fill.
 */
import { useRef, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { easing } from 'maath';
import vertexShader from '../shaders/hologlobe.vert.glsl';
import fragmentShader from '../shaders/hologlobe.frag.glsl';

// Level colors
const LEVEL_COLORS: Record<string, THREE.Color> = {
  galaxy: new THREE.Color('#00e5ff'),
  constellation: new THREE.Color('#448aff'),
  system: new THREE.Color('#ffd740'),
  planet: new THREE.Color('#69f0ae'),
};

interface GlobeMaterialProps {
  depth: number;
  nodeType: string;
}

export function GlobeMaterial({ depth, nodeType }: GlobeMaterialProps) {
  const matRef = useRef<THREE.ShaderMaterial>(null);
  const colorRef = useRef({ r: 0, g: 0.898, b: 1 }); // starts cyan

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uColor: { value: new THREE.Color('#00e5ff') },
      uDepth: { value: 0 },
    }),
    [],
  );

  useFrame((state, dt) => {
    if (!matRef.current) return;

    // Animate time
    matRef.current.uniforms.uTime.value = state.clock.elapsedTime;

    // Damp depth transition
    easing.damp(matRef.current.uniforms.uDepth, 'value', depth, 0.4, dt);

    // Damp color transition
    const targetColor = LEVEL_COLORS[nodeType] ?? LEVEL_COLORS.galaxy;
    easing.damp(colorRef.current, 'r', targetColor.r, 0.4, dt);
    easing.damp(colorRef.current, 'g', targetColor.g, 0.4, dt);
    easing.damp(colorRef.current, 'b', targetColor.b, 0.4, dt);
    (matRef.current.uniforms.uColor.value as THREE.Color).setRGB(
      colorRef.current.r,
      colorRef.current.g,
      colorRef.current.b,
    );
  });

  return (
    <shaderMaterial
      ref={matRef}
      vertexShader={vertexShader}
      fragmentShader={fragmentShader}
      uniforms={uniforms}
      transparent
      side={THREE.DoubleSide}
      depthWrite={false}
      blending={THREE.AdditiveBlending}
    />
  );
}
