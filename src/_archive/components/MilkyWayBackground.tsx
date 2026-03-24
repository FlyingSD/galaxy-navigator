import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { EXRLoader } from 'three/examples/jsm/loaders/EXRLoader.js';

const loader = new EXRLoader();

export function MilkyWayBackground() {
  const scene = useThree((s) => s.scene);

  useEffect(() => {
    loader.load('/textures/cosmos/milkyway_2020_4k.exr', (texture) => {
      texture.mapping = THREE.EquirectangularReflectionMapping;
      texture.minFilter = THREE.LinearFilter;
      texture.generateMipmaps = false;
      scene.background = texture;
    });

    return () => {
      if (scene.background && scene.background instanceof THREE.Texture) {
        scene.background.dispose();
      }
      scene.background = null;
    };
  }, [scene]);

  return null;
}
