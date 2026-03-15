import { useRef, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { SUN_DATA } from '../data/planets';
import { useDisposeAll } from '../hooks/useDispose';
import vertexShader from '../shaders/sun.vert.glsl';
import fragmentShader from '../shaders/sun.frag.glsl';

/**
 * Generate a procedural noise LUT texture for the star plasma effect.
 * 256x256, layered value noise — computed once at module level.
 */
function createStarLUT(): THREE.DataTexture {
  const size = 1024;
  const data = new Uint8Array(size * size * 4);

  // Random grid for value noise (pre-computed)
  const grid = new Float32Array(size * size);
  for (let i = 0; i < grid.length; i++) {
    grid[i] = Math.random();
  }

  function sampleGrid(ix: number, iy: number): number {
    return grid[(iy & (size - 1)) * size + (ix & (size - 1))];
  }

  function valueNoise(fx: number, fy: number): number {
    const ix = Math.floor(fx);
    const iy = Math.floor(fy);
    const tx = fx - ix;
    const ty = fy - iy;
    // Smoothstep
    const sx = tx * tx * (3 - 2 * tx);
    const sy = ty * ty * (3 - 2 * ty);
    const a = sampleGrid(ix, iy);
    const b = sampleGrid(ix + 1, iy);
    const c = sampleGrid(ix, iy + 1);
    const d = sampleGrid(ix + 1, iy + 1);
    return a * (1 - sx) * (1 - sy) + b * sx * (1 - sy) + c * (1 - sx) * sy + d * sx * sy;
  }

  // FBM with high contrast
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let v = 0;
      v += valueNoise(x * 0.03, y * 0.03) * 0.4; // large blobs
      v += valueNoise(x * 0.08, y * 0.08) * 0.3; // medium detail
      v += valueNoise(x * 0.2, y * 0.2) * 0.2; // fine detail
      v += valueNoise(x * 0.5, y * 0.5) * 0.1; // micro detail

      // Boost contrast — push values toward 0 and 1
      v = v * 1.5 - 0.25;
      v = Math.max(0, Math.min(1, v));
      v = v * v; // square for more dark regions (granulation)

      const byte = Math.floor(v * 255);
      const i = (y * size + x) * 4;
      data[i] = byte;
      data[i + 1] = byte;
      data[i + 2] = byte;
      data[i + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

// Pre-compute LUT at module level — zero GC in render
const starLUT = createStarLUT();

export function Sun() {
  const meshRef = useRef<THREE.Mesh>(null!);

  const geometry = useMemo(() => new THREE.SphereGeometry(SUN_DATA.radius, 48, 48), []);

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          starColor: { value: new THREE.Color(1.0, 0.72, 0.075) }, // warm yellow-orange
          time: { value: 0 },
          lut: { value: starLUT },
        },
        vertexShader,
        fragmentShader,
      }),
    [],
  );

  useDisposeAll([geometry, material]);

  useFrame((_, dt) => {
    const mat = meshRef.current?.material as THREE.ShaderMaterial | undefined;
    if (mat) mat.uniforms.time.value += dt;
  });

  return (
    <group>
      {/* Sun lighting for planets */}
      <pointLight color="#FDB813" intensity={500} distance={600} decay={1.2} />
      <pointLight color="#ff8800" intensity={100} distance={400} decay={1.5} />

      {/* Procedural star mesh */}
      <mesh ref={meshRef} geometry={geometry} material={material} />
    </group>
  );
}
