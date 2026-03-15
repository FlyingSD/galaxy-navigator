import * as THREE from 'three';
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useDispose } from '../hooks/useDispose';
import { worldOffset } from '../core/floatingOrigin';

const FADE_START = 220;
const FADE_END = 350;

interface OrbitRingProps {
  distance: number;
  eccentricity?: number;
  color?: string;
}

export function OrbitRing({ distance, eccentricity = 0, color = '#ffffff' }: OrbitRingProps) {
  const matRef = useRef<THREE.LineBasicMaterial>(null);

  const geometry = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    const segments = 128;
    const a = distance;
    const b = a * Math.sqrt(1 - eccentricity * eccentricity);
    const cx = -a * eccentricity;

    for (let i = 0; i <= segments; i++) {
      const angle = (i / segments) * Math.PI * 2;
      pts.push(new THREE.Vector3(cx + Math.cos(angle) * a, 0, Math.sin(angle) * b));
    }
    return new THREE.BufferGeometry().setFromPoints(pts);
  }, [distance, eccentricity]);

  useDispose(geometry);

  useFrame(() => {
    if (!matRef.current) return;
    const dist = worldOffset.length();
    if (dist < FADE_START) {
      matRef.current.opacity = 0.18;
    } else if (dist > FADE_END) {
      matRef.current.opacity = 0;
    } else {
      const t = (dist - FADE_START) / (FADE_END - FADE_START);
      matRef.current.opacity = 0.18 * (1 - t);
    }
  });

  return (
    <line>
      <primitive object={geometry} attach="geometry" />
      <lineBasicMaterial ref={matRef} color={color} opacity={0.18} transparent />
    </line>
  );
}
