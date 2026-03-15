import { useMemo, useEffect, useCallback, useRef } from 'react';
import { Text, Billboard } from '@react-three/drei';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { useAppStore } from '../stores/useAppStore';
import { type StarSystemStar, type Exoplanet } from '../data/starSystems';
import { getAllSystemsCached, type UnifiedSystem } from '../data/exoplanetLoader';
import { bvToRgb } from '../lib/starColors';
import { getPlanetVisualProfile, type PlanetVisualProfile } from '../lib/planetClassifier';
import { spectralDescription } from '../lib/stellarPhysics';
import { worldOffset, cameraQuat, dragState, DRAG_THRESHOLD } from '../core/floatingOrigin';

// GLSL shaders (CosmosJourneyer, AGPLv3, adapted for Three.js)
import gasPlanetVert from '../shaders/gasPlanet.vert.glsl';
import gasPlanetFrag from '../shaders/gasPlanet.frag.glsl';
import rockyPlanetVert from '../shaders/rockyPlanet.vert.glsl';
import rockyPlanetFrag from '../shaders/rockyPlanet.frag.glsl';

// Module-level scratch vector — reused in useFrame for world position
const _worldPos = new THREE.Vector3();

// Which exoplanet is being followed (module-level, like Planet.tsx pattern)
let _selectedExoplanet: string | null = null;

// --- Layout constants ---
// Companion stars visible at these distances from the planet host
const CLOSE_COMPANION_DIST = 80; // A/B pairs
const FAR_COMPANION_DIST = 200; // Proxima etc.

// Orbit visual distance: log scale so inner planets are spaced out
function visualOrbitRadius(auRadius: number): number {
  return Math.log10(auRadius * 1000 + 1) * 15;
}

/**
 * Pre-compute visual orbit radii AND planet sizes for a group of planets.
 * Enforces minimum spacing so planets are always visible and non-overlapping.
 */
interface SystemLayout {
  starSize: number;
  glowSize: number;
  planetSizes: Map<string, number>;
  orbitRadii: Map<string, number>;
}

const MIN_ORBIT_GAP = 4; // minimum visual units between adjacent orbits
const MIN_PLANET_R = 0.8; // minimum planet visual radius
const STAR_ZONE = 6; // minimum distance from center to first orbit

function computeSystemLayout(starSolarRadii: number, planets: Exoplanet[]): SystemLayout {
  const sorted = [...planets]
    .filter((p) => p.orbitRadius > 0)
    .sort((a, b) => a.orbitRadius - b.orbitRadius);

  // Step 1: Compute orbit radii with enforced minimum spacing
  const orbitRadii = new Map<string, number>();
  let prevOrbit = 0;
  for (const planet of sorted) {
    const raw = visualOrbitRadius(planet.orbitRadius);
    const minAllowed = Math.max(prevOrbit + MIN_ORBIT_GAP, STAR_ZONE);
    const adjusted = Math.max(raw, minAllowed);
    orbitRadii.set(planet.name, adjusted);
    prevOrbit = adjusted;
  }

  // Step 2: Find actual minimum gap (guaranteed >= MIN_ORBIT_GAP)
  const adjustedRadii = sorted.map((p) => orbitRadii.get(p.name)!);
  let minGap = MIN_ORBIT_GAP;
  for (let i = 0; i < adjustedRadii.length; i++) {
    const innerEdge = i === 0 ? 0 : adjustedRadii[i - 1];
    const gap = adjustedRadii[i] - innerEdge;
    if (gap < minGap) minGap = gap;
  }

  // Step 3: Planet sizes — capped at 35% of smallest gap
  const maxPlanetR = Math.max(MIN_PLANET_R, minGap * 0.35);
  const planetSizes = new Map<string, number>();
  for (const planet of planets) {
    const base = Math.max(MIN_PLANET_R, planet.radius * 0.7);
    planetSizes.set(planet.name, Math.min(base, maxPlanetR));
  }

  // Step 4: Star size — log scale, capped at 50% of innermost orbit
  const starBase = Math.max(1.5, Math.log10(starSolarRadii + 1) * 5 + 1.5);
  const innermost = adjustedRadii.length > 0 ? adjustedRadii[0] : 30;
  const starSize = Math.min(starBase, innermost * 0.5);
  // Glow proportional to star but capped — prevents screen-filling bloom for solo stars
  const glowSize = Math.min(starSize * 8, 40);

  return { starSize, glowSize, planetSizes, orbitRadii };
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
        const isFar = star.orbitRadius != null && star.orbitRadius >= 100;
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

  // Camera position: far enough to see all orbits
  // Outermost orbit can be ~60 units, so camera at ~80 gives comfortable FOV coverage
  const maxOrbit = useMemo(() => {
    let max = 30;
    hostLayout.orbitRadii.forEach((r) => {
      if (r > max) max = r;
    });
    return max;
  }, [hostLayout]);

  // Camera setup — only for DIRECT swaps (no fly-to, e.g. Systems tab click).
  // Mid-flight arrivals already have the camera positioned by CameraController/store.
  useEffect(() => {
    const store = useAppStore.getState();
    // If flying, camera is already moving — don't override
    if (store.flyTarget) return;

    // Get the star's galaxy position from the active scene
    const scene = store.activeScene;
    const gp = scene.type === 'star-detail' ? scene.galaxyPosition : [0, 0, 0];

    const dist = maxOrbit * 1.4 + 10;
    worldOffset.set(gp[0], gp[1] + dist * 0.3, gp[2] + dist);

    const lookDir = new THREE.Vector3(
      gp[0] - worldOffset.x,
      gp[1] - worldOffset.y,
      gp[2] - worldOffset.z,
    ).normalize();
    const lookMat = new THREE.Matrix4().lookAt(
      new THREE.Vector3(),
      lookDir,
      new THREE.Vector3(0, 1, 0),
    );
    cameraQuat.setFromRotationMatrix(lookMat);
  }, [systemId, maxOrbit]);

  // ESC = exit star system → swap back to galaxy canvas
  // Only if nothing else to deselect (planet, cameraTarget, flyTarget)
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const store = useAppStore.getState();
      // Let CameraController handle deselection first
      if (store.cameraTarget || store.selectedPlanet || store.flyTarget) return;
      store.swapToGalaxy();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  if (!system || !hostStar) return null;

  return (
    <>
      {/* SpaceBackdrop is in Scene dispatcher (SolarSystem.tsx) — always mounted, never recreated */}

      {/* Ambient light — enough so dark-side planets remain visible */}
      <ambientLight intensity={0.25} />

      {/* === HOST STAR at origin (like our Sun) === */}
      <HostStarMesh star={hostStar} glowTexture={glowTexture} layout={hostLayout} />

      {/* === PLANETS orbiting host star (like our planets) === */}
      {hostPlanets.map((planet) => (
        <ExoplanetMesh
          key={planet.name}
          planet={planet}
          hostPosition={[0, 0, 0]}
          visualSize={hostLayout.planetSizes.get(planet.name) ?? 0.8}
          visualOrbit={
            hostLayout.orbitRadii.get(planet.name) ?? visualOrbitRadius(planet.orbitRadius)
          }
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
            visualOrbit={
              comp.layout.orbitRadii.get(planet.name) ?? visualOrbitRadius(planet.orbitRadius)
            }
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
          {system.planetCount > 0
            ? `${system.planetCount} планет${system.planetCount === 1 ? 'а' : 'и'}${system.hasHabitable ? ' · има обитаеми кандидати' : ''}`
            : `${spectralDescription(hostStar.type)} · Няма открити екзопланети`}
        </Text>
      </Billboard>

      {/* NASA stellar data (for systems with detailed info) */}
      {system.nasaStar && (
        <Billboard follow position={[0, 25.5, 0]}>
          <Text
            fontSize={0.55}
            color="#4a5568"
            anchorX="center"
            outlineWidth={0.02}
            outlineColor="#000"
          >
            {[
              system.nasaStar.age != null
                ? `Възраст: ${system.nasaStar.age.toFixed(1)} млрд. г.`
                : null,
              system.nasaStar.luminosity != null
                ? `Светимост: ${Math.pow(10, system.nasaStar.luminosity).toFixed(2)}L☉`
                : null,
              system.nasaStar.rotationPeriod != null
                ? `Ротация: ${system.nasaStar.rotationPeriod.toFixed(1)} дни`
                : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        </Billboard>
      )}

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
      {/* Star lighting for planets */}
      <pointLight color={color} intensity={80} distance={200} decay={1.5} />
      <pointLight color={color} intensity={20} distance={100} decay={2} />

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
          opacity={0.65}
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

// === GAS PLANET SPHERE — procedural cloud bands via ShaderMaterial ===
function GasPlanetSphere({
  size,
  profile,
  meshRef,
  inclination,
}: {
  size: number;
  profile: PlanetVisualProfile;
  meshRef: React.RefObject<THREE.Mesh>;
  inclination: number;
}) {
  const palette = profile.gasPalette!;
  const seed = useMemo(() => {
    // Deterministic seed from palette colors
    return palette.color1[0] * 1000 + palette.color2[1] * 100 + palette.color3[2] * 10;
  }, [palette]);

  const uniforms = useMemo(
    () => ({
      u_starPosition: { value: new THREE.Vector3(0, 0, 0) },
      u_starColor: { value: new THREE.Vector3(1, 0.95, 0.9) },
      u_color1: { value: new THREE.Vector3(...palette.color1) },
      u_color2: { value: new THREE.Vector3(...palette.color2) },
      u_color3: { value: new THREE.Vector3(...palette.color3) },
      u_colorSharpness: { value: palette.sharpness },
      u_time: { value: 0 },
      u_seed: { value: seed },
    }),
    [palette, seed],
  );

  const uniformsRef = useRef(uniforms);
  useEffect(() => {
    uniformsRef.current = uniforms;
  }, [uniforms]);

  useFrame(({ clock }) => {
    uniformsRef.current.u_time.value = clock.getElapsedTime();
  });

  return (
    <mesh ref={meshRef} rotation={[inclination, 0, 0]}>
      <sphereGeometry args={[size, 32, 32]} />
      <shaderMaterial
        vertexShader={gasPlanetVert}
        fragmentShader={gasPlanetFrag}
        uniforms={uniforms}
      />
    </mesh>
  );
}

// Planet type enum matching GLSL uniform
const ROCKY_TYPE_MAP: Record<string, number> = {
  rocky: 0,
  earthlike: 1,
  lava: 2,
  icy: 3,
  desert: 4,
};

// Default color palettes per rocky planet type
const ROCKY_PALETTES: Record<
  string,
  { c1: [number, number, number]; c2: [number, number, number]; polar: [number, number, number] }
> = {
  rocky: { c1: [0.35, 0.3, 0.25], c2: [0.55, 0.5, 0.45], polar: [0.7, 0.7, 0.7] },
  earthlike: { c1: [0.15, 0.35, 0.12], c2: [0.45, 0.55, 0.25], polar: [0.9, 0.95, 1.0] },
  lava: { c1: [0.12, 0.08, 0.06], c2: [0.8, 0.2, 0.05], polar: [0.3, 0.15, 0.1] },
  icy: { c1: [0.7, 0.8, 0.9], c2: [0.5, 0.6, 0.8], polar: [0.95, 0.97, 1.0] },
  desert: { c1: [0.7, 0.55, 0.3], c2: [0.85, 0.65, 0.35], polar: [0.6, 0.5, 0.35] },
};

// === ROCKY PLANET SPHERE — procedural noise-based surface ===
function RockyPlanetSphere({
  size,
  profile,
  meshRef,
  inclination,
}: {
  size: number;
  profile: PlanetVisualProfile;
  meshRef: React.RefObject<THREE.Mesh>;
  inclination: number;
}) {
  const palette = ROCKY_PALETTES[profile.type] ?? ROCKY_PALETTES.rocky;
  const planetTypeId = ROCKY_TYPE_MAP[profile.type] ?? 0;

  // Deterministic seed from tint values
  const seed = useMemo(
    () =>
      profile.tint[0] * 1000 +
      profile.tint[1] * 100 +
      profile.tint[2] * 10 +
      profile.uvOffset * 500,
    [profile.tint, profile.uvOffset],
  );

  const uniforms = useMemo(
    () => ({
      u_starPosition: { value: new THREE.Vector3(0, 0, 0) },
      u_starColor: { value: new THREE.Vector3(1, 0.95, 0.9) },
      u_seed: { value: seed },
      u_planetType: { value: planetTypeId },
      u_baseColor1: {
        value: new THREE.Vector3(
          palette.c1[0] * profile.tint[0],
          palette.c1[1] * profile.tint[1],
          palette.c1[2] * profile.tint[2],
        ),
      },
      u_baseColor2: {
        value: new THREE.Vector3(
          palette.c2[0] * profile.tint[0],
          palette.c2[1] * profile.tint[1],
          palette.c2[2] * profile.tint[2],
        ),
      },
      u_polarColor: { value: new THREE.Vector3(...palette.polar) },
    }),
    [seed, planetTypeId, palette, profile.tint],
  );

  return (
    <mesh ref={meshRef} rotation={[inclination, 0, 0]}>
      <sphereGeometry args={[size, 32, 32]} />
      <shaderMaterial
        vertexShader={rockyPlanetVert}
        fragmentShader={rockyPlanetFrag}
        uniforms={uniforms}
      />
    </mesh>
  );
}

// === ATMOSPHERE GLOW — simple rim effect ===
function AtmosphereGlow({ size, color }: { size: number; color: [number, number, number] }) {
  const glowColor = useMemo(() => new THREE.Color(color[0], color[1], color[2]), [color]);
  return (
    <mesh>
      <sphereGeometry args={[size * 1.08, 24, 24]} />
      <meshBasicMaterial
        color={glowColor}
        transparent
        opacity={0.12}
        side={THREE.BackSide}
        depthWrite={false}
      />
    </mesh>
  );
}

// === EXOPLANET — orbiting, lit, interactive (like Planet.tsx) ===
function ExoplanetMesh({
  planet,
  hostPosition,
  visualSize,
  visualOrbit,
}: {
  planet: Exoplanet;
  hostPosition: [number, number, number];
  visualSize: number;
  visualOrbit: number;
}) {
  const groupRef = useRef<THREE.Group>(null!);
  const meshRef = useRef<THREE.Mesh>(null!);
  const hoveredRef = useRef(false);

  const size = visualSize;
  const orbitRadius = visualOrbit;

  // Visual profile: determines texture/shader/tint per planet
  const profile = useMemo(() => getPlanetVisualProfile(planet), [planet]);

  // Amplified orbital inclination for visual effect.
  // Transit systems have all inclinations ~89-90° (nearly identical, all same sign).
  // We add per-planet deterministic spread so orbits fan out in different directions,
  // making all planets visible from the default camera angle.
  const inclination = useMemo(() => {
    // Deterministic per-planet angle spread: uses name hash for consistent ±15° base tilt
    let hash = 0;
    for (let i = 0; i < planet.name.length; i++) {
      hash = (hash * 31 + planet.name.charCodeAt(i)) | 0;
    }
    const spreadDeg = (((Math.abs(hash) % 300) - 150) / 150) * 15; // ±15°

    if (planet.inclination != null) {
      const realOffset = planet.inclination - 90; // typically -0.3 to +0.3°
      const amplified = realOffset * 20; // amplify real differences
      return ((amplified + spreadDeg) * Math.PI) / 180;
    }
    return (spreadDeg * Math.PI) / 180;
  }, [planet.name, planet.inclination]);

  // Use real longitude of pericenter as initial angle, else deterministic spread
  const initialAngle = useMemo(() => {
    if (planet.longPericenter != null) {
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

  // Orbit speed: visible motion — shorter period = faster visual orbit
  // Period 1d → ~20s orbit, 365d → ~2min, 4000d → ~4.5min
  const orbitSpeed = useMemo(() => {
    const periodDays = Math.max(planet.orbitPeriod, 1);
    return 0.3 / Math.pow(periodDays, 0.3);
  }, [planet.orbitPeriod]);

  useFrame(({ clock }) => {
    if (!groupRef.current) return;
    const t = clock.getElapsedTime();
    const meanAnomaly = initialAngle + t * orbitSpeed;

    // Elliptical orbit via eccentric anomaly (1 Newton-Raphson step)
    let E = meanAnomaly;
    E = meanAnomaly + eccentricity * Math.sin(E);

    const cosE = Math.cos(E);
    const sinE = Math.sin(E);
    const x = orbitRadius * (cosE - eccentricity);
    const z = orbitRadius * Math.sqrt(1 - eccentricity * eccentricity) * sinE;

    groupRef.current.position.x = hostPosition[0] + x;
    groupRef.current.position.z = hostPosition[2] + z * Math.cos(inclination);
    groupRef.current.position.y = z * Math.sin(inclination);

    if (meshRef.current) {
      meshRef.current.rotation.y += 0.008;
    }

    // When selected, camera follows — use local position (within WorldGroup)
    if (_selectedExoplanet === planet.name) {
      const store = useAppStore.getState();
      if (!store.cameraTarget) {
        _selectedExoplanet = null;
        return;
      }
      // position already includes hostPosition offset (set above)
      _worldPos.copy(groupRef.current.position);
      // Use orbit-aware radius so camera stays far enough to see orbital context
      const followRadius = Math.max(size * 3, orbitRadius * 0.2);
      store.setCameraTarget(_worldPos, followRadius);
    }
  });

  // Click → select this planet, camera will follow via setCameraTarget
  const handleClick = useCallback(
    (e: ThreeEvent<MouseEvent>) => {
      if (dragState.distance > DRAG_THRESHOLD) return;
      e.stopPropagation();
      if (!groupRef.current) return;

      // Set selection — useFrame will continuously write setCameraTarget
      _selectedExoplanet = planet.name;

      // Initial camera target — orbit-aware radius for comfortable viewing distance
      _worldPos.copy(groupRef.current.position);
      const followRadius = Math.max(size * 3, orbitRadius * 0.2);
      useAppStore.getState().setCameraTarget(_worldPos, followRadius);
    },
    [planet.name, size, orbitRadius],
  );

  const handlePointerOver = useCallback((_e: ThreeEvent<PointerEvent>) => {
    hoveredRef.current = true;
    document.body.style.cursor = 'pointer';
  }, []);

  const handlePointerOut = useCallback((_e: ThreeEvent<PointerEvent>) => {
    hoveredRef.current = false;
    document.body.style.cursor = 'default';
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

        {/* Visible planet — textured or procedural based on visual profile */}
        {profile.gasPalette ? (
          <GasPlanetSphere
            size={size}
            profile={profile}
            meshRef={meshRef}
            inclination={inclination}
          />
        ) : (
          <RockyPlanetSphere
            size={size}
            profile={profile}
            meshRef={meshRef}
            inclination={inclination}
          />
        )}

        {/* Atmosphere glow for planets with atmosphere */}
        {profile.hasAtmosphere && <AtmosphereGlow size={size} color={profile.atmosphereColor} />}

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
