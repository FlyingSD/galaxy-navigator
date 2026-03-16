import { useMemo, useEffect, useRef } from 'react';
import { useLoader, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

import { generateSpaceSkybox } from '../lib/generateSpaceSkybox';

/** Default seed for deterministic nebula generation */
const NEBULA_SEED = 'milky-way-nebulae-v1';
/** Per-face resolution — 512 keeps VRAM reasonable (6 x 512x512 RGBA = ~6 MB) */
const CUBEMAP_RESOLUTION = 512;

/**
 * Sky sphere — Milky Way panorama on inverted sphere, follows camera.
 * Procedural nebula cubemap is applied as scene.background and blends
 * underneath the Milky Way sphere (which has depthWrite/depthTest off).
 */
export function Nebulae() {
  const groupRef = useRef<THREE.Group>(null);
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);

  const milkyWayTex = useLoader(THREE.TextureLoader, '/textures/cosmos/milkyway_4k.jpg');
  // eslint-disable-next-line react-hooks/immutability -- Three.js texture property, not React state
  milkyWayTex.colorSpace = THREE.SRGBColorSpace;

  // Generate procedural nebula cubemap once at mount
  const cubemapRef = useRef<THREE.CubeTexture | null>(null);

  useMemo(() => {
    const cubeTexture = generateSpaceSkybox(NEBULA_SEED, CUBEMAP_RESOLUTION);
    cubemapRef.current = cubeTexture;
    return cubeTexture;
  }, []);

  // Apply cubemap as scene.background via renderer (avoids mutating hook return)
  useEffect(() => {
    const cubeTexture = cubemapRef.current;
    if (!cubeTexture) return;

    const prevBackground = scene.background;
    /* eslint-disable react-hooks/immutability -- Three.js scene property, not React state */
    scene.background = cubeTexture;

    return () => {
      scene.background = prevBackground;
      /* eslint-enable react-hooks/immutability */
      cubeTexture.dispose();
      cubemapRef.current = null;
    };
  }, [scene, gl]);

  const geo = useMemo(() => new THREE.SphereGeometry(1000, 48, 32), []);
  const mat = useMemo(() => {
    return new THREE.MeshBasicMaterial({
      map: milkyWayTex,
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
      toneMapped: false,
      fog: false,
      transparent: true,
      opacity: 0.85,
    });
  }, [milkyWayTex]);

  useEffect(() => {
    return () => {
      geo.dispose();
      mat.dispose();
    };
  }, [geo, mat]);

  useFrame(({ camera }) => {
    if (groupRef.current) {
      groupRef.current.position.copy(camera.position);
    }
  });

  return (
    <group ref={groupRef}>
      <mesh geometry={geo} material={mat} renderOrder={-1000} frustumCulled={false} />
    </group>
  );
}
