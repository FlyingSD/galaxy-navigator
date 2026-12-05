import { useRef, useEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { worldOffset, cameraQuat } from '../core/floatingOrigin';
import { useAppStore } from '../stores/useAppStore';

// Scratch vectors — no allocations in useFrame
const _viewPos = new THREE.Vector3();
const _invQuat = new THREE.Quaternion();

const vertexShader = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

// Lens flare adapted from Cosmos Journeyer's lensflare.glsl
// (https://github.com/BarthPaleologue/CosmosJourneyer, AGPL-3.0,
// © 2024 Barthélemy Paléologue), itself based on https://www.shadertoy.com/view/wlcyzj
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

    // Anamorphic streak
    vec2 streakUV = uv - pos;
    streakUV.x *= 1.0 / 80.0;
    streakUV.y *= 0.5;
    vec3 streak = vec3(1.0 - smoothstep(0.0, 0.007, length(streakUV))) * 0.35;

    vec3 col = (flare + streak) * flareColor * 2.0 * visibility;
    float edgeFade = smoothstep(0.0, 0.1, min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y)));
    col *= edgeFade;

    float a = clamp(max(max(col.r, col.g), col.b), 0.0, 1.0);
    gl_FragColor = vec4(col, a);
  }
`;

/**
 * Sun lens flare — fullscreen quad added IMPERATIVELY to scene
 * (bypasses R3F event system entirely, no pointer capture issues)
 */
export function SunLensFlare() {
  const { scene, size } = useThree();
  const matRef = useRef<THREE.ShaderMaterial | null>(null);
  const meshRef = useRef<THREE.Mesh | null>(null);

  // Create mesh imperatively — outside R3F JSX = no event system
  useEffect(() => {
    const geo = new THREE.PlaneGeometry(2, 2);
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        visibility: { value: 0 },
        sunScreenPos: { value: new THREE.Vector2(0.5, 0.5) },
        aspectRatio: { value: 1 },
        flareColor: { value: new THREE.Color('#FDB813') },
      },
      vertexShader,
      fragmentShader,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 999;
    mesh.frustumCulled = false;
    scene.add(mesh);

    matRef.current = mat;
    meshRef.current = mesh;

    return () => {
      scene.remove(mesh);
      geo.dispose();
      mat.dispose();
    };
  }, [scene]);

  useFrame(({ camera: cam }) => {
    if (!matRef.current) return;

    // Only show lens flare in the galaxy (solar system) scene
    const { activeScene } = useAppStore.getState();
    if (activeScene.type !== 'galaxy') {
      matRef.current.uniforms.visibility.value = 0;
      return;
    }

    const sunDist = worldOffset.length();

    if (sunDist < 8) {
      matRef.current.uniforms.visibility.value = 0;
      return;
    }

    // View-space projection from cameraQuat (bypasses stale camera matrices)
    const pcam = cam as THREE.PerspectiveCamera;
    const fov = (pcam.fov ?? 60) * Math.PI / 180;
    const aspect = size.width / size.height;

    _viewPos.set(-worldOffset.x, -worldOffset.y, -worldOffset.z);
    _invQuat.copy(cameraQuat).conjugate();
    _viewPos.applyQuaternion(_invQuat);

    if (_viewPos.z > 0) {
      matRef.current.uniforms.visibility.value = 0;
      return;
    }

    const f = 1 / Math.tan(fov / 2);
    const ndcX = (f / aspect) * (_viewPos.x / -_viewPos.z);
    const ndcY = f * (_viewPos.y / -_viewPos.z);

    const screenX = ndcX * 0.5 + 0.5;
    const screenY = ndcY * 0.5 + 0.5;

    const onScreen = screenX > -0.3 && screenX < 1.3 && screenY > -0.3 && screenY < 1.3;
    // Fade out closer: cap at 0.7, fade starts at 20 units (was 40, full 1.0)
    const distFade = Math.min(0.7, 20 / sunDist);

    matRef.current.uniforms.visibility.value = onScreen ? distFade : 0;
    matRef.current.uniforms.sunScreenPos.value.set(screenX, screenY);
    matRef.current.uniforms.aspectRatio.value = aspect;
  }, 1);

  // No JSX mesh — everything is imperative
  return null;
}
