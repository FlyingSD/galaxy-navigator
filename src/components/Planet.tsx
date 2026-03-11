import { useRef, useMemo, useCallback } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { MOON_DATA, type PlanetData } from '../data/planets';
import { useAppStore } from '../stores/useAppStore';
// import { useManagedTexture } from '../hooks/useTexture';
import { useDisposeAll } from '../hooks/useDispose';

// Module-level scratch vector for getWorldPosition — avoids allocation in useFrame
const _worldPos = new THREE.Vector3();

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

  const segments = 16;

  const groupRef = useRef<THREE.Group>(null!);
  const meshRef = useRef<THREE.Mesh>(null!);
  const moonRef = useRef<THREE.Mesh>(null!);
  const hoveredRef = useRef(false);

  const color = PLANET_COLORS[data.name.toLowerCase()] ?? 0xcccccc;

  // Memoized geometries and materials
  const planetGeo = useMemo(
    () => new THREE.SphereGeometry(data.radius, segments, segments),
    [data.radius, segments],
  );
  const planetMat = useMemo(() => new THREE.MeshLambertMaterial({ color }), [color]);

  const ringGeo = useMemo(
    () =>
      data.ring
        ? new THREE.RingGeometry(data.ring.innerRadius, data.ring.outerRadius, segments)
        : null,
    [data.ring, segments],
  );
  const ringMat = useMemo(
    () =>
      data.ring
        ? new THREE.MeshLambertMaterial({
            color: PLANET_COLORS[data.name.toLowerCase()] ?? 0xcccccc,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.6,
          })
        : null,
    [data.ring, data.name],
  );

  const moonGeo = useMemo(
    () => (data.name === 'Earth' ? new THREE.SphereGeometry(MOON_DATA.radius, 16, 16) : null),
    [data.name],
  );
  const moonMat = useMemo(
    () => (data.name === 'Earth' ? new THREE.MeshLambertMaterial({ color: MOON_COLOR }) : null),
    [data.name],
  );

  // Dispose all GPU resources on unmount
  useDisposeAll([planetGeo, planetMat, ringGeo, ringMat, moonGeo, moonMat]);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();

    if (groupRef.current) {
      groupRef.current.position.x = Math.cos(t * data.orbitSpeed * 10) * data.distance;
      groupRef.current.position.z = Math.sin(t * data.orbitSpeed * 10) * data.distance;

      // Write position to store when selected
      if (isSelected) {
        groupRef.current.getWorldPosition(_worldPos);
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
      e.stopPropagation();
      useAppStore.getState().selectPlanet(data);
    },
    [data],
  );

  const handlePointerOver = useCallback((e: ThreeEvent<PointerEvent>) => {
    hoveredRef.current = true;
    document.body.style.cursor = 'pointer';
    const mesh = e.object as THREE.Mesh;
    const mat = mesh.material as THREE.MeshLambertMaterial;
    mat.emissive.set('#334');
    mat.emissiveIntensity = 0.3;
  }, []);

  const handlePointerOut = useCallback((e: ThreeEvent<PointerEvent>) => {
    hoveredRef.current = false;
    document.body.style.cursor = 'default';
    const mesh = e.object as THREE.Mesh;
    const mat = mesh.material as THREE.MeshLambertMaterial;
    mat.emissive.set('#000');
    mat.emissiveIntensity = 0;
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

      {data.name === 'Earth' && moonGeo && moonMat && (
        <mesh ref={moonRef} geometry={moonGeo} material={moonMat} />
      )}
    </group>
  );
}
