import { useMemo, useEffect, useCallback, useRef } from 'react';
import { Text, Billboard } from '@react-three/drei';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { useAppStore } from '../stores/useAppStore';
import { type StarSystemStar, type Exoplanet } from '../data/starSystems';
import { getAllSystemsCached, type UnifiedSystem } from '../data/exoplanetLoader';
import { bvToRgb } from '../lib/starColors';
import { CameraController } from './CameraController';
import { cameraControlsRef } from '../core/cameraRef';

// Module-level scratch vector — reused in useFrame for world position
const _worldPos = new THREE.Vector3();

// Which exoplanet is being followed (module-level, like Planet.tsx pattern)
let _selectedExoplanet: string | null = null;

// --- Layout constants ---
// Companion stars visible at these distances from the planet host
const CLOSE_COMPANION_DIST = 80; // A/B pairs
const FAR_COMPANION_DIST = 200; // Proxima etc.

// Exoplanet colors by type
const PLANET_COLORS: Record<string, number> = {
  habitable: 0x2e6b9e, // Earth-like blue-green
  gasGiant: 0xc88b3a, // Jupiter-like orange
  rocky: 0x8c8c8c, // Mercury-like gray
  iceGiant: 0x72b5c4, // Neptune-like blue
};

function getPlanetColor(planet: Exoplanet): number {
  if (planet.habitable) return PLANET_COLORS.habitable;
  if (planet.mass > 10) return PLANET_COLORS.iceGiant;
  if (planet.mass > 5) return PLANET_COLORS.gasGiant;
  return PLANET_COLORS.rocky;
}

// Orbit visual distance: log scale so inner planets are spaced out
function visualOrbitRadius(auRadius: number): number {
  return Math.log10(auRadius * 1000 + 1) * 15;
}

/**
 * Pre-compute all visual sizes for a group of planets orbiting the same star.
 * Guarantees:
 *  1. Star mesh < 50% of innermost orbit
 *  2. No planet mesh overlaps with adjacent orbit rings
 *  3. No planet mesh overlaps with the star
 *  4. All planets remain visible (min radius 0.3) and clickable (hit area is 3x)
 */
interface SystemLayout {
  starSize: number;
  glowSize: number;
  planetSizes: Map<string, number>; // planet name → visual radius
}

function computeSystemLayout(starSolarRadii: number, planets: Exoplanet[]): SystemLayout {
  // Sort planets by orbit radius
  const sorted = [...planets]
    .filter((p) => p.orbitRadius > 0)
    .sort((a, b) => a.orbitRadius - b.orbitRadius);

  // Compute visual orbit radii
  const orbitRadii = sorted.map((p) => visualOrbitRadius(p.orbitRadius));

  // Compute gaps between adjacent orbits
  const gaps: number[] = [];
  for (let i = 0; i < orbitRadii.length; i++) {
    const innerEdge = i === 0 ? 0 : orbitRadii[i - 1];
    gaps.push(orbitRadii[i] - innerEdge);
  }

  // Find minimum gap — planet sizes must fit within this
  const minGap = gaps.length > 0 ? Math.min(...gaps) : 30;

  // Max planet radius: 35% of smallest gap (leaves room for orbit line + clearance)
  const maxPlanetR = Math.max(0.3, minGap * 0.35);

  // Compute per-planet sizes (based on Earth radii, capped by maxPlanetR)
  const planetSizes = new Map<string, number>();
  for (const planet of planets) {
    const base = Math.max(0.3, planet.radius * 0.7);
    planetSizes.set(planet.name, Math.min(base, maxPlanetR));
  }

  // Star size: log scale, capped at 50% of innermost orbit
  const starBase = Math.max(1.5, Math.log10(starSolarRadii + 1) * 5 + 1.5);
  const innermost = orbitRadii.length > 0 ? orbitRadii[0] : 30;
  const starSize = Math.min(starBase, innermost * 0.5);
  const glowSize = starSize * 8;

  return { starSize, glowSize, planetSizes };
}

function starColor(bv: number): THREE.Color {
  const [r, g, b] = bvToRgb(bv);
  return new THREE.Color(r, g, b);
}

// --- Glow texture (shared) ---
function createGlowTexture(): THREE.Texture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
  gradient.addColorStop(0.05, 'rgba(255, 255, 255, 0.9)');
  gradient.addColorStop(0.15, 'rgba(255, 250, 240, 0.5)');
  gradient.addColorStop(0.4, 'rgba(200, 220, 255, 0.15)');
  gradient.addColorStop(0.7, 'rgba(150, 180, 255, 0.03)');
  gradient.addColorStop(1, 'rgba(100, 150, 255, 0.0)');

  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

// --- Find the "sun" of this system: the star that hosts the most planets ---
function findPlanetHost(system: UnifiedSystem): StarSystemStar {
  const hostCounts = new Map<string, number>();
  for (const p of system.planets) {
    hostCounts.set(p.hostStar, (hostCounts.get(p.hostStar) ?? 0) + 1);
  }

  let bestStar = system.stars[0];
  let bestCount = 0;
  for (const star of system.stars) {
    const count = hostCounts.get(star.name) ?? 0;
    if (count > bestCount) {
      bestCount = count;
      bestStar = star;
    }
  }
  return bestStar;
}

// --- Main component ---
export function StarDetail({ systemId }: { systemId: string }) {
  // Look up system from loaded cache
  const system = useMemo(() => {
    const all = getAllSystemsCached();
    return all?.find((s) => s.id === systemId) ?? null;
  }, [systemId]);

  const glowTexture = useMemo(() => createGlowTexture(), []);

  // The star at origin is the one with planets (like our Sun)
  const hostStar = useMemo(() => (system ? findPlanetHost(system) : null), [system]);

  // Split planets by host
  const { hostPlanets, companionPlanets } = useMemo(() => {
    if (!system || !hostStar)
      return { hostPlanets: [] as Exoplanet[], companionPlanets: [] as Exoplanet[] };
    return {
      hostPlanets: system.planets.filter((p) => p.hostStar === hostStar.name),
      companionPlanets: system.planets.filter((p) => p.hostStar !== hostStar.name),
    };
  }, [system, hostStar]);

  // Pre-compute all visual sizes for the host system (star + planets)
  const hostLayout = useMemo(
    () => computeSystemLayout(hostStar?.radius ?? 1, hostPlanets),
    [hostStar, hostPlanets],
  );

  // Companion stars positioned around the host
  const companions = useMemo(() => {
    if (!system || !hostStar) return [];
    return system.stars
      .filter((s) => s.name !== hostStar.name)
      .map((star, i) => {
        const isFar = star.orbitRadius !== null && star.orbitRadius >= 100;
        const dist = isFar ? FAR_COMPANION_DIST : CLOSE_COMPANION_DIST;
        const angle = ((i + 1) / system.stars.length) * Math.PI * 2;
        // Pre-compute layout for this companion's planets
        const compPlanets = system.planets.filter((p) => p.hostStar === star.name);
        const layout = computeSystemLayout(star.radius, compPlanets);
        return {
          star,
          position: [Math.cos(angle) * dist, 0, Math.sin(angle) * dist] as [number, number, number],
          isFar,
          layout,
        };
      });
  }, [system, hostStar]);

  useEffect(() => {
    return () => {
      glowTexture.dispose();
    };
  }, [glowTexture]);

  // Camera starts tight — orbit radius ~17 units, close enough to "look around"
  useEffect(() => {
    if (cameraControlsRef) {
      void cameraControlsRef.setLookAt(0, 6, 16, 0, 0, 0, false);
    }
  }, [systemId]);

  // ESC = exit star system (only fires when CameraController didn't consume it)
  // CameraController uses stopImmediatePropagation when it handles ESC for planet deselect etc.
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;

      // If an exoplanet is selected, CameraController handles deselect first
      // This handler only fires after CameraController propagates (camera is idle)
      useAppStore.getState().setSceneFading(true);
      setTimeout(() => {
        useAppStore.getState().setViewingStar(null);
        useAppStore.getState().setSceneFading(false);
      }, 500);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  if (!system || !hostStar) return null;

  return (
    <>
      {/* SpaceBackdrop is in Scene dispatcher (SolarSystem.tsx) — always mounted, never recreated */}

      {/* Ambient light (low — planets lit primarily by host star) */}
      <ambientLight intensity={0.08} />

      {/* === HOST STAR at origin (like our Sun) === */}
      <HostStarMesh star={hostStar} glowTexture={glowTexture} layout={hostLayout} />

      {/* === PLANETS orbiting host star (like our planets) === */}
      {hostPlanets.map((planet) => (
        <ExoplanetMesh
          key={planet.name}
          planet={planet}
          hostPosition={[0, 0, 0]}
          visualSize={hostLayout.planetSizes.get(planet.name) ?? 0.8}
        />
      ))}

      {/* === COMPANION STARS in the sky === */}
      {companions.map((c) => (
        <CompanionStarMesh
          key={c.star.name}
          star={c.star}
          position={c.position}
          glowTexture={glowTexture}
          isFar={c.isFar}
          layout={c.layout}
        />
      ))}

      {/* Planets orbiting companion stars */}
      {companionPlanets.map((planet) => {
        const comp = companions.find((c) => c.star.name === planet.hostStar);
        if (!comp) return null;
        return (
          <ExoplanetMesh
            key={planet.name}
            planet={planet}
            hostPosition={comp.position}
            visualSize={comp.layout.planetSizes.get(planet.name) ?? 0.8}
          />
        );
      })}

      {/* System name */}
      <Billboard follow position={[0, 35, 0]}>
        <Text
          fontSize={2.5}
          color="#aabbdd"
          anchorX="center"
          outlineWidth={0.05}
          outlineColor="#000"
        >
          {system.nameBg ?? system.name}
        </Text>
      </Billboard>
      <Billboard follow position={[0, 31, 0]}>
        <Text
          fontSize={0.9}
          color="#667788"
          anchorX="center"
          outlineWidth={0.02}
          outlineColor="#000"
        >
          {system.distanceLy !== null
            ? `${system.distanceLy.toFixed(2)} светлинни години от Слънцето`
            : 'Разстояние неизвестно'}
        </Text>
      </Billboard>
      <Billboard follow position={[0, 28, 0]}>
        <Text
          fontSize={0.7}
          color="#556677"
          anchorX="center"
          outlineWidth={0.02}
          outlineColor="#000"
        >
          {system.planetCount} планет{system.planetCount === 1 ? 'а' : 'и'}
          {system.hasHabitable ? ' · има обитаеми кандидати' : ''}
        </Text>
      </Billboard>

      {/* Description (only for curated systems) */}
      {system.description && (
        <Billboard follow position={[0, -20, 0]}>
          <Text
            fontSize={0.7}
            color="#667788"
            anchorX="center"
            maxWidth={60}
            textAlign="center"
            outlineWidth={0.02}
            outlineColor="#000"
          >
            {system.description}
          </Text>
        </Billboard>
      )}

      {/* Same CameraController as main scene */}
      <CameraController />
    </>
  );
}

// === HOST STAR — the "Sun" of this system ===
function HostStarMesh({
  star,
  glowTexture,
  layout,
}: {
  star: StarSystemStar;
  glowTexture: THREE.Texture;
  layout: SystemLayout;
}) {
  const meshRef = useRef<THREE.Mesh>(null!);
  const color = useMemo(() => starColor(star.bv), [star.bv]);

  const meshSize = layout.starSize;
  const glowSize = layout.glowSize;

  useFrame(() => {
    if (meshRef.current) {
      meshRef.current.rotation.y += 0.002;
    }
  });

  return (
    <group>
      {/* Star lighting for planets — same pattern as Sun.tsx */}
      <pointLight color={color} intensity={200} distance={200} decay={1} />
      <pointLight color={color} intensity={50} distance={100} decay={2} />

      {/* Star mesh */}
      <mesh ref={meshRef}>
        <sphereGeometry args={[meshSize, 32, 32]} />
        <meshBasicMaterial color={color} toneMapped={false} />
      </mesh>

      {/* Glow */}
      <sprite scale={[glowSize, glowSize, 1]}>
        <spriteMaterial
          map={glowTexture}
          color={color}
          transparent
          opacity={0.9}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
        />
      </sprite>

      {/* Label */}
      <Billboard follow>
        <Text
          fontSize={1.2}
          color="#ccddee"
          anchorX="center"
          anchorY="bottom"
          position={[0, meshSize + 2.5, 0]}
          outlineWidth={0.03}
          outlineColor="#000000"
        >
          {star.nameBg}
        </Text>
        <Text
          fontSize={0.5}
          color="#889"
          anchorX="center"
          position={[0, meshSize + 1.2, 0]}
          outlineWidth={0.02}
          outlineColor="#000000"
        >
          {star.type} · {star.temperature.toLocaleString()} K · {star.mass}M☉
        </Text>
      </Billboard>
    </group>
  );
}

// === COMPANION STARS — visible in the sky ===
function CompanionStarMesh({
  star,
  position,
  glowTexture,
  isFar,
  layout,
}: {
  star: StarSystemStar;
  position: [number, number, number];
  glowTexture: THREE.Texture;
  isFar: boolean;
  layout: SystemLayout;
}) {
  const meshRef = useRef<THREE.Mesh>(null!);
  const color = useMemo(() => starColor(star.bv), [star.bv]);
  // Use layout-computed size, with fallback for companions with no planets
  const baseSize = isFar
    ? Math.max(0.4, Math.log10(star.radius + 1) * 3 + 0.3)
    : Math.max(0.8, Math.log10(star.radius + 1) * 4 + 0.5);
  const meshSize = layout.starSize > 0 ? Math.min(baseSize, layout.starSize) : baseSize;
  const glowSize = meshSize * 8;

  useFrame(() => {
    if (meshRef.current) {
      meshRef.current.rotation.y += 0.003;
    }
  });

  return (
    <group position={position}>
      <mesh ref={meshRef}>
        <sphereGeometry args={[meshSize, 32, 32]} />
        <meshBasicMaterial color={color} toneMapped={false} />
      </mesh>

      <sprite scale={[glowSize, glowSize, 1]}>
        <spriteMaterial
          map={glowTexture}
          color={color}
          transparent
          opacity={0.8}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
        />
      </sprite>

      {/* Light from companion illuminates too */}
      <pointLight color={color} intensity={star.mass * 30} distance={150} decay={2} />

      <Billboard follow>
        <Text
          fontSize={isFar ? 0.7 : 0.9}
          color="#ccddee"
          anchorX="center"
          anchorY="bottom"
          position={[0, meshSize + 2, 0]}
          outlineWidth={0.03}
          outlineColor="#000000"
        >
          {star.nameBg}
        </Text>
        <Text
          fontSize={0.4}
          color="#889"
          anchorX="center"
          position={[0, meshSize + 0.8, 0]}
          outlineWidth={0.02}
          outlineColor="#000000"
        >
          {star.type} · {star.temperature.toLocaleString()} K
        </Text>
        {isFar && star.orbitRadius && (
          <Text
            fontSize={0.3}
            color="#ff6644"
            anchorX="center"
            position={[0, meshSize + 0.2, 0]}
            outlineWidth={0.02}
            outlineColor="#000000"
          >
            {star.orbitRadius.toLocaleString()} AU далеч
          </Text>
        )}
      </Billboard>
    </group>
  );
}

// === EXOPLANET — orbiting, lit, interactive (like Planet.tsx) ===
function ExoplanetMesh({
  planet,
  hostPosition,
  visualSize,
}: {
  planet: Exoplanet;
  hostPosition: [number, number, number];
  visualSize: number;
}) {
  const groupRef = useRef<THREE.Group>(null!);
  const meshRef = useRef<THREE.Mesh>(null!);
  const hoveredRef = useRef(false);

  const size = visualSize;
  const orbitRadius = visualOrbitRadius(planet.orbitRadius);
  const color = getPlanetColor(planet);

  // Amplified orbital inclination for visual effect.
  // Real transit inclinations are ~89-90° (nearly edge-on) → offset from 90 is tiny.
  // We amplify the differences between planets so you see 3D structure,
  // while preserving which planet tilts more than another.
  // Amplification: real offset * 30, then add a base ±5° spread per planet index.
  const inclination = useMemo(() => {
    if (planet.inclination !== null) {
      const realOffset = planet.inclination - 90; // typically -0.3 to +0.3 degrees
      const amplified = realOffset * 30; // now -9 to +9 degrees
      return (amplified * Math.PI) / 180;
    }
    // Fallback: deterministic spread based on planet name
    let hash = 0;
    for (let i = 0; i < planet.name.length; i++) {
      hash = (hash * 31 + planet.name.charCodeAt(i)) | 0;
    }
    // ±8 degrees
    return (((hash % 160) - 80) / 80) * 0.14;
  }, [planet.name, planet.inclination]);

  // Use real longitude of pericenter as initial angle, else deterministic spread
  const initialAngle = useMemo(() => {
    if (planet.longPericenter !== null) {
      return (planet.longPericenter * Math.PI) / 180;
    }
    let hash = 0;
    for (let i = 0; i < planet.name.length; i++) {
      hash = (hash * 17 + planet.name.charCodeAt(i)) | 0;
    }
    return ((hash % 1000) / 1000) * Math.PI * 2;
  }, [planet.name, planet.longPericenter]);

  // Amplified eccentricity for visual effect.
  // Real values are often 0.001-0.05 → barely visible ellipse.
  // We boost small eccentricities so orbits look distinct, cap at 0.6 for stability.
  const eccentricity = useMemo(() => {
    const real = planet.eccentricity ?? 0;
    if (real > 0.15) return Math.min(real, 0.6); // already visually elliptical
    // Boost small values: 0.005 → ~0.08, 0.05 → ~0.18
    return Math.min(real * 3 + 0.03, 0.6);
  }, [planet.eccentricity]);

  // Orbit speed: shorter period = faster, capped so camera can follow smoothly
  const orbitSpeed = useMemo(() => {
    const raw = 1.0 / Math.max(planet.orbitPeriod, 1);
    return Math.min(raw, 0.003);
  }, [planet.orbitPeriod]);

  useFrame(({ clock }) => {
    if (!groupRef.current) return;
    const t = clock.getElapsedTime();
    const meanAnomaly = initialAngle + t * orbitSpeed * 1.5;

    // Elliptical orbit: approximate eccentric anomaly (1 Newton-Raphson iteration)
    let E = meanAnomaly;
    E = meanAnomaly + eccentricity * Math.sin(E); // good enough for e < 0.9

    // True anomaly → position on ellipse
    const cosE = Math.cos(E);
    const sinE = Math.sin(E);
    const x = orbitRadius * (cosE - eccentricity);
    const z = orbitRadius * Math.sqrt(1 - eccentricity * eccentricity) * sinE;

    // Apply orbital inclination (rotate around X axis)
    groupRef.current.position.x = hostPosition[0] + x;
    groupRef.current.position.z = hostPosition[2] + z * Math.cos(inclination);
    groupRef.current.position.y = z * Math.sin(inclination);

    if (meshRef.current) {
      meshRef.current.rotation.y += 0.008;
    }

    // When this planet is selected, write world position every frame so camera follows
    if (_selectedExoplanet === planet.name) {
      // Check if cameraTarget was cleared (ESC pressed) → deselect
      const store = useAppStore.getState();
      if (!store.cameraTarget) {
        _selectedExoplanet = null;
        return;
      }
      groupRef.current.getWorldPosition(_worldPos);
      store.setCameraTarget(_worldPos, size);
    }
  });

  // Click → select this planet, camera will follow via setCameraTarget
  const handleClick = useCallback(
    (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      if (!groupRef.current) return;

      // Set selection — useFrame will continuously write setCameraTarget
      _selectedExoplanet = planet.name;

      // Initial camera target so CameraController starts following immediately
      groupRef.current.getWorldPosition(_worldPos);
      useAppStore.getState().setCameraTarget(_worldPos, size);
    },
    [planet.name, size],
  );

  const handlePointerOver = useCallback((_e: ThreeEvent<PointerEvent>) => {
    hoveredRef.current = true;
    document.body.style.cursor = 'pointer';
    // Apply emissive to the visible mesh
    if (meshRef.current) {
      const mat = meshRef.current.material as THREE.MeshLambertMaterial;
      mat.emissive.set('#334');
      mat.emissiveIntensity = 0.3;
    }
  }, []);

  const handlePointerOut = useCallback((_e: ThreeEvent<PointerEvent>) => {
    hoveredRef.current = false;
    document.body.style.cursor = 'default';
    if (meshRef.current) {
      const mat = meshRef.current.material as THREE.MeshLambertMaterial;
      mat.emissive.set('#000');
      mat.emissiveIntensity = 0;
    }
  }, []);

  return (
    <>
      {/* Orbit ring — elliptical with inclination */}
      <OrbitRing
        radius={orbitRadius}
        center={[hostPosition[0], hostPosition[2]]}
        color={planet.habitable ? 0x4488aa : 0x445566}
        eccentricity={eccentricity}
        inclination={inclination}
      />

      <group ref={groupRef}>
        {/* Invisible hit area — 3x planet size for easy clicking */}
        <mesh
          onClick={handleClick}
          onPointerOver={handlePointerOver}
          onPointerOut={handlePointerOut}
        >
          <sphereGeometry args={[size * 3, 8, 8]} />
          <meshBasicMaterial visible={false} />
        </mesh>

        {/* Visible planet */}
        <mesh ref={meshRef} rotation={[inclination, 0, 0]}>
          <sphereGeometry args={[size, 24, 24]} />
          <meshLambertMaterial color={color} />
        </mesh>

        {/* Always-visible label */}
        <Billboard follow>
          <Text
            fontSize={0.6}
            color={planet.confirmed ? '#c8d4e8' : '#887766'}
            anchorX="center"
            anchorY="bottom"
            position={[0, size + 1, 0]}
            outlineWidth={0.02}
            outlineColor="#000000"
          >
            {planet.nameBg}
            {planet.habitable ? ' 🌍' : ''}
            {!planet.confirmed ? ' (?)' : ''}
          </Text>
          <Text
            fontSize={0.3}
            color="#667"
            anchorX="center"
            position={[0, size + 0.4, 0]}
            outlineWidth={0.01}
            outlineColor="#000000"
          >
            {planet.mass}M⊕ · {planet.orbitRadius} AU · {planet.orbitPeriod}d
          </Text>
        </Billboard>
      </group>
    </>
  );
}

// === ORBIT RING (elliptical with inclination) ===
function OrbitRing({
  radius,
  center = [0, 0],
  color = 0x445566,
  eccentricity = 0,
  inclination = 0,
}: {
  radius: number;
  center?: [number, number];
  color?: number;
  eccentricity?: number;
  inclination?: number;
}) {
  const geometry = useMemo(() => {
    const points: THREE.Vector3[] = [];
    const semiMinor = radius * Math.sqrt(1 - eccentricity * eccentricity);
    for (let i = 0; i <= 128; i++) {
      const angle = (i / 128) * Math.PI * 2;
      const x = center[0] + (Math.cos(angle) - eccentricity) * radius;
      const zFlat = center[1] + Math.sin(angle) * semiMinor;
      // Apply inclination
      const z = zFlat * Math.cos(inclination);
      const y = zFlat * Math.sin(inclination);
      points.push(new THREE.Vector3(x, y, z));
    }
    return new THREE.BufferGeometry().setFromPoints(points);
  }, [radius, center, eccentricity, inclination]);

  const material = useMemo(
    () =>
      new THREE.LineBasicMaterial({
        color,
        transparent: true,
        opacity: 0.3,
      }),
    [color],
  );

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  return <lineLoop geometry={geometry} material={material} />;
}
