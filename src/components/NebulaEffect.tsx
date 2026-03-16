import { forwardRef, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Effect } from 'postprocessing';
import * as THREE from 'three';
import nebulaFrag from '../shaders/nebula.frag.glsl';

/**
 * Custom postprocessing Effect for volumetric nebula fog.
 * Ray marches through 3D noise to produce emission nebula colors
 * (hydrogen-red, oxygen-cyan, dusty violet).
 *
 * Based on Cosmos Journeyer starmapNebulaFog.glsl (AGPL-3.0)
 */
class NebulaEffectImpl extends Effect {
  constructor() {
    super('NebulaEffect', nebulaFrag, {
      uniforms: new Map<string, THREE.Uniform>([
        ['u_cameraPosition', new THREE.Uniform(new THREE.Vector3())],
        ['u_inverseProjection', new THREE.Uniform(new THREE.Matrix4())],
        ['u_inverseView', new THREE.Uniform(new THREE.Matrix4())],
        ['u_intensity', new THREE.Uniform(0.6)],
        ['u_cellSize', new THREE.Uniform(4000.0)],
        ['u_cellId', new THREE.Uniform(new THREE.Vector3(0, 0, 0))],
        ['u_cellOffset', new THREE.Uniform(new THREE.Vector3(0, 0, 0))],
      ]),
    });
  }
}

interface NebulaProps {
  /** Fog intensity 0..1 (default 0.6) */
  intensity?: number;
  /** Nebula cell size — larger = more spread out (default 4000) */
  cellSize?: number;
}

export const Nebula = forwardRef<Effect, NebulaProps>(function Nebula(
  { intensity = 0.6, cellSize = 4000 },
  ref,
) {
  const effect = useMemo(() => new NebulaEffectImpl(), []);
  const camera = useThree((s) => s.camera);

  useFrame(() => {
    const uniforms = effect.uniforms;
    const pos = uniforms.get('u_cameraPosition')!.value as THREE.Vector3;
    pos.copy(camera.position);

    const invProj = uniforms.get('u_inverseProjection')!.value as THREE.Matrix4;
    invProj.copy(camera.projectionMatrixInverse);

    const invView = uniforms.get('u_inverseView')!.value as THREE.Matrix4;
    invView.copy(camera.matrixWorld);

    uniforms.get('u_intensity')!.value = intensity;
    uniforms.get('u_cellSize')!.value = cellSize;
  });

  return <primitive ref={ref} object={effect} />;
});
