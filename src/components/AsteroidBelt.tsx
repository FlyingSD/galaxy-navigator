import { useMemo, useEffect, useRef, useState, useCallback } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { useGLTF } from '@react-three/drei';
import { ASTEROID_BELT, KUIPER_BELT, auToVisual } from '../data/planets';
import { useAppStore } from '../stores/useAppStore';
import { usePanelStore } from '../stores/usePanelStore';
import { worldOffset, dragState, DRAG_THRESHOLD } from '../core/floatingOrigin';
import { getSimTime } from '../core/simTime';

// Scratch vector for belt click position
const _beltPos = new THREE.Vector3();

// Seeded random — deterministic positions
function seededRandom(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807 + 0) % 2147483647;
    return s / 2147483647;
  };
}

interface BeltParticle {
  position: THREE.Vector3;
  rotation: THREE.Euler;
  scale: number;
}

function generateBeltParticles(
  innerAU: number,
  outerAU: number,
  count: number,
  ySpread: number,
  scaleMin: number,
  scaleMax: number,
  seed: number,
): BeltParticle[] {
  const rand = seededRandom(seed);
  const particles: BeltParticle[] = [];

  for (let i = 0; i < count; i++) {
    const t = rand();
    const au = innerAU + (outerAU - innerAU) * (0.3 * t + 0.7 * t * t);
    const dist = auToVisual(au);
    const angle = rand() * Math.PI * 2;
    const y = (rand() - 0.5) * ySpread;
    const wobble = 1 + (rand() - 0.5) * 0.08;

    particles.push({
      position: new THREE.Vector3(
        Math.cos(angle) * dist * wobble,
        y,
        Math.sin(angle) * dist * wobble,
      ),
      rotation: new THREE.Euler(rand() * Math.PI * 2, rand() * Math.PI * 2, rand() * Math.PI * 2),
      scale: scaleMin + rand() * (scaleMax - scaleMin),
    });
  }
  return particles;
}

// Pre-compute particles
const asteroidParticles = generateBeltParticles(
  ASTEROID_BELT.innerAU,
  ASTEROID_BELT.outerAU,
  800,
  1.5,
  0.08,
  0.35,
  42,
);

const kuiperParticles = generateBeltParticles(
  KUIPER_BELT.innerAU,
  KUIPER_BELT.outerAU,
  500,
  8.0,
  0.1,
  0.5,
  137,
);

// Scratch objects
const _matrix = new THREE.Matrix4();
const _position = new THREE.Vector3();
const _quaternion = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _euler = new THREE.Euler();

/** Instanced 3D asteroid models — no interaction, just visuals */
function InstancedRocks({
  particles,
  modelUrl,
  color,
  rotationSpeed,
}: {
  particles: BeltParticle[];
  modelUrl: string;
  color: string;
  rotationSpeed: number;
}) {
  const { scene } = useGLTF(modelUrl);
  const meshRef = useRef<THREE.InstancedMesh>(null);

  const geometry = useMemo(() => {
    let geo: THREE.BufferGeometry | null = null;
    scene.traverse((child: THREE.Object3D) => {
      if (!geo && child instanceof THREE.Mesh) {
        geo = child.geometry as THREE.BufferGeometry;
      }
    });
    return geo;
  }, [scene]);

  const material = useMemo(
    () => new THREE.MeshLambertMaterial({ color, depthWrite: true }),
    [color],
  );

  useEffect(() => {
    if (!meshRef.current) return;
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      _position.copy(p.position);
      _euler.copy(p.rotation);
      _quaternion.setFromEuler(_euler);
      _scale.setScalar(p.scale);
      _matrix.compose(_position, _quaternion, _scale);
      meshRef.current.setMatrixAt(i, _matrix);
    }
    meshRef.current.instanceMatrix.needsUpdate = true;
  }, [particles]);

  useFrame(() => {
    if (meshRef.current) {
      meshRef.current.rotation.y = getSimTime() * rotationSpeed;
    }
  });

  useEffect(() => {
    return () => {
      material.dispose();
    };
  }, [material]);

  if (!geometry) return null;

  return (
    <instancedMesh
      ref={meshRef}
      args={[geometry, material, particles.length]}
      frustumCulled={false}
      raycast={() => null}
    />
  );
}

/** Invisible ring hitbox + highlight on hover for entire belt zone */
function BeltHitzone({
  innerAU,
  outerAU,
  nameBg,
}: {
  innerAU: number;
  outerAU: number;
  nameBg: string;
}) {
  const [hovered, setHovered] = useState(false);
  const innerR = auToVisual(innerAU);
  const outerR = auToVisual(outerAU);

  // Invisible ring for raycasting
  const hitGeo = useMemo(() => new THREE.RingGeometry(innerR, outerR, 64), [innerR, outerR]);
  const hitMat = useMemo(
    () => new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide }),
    [],
  );

  // Highlight: two thin edge rings (top/bottom of belt) + very subtle glass fill
  const midR = (innerR + outerR) / 2;
  const tubeR = (outerR - innerR) / 2;

  // Top edge ring — constellation-blue color
  const topRingGeo = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 128; i++) {
      const a = (i / 128) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * midR, tubeR * 0.4, Math.sin(a) * midR));
    }
    return new THREE.BufferGeometry().setFromPoints(pts);
  }, [midR, tubeR]);

  // Bottom edge ring
  const bottomRingGeo = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 128; i++) {
      const a = (i / 128) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * midR, -tubeR * 0.4, Math.sin(a) * midR));
    }
    return new THREE.BufferGeometry().setFromPoints(pts);
  }, [midR, tubeR]);

  // Very subtle glass fill — torus with extremely low opacity
  const glassTorus = useMemo(() => new THREE.TorusGeometry(midR, tubeR, 8, 64), [midR, tubeR]);
  const glassMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#88bbee',
        transparent: true,
        opacity: 0.045,
        side: THREE.BackSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [],
  );

  const handlePointerOver = useCallback((e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    setHovered(true);
    document.body.style.cursor = 'pointer';
  }, []);

  const handlePointerOut = useCallback(() => {
    setHovered(false);
    document.body.style.cursor = 'default';
  }, []);

  const handleClick = useCallback(
    (e: ThreeEvent<MouseEvent>) => {
      if (dragState.distance > DRAG_THRESHOLD) return;
      e.stopPropagation();
      const store = useAppStore.getState();
      store.selectPlanet(null);
      // e.point is in Three.js world space (after WorldGroup -worldOffset transform)
      // Transform back to solar system coordinates by adding worldOffset
      _beltPos.copy(e.point).add(worldOffset);
      // Radius: small enough to see asteroids up close, proportional to belt width
      const beltWidth = outerR - innerR;
      store.setCameraTarget(_beltPos, Math.max(beltWidth * 0.08, 2));
      usePanelStore.getState().selectObject({ label: nameBg, type: 'dso', rgb: [224, 96, 85] });
    },
    [innerR, outerR, nameBg],
  );

  useEffect(() => {
    return () => {
      hitGeo.dispose();
      hitMat.dispose();
      topRingGeo.dispose();
      bottomRingGeo.dispose();
      glassTorus.dispose();
      glassMat.dispose();
    };
  }, [hitGeo, hitMat, topRingGeo, bottomRingGeo, glassTorus, glassMat]);

  return (
    <group>
      {/* Invisible hit zone */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        geometry={hitGeo}
        material={hitMat}
        onPointerOver={handlePointerOver}
        onPointerOut={handlePointerOut}
        onClick={handleClick}
      />

      {/* Highlight — two thin rings + glass fill, only when hovered */}
      {hovered && (
        <group>
          {/* Top edge — thin constellation-blue line */}
          <line>
            <primitive object={topRingGeo} attach="geometry" />
            <lineBasicMaterial color="#99ccee" opacity={0.4} transparent />
          </line>
          {/* Bottom edge */}
          <line>
            <primitive object={bottomRingGeo} attach="geometry" />
            <lineBasicMaterial color="#99ccee" opacity={0.4} transparent />
          </line>
          {/* Glass fill removed — just the two edge lines */}
        </group>
      )}
    </group>
  );
}

export function AsteroidBelt() {
  return (
    <>
      {/* 3D asteroid rocks */}
      <InstancedRocks
        particles={asteroidParticles}
        modelUrl="/models/asteroid.glb"
        color="#8a7b6a"
        rotationSpeed={0.015}
      />
      <InstancedRocks
        particles={kuiperParticles}
        modelUrl="/models/asteroid2.glb"
        color="#99aabb"
        rotationSpeed={0.002}
      />

      {/* Invisible hit zones + hover highlight */}
      <BeltHitzone
        innerAU={ASTEROID_BELT.innerAU}
        outerAU={ASTEROID_BELT.outerAU}
        nameBg="Астероиден пояс"
      />
      <BeltHitzone
        innerAU={KUIPER_BELT.innerAU}
        outerAU={KUIPER_BELT.outerAU}
        nameBg="Пояс на Кайпер"
      />
    </>
  );
}

useGLTF.preload('/models/asteroid.glb');
useGLTF.preload('/models/asteroid2.glb');
