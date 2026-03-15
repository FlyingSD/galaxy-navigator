import { useEffect, useRef, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { octree, starDistanceLy, PARSEC_TO_UNIT, type StarPosition } from '../core/starPositions';
import { HR_TO_SYSTEM } from '../data/starSystems';
import hdToSystem from '../data/hdToSystem.json';
import { registerDynamicSystem } from '../data/exoplanetLoader';
import { flyToTarget } from '../core/flyTo';
import { dragState, DRAG_THRESHOLD, worldOffset, flightState } from '../core/floatingOrigin';
import { starHoverState } from '../core/starHoverState';
import { useAppStore } from '../stores/useAppStore';
import {
  bvToTemperature,
  temperatureToSpectralFull,
  estimateRadius,
  estimateMass,
} from '../lib/stellarPhysics';

const _hdToSystem = hdToSystem as Record<string, string>;

/** Create a solo star system from HYG data and register it for StarDetail. */
function getOrCreateSoloSystem(star: StarPosition): string {
  // Deterministic ID from catalog numbers or position
  const id = star.hr
    ? `star-hr-${star.hr}`
    : star.hd
      ? `star-hd-${star.hd}`
      : `star-${Math.round(star.x * 10)}-${Math.round(star.y * 10)}-${Math.round(star.z * 10)}`;

  const temp = bvToTemperature(star.bv);
  const spectral = temperatureToSpectralFull(temp);
  const distLy = starDistanceLy(star);
  const distPc = distLy / 3.26156;
  const radius = estimateRadius(star.mag, distPc, temp);
  const mass = estimateMass(temp);
  const name = star.name ?? (star.hr ? `HR ${star.hr}` : star.hd ? `HD ${star.hd}` : 'Звезда');

  registerDynamicSystem({
    id,
    name,
    nameBg: null,
    ra: null,
    dec: null,
    distance: distPc,
    distanceLy: Math.round(distLy * 100) / 100,
    hd: star.hd || null,
    hip: null,
    tic: null,
    gaia: null,
    starCount: 1,
    moonCount: null,
    nasaStar: null,
    stars: [
      {
        name,
        nameBg: name,
        type: spectral,
        temperature: temp,
        mass: Math.round(mass * 1000) / 1000,
        radius: Math.round(radius * 1000) / 1000,
        bv: star.bv,
      },
    ],
    planets: [],
    description: null,
    planetCount: 0,
    hasHabitable: false,
    source: 'nasa',
  });

  return id;
}

// Angular threshold for hover detection (~1.3 degrees)
const ANGULAR_THRESHOLD = 0.023;

// Minimum RENDERED point size to be interactive (must match shader formula).
// At DPR 0.5, need ~5 render pixels for star to be visually distinct.
// Stars below this are faint background dots → should not respond to hover.
const MIN_RENDERED_SIZE = 5.0;

// Shader constants (must match star.vert.glsl)
const SHADER_BASE = 40.0;
const SHADER_SENSITIVITY = 0.22;

/** Compute what gl_PointSize the shader would give for this star from camera position. */
function computeRenderedSize(star: StarPosition, cx: number, cy: number, cz: number): number {
  const rx = star.x - cx;
  const ry = star.y - cy;
  const rz = star.z - cz;
  const distPc = Math.sqrt(rx * rx + ry * ry + rz * rz) / PARSEC_TO_UNIT;
  if (distPc < 0.001) return 55; // on top of the star → max size
  const appMag = star.absMag + 5 * Math.log10(distPc) - 5;
  return SHADER_BASE * Math.pow(10, -SHADER_SENSITIVITY * appMag);
}

// Scratch vectors — zero allocations in event handlers / useFrame
const _ndc = new THREE.Vector2();
const _starDir = new THREE.Vector3();
const _skyPos = new THREE.Vector3();
const _raycaster = new THREE.Raycaster();

/**
 * Handles hover detection and click-to-fly for all 86K stars.
 * Uses Octree.queryRay for efficient spatial query (no full-scene raycast).
 * Renders a highlight sprite at the hovered star's position.
 */
export function StarInteraction() {
  const { camera, gl, size } = useThree();
  const hoveredRef = useRef<StarPosition | null>(null);
  const spriteRef = useRef<THREE.Sprite>(null);
  const frameSkip = useRef(0);
  const mouseRef = useRef({ x: 0, y: 0, moved: false });

  // Highlight sprite material — glow circle with additive blending
  const spriteMat = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, 'rgba(140, 200, 255, 0.8)');
    gradient.addColorStop(0.3, 'rgba(100, 170, 255, 0.3)');
    gradient.addColorStop(0.7, 'rgba(80, 140, 255, 0.08)');
    gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 64, 64);

    const tex = new THREE.CanvasTexture(canvas);
    return new THREE.SpriteMaterial({
      map: tex,
      blending: THREE.AdditiveBlending,
      depthTest: false,
      depthWrite: false,
      transparent: true,
    });
  }, []);

  // Dispose on unmount
  useEffect(() => {
    return () => {
      spriteMat.map?.dispose();
      spriteMat.dispose();
    };
  }, [spriteMat]);

  // Track mouse position via DOM events (cheaper than R3F's event system)
  useEffect(() => {
    const canvas = gl.domElement;

    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      mouseRef.current.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      mouseRef.current.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      mouseRef.current.moved = true;
    };

    const onPointerUp = (e: PointerEvent) => {
      if (e.button !== 0) return;
      if (dragState.distance > DRAG_THRESHOLD) return;
      if (!hoveredRef.current) return;

      const star = hoveredRef.current;
      const dist = Math.sqrt(star.x * star.x + star.y * star.y + star.z * star.z);
      if (dist < 0.001) return;

      // Real 3D position of the star
      _skyPos.set(star.x, star.y, star.z);

      const starPos = _skyPos.clone();
      const offset = starPos.clone().normalize().multiplyScalar(-40);
      // Look up system by HR (curated) or HD (NASA exoplanet) catalog number
      // If no existing system, create a solo star system on the fly
      const systemId =
        (star.hr ? HR_TO_SYSTEM[star.hr] : undefined) ??
        (star.hd ? _hdToSystem[String(star.hd)] : undefined) ??
        getOrCreateSoloSystem(star);

      flyToTarget({
        position: starPos.clone().add(offset),
        lookAt: starPos,
        label: star.name ?? '',
        systemId,
        galaxyPosition: [star.x, star.y, star.z],
      });

      // Clear hover state after click
      hoveredRef.current = null;
      starHoverState.active = false;
      starHoverState.star = null;
      starHoverState.version++;
      document.body.style.cursor = 'default';
    };

    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    return () => {
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      // Reset cursor on unmount
      document.body.style.cursor = 'default';
      starHoverState.active = false;
      starHoverState.star = null;
      starHoverState.version++;
    };
  }, [gl]);

  // Throttled hover detection — every 3rd frame, only when mouse moved
  useFrame(() => {
    frameSkip.current++;
    if (frameSkip.current < 3) return;
    frameSkip.current = 0;

    if (!mouseRef.current.moved) return;
    mouseRef.current.moved = false;

    // Disable hover during flight — stars flicker chaotically at warp speed
    if (flightState.intensity > 0) {
      if (hoveredRef.current) {
        hoveredRef.current = null;
        starHoverState.active = false;
        starHoverState.star = null;
        starHoverState.version++;
        document.body.style.cursor = 'default';
        if (spriteRef.current) spriteRef.current.visible = false;
      }
      return;
    }

    // Active in galaxy AND star-detail views (enables star-to-star hops)
    const { activeScene } = useAppStore.getState();
    if (activeScene.type === 'constellation-detail') {
      if (hoveredRef.current) {
        hoveredRef.current = null;
        starHoverState.active = false;
        starHoverState.star = null;
        starHoverState.version++;
        document.body.style.cursor = 'default';
        if (spriteRef.current) spriteRef.current.visible = false;
      }
      return;
    }

    // Get ray direction from camera through mouse position
    _ndc.set(mouseRef.current.x, mouseRef.current.y);
    _raycaster.setFromCamera(_ndc, camera);
    const dir = _raycaster.ray.direction;

    // Camera galaxy position = worldOffset (floating origin)
    const cx = worldOffset.x;
    const cy = worldOffset.y;
    const cz = worldOffset.z;

    // Query octree for candidate stars along the ray FROM camera position
    const candidates = octree.queryRay(cx, cy, cz, dir.x, dir.y, dir.z, ANGULAR_THRESHOLD);

    // Find closest star by angular distance from camera
    let bestStar: StarPosition | null = null;
    let bestDot = -1;

    for (let i = 0; i < candidates.length; i++) {
      const star = candidates[i] as StarPosition;

      // Only interact with stars bright enough to see from current camera position
      if (computeRenderedSize(star, cx, cy, cz) < MIN_RENDERED_SIZE) continue;

      // Direction from camera to star
      const rx = star.x - cx;
      const ry = star.y - cy;
      const rz = star.z - cz;
      const len = Math.sqrt(rx * rx + ry * ry + rz * rz);
      if (len < 0.001) continue;
      const invLen = 1 / len;
      _starDir.set(rx * invLen, ry * invLen, rz * invLen);
      const dot = _starDir.dot(dir);

      // Prefer brighter stars when multiple are close
      const magBoost = 1 + Math.max(0, 4 - star.mag) * 0.001;
      const weighted = dot * magBoost;

      if (weighted > bestDot) {
        bestDot = weighted;
        bestStar = star;
      }
    }

    // Update hover state
    if (bestStar !== hoveredRef.current) {
      hoveredRef.current = bestStar;

      if (bestStar) {
        starHoverState.active = true;
        starHoverState.star = bestStar;
        document.body.style.cursor = 'pointer';

        // Position highlight sprite at star's galaxy position (WorldGroup handles offset)
        if (spriteRef.current) {
          spriteRef.current.position.set(bestStar.x, bestStar.y, bestStar.z);
          spriteRef.current.visible = true;
          // Scale based on distance from camera (not from origin)
          const d = Math.sqrt(
            (bestStar.x - cx) * (bestStar.x - cx) +
              (bestStar.y - cy) * (bestStar.y - cy) +
              (bestStar.z - cz) * (bestStar.z - cz),
          );
          const distScale = Math.max(0.1, d / (PARSEC_TO_UNIT * 4));
          const s = Math.max(5, bestStar.size * 3) * distScale;
          spriteRef.current.scale.set(s, s, 1);
        }
      } else {
        starHoverState.active = false;
        starHoverState.star = null;
        document.body.style.cursor = 'default';
        if (spriteRef.current) spriteRef.current.visible = false;
      }

      starHoverState.version++;
    }

    // Update screen coordinates for tooltip (camera-relative position)
    if (bestStar && starHoverState.active) {
      _skyPos.set(bestStar.x - cx, bestStar.y - cy, bestStar.z - cz);
      _skyPos.project(camera);
      starHoverState.screenX = (_skyPos.x * 0.5 + 0.5) * size.width;
      starHoverState.screenY = (-_skyPos.y * 0.5 + 0.5) * size.height;
    }
  });

  // Subtle pulse animation for highlight sprite
  useFrame(({ clock }) => {
    if (spriteRef.current?.visible) {
      const pulse = 1 + Math.sin(clock.elapsedTime * 3) * 0.15;
      const s =
        (spriteRef.current.scale.x * pulse) /
        (1 + Math.sin((clock.elapsedTime - 1 / 60) * 3) * 0.15);
      spriteRef.current.scale.set(s, s, 1);
    }
  });

  return <sprite ref={spriteRef} material={spriteMat} visible={false} renderOrder={10} />;
}
