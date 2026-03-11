import { useMemo, useEffect, useCallback, useRef } from 'react';
import { CameraControls, Text, Billboard } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { constelations } from 'three-starmap/src/data/ConstellationLines.js';
import { stars } from '../core/starPositions';
import { useAppStore } from '../stores/useAppStore';
import { bvToRgb } from '../lib/starColors';

// How large the constellation appears on screen
const FIT_RADIUS = 30;

// Pre-computed background star positions (module-level, avoids Math.random in render)
const BG_STAR_COUNT = 400;
const _bgStarPositions = new Float32Array(BG_STAR_COUNT * 3);
for (let i = 0; i < BG_STAR_COUNT; i++) {
  const theta = Math.random() * Math.PI * 2;
  const phi = Math.acos(2 * Math.random() - 1);
  const r = 150 + Math.random() * 50;
  _bgStarPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
  _bgStarPositions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
  _bgStarPositions[i * 3 + 2] = r * Math.cos(phi);
}

interface ConstellationStar {
  x: number;
  y: number;
  color: THREE.Color;
  mag: number;
  name?: string;
}

interface ConstellationData {
  stars: ConstellationStar[];
  lineVertices: Float32Array;
  nameBg: string;
}

// Build HR → star direction (unit vector from Earth/origin)
const hrToDir = new Map<number, THREE.Vector3>();
const _v = new THREE.Vector3();
for (const star of stars) {
  if (star.hr > 0) {
    _v.set(star.x, star.y, star.z);
    const len = _v.length();
    if (len > 0.01) {
      hrToDir.set(star.hr, _v.clone().divideScalar(len));
    }
  }
}

// Build HR → star data (magnitude, name, color)
const hrToStarData = new Map<number, { mag: number; bv: number; name?: string }>();
for (const star of stars) {
  if (star.hr > 0) {
    hrToStarData.set(star.hr, { mag: star.mag, bv: star.bv, name: star.name });
  }
}

// Bulgarian names
const NAMES_BG: Record<string, string> = {
  Ari: 'Овен',
  Tau: 'Телец',
  Gem: 'Близнаци',
  Cnc: 'Рак',
  Leo: 'Лъв',
  Vir: 'Дева',
  Lib: 'Везни',
  Sco: 'Скорпион',
  Sgr: 'Стрелец',
  Cap: 'Козирог',
  Aqr: 'Водолей',
  Psc: 'Риби',
  Ori: 'Орион',
  UMa: 'Голяма мечка',
  UMi: 'Малка мечка',
  Cas: 'Касиопея',
  Cyg: 'Лебед',
  Aql: 'Орел',
  Lyr: 'Лира',
  And: 'Андромеда',
  Per: 'Персей',
  Peg: 'Пегас',
  Dra: 'Дракон',
  Her: 'Херкулес',
  CMa: 'Голямо куче',
  Cru: 'Южен кръст',
  Cen: 'Кентавър',
};

/**
 * Flatten constellation to 2D: project star directions onto a plane
 * perpendicular to the average viewing direction.
 * This preserves the sky pattern as seen from Earth.
 */
function extractConstellationData(abbr: string): ConstellationData | null {
  // Collect HR numbers from all matching segments
  const segments: number[][] = [];
  for (const [key, data] of Object.entries(constelations)) {
    const base = key.replace(/[12]$/, '');
    if (base === abbr || key === abbr) {
      segments.push(data.stars);
    }
  }
  if (segments.length === 0) return null;

  // Get unique HR numbers that have valid directions
  const allHRs = segments.flat();
  const uniqueHRs = [...new Set(allHRs)].filter((hr) => hrToDir.has(hr));
  if (uniqueHRs.length === 0) return null;

  // Compute average direction (center of constellation on sky)
  const center = new THREE.Vector3();
  for (const hr of uniqueHRs) {
    center.add(hrToDir.get(hr)!);
  }
  center.normalize();

  // Build orthonormal basis on the tangent plane: right (U) and up (V)
  const up = new THREE.Vector3(0, 1, 0);
  if (Math.abs(center.dot(up)) > 0.99) {
    up.set(1, 0, 0); // fallback if center is near pole
  }
  const right = new THREE.Vector3().crossVectors(up, center).normalize();
  const planeUp = new THREE.Vector3().crossVectors(center, right).normalize();

  // Project each star direction onto the tangent plane → 2D coordinates
  const hrToIdx = new Map<number, number>();
  const constellationStars: ConstellationStar[] = [];

  for (const hr of uniqueHRs) {
    const dir = hrToDir.get(hr)!;
    const data = hrToStarData.get(hr);
    if (!data) continue;

    // Project onto tangent plane (negate U to match Earth's inside-sphere view)
    const u = -dir.dot(right);
    const v = dir.dot(planeUp);

    const [r, g, b] = bvToRgb(data.bv);
    const color = new THREE.Color(r / 255, g / 255, b / 255);
    // Boost brightness so stars pop
    color.multiplyScalar(2.5);

    hrToIdx.set(hr, constellationStars.length);
    constellationStars.push({
      x: u,
      y: v,
      color,
      mag: data.mag,
      name: data.name,
    });
  }

  if (constellationStars.length === 0) return null;

  // Center and scale to fit
  let cx = 0,
    cy = 0;
  for (const s of constellationStars) {
    cx += s.x;
    cy += s.y;
  }
  cx /= constellationStars.length;
  cy /= constellationStars.length;

  let maxDist = 0;
  for (const s of constellationStars) {
    const dx = s.x - cx;
    const dy = s.y - cy;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d > maxDist) maxDist = d;
  }

  const scale = maxDist > 0.001 ? FIT_RADIUS / maxDist : 1;
  for (const s of constellationStars) {
    s.x = (s.x - cx) * scale;
    s.y = (s.y - cy) * scale;
  }

  // Build line vertices (2D, z=0)
  const lineVerts: number[] = [];
  for (const segmentHRs of segments) {
    for (let i = 0; i < segmentHRs.length - 1; i++) {
      const ai = hrToIdx.get(segmentHRs[i]);
      const bi = hrToIdx.get(segmentHRs[i + 1]);
      if (ai !== undefined && bi !== undefined) {
        const a = constellationStars[ai];
        const b = constellationStars[bi];
        lineVerts.push(a.x, a.y, 0, b.x, b.y, 0);
      }
    }
  }

  return {
    stars: constellationStars,
    lineVertices: new Float32Array(lineVerts),
    nameBg: NAMES_BG[abbr] ?? abbr,
  };
}

/** Generate a star glow texture using Canvas2D */
function createStarTexture(): THREE.Texture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Radial gradient: bright center → transparent edge
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
  gradient.addColorStop(0.1, 'rgba(255, 255, 255, 0.8)');
  gradient.addColorStop(0.3, 'rgba(200, 220, 255, 0.3)');
  gradient.addColorStop(0.6, 'rgba(150, 180, 255, 0.08)');
  gradient.addColorStop(1, 'rgba(100, 150, 255, 0.0)');

  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

export function ConstellationDetail({ abbr }: { abbr: string }) {
  const data = useMemo(() => extractConstellationData(abbr), [abbr]);
  const controlsRef = useRef<CameraControls>(null);
  const { camera } = useThree();

  // Star glow texture (created once)
  const starTexture = useMemo(() => createStarTexture(), []);

  // Dispose texture on unmount
  useEffect(() => {
    return () => {
      starTexture.dispose();
    };
  }, [starTexture]);

  // Position camera facing the constellation on mount
  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return;
    void controls.setLookAt(0, 0, 70, 0, 0, 0, false);
  }, [abbr]);

  // ESC to exit — warp back to constellation viewing position
  const exitView = useCallback(() => {
    const currentAbbr = useAppStore.getState().viewingConstellation;
    useAppStore.getState().setSceneFading(true);
    setTimeout(() => {
      const store = useAppStore.getState();
      store.setViewingConstellation(null);
      if (currentAbbr) {
        store.setReturnToConstellation(currentAbbr);
      }
    }, 500);
  }, []);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') exitView();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [exitView]);

  if (!data) return null;

  return (
    <>
      {/* Dark background sphere */}
      <mesh>
        <sphereGeometry args={[500, 16, 16]} />
        <meshBasicMaterial color={0x040410} side={THREE.BackSide} />
      </mesh>

      {/* Stars as glowing sprites */}
      {data.stars.map((star, i) => {
        // Brighter stars = bigger sprite
        const spriteSize = Math.max(3, 10 - star.mag * 1.5);

        return (
          <group key={i} position={[star.x, star.y, 0]}>
            {/* Star glow sprite */}
            <sprite scale={[spriteSize, spriteSize, 1]}>
              <spriteMaterial
                map={starTexture}
                color={star.color}
                transparent
                opacity={1}
                depthWrite={false}
                blending={THREE.AdditiveBlending}
                toneMapped={false}
              />
            </sprite>

            {/* Bright core point */}
            <mesh>
              <circleGeometry args={[spriteSize * 0.08, 12]} />
              <meshBasicMaterial color={0xffffff} toneMapped={false} />
            </mesh>

            {/* Star name label */}
            {star.name && (
              <Billboard follow>
                <Text
                  fontSize={1.6}
                  color="#99aacc"
                  anchorX="left"
                  anchorY="bottom"
                  position={[spriteSize * 0.15, spriteSize * 0.15, 0]}
                  outlineWidth={0.04}
                  outlineColor="#000000"
                >
                  {star.name}
                </Text>
              </Billboard>
            )}
          </group>
        );
      })}

      {/* Constellation lines */}
      <ConstellationLinesMesh vertices={data.lineVertices} />

      {/* Subtle background stars */}
      <BackgroundStars />

      {/* Orbit controls */}
      <CameraControls
        ref={controlsRef}
        camera={camera}
        makeDefault
        minDistance={25}
        maxDistance={180}
        smoothTime={0.25}
        draggingSmoothTime={0.08}
      />
    </>
  );
}

function ConstellationLinesMesh({ vertices }: { vertices: Float32Array }) {
  const geometry = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
    return geo;
  }, [vertices]);

  const material = useMemo(
    () =>
      new THREE.LineBasicMaterial({
        color: 0x4477aa,
        transparent: true,
        opacity: 0.5,
      }),
    [],
  );

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  return <lineSegments geometry={geometry} material={material} />;
}

function BackgroundStars() {
  const geometry = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(_bgStarPositions, 3));
    return geo;
  }, []);

  const material = useMemo(
    () =>
      new THREE.PointsMaterial({
        color: 0x667799,
        size: 0.4,
        transparent: true,
        opacity: 0.3,
        depthWrite: false,
      }),
    [],
  );

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  return <points geometry={geometry} material={material} />;
}
