import { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { Text, Billboard } from '@react-three/drei';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { useAppStore } from '../stores/useAppStore';
import { usePanelStore } from '../stores/usePanelStore';
import { STAR_SYSTEMS, type StarSystemStar, type Exoplanet } from '../data/starSystems';
import { getAllSystemsCached, loadAllSystems, type UnifiedSystem } from '../data/exoplanetLoader';
import { getRgbFromTemperature } from '../lib/specrend';
import { spectralDescription, bvToTemperature } from '../lib/stellarPhysics';
import {
  classifyExoplanet,
  genGasUniforms,
  genRockyUniforms,
  makeStellarContext,
  type GasUniforms,
  type RockyUniforms,
  type StellarContext,
} from '../lib/exoplanetClassifier';
import { generateNoiseTexture3D } from '../lib/noiseTextureGenerator';
import { worldOffset, cameraQuat, dragState, DRAG_THRESHOLD } from '../core/floatingOrigin';
import { BlackHole } from './BlackHole';
import { starLUT } from '../lib/starLUT';

// GLSL shaders (CosmosJourneyer, AGPLv3, adapted for Three.js)
import starVert from '../shaders/sun.vert.glsl';
import starFrag from '../shaders/sun.frag.glsl';
import gasPlanetVert from '../shaders/gasPlanet.vert.glsl';
import gasPlanetFrag from '../shaders/gasPlanet.frag.glsl';
import rockyPlanetVert from '../shaders/rockyPlanet.vert.glsl';
import rockyPlanetFrag from '../shaders/rockyPlanet.frag.glsl';
// atmosphere.vert/frag.glsl causes flicker during scene swap — not used here
// Fresnel atmosphere works in Planet.tsx because it's always mounted (no swap)

// Module-level scratch vector — reused in useFrame for world position
const _worldPos = new THREE.Vector3();

// Template materials compiled once — cloned per instance to share GL programs.
// Three.js reuses the compiled WebGL program for clones of the same template.
const _starTemplate = new THREE.ShaderMaterial({
  uniforms: {
    starColor: { value: new THREE.Vector3(1, 0.9, 0.7) },
    time: { value: 0 },
    lut: { value: starLUT },
  },
  vertexShader: starVert,
  fragmentShader: starFrag,
  toneMapped: false,
});

const _defaultNoiseTex = generateNoiseTexture3D(4); // tiny 4×4×4 fallback

const _gasPlanetTemplate = new THREE.ShaderMaterial({
  vertexShader: gasPlanetVert,
  fragmentShader: gasPlanetFrag,
  uniforms: {
    u_starPosition: { value: new THREE.Vector3() },
    u_starColor: { value: new THREE.Vector3(1, 0.95, 0.9) },
    u_color1: { value: new THREE.Vector3() },
    u_color2: { value: new THREE.Vector3() },
    u_color3: { value: new THREE.Vector3() },
    u_colorSharpness: { value: 6.0 },
    u_time: { value: 0 },
    u_rotOff: { value: 0 },
    u_seed: { value: 0 },
    u_thermalStr: { value: 0 },
    u_thermalColor: { value: new THREE.Vector3() },
    u_atmosDens: { value: 0.2 },
    u_atmosColor: { value: new THREE.Vector3(0.3, 0.4, 0.7) },
  },
});

const _rockyPlanetTemplate = new THREE.ShaderMaterial({
  vertexShader: rockyPlanetVert,
  fragmentShader: rockyPlanetFrag,
  uniforms: {
    u_starPosition: { value: new THREE.Vector3() },
    u_starColor: { value: new THREE.Vector3(1, 0.95, 0.9) },
    u_time: { value: 0 },
    u_rotOff: { value: 0 },
    u_noiseStr: { value: 0.2 },
    u_terrScale: { value: 0.8 },
    u_cloudDens: { value: 0 },
    u_cloudScale: { value: 1.0 },
    u_cloudSpeed: { value: 1.5 },
    u_atmosDens: { value: 0.1 },
    u_atmosColor: { value: new THREE.Vector3(0.3, 0.4, 0.7) },
    u_thermalStr: { value: 0 },
    u_thermalColor: { value: new THREE.Vector3() },
    u_waterDeep: { value: new THREE.Vector3() },
    u_waterSurf: { value: new THREE.Vector3() },
    u_sand: { value: new THREE.Vector3() },
    u_vegetation: { value: new THREE.Vector3() },
    u_rock: { value: new THREE.Vector3() },
    u_ice: { value: new THREE.Vector3() },
    u_noiseMap: { value: _defaultNoiseTex },
  },
});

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

/** Star color from temperature (preferred) or B-V fallback.
 *  Boosted saturation — specrend is physically accurate but visually pale.
 *  Stars look more colorful than blackbody predicts due to contrast adaptation. */
function starColor(bv: number, temperature?: number): THREE.Color {
  const temp = temperature ?? bvToTemperature(bv);
  let [r, g, b] = getRgbFromTemperature(temp);
  // Boost saturation: pull channels away from the mean
  const lum = r * 0.299 + g * 0.587 + b * 0.114;
  const sat = 1.8; // 1.0 = no change, 1.8 = punchy, visible difference between types
  r = Math.max(0, Math.min(1, lum + (r - lum) * sat));
  g = Math.max(0, Math.min(1, lum + (g - lum) * sat));
  b = Math.max(0, Math.min(1, lum + (b - lum) * sat));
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
  gradient.addColorStop(0.05, 'rgba(255, 255, 255, 0.8)');
  gradient.addColorStop(0.15, 'rgba(255, 255, 255, 0.4)');
  gradient.addColorStop(0.4, 'rgba(255, 255, 255, 0.1)');
  gradient.addColorStop(0.7, 'rgba(255, 255, 255, 0.02)');
  gradient.addColorStop(1, 'rgba(255, 255, 255, 0.0)');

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
/**
 * Build a minimal UnifiedSystem from curated STAR_SYSTEMS data.
 * Used as immediate fallback when the full NASA cache isn't loaded yet.
 */
function curatedToUnified(id: string): UnifiedSystem | null {
  const sys = STAR_SYSTEMS[id];
  if (!sys) return null;
  return {
    id: sys.id,
    name: sys.name,
    nameBg: sys.nameBg,
    ra: null,
    dec: null,
    distance: sys.distance,
    distanceLy: sys.distanceLy,
    hd: null,
    hip: null,
    tic: null,
    gaia: null,
    starCount: sys.stars.length,
    moonCount: null,
    nasaStar: null,
    stars: sys.stars,
    planets: sys.planets,
    description: sys.description,
    planetCount: sys.planets.length,
    hasHabitable: sys.planets.some((p) => p.habitable),
    source: 'curated',
  };
}

/** Resolve system from cache or curated data (pure function, no hooks) */
function resolveSystem(systemId: string): UnifiedSystem | null {
  const cached = getAllSystemsCached();
  if (cached) return cached.find((s) => s.id === systemId) ?? null;
  return curatedToUnified(systemId);
}

export function StarDetail({ systemId }: { systemId: string }) {
  // Sync lookup — correct on mount AND on systemId change (React re-creates state via key)
  const [system, setSystem] = useState(() => resolveSystem(systemId));

  // Async path: if cache not loaded yet, fetch NASA data then update
  useEffect(() => {
    if (getAllSystemsCached()) return; // cache ready — useState initializer got it
    let cancelled = false;
    void loadAllSystems().then(() => {
      if (!cancelled) setSystem(resolveSystem(systemId));
    });
    return () => {
      cancelled = true;
    };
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

  // Stellar context for high-entropy planet classification
  const hostStellarCtx = useMemo(() => {
    const ns = system?.nasaStar;
    return makeStellarContext(
      ns?.temperature ?? hostStar?.temperature,
      ns?.metallicity,
      ns?.luminosity,
      ns?.age,
      ns?.bv,
      ns?.type,
      ns?.density,
    );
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

  // Fix 6: Clear planet selection when switching systems
  useEffect(() => {
    _selectedExoplanet = null;
  }, [systemId]);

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

      {/* === HOST STAR or BLACK HOLE at origin === */}
      {hostStar.type?.toLowerCase().includes('black hole') ? (
        <BlackHole radius={Math.max(hostLayout.starSize * 3, 8)} />
      ) : (
        <HostStarMesh star={hostStar} glowTexture={glowTexture} layout={hostLayout} />
      )}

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
          stTeff={system.nasaStar?.temperature ?? hostStar.temperature}
          stMet={system.nasaStar?.metallicity ?? 0}
          stLum={system.nasaStar?.luminosity ?? 0}
          stellarCtx={hostStellarCtx}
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
            stTeff={comp.star.temperature}
            stMet={0}
            stLum={Math.log10(
              Math.pow(comp.star.radius / 1.0, 2) * Math.pow(comp.star.temperature / 5778, 4),
            )}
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
          {system.distanceLy != null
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

// === HOST STAR — the "Sun" of this system, procedural plasma surface ===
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
  const color = useMemo(() => starColor(star.bv, star.temperature), [star.bv]);

  const meshSize = layout.starSize;
  const glowSize = layout.glowSize;

  const geometry = useMemo(() => new THREE.SphereGeometry(meshSize, 48, 48), [meshSize]);

  const material = useMemo(() => {
    const mat = _starTemplate.clone();
    mat.uniforms = {
      starColor: { value: new THREE.Vector3(color.r, color.g, color.b) },
      time: { value: 0 },
      lut: { value: starLUT },
    };
    return mat;
  }, [color]);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  useFrame((_, dt) => {
    if (meshRef.current) {
      const mat = meshRef.current.material as THREE.ShaderMaterial;
      mat.uniforms.time.value += dt;
    }
  });

  return (
    <group>
      {/* Star lighting for planets */}
      <pointLight color={color} intensity={80} distance={200} decay={1.5} />
      <pointLight color={color} intensity={20} distance={100} decay={2} />

      {/* Procedural star mesh */}
      <mesh ref={meshRef} geometry={geometry} material={material} />

      {/* Glow — tinted by star color */}
      <sprite scale={[glowSize, glowSize, 1]}>
        <spriteMaterial
          map={glowTexture}
          color={color}
          transparent
          opacity={0.7}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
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
          {star.type}
          {star.temperature > 0 ? ` · ${star.temperature.toLocaleString()} K` : ''}
          {' · '}
          {star.mass}M☉
        </Text>
      </Billboard>
    </group>
  );
}

// === COMPANION STARS — visible in the sky, procedural plasma surface ===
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
  const color = useMemo(() => starColor(star.bv, star.temperature), [star.bv]);
  // Use layout-computed size, with fallback for companions with no planets
  const baseSize = isFar
    ? Math.max(0.4, Math.log10(star.radius + 1) * 3 + 0.3)
    : Math.max(0.8, Math.log10(star.radius + 1) * 4 + 0.5);
  const meshSize = layout.starSize > 0 ? Math.min(baseSize, layout.starSize) : baseSize;
  const glowSize = meshSize * 8;

  const segments = isFar ? 24 : 32;
  const geometry = useMemo(
    () => new THREE.SphereGeometry(meshSize, segments, segments),
    [meshSize, segments],
  );

  const material = useMemo(() => {
    const mat = _starTemplate.clone();
    mat.uniforms = {
      starColor: { value: new THREE.Vector3(color.r, color.g, color.b) },
      time: { value: 0 },
      lut: { value: starLUT },
    };
    return mat;
  }, [color]);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  useFrame((_, dt) => {
    if (meshRef.current) {
      const mat = meshRef.current.material as THREE.ShaderMaterial;
      mat.uniforms.time.value += dt;
    }
  });

  return (
    <group position={position}>
      <mesh ref={meshRef} geometry={geometry} material={material} />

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

// === GAS PLANET SPHERE — Sudarsky classification + thermal glow ===
function GasPlanetSphere({
  size,
  gasU,
  meshRef,
  inclination,
  starPosition,
}: {
  size: number;
  gasU: GasUniforms;
  meshRef: React.RefObject<THREE.Mesh>;
  inclination: number;
  starPosition: [number, number, number];
}) {
  const geometry = useMemo(() => new THREE.SphereGeometry(size, 32, 32), [size]);
  const material = useMemo(() => {
    const mat = _gasPlanetTemplate.clone();
    mat.uniforms = {
      u_starPosition: { value: new THREE.Vector3(...starPosition) },
      u_starColor: { value: new THREE.Vector3(...gasU.sunColor) },
      u_color1: { value: new THREE.Vector3(...gasU.c1) },
      u_color2: { value: new THREE.Vector3(...gasU.c2) },
      u_color3: { value: new THREE.Vector3(...gasU.c3) },
      u_colorSharpness: { value: gasU.sharpness },
      u_time: { value: 0 },
      u_rotOff: { value: gasU.rotOff },
      u_seed: { value: gasU.seed },
      u_thermalStr: { value: gasU.thermalStrength },
      u_thermalColor: { value: new THREE.Vector3(...gasU.thermalGlowColor) },
      u_atmosDens: { value: gasU.atmosDens },
      u_atmosColor: { value: new THREE.Vector3(...gasU.atmosColor) },
    };
    return mat;
  }, [gasU, starPosition]);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  useFrame(({ clock }) => {
    const m = meshRef.current;
    if (m) (m.material as THREE.ShaderMaterial).uniforms.u_time.value = clock.getElapsedTime();
  });

  return (
    <mesh ref={meshRef} rotation={[inclination, 0, 0]} geometry={geometry} material={material} />
  );
}

// === ROCKY PLANET SPHERE — 6-layer altitude blending + clouds + thermal ===
function RockyPlanetSphere({
  size,
  rockyU,
  meshRef,
  inclination,
  starPosition,
}: {
  size: number;
  rockyU: RockyUniforms;
  meshRef: React.RefObject<THREE.Mesh>;
  inclination: number;
  starPosition: [number, number, number];
}) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const noiseTex = useMemo(() => generateNoiseTexture3D(), []);

  const geometry = useMemo(() => new THREE.SphereGeometry(size, 32, 32), [size]);
  const material = useMemo(() => {
    const mat = _rockyPlanetTemplate.clone();
    mat.uniforms = {
      u_starPosition: { value: new THREE.Vector3(...starPosition) },
      u_starColor: { value: new THREE.Vector3(...rockyU.sunColor) },
      u_time: { value: 0 },
      u_rotOff: { value: rockyU.rotOff },
      u_noiseStr: { value: rockyU.noiseStr },
      u_terrScale: { value: rockyU.terrScale },
      u_cloudDens: { value: rockyU.cloudDens },
      u_cloudScale: { value: rockyU.cloudScale },
      u_cloudSpeed: { value: 1.5 },
      u_atmosDens: { value: rockyU.atmosDens },
      u_atmosColor: { value: new THREE.Vector3(...rockyU.atmosColor) },
      u_thermalStr: { value: rockyU.thermalStrength },
      u_thermalColor: { value: new THREE.Vector3(...rockyU.thermalGlowColor) },
      u_waterDeep: { value: new THREE.Vector3(...rockyU.waterDeep) },
      u_waterSurf: { value: new THREE.Vector3(...rockyU.waterSurf) },
      u_sand: { value: new THREE.Vector3(...rockyU.sand) },
      u_vegetation: { value: new THREE.Vector3(...rockyU.vegetation) },
      u_rock: { value: new THREE.Vector3(...rockyU.rock) },
      u_ice: { value: new THREE.Vector3(...rockyU.ice) },
      u_noiseMap: { value: noiseTex },
    };
    return mat;
  }, [rockyU, starPosition, noiseTex]);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
      noiseTex.dispose();
    };
  }, [geometry, material, noiseTex]);

  useFrame(({ clock }) => {
    const m = meshRef.current;
    if (m) (m.material as THREE.ShaderMaterial).uniforms.u_time.value = clock.getElapsedTime();
  });

  return (
    <mesh ref={meshRef} rotation={[inclination, 0, 0]} geometry={geometry} material={material} />
  );
}

// === ATMOSPHERE GLOW — flat BackSide glow ===
// Fresnel shader causes flicker during scene swap (shader compilation stall).
// Using meshBasicMaterial with additive blending as GPU-safe alternative.
function AtmosphereGlow({
  size,
  color,
  intensity = 0.8,
}: {
  size: number;
  color: [number, number, number];
  intensity?: number;
  power?: number;
}) {
  const glowColor = useMemo(() => new THREE.Color(color[0], color[1], color[2]), [color]);
  return (
    <mesh>
      <sphereGeometry args={[size * 1.08, 16, 16]} />
      <meshBasicMaterial
        color={glowColor}
        transparent
        opacity={intensity * 0.15}
        side={THREE.BackSide}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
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
  stTeff,
  stMet,
  stLum,
  stellarCtx,
}: {
  planet: Exoplanet;
  hostPosition: [number, number, number];
  visualSize: number;
  visualOrbit: number;
  stTeff: number;
  stMet: number;
  stLum: number;
  stellarCtx?: StellarContext;
}) {
  const groupRef = useRef<THREE.Group>(null!);
  const meshRef = useRef<THREE.Mesh>(null!);
  const hoveredRef = useRef(false);

  const size = visualSize;
  const orbitRadius = visualOrbit;

  // Science-based classification + uniform generation (with full stellar context)
  const cls = useMemo(() => classifyExoplanet(planet, stLum), [planet, stLum]);
  const gasU = useMemo(
    () => (cls.isGas ? genGasUniforms(planet, cls, stTeff, stMet, stLum, stellarCtx) : null),
    [planet, cls, stTeff, stMet, stLum, stellarCtx],
  );
  const rockyU = useMemo(
    () => (!cls.isGas ? genRockyUniforms(planet, cls, stTeff, stMet, stLum, stellarCtx) : null),
    [planet, cls, stTeff, stMet, stLum, stellarCtx],
  );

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

    // When selected, camera follows — world position = galaxyPosition + localPosition
    const store = useAppStore.getState();
    const isSelectedNow = store.selectedExoplanet?.name === planet.name;
    if (isSelectedNow) {
      // Sync module var for backward compat
      _selectedExoplanet = planet.name;
      if (!store.cameraTarget) {
        _selectedExoplanet = null;
        store.selectExoplanet(null);
        return;
      }
      _worldPos.copy(groupRef.current.position);
      const sc = store.activeScene;
      if (sc.type === 'star-detail') {
        _worldPos.x += sc.galaxyPosition[0];
        _worldPos.y += sc.galaxyPosition[1];
        _worldPos.z += sc.galaxyPosition[2];
      }
      store.setCameraTarget(_worldPos, size);
    } else if (_selectedExoplanet === planet.name) {
      // Was selected, now deselected (context bar switched) — clear module var
      _selectedExoplanet = null;
    }
  });

  // Single click = info only (SensorReadout + Codex update), no follow
  const handleClick = useCallback(
    (e: ThreeEvent<MouseEvent>) => {
      if (dragState.distance > DRAG_THRESHOLD) return;
      e.stopPropagation();
      _selectedExoplanet = planet.name;
      useAppStore.getState().selectExoplanet(planet);
      // Update Codex if open
      const ps = usePanelStore.getState();
      if (ps.panels.codex === 'open') {
        ps.selectObject({ label: planet.nameBg || planet.name, type: 'planet', rgb: [62, 218, 224] });
      }
    },
    [planet],
  );

  // Double click = follow + orbit
  const handleDoubleClick = useCallback(
    (e: ThreeEvent<MouseEvent>) => {
      if (dragState.distance > DRAG_THRESHOLD) return;
      e.stopPropagation();
      if (!groupRef.current) return;
      _selectedExoplanet = planet.name;
      useAppStore.getState().selectExoplanet(planet);
      // Camera target — world position = galaxyPosition + localPosition
      _worldPos.copy(groupRef.current.position);
      const store = useAppStore.getState();
      const sc = store.activeScene;
      if (sc.type === 'star-detail') {
        _worldPos.x += sc.galaxyPosition[0];
        _worldPos.y += sc.galaxyPosition[1];
        _worldPos.z += sc.galaxyPosition[2];
      }
      store.setCameraTarget(_worldPos, size);
      // Update Codex if open
      const ps = usePanelStore.getState();
      if (ps.panels.codex === 'open') {
        ps.selectObject({ label: planet.nameBg || planet.name, type: 'planet', rgb: [62, 218, 224] });
      }
    },
    [planet, size, orbitRadius],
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
          onDoubleClick={handleDoubleClick}
          onPointerOver={handlePointerOver}
          onPointerOut={handlePointerOut}
        >
          <sphereGeometry args={[size * 3, 8, 8]} />
          <meshBasicMaterial visible={false} />
        </mesh>

        {/* Visible planet — gas or rocky shader based on classification */}
        {gasU ? (
          <GasPlanetSphere
            size={size}
            gasU={gasU}
            meshRef={meshRef}
            inclination={inclination}
            starPosition={hostPosition}
          />
        ) : rockyU ? (
          <RockyPlanetSphere
            size={size}
            rockyU={rockyU}
            meshRef={meshRef}
            inclination={inclination}
            starPosition={hostPosition}
          />
        ) : null}

        {/* Atmosphere glow */}
        {(gasU || rockyU) && (
          <AtmosphereGlow
            size={size}
            color={gasU?.atmosColor ?? rockyU?.atmosColor ?? [0.5, 0.5, 0.5]}
            intensity={gasU?.atmosDens ?? rockyU?.atmosDens ?? 0.2}
          />
        )}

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
