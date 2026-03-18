import { useMemo, useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

import vertexShader from '../shaders/shootingStar.vert.glsl';
import fragmentShader from '../shaders/shootingStar.frag.glsl';

// --- Constants ---
const MAX_METEORS = 10;
const VERTS_PER = 4; // quad: head-L, head-R, tail-L, tail-R
const TOTAL_VERTS = MAX_METEORS * VERTS_PER;
const SKY_RADIUS = 80_000;
// Trail length range — short flickers to long streaks
const MIN_TRAIL = 1_200;
const MAX_TRAIL = 8_000;
// Width range — thin wisps to wider bolides
const MIN_HALF_WIDTH = 40;
const MAX_HALF_WIDTH = 200;
// Speed range — slow graceful to fast blink-and-miss
const MIN_SPEED = 4_000;
const MAX_SPEED = 28_000;
const MIN_COOLDOWN = 2;
const MAX_COOLDOWN = 14;

// --- Module-level scratch vectors (zero alloc in useFrame) ---
const _forward = new THREE.Vector3();
const _viewDir = new THREE.Vector3();
const _perp = new THREE.Vector3();
const _head = new THREE.Vector3();
const _tail = new THREE.Vector3();
const _normal = new THREE.Vector3();
const _tangent = new THREE.Vector3();
const _bitangent = new THREE.Vector3();

// --- Per-meteor CPU state ---
interface MeteorState {
  active: boolean;
  ox: number;
  oy: number;
  oz: number;
  dx: number;
  dy: number;
  dz: number;
  speed: number;
  trailLength: number;
  halfWidth: number;
  brightness: number;
  age: number;
  lifetime: number;
  cooldown: number;
}

function createStates(): MeteorState[] {
  const states: MeteorState[] = [];
  for (let i = 0; i < MAX_METEORS; i++) {
    states.push({
      active: false,
      ox: 0,
      oy: 0,
      oz: 0,
      dx: 1,
      dy: 0,
      dz: 0,
      speed: 10_000,
      trailLength: 4_000,
      halfWidth: 120,
      brightness: 1,
      age: 0,
      lifetime: 1,
      cooldown: (i / MAX_METEORS) * MAX_COOLDOWN + Math.random() * 2,
    });
  }
  return states;
}

function spawnMeteor(m: MeteorState): void {
  const theta = Math.random() * Math.PI * 2;
  const phi = Math.acos(2 * Math.random() - 1);
  const sp = Math.sin(phi);
  m.ox = SKY_RADIUS * sp * Math.cos(theta);
  m.oy = SKY_RADIUS * sp * Math.sin(theta);
  m.oz = SKY_RADIUS * Math.cos(phi);

  _normal.set(m.ox, m.oy, m.oz).normalize();
  const ax = Math.abs(_normal.x);
  const ay = Math.abs(_normal.y);
  if (ax < ay) {
    _tangent.set(1, 0, 0);
  } else {
    _tangent.set(0, 1, 0);
  }
  _bitangent.crossVectors(_normal, _tangent).normalize();
  _tangent.crossVectors(_bitangent, _normal).normalize();

  const angle = Math.random() * Math.PI * 2;
  const ca = Math.cos(angle);
  const sa = Math.sin(angle);
  m.dx = _tangent.x * ca + _bitangent.x * sa;
  m.dy = _tangent.y * ca + _bitangent.y * sa;
  m.dz = _tangent.z * ca + _bitangent.z * sa;

  m.speed = MIN_SPEED + Math.random() * (MAX_SPEED - MIN_SPEED);
  m.trailLength = MIN_TRAIL + Math.random() * (MAX_TRAIL - MIN_TRAIL);
  m.halfWidth = MIN_HALF_WIDTH + Math.random() * (MAX_HALF_WIDTH - MIN_HALF_WIDTH);
  m.brightness = 0.4 + Math.random() * 0.6;
  m.age = 0;
  m.lifetime = (m.trailLength * 1.5) / m.speed;
  m.active = true;
  m.cooldown = 0;
}

export function ShootingStars() {
  const statesRef = useRef<MeteorState[] | null>(null);
  if (statesRef.current === null) {
    statesRef.current = createStates();
  }

  const { geometry, posAttr, alphaAttr } = useMemo(() => {
    const positions = new Float32Array(TOTAL_VERTS * 3);
    const alphas = new Float32Array(TOTAL_VERTS);

    const indices = new Uint16Array(MAX_METEORS * 6);
    for (let i = 0; i < MAX_METEORS; i++) {
      const v = i * VERTS_PER;
      const idx = i * 6;
      indices[idx] = v;
      indices[idx + 1] = v + 1;
      indices[idx + 2] = v + 2;
      indices[idx + 3] = v + 2;
      indices[idx + 4] = v + 1;
      indices[idx + 5] = v + 3;
    }

    const geo = new THREE.BufferGeometry();
    const pAttr = new THREE.BufferAttribute(positions, 3);
    const aAttr = new THREE.BufferAttribute(alphas, 1);
    pAttr.setUsage(THREE.DynamicDrawUsage);
    aAttr.setUsage(THREE.DynamicDrawUsage);

    geo.setAttribute('position', pAttr);
    geo.setAttribute('alpha', aAttr);
    geo.setIndex(new THREE.BufferAttribute(indices, 1));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 300_000);

    return { geometry: geo, posAttr: pAttr, alphaAttr: aAttr };
  }, []);

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader,
        fragmentShader,
        uniforms: {
          u_color: { value: new THREE.Color(0.65, 0.8, 1.0) },
        },
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthTest: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
      }),
    [],
  );

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  useFrame((state, delta) => {
    const cam = state.camera;
    const cx = cam.position.x;
    const cy = cam.position.y;
    const cz = cam.position.z;

    const states = statesRef.current!;
    const pos = posAttr.array as Float32Array;
    const alp = alphaAttr.array as Float32Array;

    for (let i = 0; i < MAX_METEORS; i++) {
      const m = states[i];
      const vi = i * VERTS_PER;

      if (!m.active) {
        m.cooldown -= delta;
        if (m.cooldown <= 0) {
          spawnMeteor(m);
        } else {
          for (let v = 0; v < VERTS_PER; v++) {
            const p = (vi + v) * 3;
            pos[p] = 0;
            pos[p + 1] = 0;
            pos[p + 2] = 0;
            alp[vi + v] = 0;
          }
          continue;
        }
      }

      m.age += delta;
      const t = m.age / m.lifetime;

      if (t >= 1) {
        m.active = false;
        m.cooldown = MIN_COOLDOWN + Math.random() * (MAX_COOLDOWN - MIN_COOLDOWN);
        for (let v = 0; v < VERTS_PER; v++) {
          const p = (vi + v) * 3;
          pos[p] = 0;
          pos[p + 1] = 0;
          pos[p + 2] = 0;
          alp[vi + v] = 0;
        }
        continue;
      }

      const fadeIn = Math.min(t * 8, 1);
      const fadeOut = 1 - t * t;
      const envelope = fadeIn * fadeOut * m.brightness;

      const travel = m.speed * m.age;
      _head.set(cx + m.ox + m.dx * travel, cy + m.oy + m.dy * travel, cz + m.oz + m.dz * travel);

      const tl = m.trailLength;
      _tail.set(_head.x - m.dx * tl, _head.y - m.dy * tl, _head.z - m.dz * tl);

      _forward.set(m.dx, m.dy, m.dz);
      _viewDir
        .set((_head.x + _tail.x) * 0.5 - cx, (_head.y + _tail.y) * 0.5 - cy, (_head.z + _tail.z) * 0.5 - cz)
        .normalize();
      _perp.crossVectors(_forward, _viewDir).normalize();

      if (_perp.lengthSq() < 0.001) {
        _perp.set(0, 1, 0);
      }

      const hw = m.halfWidth;
      const tw = m.halfWidth * 0.12;

      const p0 = vi * 3;
      pos[p0] = _head.x + _perp.x * hw;
      pos[p0 + 1] = _head.y + _perp.y * hw;
      pos[p0 + 2] = _head.z + _perp.z * hw;

      const p1 = (vi + 1) * 3;
      pos[p1] = _head.x - _perp.x * hw;
      pos[p1 + 1] = _head.y - _perp.y * hw;
      pos[p1 + 2] = _head.z - _perp.z * hw;

      const p2 = (vi + 2) * 3;
      pos[p2] = _tail.x + _perp.x * tw;
      pos[p2 + 1] = _tail.y + _perp.y * tw;
      pos[p2 + 2] = _tail.z + _perp.z * tw;

      const p3 = (vi + 3) * 3;
      pos[p3] = _tail.x - _perp.x * tw;
      pos[p3 + 1] = _tail.y - _perp.y * tw;
      pos[p3 + 2] = _tail.z - _perp.z * tw;

      alp[vi] = envelope;
      alp[vi + 1] = envelope;
      alp[vi + 2] = envelope * 0.05;
      alp[vi + 3] = envelope * 0.05;
    }

    posAttr.needsUpdate = true;
    alphaAttr.needsUpdate = true;
  });

  return <mesh geometry={geometry} material={material} frustumCulled={false} renderOrder={-1} />;
}
