import { useRef, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { SUN_DATA } from '../data/planets';
import { useDispose } from '../hooks/useDispose';
import { starLUT } from '../lib/starLUT';
import { getRgbFromTemperature } from '../lib/specrend';
import vertexShader from '../shaders/sun.vert.glsl';
import fragmentShader from '../shaders/sun.frag.glsl';

// Sun color from specrend (5778K) with saturation boost — matches StarDetail pipeline
const _sunRgb = getRgbFromTemperature(5778);
const _sunLum = _sunRgb[0] * 0.299 + _sunRgb[1] * 0.587 + _sunRgb[2] * 0.114;
const _sat = 1.8;
const SUN_COLOR = new THREE.Color(
  Math.max(0, Math.min(1, _sunLum + (_sunRgb[0] - _sunLum) * _sat)),
  Math.max(0, Math.min(1, _sunLum + (_sunRgb[1] - _sunLum) * _sat)),
  Math.max(0, Math.min(1, _sunLum + (_sunRgb[2] - _sunLum) * _sat)),
);

export function Sun() {
  const meshRef = useRef<THREE.Mesh>(null!);

  const geometry = useMemo(() => new THREE.SphereGeometry(SUN_DATA.radius, 48, 48), []);

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          starColor: { value: SUN_COLOR },
          time: { value: 0 },
          lut: { value: starLUT },
        },
        vertexShader,
        fragmentShader,
      }),
    [],
  );

  useDispose(geometry);
  useDispose(material);

  useFrame((_, dt) => {
    const mat = meshRef.current?.material as THREE.ShaderMaterial | undefined;
    if (mat) mat.uniforms.time.value += dt;
  });

  return (
    <group>
      {/* Sun lighting for planets */}
      <pointLight color="#FDB813" intensity={500} distance={600} decay={1.2} />
      <pointLight color="#ff8800" intensity={100} distance={400} decay={1.5} />

      {/* Procedural star mesh */}
      <mesh ref={meshRef} geometry={geometry} material={material} />
    </group>
  );
}
