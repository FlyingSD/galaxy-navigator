import { useRef, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useDispose } from '../hooks/useDispose';

interface BlackHoleProps {
  radius?: number;
}

/**
 * Placeholder black hole — simple dark sphere + glowing accretion disk.
 * TODO: Replace with proper gravitational lensing shader.
 */
export function BlackHole({ radius = 3 }: BlackHoleProps) {
  const diskRef = useRef<THREE.Mesh>(null);
  const glowRef = useRef<THREE.Mesh>(null);

  const sphereGeo = useMemo(() => new THREE.SphereGeometry(radius, 32, 32), [radius]);
  const sphereMat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#000000' }), []);

  const glowGeo = useMemo(() => new THREE.SphereGeometry(radius * 1.05, 32, 32), [radius]);
  const glowMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        side: THREE.BackSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { glowColor: { value: new THREE.Color('#ff6600') } },
        vertexShader: `
          varying vec3 vNormal;
          varying vec3 vViewDir;
          void main() {
            vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
            vViewDir = -normalize(mvPos.xyz);
            vNormal = normalize(normalMatrix * normal);
            gl_Position = projectionMatrix * mvPos;
          }
        `,
        fragmentShader: `
          uniform vec3 glowColor;
          varying vec3 vNormal;
          varying vec3 vViewDir;
          void main() {
            float fresnel = pow(1.0 - abs(dot(vNormal, vViewDir)), 6.0);
            gl_FragColor = vec4(glowColor * 3.0, fresnel * 0.8);
          }
        `,
      }),
    [],
  );

  const diskGeo = useMemo(() => new THREE.RingGeometry(radius * 1.8, radius * 6, 64), [radius]);
  const diskMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          u_time: { value: 0 },
          u_innerRadius: { value: radius * 1.8 },
          u_outerRadius: { value: radius * 6 },
        },
        vertexShader: `
          varying vec3 vPos;
          void main() { vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
        `,
        fragmentShader: `
          uniform float u_time;
          uniform float u_innerRadius;
          uniform float u_outerRadius;
          varying vec3 vPos;
          float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float noise(vec2 p) {
            vec2 i = floor(p); vec2 f = fract(p); f = f*f*(3.0-2.0*f);
            return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y);
          }
          void main() {
            float dist = length(vPos.xz);
            float t = (dist - u_innerRadius) / (u_outerRadius - u_innerRadius);
            float angle = atan(vPos.z, vPos.x);
            float speed = 2.0 / (t + 0.3);
            float spiral = angle + u_time * speed * 0.3;
            float n = noise(vec2(spiral*3.0, t*8.0+u_time*0.5));
            n = n*0.6 + 0.4*noise(vec2(spiral*6.0, t*16.0-u_time*0.3));
            vec3 innerColor = vec3(1.0, 0.85, 0.3);
            vec3 midColor = vec3(1.0, 0.4, 0.05);
            vec3 outerColor = vec3(0.4, 0.08, 0.02);
            vec3 color = t < 0.3 ? mix(innerColor, midColor, t/0.3) : mix(midColor, outerColor, (t-0.3)/0.7);
            float intensity = (1.0 - t*0.8) * n;
            float edgeFade = smoothstep(0.0, 0.1, t) * smoothstep(1.0, 0.85, t);
            float alpha = intensity * edgeFade * 0.9;
            gl_FragColor = vec4(color * intensity * 2.0, alpha);
          }
        `,
      }),
    [radius],
  );

  useDispose(sphereGeo);
  useDispose(sphereMat);
  useDispose(glowGeo);
  useDispose(glowMat);
  useDispose(diskGeo);
  useDispose(diskMat);

  useFrame(({ clock }) => {
    if (diskRef.current) {
      (diskRef.current.material as THREE.ShaderMaterial).uniforms.u_time.value =
        clock.getElapsedTime();
    }
    if (glowRef.current) {
      glowRef.current.scale.setScalar(1.0 + Math.sin(clock.getElapsedTime() * 2) * 0.05);
    }
  });

  return (
    <group>
      <mesh geometry={sphereGeo} material={sphereMat} />
      <mesh ref={glowRef} geometry={glowGeo} material={glowMat} />
      <mesh
        ref={diskRef}
        geometry={diskGeo}
        material={diskMat}
        rotation={[Math.PI / 2 + 0.3, 0, 0]}
      />
    </group>
  );
}
