import { useRef, useMemo } from 'react';
import { useFrame, useLoader } from '@react-three/fiber';
import * as THREE from 'three';

import { SPACECRAFT } from './Satellites';
import { PLANETS, orbitSpeedFromPeriod } from '../data/planets';
import atlasMapping from '../../public/textures/spacecraft/spacecraft-atlas.json';

// Only orbiting spacecraft shown as sprites
const ORBITING = SPACECRAFT.filter((s) => s.orbiting !== false);

// Pre-build planet lookup
const _planetByName = new Map(PLANETS.map((p) => [p.name, p]));

// Atlas: 8 cols × 8 rows
const ATLAS_COLS = 8;
const ATLAS_ROWS = 8;
const SPRITE_SIZE = 0.15;

// Module-level scratch
const _dummy = new THREE.Object3D();

/**
 * SpacecraftSprites — InstancedMesh with custom atlas UV shader.
 * 1 draw call for all orbiting spacecraft.
 */
export function SpacecraftSprites() {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const count = ORBITING.length;

  const atlas = useLoader(THREE.TextureLoader, '/textures/spacecraft/spacecraft-atlas.png');

  const { geo, mat } = useMemo(() => {
    // Quad geometry
    const g = new THREE.PlaneGeometry(SPRITE_SIZE, SPRITE_SIZE);

    // Per-instance UV offset (col, row)
    const offsets = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      const name = ORBITING[i].model.split('/').pop()!.replace('.glb', '');
      const entry = (atlasMapping as Record<string, { col: number; row: number }>)[name];
      offsets[i * 2] = entry?.col ?? 0;
      offsets[i * 2 + 1] = entry?.row ?? 0;
    }
    g.setAttribute('uvOffset', new THREE.InstancedBufferAttribute(offsets, 2));

    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        atlas: { value: atlas },
        cols: { value: ATLAS_COLS },
        rows: { value: ATLAS_ROWS },
      },
      vertexShader: `
        attribute vec2 uvOffset;
        varying vec2 vAtlasUV;

        void main() {
          // Compute atlas UV from base uv + per-instance offset
          vAtlasUV = vec2(
            (uvOffset.x + uv.x) / ${ATLAS_COLS}.0,
            1.0 - (uvOffset.y + 1.0 - uv.y) / ${ATLAS_ROWS}.0
          );

          // Billboard: extract position from instance matrix, add vertex offset in view space
          mat4 mv = modelViewMatrix * instanceMatrix;
          vec4 center = mv * vec4(0.0, 0.0, 0.0, 1.0);
          center.xy += position.xy;
          gl_Position = projectionMatrix * center;
        }
      `,
      fragmentShader: `
        uniform sampler2D atlas;
        varying vec2 vAtlasUV;

        void main() {
          vec4 c = texture2D(atlas, vAtlasUV);
          if (c.a < 0.05) discard;
          gl_FragColor = c;
        }
      `,
    });

    return { geo: g, mat: m };
  }, [atlas, count]);

  // No click on sprites — selection happens from POI/nav panel

  // Position all instances
  useFrame(({ clock }) => {
    if (!meshRef.current) return;
    const t = clock.getElapsedTime();

    for (let i = 0; i < count; i++) {
      const data = ORBITING[i];

      // Parent position
      let px = 0, pz = 0;
      if (data.parentBody !== 'Sun') {
        const planet = _planetByName.get(data.parentBody);
        if (planet) {
          const speed = orbitSpeedFromPeriod(planet.orbitalPeriodDays);
          const M0 = (planet.meanAnomalyDeg * Math.PI) / 180;
          const a = M0 + speed * t;
          px = Math.cos(a) * planet.distance;
          pz = Math.sin(a) * planet.distance;
        }
      }

      const angle = t * data.orbitSpeed;
      const cosT = Math.cos(data.orbitTilt);
      const sinT = Math.sin(data.orbitTilt);

      _dummy.position.set(
        px + Math.cos(angle) * data.orbitRadius,
        Math.sin(angle) * data.orbitRadius * sinT,
        pz + Math.sin(angle) * data.orbitRadius * cosT,
      );
      _dummy.scale.setScalar(1);
      _dummy.updateMatrix();
      meshRef.current.setMatrixAt(i, _dummy.matrix);
    }
    meshRef.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh
      ref={meshRef}
      args={[geo, mat, count]}
      frustumCulled={false}
      raycast={() => {}} /* disable raycasting — selection via POI panel */
    />
  );
}
