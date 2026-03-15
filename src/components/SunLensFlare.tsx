import { useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { worldOffset } from '../core/floatingOrigin';

const _projected = new THREE.Vector3();

// Module-level uniforms — mutated in useFrame, no hook dependency
const uniforms = {
  visibility: { value: 0.0 },
  sunScreenPos: { value: new THREE.Vector2(0.5, 0.5) },
  aspectRatio: { value: 1.0 },
  flareColor: { value: new THREE.Color('#FDB813') },
};

const vertexShader = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const fragmentShader = `
  uniform float visibility;
  uniform vec2 sunScreenPos;
  uniform float aspectRatio;
  uniform vec3 flareColor;
  varying vec2 vUv;

  vec3 lensflares(vec2 uv, vec2 pos, float fadeOut) {
    vec2 uvd = uv * length(uv);
    float ang = atan(uv.y - pos.y, uv.x - pos.x);
    float dist = pow(length(uv - pos), 0.1);
    float f0 = 1.0 / (length(uv - pos) * 25.0 + 1.0);
    f0 = pow(f0, 2.0);
    f0 = f0 + f0 * (sin((ang + 0.055) * 12.0) * 0.1 + dist * 0.1 + 0.8);
    f0 *= fadeOut;

    float f2 = max(1.0 / (1.0 + 32.0 * pow(length(uvd + 0.8 * pos), 2.0)), 0.0) * 0.25;
    float f22 = max(1.0 / (1.0 + 32.0 * pow(length(uvd + 0.85 * pos), 2.0)), 0.0) * 0.23;
    float f23 = max(1.0 / (1.0 + 32.0 * pow(length(uvd + 0.9 * pos), 2.0)), 0.0) * 0.21;

    vec2 uvx = mix(uv, uvd, -0.5);
    float f4 = max(0.01 - pow(length(uvx + 0.4 * pos), 2.4), 0.0) * 6.0;
    float f42 = max(0.01 - pow(length(uvx + 0.45 * pos), 2.4), 0.0) * 5.0;
    float f43 = max(0.01 - pow(length(uvx + 0.5 * pos), 2.4), 0.0) * 3.0;

    uvx = mix(uv, uvd, -0.4);
    float f5 = max(0.01 - pow(length(uvx + 0.2 * pos), 5.5), 0.0) * 2.0;
    float f52 = max(0.01 - pow(length(uvx + 0.4 * pos), 5.5), 0.0) * 2.0;
    float f53 = max(0.01 - pow(length(uvx + 0.6 * pos), 5.5), 0.0) * 2.0;

    uvx = mix(uv, uvd, -0.5);
    float f6 = max(0.01 - pow(length(uvx - 0.3 * pos), 1.6), 0.0) * 6.0;
    float f62 = max(0.01 - pow(length(uvx - 0.325 * pos), 1.6), 0.0) * 3.0;
    float f63 = max(0.01 - pow(length(uvx - 0.35 * pos), 1.6), 0.0) * 5.0;

    vec3 sunflare = vec3(f0);
    vec3 lf = vec3(f2+f4+f5+f6, f22+f42+f52+f62, f23+f43+f53+f63);
    return sunflare + lf;
  }

  void main() {
    if (visibility <= 0.0) discard;
    vec2 uv = vUv - 0.5;
    vec2 pos = sunScreenPos - 0.5;
    uv.x *= aspectRatio;
    pos.x *= aspectRatio;

    vec3 flare = lensflares(uv * 1.5, pos * 1.5, 1.0);

    vec2 streakUV = uv - pos;
    streakUV.x *= 1.0 / 200.0;
    streakUV.y *= 0.5;
    vec3 streak = vec3(1.0 - smoothstep(0.0, 0.009, length(streakUV))) * 0.6;

    vec3 col = (flare + streak) * flareColor * 2.0 * visibility;
    float edgeFade = smoothstep(0.0, 0.1, min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y)));
    col *= edgeFade;

    float a = clamp(max(max(col.r, col.g), col.b), 0.0, 1.0);
    gl_FragColor = vec4(col, a);
  }
`;

export function SunLensFlare() {
  const meshRef = useRef<THREE.Mesh>(null);
  const { camera, size } = useThree();

  useFrame(() => {
    _projected.set(-worldOffset.x, -worldOffset.y, -worldOffset.z);
    _projected.project(camera);

    const isBehind = _projected.z > 1;
    const screenX = _projected.x * 0.5 + 0.5;
    const screenY = _projected.y * 0.5 + 0.5;
    const onScreen = screenX > -0.3 && screenX < 1.3 && screenY > -0.3 && screenY < 1.3;

    const sunDist = worldOffset.length();
    const distFade = Math.min(1.0, 40 / Math.max(sunDist, 1));

    uniforms.visibility.value = !isBehind && onScreen ? distFade : 0;
    uniforms.sunScreenPos.value.set(screenX, screenY);
    uniforms.aspectRatio.value = size.width / size.height;
  });

  return (
    <mesh ref={meshRef} renderOrder={999} frustumCulled={false}>
      <planeGeometry args={[2, 2]} />
      <shaderMaterial
        transparent
        depthTest={false}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        uniforms={uniforms}
        vertexShader={vertexShader}
        fragmentShader={fragmentShader}
      />
    </mesh>
  );
}
