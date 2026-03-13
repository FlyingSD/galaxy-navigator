import { useRef, useMemo, useCallback } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { MOON_DATA, type PlanetData } from '../data/planets';
import { useAppStore } from '../stores/useAppStore';
import { useManagedTexture } from '../hooks/useTexture';
import { useDisposeAll } from '../hooks/useDispose';
import { dragState, DRAG_THRESHOLD } from '../core/floatingOrigin';

// Module-level scratch vector for getWorldPosition — avoids allocation in useFrame
const _worldPos = new THREE.Vector3();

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

interface PlanetProps {
  data: PlanetData;
}

export function Planet({ data }: PlanetProps) {
  const isSelected = useAppStore((s) => s.selectedPlanet?.name === data.name);
  const isEarth = data.name === 'Earth';

  const segments = 32;

  const groupRef = useRef<THREE.Group>(null!);
  const meshRef = useRef<THREE.Mesh>(null!);
  const moonRef = useRef<THREE.Mesh>(null!);
  const hoveredRef = useRef(false);

  const fallbackColor = PLANET_COLORS[data.name.toLowerCase()] ?? 0xcccccc;
  const texturePath = PLANET_TEXTURES[data.name.toLowerCase()] ?? '';

  // Load planet texture through TextureManager (LRU cache + auto dispose)
  const planetTexture = useManagedTexture(texturePath);

  // Load cloud texture for Earth
  const cloudTexture = useManagedTexture(isEarth ? '/textures/earth_clouds_1k.jpg' : '');

  // Load moon texture
  const moonTexture = useManagedTexture(isEarth ? '/textures/moon_1k.jpg' : '');

  // Load Saturn ring texture
  const ringTexture = useManagedTexture(
    data.ring && data.name === 'Saturn' ? '/textures/saturn_ring_1k.png' : '',
  );

  // Memoized geometries
  const planetGeo = useMemo(
    () => new THREE.SphereGeometry(data.radius, segments, segments),
    [data.radius, segments],
  );

  // Planet material — texture-mapped with fallback to solid color
  const planetMat = useMemo(() => {
    if (planetTexture) {
      return new THREE.MeshStandardMaterial({
        map: planetTexture,
        roughness: 0.8,
        metalness: 0.05,
      });
    }
    return new THREE.MeshLambertMaterial({ color: fallbackColor });
  }, [planetTexture, fallbackColor]);

  const ringGeo = useMemo(
    () =>
      data.ring ? new THREE.RingGeometry(data.ring.innerRadius, data.ring.outerRadius, 64) : null,
    [data.ring],
  );
  const ringMat = useMemo(() => {
    if (!data.ring) return null;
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

  const moonGeo = useMemo(
    () => (isEarth ? new THREE.SphereGeometry(MOON_DATA.radius, 16, 16) : null),
    [isEarth],
  );
  const moonMat = useMemo(() => {
    if (!isEarth) return null;
    if (moonTexture) {
      return new THREE.MeshStandardMaterial({ map: moonTexture, roughness: 0.9 });
    }
    return new THREE.MeshLambertMaterial({ color: MOON_COLOR });
  }, [isEarth, moonTexture]);

  useDisposeAll([planetGeo, planetMat, ringGeo, ringMat, moonGeo, moonMat]);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();

    if (groupRef.current) {
      groupRef.current.position.x = Math.cos(t * data.orbitSpeed * 10) * data.distance;
      groupRef.current.position.z = Math.sin(t * data.orbitSpeed * 10) * data.distance;

      if (isSelected) {
        // Use local position (not world) — CameraController needs pre-WorldGroup coords
        _worldPos.copy(groupRef.current.position);
        useAppStore.getState().setCameraTarget(_worldPos, data.radius);
      }
    }

    if (meshRef.current) {
      meshRef.current.rotation.y += data.rotationSpeed * 0.1;
    }

    if (moonRef.current) {
      moonRef.current.position.x = Math.cos(t * MOON_DATA.orbitSpeed * 10) * MOON_DATA.distance;
      moonRef.current.position.z = Math.sin(t * MOON_DATA.orbitSpeed * 10) * MOON_DATA.distance;
      moonRef.current.rotation.y += MOON_DATA.rotationSpeed * 0.1;
    }
  });

  const handleClick = useCallback(
    (e: ThreeEvent<MouseEvent>) => {
      if (dragState.distance > DRAG_THRESHOLD) return;
      e.stopPropagation();
      useAppStore.getState().selectPlanet(data);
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
        onPointerOver={handlePointerOver}
        onPointerOut={handlePointerOut}
        geometry={planetGeo}
        material={planetMat}
      />

      {/* Earth cloud layer — slightly larger, slowly rotating */}
      {isEarth && cloudTexture && (
        <mesh rotation={[data.tilt, 0.4, 0]}>
          <sphereGeometry args={[data.radius * 1.01, segments, segments]} />
          <meshStandardMaterial map={cloudTexture} transparent opacity={0.35} depthWrite={false} />
        </mesh>
      )}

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

      {isEarth && moonGeo && moonMat && (
        <mesh ref={moonRef} geometry={moonGeo} material={moonMat} />
      )}
    </group>
  );
}
