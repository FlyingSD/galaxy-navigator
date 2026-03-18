import { useRef, useCallback } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { useGLTF, Clone, Billboard, Text } from '@react-three/drei';
import * as THREE from 'three';

import { PLANETS, auToVisual, orbitSpeedFromPeriod } from '../data/planets';
import { useAppStore } from '../stores/useAppStore';

// Configure Draco loader for compressed models
useGLTF.setDecoderPath('/draco/');

// ── Spacecraft data ──
// Scales calculated from GLB bounding boxes → ~0.13 scene units each (≈1/4 Moon)
// parentBody: planet name or 'Sun'
// orbitRadius: scene units from parent center
// orbitSpeed: radians per second

export interface SpacecraftData {
  model: string;
  nameBg: string;
  parentBody: string;
  orbitRadius: number;
  orbitSpeed: number;
  orbitTilt: number;
  scale: number;
  info: string;
}

export const SPACECRAFT: SpacecraftData[] = [
  // ── Earth orbiters ──
  {
    model: '/models/iss.glb',
    nameBg: 'МКС',
    parentBody: 'Earth',
    orbitRadius: 1.6,
    orbitSpeed: 0.3,
    orbitTilt: 0.4,
    scale: 0.0012,
    info: 'Международна космическа станция — 408 км орбита',
  },
  {
    model: '/models/jwst.glb',
    nameBg: 'Джеймс Уеб',
    parentBody: 'Earth',
    orbitRadius: 2.8,
    orbitSpeed: 0.08,
    orbitTilt: -0.2,
    scale: 0.006,
    info: 'Космически телескоп — наблюдава Вселената в инфрачервен спектър',
  },
  {
    model: '/models/spacecraft/hubble.glb',
    nameBg: 'Хъбъл',
    parentBody: 'Earth',
    orbitRadius: 1.8,
    orbitSpeed: 0.25,
    orbitTilt: 0.5,
    scale: 0.00025,
    info: 'Космически телескоп Хъбъл — 547 км орбита',
  },
  // ── Sun orbiter ──
  {
    model: '/models/spacecraft/parker-solar-probe.glb',
    nameBg: 'Паркър',
    parentBody: 'Sun',
    orbitRadius: auToVisual(0.06),
    orbitSpeed: 0.5,
    orbitTilt: 0.06,
    scale: 0.02,
    info: 'Parker Solar Probe — най-близо до Слънцето, 6.2 млн км',
  },
  // ── Jupiter orbiter ──
  {
    model: '/models/spacecraft/juno.glb',
    nameBg: 'Джуно',
    parentBody: 'Jupiter',
    orbitRadius: 4.5,
    orbitSpeed: 0.15,
    orbitTilt: 0.3,
    scale: 0.006,
    info: 'Сонда Джуно — изследва Юпитер от 2016 г.',
  },
  // ── Saturn orbiter ──
  {
    model: '/models/spacecraft/cassini.glb',
    nameBg: 'Касини',
    parentBody: 'Saturn',
    orbitRadius: 4.0,
    orbitSpeed: 0.1,
    orbitTilt: -0.25,
    scale: 0.002,
    info: 'Сонда Касини — изследва Сатурн 2004–2017',
  },
  // ── Deep space travelers ──
  {
    model: '/models/spacecraft/voyager.glb',
    nameBg: 'Вояджър 1',
    parentBody: 'Sun',
    orbitRadius: auToVisual(155),
    orbitSpeed: 0.02,
    orbitTilt: 0.6,
    scale: 0.38,
    info: 'Вояджър 1 — най-далечният човешки обект, 155 AU от Слънцето',
  },
  {
    model: '/models/spacecraft/new-horizons.glb',
    nameBg: 'Ню Хорайзънс',
    parentBody: 'Sun',
    orbitRadius: auToVisual(58),
    orbitSpeed: 0.04,
    orbitTilt: -0.15,
    scale: 0.043,
    info: 'New Horizons — прелетя покрай Плутон (2015), сега в пояса на Куипер',
  },
];

// ── Module-level scratch: avoid alloc in useFrame ──
const _parentPos = { x: 0, z: 0 };
const _scPos = new THREE.Vector3();
const _clickPos = new THREE.Vector3();

// Camera follow radius — matches visual model size (~0.13 units across)
// CameraController: small objects (r<0.3) → orbitDist=r*3, minDist=r*2.5
// With 0.07: orbitDist=0.21 (model fills ~60% screen), minDist=0.175
const SPACECRAFT_CAM_RADIUS = 0.07;

/** Find planet visual distance and compute its current orbit position */
function getParentPosition(parentBody: string, elapsed: number): { x: number; z: number } {
  if (parentBody === 'Sun') {
    _parentPos.x = 0;
    _parentPos.z = 0;
    return _parentPos;
  }

  const planet = PLANETS.find((p) => p.name === parentBody);
  if (!planet) {
    _parentPos.x = 0;
    _parentPos.z = 0;
    return _parentPos;
  }

  const speed = orbitSpeedFromPeriod(planet.orbitalPeriodDays);
  const M0 = (planet.meanAnomalyDeg * Math.PI) / 180;
  const angle = M0 + speed * elapsed;
  _parentPos.x = Math.cos(angle) * planet.distance;
  _parentPos.z = Math.sin(angle) * planet.distance;
  return _parentPos;
}

/** Compute current world position of a spacecraft (for POI panel).
 *  Pass elapsed = clock time in seconds (e.g. performance.now()/1000). */
export function getSpacecraftWorldPosition(data: SpacecraftData, elapsed: number): THREE.Vector3 {
  const parent = getParentPosition(data.parentBody, elapsed);
  const angle = elapsed * data.orbitSpeed;
  const cosT = Math.cos(data.orbitTilt);
  const sinT = Math.sin(data.orbitTilt);
  _scPos.set(
    parent.x + Math.cos(angle) * data.orbitRadius,
    Math.sin(angle) * data.orbitRadius * sinT,
    parent.z + Math.sin(angle) * data.orbitRadius * cosT,
  );
  return _scPos;
}

function SpacecraftModel({ data }: { data: SpacecraftData }) {
  const groupRef = useRef<THREE.Group>(null);
  const { scene } = useGLTF(data.model);

  const handleClick = useCallback(
    (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      if (!groupRef.current) return;
      const store = useAppStore.getState();
      store.selectPlanet(null);
      _clickPos.copy(groupRef.current.position);
      store.setCameraTarget(_clickPos, SPACECRAFT_CAM_RADIUS);
    },
    [],
  );

  useFrame(({ clock }) => {
    if (!groupRef.current) return;
    const t = clock.getElapsedTime();

    const parent = getParentPosition(data.parentBody, t);

    // Orbit around parent with tilt
    const angle = t * data.orbitSpeed;
    const cosT = Math.cos(data.orbitTilt);
    const sinT = Math.sin(data.orbitTilt);
    const ox = Math.cos(angle) * data.orbitRadius;
    const oy = Math.sin(angle) * data.orbitRadius * sinT;
    const oz = Math.sin(angle) * data.orbitRadius * cosT;

    groupRef.current.position.set(parent.x + ox, oy, parent.z + oz);

    // Keep updating camera target if following this spacecraft
    const target = useAppStore.getState().cameraTarget;
    if (target) {
      const dx = target.position.x - groupRef.current.position.x;
      const dz = target.position.z - groupRef.current.position.z;
      const dist = Math.sqrt(dx * dx + dz * dz);
      if (dist < data.orbitRadius * 0.5 + 1) {
        target.position.copy(groupRef.current.position);
      }
    }

    // Very slow rotation
    groupRef.current.rotation.y += 0.0005;
  });

  return (
    <group ref={groupRef}>
      <Clone object={scene} scale={data.scale} />
      {/* Invisible hit area — large for easy clicking */}
      <mesh onClick={handleClick} visible={false}>
        <sphereGeometry args={[0.8, 8, 6]} />
        <meshBasicMaterial />
      </mesh>
      <Billboard follow lockX={false} lockY={false} lockZ={false}>
        <Text
          fontSize={0.35}
          color="#88bbff"
          anchorX="center"
          anchorY="bottom"
          position={[0, 0.15, 0]}
          outlineWidth={0.02}
          outlineColor="#000000"
        >
          {data.nameBg}
        </Text>
      </Billboard>
    </group>
  );
}

export function Satellites() {
  return (
    <>
      {SPACECRAFT.map((data) => (
        <SpacecraftModel key={data.nameBg} data={data} />
      ))}
    </>
  );
}
