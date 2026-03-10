import { useRef, useMemo, useCallback } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { MOON_DATA, type PlanetData } from '../data/planets';
import { useAppStore } from '../stores/useAppStore';
import { useManagedTexture } from '../hooks/useTexture';
import { useDisposeAll } from '../hooks/useDispose';

// Module-level scratch vector for getWorldPosition — avoids allocation in useFrame
const _worldPos = new THREE.Vector3();

interface PlanetProps {
  data: PlanetData;
}

export function Planet({ data }: PlanetProps) {
  const isSelected = useAppStore((s) => s.selectedPlanet?.name === data.name);
  const zoomLevel = useAppStore((s) => s.zoomLevel);
  const segments = isSelected && zoomLevel >= 4 ? 32 : 16;
  const groupRef = useRef<THREE.Group>(null!);
  const meshRef = useRef<THREE.Mesh>(null!);
  const moonRef = useRef<THREE.Mesh>(null!);
  const hoveredRef = useRef(false);

  const useHighRes = isSelected && zoomLevel >= 3;
  const texPath = useHighRes ? data.textures.high : data.textures.low;
  const texture = useManagedTexture(texPath);
  const moonTexPath =
    data.name === 'Earth' ? (useHighRes ? MOON_DATA.textures.high : MOON_DATA.textures.low) : '';
  const moonTexture = useManagedTexture(moonTexPath);
  const ringTexPath = data.ring
    ? useHighRes
      ? data.ring.textures.high
      : data.ring.textures.low
    : '';
  const ringTexture = useManagedTexture(ringTexPath);

  // Memoized geometries and materials
  const planetGeo = useMemo(
    () => new THREE.SphereGeometry(data.radius, segments, segments),
    [data.radius, segments],
  );
  const planetMat = useMemo(() => new THREE.MeshLambertMaterial({ map: texture }), [texture]);

  const ringGeo = useMemo(
    () =>
      data.ring
        ? new THREE.RingGeometry(data.ring.innerRadius, data.ring.outerRadius, segments)
        : null,
    [data.ring, segments],
  );
  const ringMat = useMemo(
    () =>
      data.ring && ringTexture
        ? new THREE.MeshLambertMaterial({
            map: ringTexture,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.8,
          })
        : null,
    [data.ring, ringTexture],
  );

  const moonGeo = useMemo(
    () => (data.name === 'Earth' ? new THREE.SphereGeometry(MOON_DATA.radius, 16, 16) : null),
    [data.name],
  );
  const moonMat = useMemo(
    () =>
      data.name === 'Earth' && moonTexture
        ? new THREE.MeshLambertMaterial({ map: moonTexture })
        : null,
    [data.name, moonTexture],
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
