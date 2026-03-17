// Per-planet unique 3D noise DataTexture — like the standalone renderer.
// 32×32×32 R8 = 32KB per planet. Sampled with sampler3D in shader.
// Because texture DATA is unique per planet, ALL noise patterns are unique.

import * as THREE from 'three';

/**
 * Generate a unique 3D noise texture for a planet.
 * Uses Math.random() like the standalone renderer — guarantees
 * every planet gets physically different noise data at every mount.
 * @param size - texture dimension (default 32 — matches standalone)
 */
export function generateNoiseTexture3D(size = 32): THREE.Data3DTexture {
  const data = new Uint8Array(size * size * size);
  for (let i = 0; i < data.length; i++) {
    data[i] = (Math.random() * 256) | 0;
  }

  const tex = new THREE.Data3DTexture(data, size, size, size);
  tex.format = THREE.RedFormat;
  tex.type = THREE.UnsignedByteType;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.wrapR = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}
