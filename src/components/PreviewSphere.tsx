import { useRef, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { Hud, PerspectiveCamera } from '@react-three/drei';
import * as THREE from 'three';
import { useAppStore } from '../stores/useAppStore';
import { useManagedTexture } from '../hooks/useTexture';
import { useDispose } from '../hooks/useDispose';

// ── Texture path per planet (mirrors Planet.tsx) ──────────────────────────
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

const PLANET_COLORS: Record<string, number> = {
  mercury: 0xaaaaaa,
  venus: 0xe8b862,
  earth: 0x4488ff,
  mars: 0xcc6644,
  jupiter: 0xccaa77,
  saturn: 0xddc488,
  uranus: 0x88ccdd,
  neptune: 0x4466cc,
};

/**
 * PreviewSphere — holographic planet preview rendered in a Hud scene.
 * Shows a rotating textured sphere with a holographic teal rim ring.
 * Placed inside Canvas, renders in screen-space via drei <Hud>.
 */
export function PreviewSphere() {
  const previewTarget = useAppStore((s) => s.previewTarget);
  if (!previewTarget) return null;
  return <PreviewHud key={previewTarget.name} />;
}

function PreviewHud() {
  const previewTarget = useAppStore((s) => s.previewTarget);
  const meshRef = useRef<THREE.Mesh>(null!);
  const rimRef = useRef<THREE.Mesh>(null!);
  const scanRef = useRef<THREE.Mesh>(null!);

  const data = previewTarget!;
  const nameKey = data.name.toLowerCase();
  const texturePath = PLANET_TEXTURES[nameKey] ?? '';
  const fallbackColor = PLANET_COLORS[nameKey] ?? 0xcccccc;

  const texture = useManagedTexture(texturePath);

  // Planet sphere — fixed visual size in Hud space
  const SPHERE_R = 1.8;
  const SEGMENTS = 48;

  const geo = useMemo(() => new THREE.SphereGeometry(SPHERE_R, SEGMENTS, SEGMENTS), []);
  useDispose(geo);

  const mat = useMemo(() => {
    if (texture) {
      return new THREE.MeshStandardMaterial({
        map: texture,
        roughness: 0.7,
        metalness: 0.05,
      });
    }
    return new THREE.MeshLambertMaterial({ color: fallbackColor });
  }, [texture, fallbackColor]);
  useDispose(mat);

  // Holographic rim ring — teal, additive blending
  const rimGeo = useMemo(
    () => new THREE.RingGeometry(SPHERE_R * 1.15, SPHERE_R * 1.22, 64),
    [],
  );
  useDispose(rimGeo);

  const rimMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: new THREE.Color('#3edae0'),
        transparent: true,
        opacity: 0.3,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    [],
  );
  useDispose(rimMat);

  // Scan line sweep — a thin disc that moves top to bottom
  const scanGeo = useMemo(
    () => new THREE.PlaneGeometry(SPHERE_R * 2.6, 0.06),
    [],
  );
  useDispose(scanGeo);

  const scanMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: new THREE.Color('#3edae0'),
        transparent: true,
        opacity: 0.35,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    [],
  );
  useDispose(scanMat);

  // Rotate planet + rim + scan line each frame
  useFrame((_state, dt) => {
    if (!meshRef.current) return;

    // Slow planet rotation
    meshRef.current.rotation.y += dt * 0.3;

    // Counter-clockwise rim rotation
    if (rimRef.current) {
      rimRef.current.rotation.z -= dt * 0.15;
    }

    // Scan line sweep (3s cycle, top to bottom)
    if (scanRef.current) {
      const cycle = (_state.clock.elapsedTime % 3) / 3; // 0→1
      scanRef.current.position.y = SPHERE_R * (1 - 2 * cycle);
      (scanRef.current.material as THREE.MeshBasicMaterial).opacity = 0.35 * (1 - Math.abs(cycle - 0.5) * 2);
    }
  });

  return (
    <Hud renderPriority={2}>
      <PerspectiveCamera makeDefault position={[0, 0, 6]} fov={40} />

      {/* Lighting — fixed directional for consistent look */}
      <ambientLight intensity={0.3} />
      <directionalLight position={[3, 2, 4]} intensity={1.2} />

      {/* Planet sphere — offset left so it doesn't block the data card */}
      <group position={[-1.2, -0.2, 0]}>
        <mesh
          ref={meshRef}
          rotation={[data.tilt, 0, 0]}
          geometry={geo}
          material={mat}
        />

        {/* Holographic rim ring */}
        <mesh ref={rimRef} geometry={rimGeo} material={rimMat} />

        {/* Scan line */}
        <mesh ref={scanRef} geometry={scanGeo} material={scanMat} position={[0, SPHERE_R, 0.1]} />
      </group>
    </Hud>
  );
}
