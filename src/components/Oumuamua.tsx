import { useRef, useCallback } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { useGLTF, Clone, Billboard, Text } from '@react-three/drei';
import * as THREE from 'three';

import { auToVisual } from '../data/planets';
import { useAppStore } from '../stores/useAppStore';
import { usePanelStore } from '../stores/usePanelStore';
import { dragState, DRAG_THRESHOLD } from '../core/floatingOrigin';

// ── Fictional elliptical orbit (real orientation, fictional eccentricity) ──
// Real JPL angles — keeps the distinctive steep retrograde plane
const I_RAD = (122.7417062847286 * Math.PI) / 180; // inclination (retrograde!)
const OMEGA_RAD = (24.59690955523242 * Math.PI) / 180; // Ω — long. ascending node
const W_RAD = (241.8105360304898 * Math.PI) / 180; // ω — arg. perihelion

// Fictional orbital parameters — captured into an elongated ellipse
const SEMI_MAJOR_AU = 3.2; // between Mars and Jupiter
const ECCENTRICITY = 0.55; // elongated but stable
const ORBIT_PERIOD_SEC = 15 * 60; // 15 minutes real time for full orbit
const ORBIT_SPEED = (2 * Math.PI) / ORBIT_PERIOD_SEC; // rad/sec

// Model: ~Moon-sized visually (Moon visualRadius = 0.27)
// GLB bounding box is ~25 units long → scale to ~0.6 scene units long
const MODEL_SCALE = 0.025;

// ── Precomputed rotation matrix: orbital plane → ecliptic ──
const cosW = Math.cos(W_RAD);
const sinW = Math.sin(W_RAD);
const cosO = Math.cos(OMEGA_RAD);
const sinO = Math.sin(OMEGA_RAD);
const cosI = Math.cos(I_RAD);
const sinI = Math.sin(I_RAD);

// PQW → ecliptic (P = perihelion dir, Q = 90° ahead in orbit)
const Px = cosO * cosW - sinO * sinW * cosI;
const Py = sinO * cosW + cosO * sinW * cosI;
const Pz = sinW * sinI;
const Qx = -cosO * sinW - sinO * cosW * cosI;
const Qy = -sinO * sinW + cosO * cosW * cosI;
const Qz = cosW * sinI;

// ── Module-level scratch vectors (zero alloc in useFrame) ──
const _pos = new THREE.Vector3();
const _clickPos = new THREE.Vector3();

// Camera follow radius — visual model is ~0.6 units long
const OUMUAMUA_CAM_RADIUS = 0.3;

// ── Standard Kepler solver (elliptical): M = E - e·sin(E) ──
function solveKepler(M: number, e: number): number {
  let E = M;
  for (let i = 0; i < 15; i++) {
    E = E - (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  }
  return E;
}

/** Compute 3D scene position from mean anomaly M (radians) */
function computePosition(M: number, out: THREE.Vector3): void {
  const E = solveKepler(M, ECCENTRICITY);
  const cosE = Math.cos(E);
  const sinE = Math.sin(E);

  // Position in orbital plane (AU)
  const x_orb = SEMI_MAJOR_AU * (cosE - ECCENTRICITY);
  const y_orb = SEMI_MAJOR_AU * Math.sqrt(1 - ECCENTRICITY * ECCENTRICITY) * sinE;

  // Rotate to ecliptic (AU)
  const xe = Px * x_orb + Qx * y_orb;
  const ye = Py * x_orb + Qy * y_orb;
  const ze = Pz * x_orb + Qz * y_orb;

  // Radial distance → visual scale (consistent with planet rendering)
  const r_au = Math.sqrt(xe * xe + ye * ye + ze * ze);
  const r_vis = auToVisual(Math.max(r_au, 0.01));
  const s = r_vis / Math.max(r_au, 0.001);

  // Ecliptic → scene: x→x, z→ecliptic_y, y→ecliptic_z (up)
  out.set(xe * s, ze * s, ye * s);
}

// Ensure Draco decoder is configured
useGLTF.setDecoderPath('/draco/');

export function Oumuamua() {
  const groupRef = useRef<THREE.Group>(null);
  const meanAnomalyRef = useRef(0);
  const { scene } = useGLTF('/models/oumuamua.glb');


  const handleClick = useCallback((e: ThreeEvent<MouseEvent>) => {
    if (dragState.distance > DRAG_THRESHOLD) return;
    e.stopPropagation();
    if (!groupRef.current) return;
    const store = useAppStore.getState();
    store.selectPlanet(null);
    _clickPos.copy(groupRef.current.position);
    store.setCameraTarget(_clickPos, OUMUAMUA_CAM_RADIUS);
    usePanelStore.getState().selectObject({ label: 'Оумуамуа', type: 'dso', rgb: [224, 96, 85] });
  }, []);

  useFrame((_, delta) => {
    if (!groupRef.current) return;

    // Advance mean anomaly continuously (full orbit in 15 min)
    meanAnomalyRef.current += delta * ORBIT_SPEED;

    computePosition(meanAnomalyRef.current, _pos);
    groupRef.current.position.copy(_pos);

    // Slow chaotic tumble (ʻOumuamua was observed tumbling)
    groupRef.current.rotation.x += delta * 0.3;
    groupRef.current.rotation.z += delta * 0.15;

    // Keep updating camera target if following
    const target = useAppStore.getState().cameraTarget;
    if (target) {
      const dx = target.position.x - groupRef.current.position.x;
      const dz = target.position.z - groupRef.current.position.z;
      if (Math.sqrt(dx * dx + dz * dz) < 2) {
        target.position.copy(groupRef.current.position);
      }
    }
  });

  return (
    <>
      {/* ʻOumuamua model + label */}
      <group ref={groupRef}>
        <group scale={MODEL_SCALE}>
          <Clone object={scene} />
        </group>
        {/* Invisible hit area for easy clicking */}
        <mesh
          onClick={handleClick}
          onPointerOver={() => { document.body.style.cursor = 'pointer'; }}
          onPointerOut={() => { document.body.style.cursor = 'default'; }}
          visible={false}
        >
          <sphereGeometry args={[0.8, 8, 6]} />
          <meshBasicMaterial />
        </mesh>
        <Billboard follow lockX={false} lockY={false} lockZ={false}>
          <Text
            fontSize={0.6}
            color="#ffcc88"
            anchorX="center"
            anchorY="bottom"
            position={[0, 0.8, 0]}
            outlineWidth={0.04}
            outlineColor="#000000"
          >
            1I/Оумуамуа
          </Text>
        </Billboard>
      </group>
    </>
  );
}
