import { useRef, useMemo, useCallback, useEffect, memo } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { Html, Text, Billboard } from '@react-three/drei';
import * as THREE from 'three';
import { type PlanetData, type MoonData, orbitSpeedFromPeriod } from '../data/planets';
import { useAppStore } from '../stores/useAppStore';
import { usePanelStore } from '../stores/usePanelStore';
import { useManagedTexture } from '../hooks/useTexture';
import { useDispose } from '../hooks/useDispose';
import { dragState, DRAG_THRESHOLD, worldOffset } from '../core/floatingOrigin';
import { planetPositions } from '../core/planetPositions';
import { getSimTime, isLiveMode } from '../core/simTime';
import atmosphereVert from '../shaders/atmosphere.vert.glsl';
import atmosphereFrag from '../shaders/atmosphere.frag.glsl';
import gasGiantVert from '../shaders/gasGiant.vert.glsl';
import gasGiantFrag from '../shaders/gasGiant.frag.glsl';
import proceduralRingVert from '../shaders/proceduralRing.vert.glsl';
import proceduralRingFrag from '../shaders/proceduralRing.frag.glsl';

// Gas giants use texture + animated storm shader
const GAS_GIANTS = new Set(['jupiter', 'saturn']);

// Procedural ring parameters per planet (Cosmos Journeyer-style seeds)
// Real radii in km used as frequency scale; seed determines unique pattern
const RING_SEEDS: Record<
  string,
  {
    seed: number;
    frequency: number;
    iceAlbedo: [number, number, number];
    dustAlbedo: [number, number, number];
    innerRadiusKm: number;
    outerRadiusKm: number;
  }
> = {
  saturn: {
    seed: 6.99,
    frequency: 10.0,
    iceAlbedo: [0.93, 0.92, 0.9],
    dustAlbedo: [0.52, 0.45, 0.35],
    innerRadiusKm: 74500, // D ring inner edge
    outerRadiusKm: 140200, // F ring outer edge
  },
  uranus: {
    seed: 7.99,
    frequency: 80.0, // high frequency = many narrow bands with gaps
    iceAlbedo: [0.07, 0.07, 0.08], // very dark — albedo ~0.05 (darkest rings in solar system)
    dustAlbedo: [0.04, 0.03, 0.03], // carbon-rich dark particles
    innerRadiusKm: 41837, // 6 ring
    outerRadiusKm: 51149, // epsilon ring
  },
};

// Module-level scratch vector for getWorldPosition — avoids allocation in useFrame
const _worldPos = new THREE.Vector3();

// Selection ring scratch objects (module-level per CLAUDE.md rules)
const _ringQuat = new THREE.Quaternion();
const _ringEuler = new THREE.Euler();
const RING_TILT_RAD = 15 * (Math.PI / 180); // 15° tilt from camera-facing
const RING_ROT_SPEED = 0.2; // rad/sec
const RING_COLOR = new THREE.Color('#3edae0'); // teal — planet category color

// Per-planet atmosphere colors (Fresnel glow)
const ATMOSPHERE_COLORS: Record<string, string> = {
  mercury: '#8888aa',
  venus: '#e8b862',
  earth: '#4488ff',
  mars: '#cc6644',
  jupiter: '#ccaa77',
  saturn: '#ddc488',
  uranus: '#88ccdd',
  neptune: '#4466cc',
};

// Texture path per planet (1k LOD — max resolution per CLAUDE.md rules)
const PLANET_TEXTURES: Record<string, string> = {
  mercury: '/textures/mercury_1k.jpg',
  venus: '/textures/venus_1k.jpg',
  earth: '/textures/earth_1k.jpg',
  mars: '/textures/mars_1k.jpg',
  jupiter: '/textures/jupiter_1k.jpg',
  saturn: '/textures/saturn_1k.jpg',
  uranus: '/textures/uranus_1k.jpg',
  neptune: '/textures/neptune_1k.jpg',
};

// Fallback colors while textures load
const PLANET_COLORS: Record<string, number> = {
  mercury: 0x8c8c8c,
  venus: 0xe8cda0,
  earth: 0x2e6b9e,
  mars: 0xc1440e,
  jupiter: 0xc88b3a,
  saturn: 0xdab778,
  uranus: 0x72b5c4,
  neptune: 0x3955a0,
};

const MOON_COLOR = 0xaaaaaa;

// Module-level scratch for moon world position
const _moonWorldPos = new THREE.Vector3();

/** Clickable moon — click to follow, same pattern as satellites */
function ClickableMoon({ moon }: { moon: MoonData }) {
  const hitRef = useRef<THREE.Mesh>(null!);

  const handleClick = useCallback(
    (e: ThreeEvent<MouseEvent>) => {
      if (dragState.distance > DRAG_THRESHOLD) return;
      e.stopPropagation();
      if (!hitRef.current) return;
      const store = useAppStore.getState();
      // Keep parent planet selected — SensorReadout + PlanetContextBar stay visible
      // getWorldPosition traverses parent chain → includes planet orbit position
      hitRef.current.getWorldPosition(_moonWorldPos);
      store.setCameraTarget(_moonWorldPos, moon.visualRadius);
      usePanelStore.getState().selectObject({ label: moon.nameBg ?? moon.name, type: 'moon', rgb: [62, 218, 224] });
    },
    [moon.visualRadius, moon.nameBg, moon.name],
  );

  // Keep updating camera target as moon orbits — only when a moon is being followed
  useFrame(() => {
    const target = useAppStore.getState().cameraTarget;
    if (!target || !hitRef.current) return;
    hitRef.current.getWorldPosition(_moonWorldPos);
    // Check if this moon is being followed (target near moon position)
    if (_moonWorldPos.distanceTo(target.position) < moon.visualOrbitRadius * 0.5 + 1) {
      target.position.copy(_moonWorldPos);
    }
  });

  return (
    <mesh
      ref={hitRef}
      onClick={handleClick}
      onPointerOver={() => {
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        document.body.style.cursor = 'default';
      }}
      visible={false}
    >
      <sphereGeometry args={[Math.max(moon.visualRadius * 3, 0.3), 8, 6]} />
      <meshBasicMaterial />
    </mesh>
  );
}

/** Individual Moon component — each loads its own texture via hook */
function MoonMesh({ moon }: { moon: MoonData }) {
  const texPath = moon.texture ?? '';
  const texture = useManagedTexture(texPath);

  const geo = useMemo(
    () => new THREE.SphereGeometry(moon.visualRadius, 12, 12),
    [moon.visualRadius],
  );
  const mat = useMemo(() => {
    if (texture) {
      return new THREE.MeshStandardMaterial({
        map: texture,
        roughness: 0.9,
        emissiveMap: texture,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: 0.35,
      });
    }
    return new THREE.MeshLambertMaterial({ color: MOON_COLOR });
  }, [texture]);

  // Dispose separately — useDisposeAll with inline array disposes geo
  // when mat changes (new array ref triggers cleanup of ALL items)
  useDispose(geo);
  useDispose(mat);

  return <mesh geometry={geo} material={mat} />;
}

/**
 * Solve Kepler's equation: M = E - e*sin(E)
 * Returns eccentric anomaly E for given mean anomaly M and eccentricity e.
 */
function solveKepler(M: number, e: number): number {
  let E = M;
  for (let i = 0; i < 10; i++) {
    E = M + e * Math.sin(E);
  }
  return E;
}

/** Compute orbital position (x, z) from Keplerian elements at time t (seconds) */
function keplerPosition(
  t: number,
  distance: number,
  eccentricity: number,
  periodDays: number,
  meanAnomalyDeg0: number,
): [number, number] {
  const n = orbitSpeedFromPeriod(periodDays); // rad/s
  const M0 = (meanAnomalyDeg0 * Math.PI) / 180;
  const M = M0 + n * t;
  const E = solveKepler(M, eccentricity);

  // True anomaly
  const cosE = Math.cos(E);
  const sinE = Math.sin(E);
  const x = distance * (cosE - eccentricity);
  const z = distance * Math.sqrt(1 - eccentricity * eccentricity) * sinE;

  return [x, z];
}

// Minimum screen pixels a planet should occupy — game design trick
// Ensures planets are always clickable/visible regardless of zoom
const MIN_SCREEN_PX = 8;

interface PlanetProps {
  data: PlanetData;
}

export const Planet = memo(function Planet({ data }: PlanetProps) {
  const isSelected = useAppStore((s) => s.selectedPlanet?.name === data.name);
  const followingRef = useRef(false);
  const isEarth = data.name === 'Earth';

  const segments = 32;

  const groupRef = useRef<THREE.Group>(null!);
  const meshRef = useRef<THREE.Mesh>(null!);
  const selRingRef = useRef<THREE.Mesh>(null!);
  const labelRef = useRef<THREE.Group>(null!);
  const cloudRef = useRef<THREE.Mesh>(null!);
  const moonRefs = useRef<(THREE.Group | null)[]>([]);

  const hoveredRef = useRef(false);

  // Reset cursor on unmount — prevents stuck 'pointer' when planet unmounts
  // while hovered (e.g., GalaxyContent visibility toggle, scene swap) (BUG #11)
  useEffect(() => {
    return () => {
      if (hoveredRef.current) {
        document.body.style.cursor = 'default';
        hoveredRef.current = false;
      }
    };
  }, []);

  const fallbackColor = PLANET_COLORS[data.name.toLowerCase()] ?? 0xcccccc;
  const texturePath = PLANET_TEXTURES[data.name.toLowerCase()] ?? '';

  const isUranus = data.name === 'Uranus';
  const hasRing = data.ring != null;

  const planetTexture = useManagedTexture(texturePath);
  const cloudTexture = useManagedTexture(isEarth ? '/textures/earth_clouds_1k.jpg' : '');
  const nightTexture = useManagedTexture(isEarth ? '/textures/earth_night_1k.jpg' : '');
  const ringTexturePath =
    data.name === 'Saturn'
      ? '/textures/saturn_ring_1k.png'
      : isUranus
        ? '/textures/uranus_rings.png'
        : '';
  const ringTexture = useManagedTexture(hasRing ? ringTexturePath : '');

  const planetGeo = useMemo(
    () => new THREE.SphereGeometry(data.radius, segments, segments),
    [data.radius, segments],
  );

  // Atmosphere sphere — 8% larger, lower segments (it's just a glow rim)
  const atmosGeo = useMemo(
    () => new THREE.SphereGeometry(data.radius * 1.08, 24, 24),
    [data.radius],
  );

  const atmosColor = ATMOSPHERE_COLORS[data.name.toLowerCase()] ?? '#222233';
  const isGasGiant = GAS_GIANTS.has(data.name.toLowerCase());

  // Gas giants: JPG texture + animated storm distortion shader
  // Rocky planets: texture-mapped MeshStandardMaterial
  const planetMat = useMemo(() => {
    if (isGasGiant && planetTexture) {
      return new THREE.ShaderMaterial({
        vertexShader: gasGiantVert,
        fragmentShader: gasGiantFrag,
        uniforms: {
          u_texture: { value: planetTexture },
          u_time: { value: 0 },
          u_sunPosition: { value: new THREE.Vector3(0, 0, 0) },
        },
      });
    }
    if (planetTexture) {
      const mat = new THREE.MeshStandardMaterial({
        map: planetTexture,
        roughness: 0.7,
        metalness: 0.05,
        emissive: new THREE.Color(atmosColor),
        emissiveIntensity: 0.08,
      });
      if (isEarth && nightTexture) {
        mat.emissiveMap = nightTexture;
        mat.emissiveIntensity = 0.6;
        mat.emissive = new THREE.Color('#ffcc88');
      }
      return mat;
    }
    return new THREE.MeshLambertMaterial({ color: fallbackColor });
  }, [planetTexture, fallbackColor, atmosColor, isEarth, nightTexture, isGasGiant]);

  // Atmosphere glow material (Fresnel rim)
  const atmosMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: atmosphereVert,
        fragmentShader: atmosphereFrag,
        uniforms: {
          glowColor: { value: new THREE.Color(atmosColor) },
          intensity: { value: 0.8 },
          power: { value: 4.0 },
        },
        transparent: true,
        side: THREE.BackSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [atmosColor],
  );

  const ringGeo = useMemo(
    () =>
      data.ring ? new THREE.RingGeometry(data.ring.innerRadius, data.ring.outerRadius, 64) : null,
    [data.ring],
  );
  const ringMat = useMemo(() => {
    if (!data.ring) return null;
    const ringConfig = RING_SEEDS[data.name.toLowerCase()];
    if (ringConfig) {
      return new THREE.ShaderMaterial({
        vertexShader: proceduralRingVert,
        fragmentShader: proceduralRingFrag,
        uniforms: {
          u_seed: { value: ringConfig.seed },
          u_frequency: { value: ringConfig.frequency },
          u_iceAlbedo: { value: new THREE.Vector3(...ringConfig.iceAlbedo) },
          u_dustAlbedo: { value: new THREE.Vector3(...ringConfig.dustAlbedo) },
          u_innerRadius: { value: ringConfig.innerRadiusKm },
          u_outerRadius: { value: ringConfig.outerRadiusKm },
          u_sunDirection: { value: new THREE.Vector3(0, 0.3, 1).normalize() },
        },
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
    }
    if (ringTexture) {
      return new THREE.MeshLambertMaterial({
        map: ringTexture,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      });
    }
    return new THREE.MeshLambertMaterial({
      color: PLANET_COLORS[data.name.toLowerCase()] ?? 0xcccccc,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.6,
    });
  }, [data.ring, data.name, ringTexture]);

  useDispose(planetGeo);
  useDispose(atmosGeo);
  useDispose(planetMat);
  useDispose(atmosMat);
  useDispose(ringGeo);
  useDispose(ringMat);

  // Selection ring: PRD §6A — teal ring around planet when highlighted
  const selRingGeo = useMemo(
    () => new THREE.RingGeometry(data.radius * 1.25, data.radius * 1.35, 64),
    [data.radius],
  );
  const selRingMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: RING_COLOR,
        transparent: true,
        opacity: 0.5,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [],
  );
  useDispose(selRingGeo);
  useDispose(selRingMat);

  // Track whether this planet is highlighted (set in useFrame, used for conditional render)
  const isHighlightedRef = useRef(false);

  // Rotation speed: gentle visible rotation, not frantic spinning
  // Full rotation in ~30-120 seconds depending on real period
  const rotSpeed = useMemo(() => {
    const periodHours = data.rotationPeriodHours;
    // One full visual rotation = real period scaled to ~30s for fast rotators (Jupiter)
    // and ~120s for slow ones (Venus). Clamped for sanity.
    const visualPeriodSec = Math.max(30, Math.min(120, periodHours * 1.2));
    return (2 * Math.PI) / visualPeriodSec;
  }, [data.rotationPeriodHours]);

  useFrame(({ camera, size }, delta) => {
    const t = getSimTime();

    // Kepler elliptical orbit
    if (groupRef.current) {
      const [x, z] = keplerPosition(
        t,
        data.distance,
        data.eccentricity,
        data.orbitalPeriodDays,
        data.meanAnomalyDeg,
      );
      groupRef.current.position.x = x;
      groupRef.current.position.z = z;

      // Update shared position map for UI navigation (PlanetContextBar)
      let pos = planetPositions.get(data.name);
      if (!pos) { pos = new THREE.Vector3(); planetPositions.set(data.name, pos); }
      pos.set(x, 0, z);

      // Follow: use getState() for instant reactivity (not stale React closure)
      const isSelectedNow = useAppStore.getState().selectedPlanet?.name === data.name;
      if (isSelectedNow && !followingRef.current) {
        followingRef.current = true;
      }
      if (!isSelectedNow && followingRef.current) {
        followingRef.current = false;
      }
      if (followingRef.current) {
        const store = useAppStore.getState();
        if (store.cameraTarget) {
          _worldPos.copy(groupRef.current.position);
          store.setCameraTarget(_worldPos, data.radius);
        } else {
          followingRef.current = false;
        }
      }

      // Dynamic scale: ensure planet is never smaller than MIN_SCREEN_PX on screen
      // Project planet world position to screen, compute pixel size
      if (meshRef.current) {
        _worldPos.copy(groupRef.current.position);
        const dist = _worldPos.sub(camera.position).length();
        // Approximate screen size: (radius / dist) * screenHeight / (2 * tan(fov/2))
        const fovFactor =
          size.height / (2 * Math.tan(((camera as THREE.PerspectiveCamera).fov * Math.PI) / 360));
        const screenPx = (data.radius / Math.max(dist, 0.1)) * fovFactor;

        if (screenPx < MIN_SCREEN_PX) {
          const scale = MIN_SCREEN_PX / screenPx;
          meshRef.current.scale.setScalar(scale);
        } else {
          meshRef.current.scale.setScalar(1);
        }
      }
    }

    // Planet self-rotation + gas giant time uniform + emissive reset (BUG #7)
    // In real-time mode: slow gentle rotation (cosmetic, not physical)
    // In normal mode: visual rotation at rotSpeed
    if (meshRef.current) {
      const rotMultiplier = isLiveMode() ? 0.02 : 1;
      meshRef.current.rotation.y += rotSpeed * delta * rotMultiplier;
      // Cloud layer rotates slower than surface (atmospheric drag)
      if (cloudRef.current) cloudRef.current.rotation.y += rotSpeed * delta * rotMultiplier * 0.4;
      // Update gas planet shader time
      if (isGasGiant) {
        const mat = meshRef.current.material as THREE.ShaderMaterial;
        if (mat.uniforms?.u_time) mat.uniforms.u_time.value = t;
      }
      // Reset emissive when not hovered — survives material swaps (LOD changes)
      // Hover sets emissiveIntensity=0.3, which is distinct from all base values
      // (0 for fallback, 0.08 for rocky, 0.6 for Earth night). Only reset if
      // intensity matches the hover value to avoid clobbering base emissive. (BUG #7)
      if (!hoveredRef.current && !isGasGiant) {
        const mat = meshRef.current.material as THREE.MeshStandardMaterial | THREE.MeshLambertMaterial;
        if ('emissive' in mat && Math.abs(mat.emissiveIntensity - 0.3) < 0.01) {
          mat.emissive.set('#000');
          mat.emissiveIntensity = 0;
        }
      }
    }

    // Moon orbits — phase offset from JPL mean anomaly (real initial positions)
    for (let i = 0; i < data.moons.length; i++) {
      const moonGroup = moonRefs.current[i];
      if (!moonGroup) continue;
      const moon = data.moons[i];
      // Visual orbit period: 15-60 seconds (inner moons faster, outer slower)
      const visualPeriodSec = Math.max(15, Math.min(60, moon.orbitalPeriodDays * 3));
      // Phase offset from JPL mean anomaly at epoch 2025-01-01
      const phaseOffset = (moon.meanAnomalyDeg * Math.PI) / 180;
      const moonAngle = phaseOffset + (t / visualPeriodSec) * Math.PI * 2;
      const mx = moon.visualOrbitRadius * Math.cos(moonAngle);
      const mz =
        moon.visualOrbitRadius *
        Math.sin(moonAngle) *
        Math.sqrt(1 - moon.eccentricity * moon.eccentricity);
      moonGroup.position.x = mx;
      moonGroup.position.z = mz;
    }

    // Label fade: hide when camera is far (150-300 units from origin)
    if (labelRef.current) {
      const dist = worldOffset.length();
      labelRef.current.visible = dist < 300;
    }

    // Selection ring: check highlightedObject3D, animate rotation + opacity
    const highlighted = useAppStore.getState().highlightedObject3D;
    const isHL = highlighted?.type === 'planet' && highlighted.id === data.name;
    isHighlightedRef.current = isHL;

    if (selRingRef.current) {
      if (isHL) {
        selRingRef.current.visible = true;
        // Slow rotation around ring normal
        selRingRef.current.rotation.z += RING_ROT_SPEED * delta;

        // Face camera with 15° tilt
        _ringQuat.copy(camera.quaternion);
        _ringEuler.setFromQuaternion(_ringQuat, 'YXZ');
        _ringEuler.x += RING_TILT_RAD;
        selRingRef.current.quaternion.setFromEuler(_ringEuler);

        // Opacity: pulse on hover (0.3↔0.6), solid on selected (0.8)
        const selected = useAppStore.getState().selectedPlanet;
        const isPlanetSelected = selected?.name === data.name;
        const mat = selRingRef.current.material as THREE.MeshBasicMaterial;
        if (isPlanetSelected) {
          mat.opacity = 0.8;
        } else {
          // Pulse: sin wave between 0.3 and 0.6
          mat.opacity = 0.45 + 0.15 * Math.sin(t * Math.PI); // ~2sec cycle
        }
      } else {
        selRingRef.current.visible = false;
      }
    }
  }, -1); // priority -1: run BEFORE CameraController (priority 0) to eliminate 1-frame lag

  // Preview triggers from Atlas when object is NOT in current scene (e.g. user is in KOI, wants to see Pluto).
  // Direct 3D click on a visible planet always selects — never preview. If you can click it, you can see it.

  // Single click = SensorReadout (info only, no follow)
  const handleClick = useCallback(
    (e: ThreeEvent<MouseEvent>) => {
      if (dragState.distance > DRAG_THRESHOLD) return;
      e.stopPropagation();
      const store = useAppStore.getState();
      if (store.previewLock) return;

      store.selectPlanet(data);
      store.setHighlightedObject({ type: 'planet', id: data.name });
      // Update Codex if it's open
      const ps = usePanelStore.getState();
      if (ps.panels.codex === 'open') {
        ps.selectObject({ label: data.nameBg, type: 'planet', rgb: [62, 218, 224] });
      }
    },
    [data],
  );

  // Double click = follow + orbit
  const handleDoubleClick = useCallback(
    (e: ThreeEvent<MouseEvent>) => {
      if (dragState.distance > DRAG_THRESHOLD) return;
      e.stopPropagation();
      const store = useAppStore.getState();
      if (store.previewLock) return;

      store.selectPlanet(data);
      store.setHighlightedObject({ type: 'planet', id: data.name });
      if (groupRef.current) {
        _worldPos.copy(groupRef.current.position);
        store.setCameraTarget(_worldPos, data.radius);
      }
      followingRef.current = true;
      // Update Codex if it's open
      const ps = usePanelStore.getState();
      if (ps.panels.codex === 'open') {
        ps.selectObject({ label: data.nameBg, type: 'planet', rgb: [62, 218, 224] });
      }
    },
    [data],
  );

  const handlePointerOver = useCallback((e: ThreeEvent<PointerEvent>) => {
    hoveredRef.current = true;
    document.body.style.cursor = 'pointer';
    const mesh = e.object as THREE.Mesh;
    const mat = mesh.material as THREE.MeshStandardMaterial | THREE.MeshLambertMaterial;
    if ('emissive' in mat) {
      mat.emissive.set('#334');
      mat.emissiveIntensity = 0.3;
    }
  }, []);

  const handlePointerOut = useCallback((e: ThreeEvent<PointerEvent>) => {
    hoveredRef.current = false;
    document.body.style.cursor = 'default';
    const mesh = e.object as THREE.Mesh;
    const mat = mesh.material as THREE.MeshStandardMaterial | THREE.MeshLambertMaterial;
    if ('emissive' in mat) {
      mat.emissive.set('#000');
      mat.emissiveIntensity = 0;
    }
  }, []);

  return (
    <group ref={groupRef}>
      <mesh
        ref={meshRef}
        rotation={[data.tilt, 0, 0]}
        onClick={handleClick}
        onDoubleClick={handleDoubleClick}
        onPointerOver={handlePointerOver}
        onPointerOut={handlePointerOut}
        geometry={planetGeo}
        material={planetMat}
      />

      {/* Earth cloud layer */}
      {isEarth && cloudTexture && (
        <mesh ref={cloudRef} rotation={[data.tilt, 0.4, 0]}>
          <sphereGeometry args={[data.radius * 1.01, segments, segments]} />
          <meshStandardMaterial map={cloudTexture} transparent opacity={0.35} depthWrite={false} />
        </mesh>
      )}

      {/* Planet name — subtle label, fades out far from origin */}
      <Billboard ref={labelRef} follow position={[0, data.radius * 1.4 + 0.6, 0]}>
        <Text
          fontSize={Math.max(data.radius * 0.6, 0.8)}
          color={isSelected ? '#88ccff' : '#ccdde8'}
          anchorX="center"
          anchorY="bottom"
          fillOpacity={isSelected ? 0.9 : 0.6}
          outlineWidth={0.03}
          outlineColor="#000000"
        >
          {data.nameBg}
        </Text>
      </Billboard>

      {/* Selection ring — shown when highlighted from Atlas or 3D click (PRD §6A) */}
      <mesh
        ref={selRingRef}
        visible={false}
        geometry={selRingGeo}
        material={selRingMat}
      />

      {isSelected && (
        <Html position={[0, data.radius + 0.5, 0]} center>
          <div className="bg-black/70 backdrop-blur px-3 py-1 rounded-full text-white text-sm whitespace-nowrap border border-white/20">
            {data.nameBg}
          </div>
        </Html>
      )}

      {data.ring && ringGeo && ringMat && (
        <mesh rotation={[Math.PI / 2 + data.tilt, 0, 0]} geometry={ringGeo} material={ringMat} />
      )}

      {/* Moons — each orbits the planet, loads its own texture */}
      {data.moons.map((moon, i) => (
        <group
          key={moon.name}
          ref={(el) => {
            moonRefs.current[i] = el;
          }}
        >
          <MoonMesh moon={moon} />
          <ClickableMoon moon={moon} />
        </group>
      ))}
    </group>
  );
});
