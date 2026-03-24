import { useEffect, useLayoutEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import { useGLTF, Clone, Billboard, Text, OrbitControls, Environment } from '@react-three/drei';
import * as THREE from 'three';

import { useAppStore } from '../stores/useAppStore';
import { SPACECRAFT } from './Satellites';

/**
 * SpacecraftDetail — scene-swap detail view for a single spacecraft.
 * Loads GLB model, centers it, lets user orbit around it with OrbitControls.
 * ESC → back to galaxy.
 */
export function SpacecraftDetail({ spacecraftId }: { spacecraftId: string }) {
  const data = useMemo(
    () =>
      SPACECRAFT.find(
        (s) =>
          s.nameBg === spacecraftId ||
          s.model.split('/').pop()?.replace('.glb', '') === spacecraftId,
      ),
    [spacecraftId],
  );

  const gltf = useGLTF(data?.model ?? '');
  const camera = useThree((s) => s.camera);

  // Compute bounding box → auto-scale + center
  const { modelScale, modelOffset } = useMemo(() => {
    if (!gltf) return { modelScale: 1, modelOffset: [0, 0, 0] as [number, number, number] };
    const box = new THREE.Box3().setFromObject(gltf.scene);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);
    const maxDim = Math.max(size.x, size.y, size.z);
    const s = maxDim > 0 ? 1.5 / maxDim : 1;
    return {
      modelScale: s,
      modelOffset: [-center.x * s, -center.y * s, -center.z * s] as [number, number, number],
    };
  }, [gltf]);

  // Position camera before first paint (useLayoutEffect prevents 1-frame glitch).
  // Cleanup resets camera to origin for CameraController (OrbitControls moves it).
  useLayoutEffect(() => {
    if (!data) return;
    camera.position.set(1.2, 0.8, 3);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    return () => {
      camera.position.set(0, 0, 0);
    };
  }, [data, camera]);

  // ESC → back to galaxy
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') useAppStore.getState().swapToGalaxy();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (!data || !gltf) return null;

  return (
    <>
      <ambientLight intensity={0.6} />
      <directionalLight position={[5, 5, 5]} intensity={1.0} />
      <directionalLight position={[-3, -2, -4]} intensity={0.3} />

      {/* 3D Model — auto-scaled and centered at origin */}
      <group position={modelOffset}>
        <Clone object={gltf.scene} scale={modelScale} />
      </group>

      {/* Name */}
      <Billboard follow position={[0, 1.4, 0]}>
        <Text
          fontSize={0.25}
          color="#88ccff"
          anchorX="center"
          anchorY="bottom"
          outlineWidth={0.015}
          outlineColor="#000000"
        >
          {data.nameBg}
        </Text>
      </Billboard>

      {/* Description */}
      <Billboard follow position={[0, 1.1, 0]}>
        <Text
          fontSize={0.1}
          color="#aaaacc"
          anchorX="center"
          anchorY="bottom"
          maxWidth={4}
        >
          {data.info}
        </Text>
      </Billboard>

      {/* Milky Way skybox background */}
      <Environment files="/textures/cosmos/milkyway_4k.jpg" background backgroundIntensity={0.6} />

      {/* OrbitControls — user rotates around the model */}
      <OrbitControls
        target={[0, 0, 0]}
        enablePan={false}
        enableZoom={true}
        minDistance={0.5}
        maxDistance={8}
        autoRotate
        autoRotateSpeed={0.5}
      />
    </>
  );
}
