import { useMemo, useEffect } from 'react';
import * as THREE from 'three';
import { galaxyUniforms } from '../core/galaxyRefs';
import vertexShader from '../shaders/star.vert.glsl';
import fragmentShader from '../shaders/star.frag.glsl';

/**
 * Procedural galactic disk — 2M stars following Milky Way density distribution.
 * Fills the gaps between real Gaia/HYG stars so space never feels empty.
 * Exponential disk profile: dense near center, sparse at edges.
 * All data computed at module level — zero GC in render.
 */

const STAR_COUNT = 5_000_000;
const DISK_RADIUS = 12000; // max extent in world units
const DISK_THIN_HEIGHT = 400; // thin disk σ
const DISK_THICK_HEIGHT = 1200; // thick disk σ
const DISK_SCALE_LENGTH = 4000; // exponential falloff radius
const BULGE_RADIUS = 1000; // central bulge
const BULGE_FRACTION = 0.05; // 5% of stars in bulge
const HALO_FRACTION = 0.30; // 30% in spherical halo (stars everywhere)
const HALO_RADIUS = 15000; // halo extends well beyond disk

// Deterministic seeded random — same galaxy every session
function seededRandom(seed: number): number {
  const x = Math.sin(seed * 127.1 + seed * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

// Box-Muller for Gaussian distribution
function gaussian(seed1: number, seed2: number, sigma: number): number {
  const u1 = Math.max(0.0001, seededRandom(seed1));
  const u2 = seededRandom(seed2);
  return sigma * Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

// Pre-compute all star data at module level
const positions = new Float32Array(STAR_COUNT * 3);
const sizes = new Float32Array(STAR_COUNT);
const colors = new Float32Array(STAR_COUNT * 3);

for (let i = 0; i < STAR_COUNT; i++) {
  const s = i * 7 + 42; // seed offset to avoid overlap with AmbientStars

  let x: number, y: number, z: number;

  const typeRoll = seededRandom(s);

  if (typeRoll < BULGE_FRACTION) {
    // Central bulge — spherical Gaussian
    x = gaussian(s + 1, s + 2, BULGE_RADIUS * 0.4);
    y = gaussian(s + 3, s + 4, BULGE_RADIUS * 0.3);
    z = gaussian(s + 5, s + 6, BULGE_RADIUS * 0.4);
  } else if (typeRoll < BULGE_FRACTION + HALO_FRACTION) {
    // Spherical halo — stars in all directions, ensures space never feels empty
    const u1 = seededRandom(s + 40);
    const r = HALO_RADIUS * Math.pow(u1, 1 / 3); // uniform volume distribution
    const theta = seededRandom(s + 41) * Math.PI * 2;
    const phi = Math.acos(2 * seededRandom(s + 42) - 1);
    x = r * Math.sin(phi) * Math.cos(theta);
    y = r * Math.sin(phi) * Math.sin(theta);
    z = r * Math.cos(phi);
  } else {
    // Disk — exponential radial profile + Gaussian height
    // Inverse CDF for exponential: r = -λ * ln(1 - u)
    const u = seededRandom(s + 10);
    const r = -DISK_SCALE_LENGTH * Math.log(1 - u * 0.95); // cap at 95% to avoid extreme outliers
    const angle = seededRandom(s + 11) * Math.PI * 2;

    // Add spiral arm perturbation for visual interest
    const armCount = 4;
    const armPhase = Math.floor(seededRandom(s + 12) * armCount) * (Math.PI * 2 / armCount);
    const spiralAngle = armPhase + Math.log(r + 1) * 0.5;
    const armStrength = 0.3 * Math.exp(-r / (DISK_SCALE_LENGTH * 2));
    const finalAngle = angle + armStrength * Math.sin(angle * armCount - spiralAngle);

    x = Math.cos(finalAngle) * r;
    z = Math.sin(finalAngle) * r;

    // Height: 80% thin disk, 20% thick disk
    const heightSigma = seededRandom(s + 13) < 0.8 ? DISK_THIN_HEIGHT : DISK_THICK_HEIGHT;
    y = gaussian(s + 14, s + 15, heightSigma);

    // Clamp to disk radius
    const dist2d = Math.sqrt(x * x + z * z);
    if (dist2d > DISK_RADIUS) {
      const scale = DISK_RADIUS / dist2d;
      x *= scale;
      z *= scale;
    }
  }

  positions[i * 3] = x;
  positions[i * 3 + 1] = y;
  positions[i * 3 + 2] = z;

  // Size: mostly tiny (0.3-1.0), few brighter (1-3)
  const magRand = seededRandom(s + 20);
  sizes[i] = magRand < 0.85 ? 0.3 + magRand * 0.8 : 1.0 + magRand * 2.0;

  // Color: follow stellar population (mostly warm for disk)
  const colorRand = seededRandom(s + 30);
  if (colorRand < 0.05) {
    // Hot blue-white (O/B stars, 5%)
    colors[i * 3] = 0.7;
    colors[i * 3 + 1] = 0.8;
    colors[i * 3 + 2] = 1.0;
  } else if (colorRand < 0.15) {
    // White (A stars, 10%)
    colors[i * 3] = 0.9;
    colors[i * 3 + 1] = 0.9;
    colors[i * 3 + 2] = 1.0;
  } else if (colorRand < 0.35) {
    // Yellow-white (F/G stars, 20%)
    colors[i * 3] = 1.0;
    colors[i * 3 + 1] = 0.9;
    colors[i * 3 + 2] = 0.7;
  } else if (colorRand < 0.65) {
    // Orange (K stars, 30%)
    colors[i * 3] = 1.0;
    colors[i * 3 + 1] = 0.7;
    colors[i * 3 + 2] = 0.5;
  } else {
    // Red (M stars, 35% — most common)
    colors[i * 3] = 1.0;
    colors[i * 3 + 1] = 0.5 + seededRandom(s + 31) * 0.2;
    colors[i * 3 + 2] = 0.3 + seededRandom(s + 32) * 0.2;
  }
}

export function ProceduralGalaxy() {
  const geometry = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return geo;
  }, []);

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          u_opacity: galaxyUniforms.starOpacity,
        },
        vertexShader,
        fragmentShader,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthTest: true,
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
