import { useMemo, useCallback, useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Text, Billboard } from '@react-three/drei';
import {
  computeConstellationCenters,
  CONSTELLATION_SKY_RADIUS,
  type ConstellationCenter,
} from '../data/constellationNames';
import { useAppStore } from '../stores/useAppStore';
import { usePanelStore } from '../stores/usePanelStore';
import { dragState, DRAG_THRESHOLD, worldOffset } from '../core/floatingOrigin';
import * as THREE from 'three';

const _pos = new THREE.Vector3();
const _lookAt = new THREE.Vector3();

// Label sits slightly inside the sky sphere so it doesn't clip with lines
const LABEL_RADIUS = CONSTELLATION_SKY_RADIUS * 0.98;
// Font size relative to sky radius — ~0.8° angular size
const FONT_SIZE = CONSTELLATION_SKY_RADIUS * 0.014;

const LABEL_COLOR = '#5599bb';
const LABEL_COLOR_HOVER = '#3edae0';

export function ConstellationLabels() {
  useEffect(() => {
    return () => { document.body.style.cursor = 'default'; };
  }, []);

  const centers = useMemo(() => computeConstellationCenters(), []);
  const billboardRefs = useRef<(THREE.Group | null)[]>([]);
  const opacityRef = useRef(0.5);

  // Projected positions buffer (reused per frame, zero alloc)
  const projected = useMemo(() => centers.map(() => new THREE.Vector3()), [centers]);

  // Per-frame: project label positions onto sky sphere from camera (same as line shader)
  // Then apply simple repulsion to prevent overlap
  useFrame((_, delta) => {
    const ox = worldOffset.x, oy = worldOffset.y, oz = worldOffset.z;

    // Fade out beyond solar system — same curve as ConstellationLines
    const dist = worldOffset.length();
    const target = dist < 100 ? 0.5 : dist > 300 ? 0 : 0.5 * (1 - (dist - 100) / 200);
    const speed = 1 - Math.pow(0.001, delta);
    opacityRef.current += (target - opacityRef.current) * speed;

    // Step 1: project all positions
    for (let i = 0; i < centers.length; i++) {
      const [rx, ry, rz] = centers[i].realCenter;
      const dx = rx - ox, dy = ry - oy, dz = rz - oz;
      const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (len < 0.001) { projected[i].set(0, 0, 0); continue; }
      const s = LABEL_RADIUS / len;
      projected[i].set(dx * s, dy * s, dz * s);
    }

    // Step 2: repulsion — push apart labels that are too close (angular)
    const MIN_DOT = Math.cos(0.12); // ~7° minimum separation
    const PUSH = LABEL_RADIUS * 0.06;
    for (let i = 0; i < centers.length; i++) {
      for (let j = i + 1; j < centers.length; j++) {
        const a = projected[i], b = projected[j];
        const dot = (a.x * b.x + a.y * b.y + a.z * b.z) / (LABEL_RADIUS * LABEL_RADIUS);
        if (dot > MIN_DOT) {
          // Too close — push apart along the vector between them
          const mx = b.x - a.x, my = b.y - a.y, mz = b.z - a.z;
          const mLen = Math.sqrt(mx * mx + my * my + mz * mz);
          if (mLen < 0.001) continue;
          const pushX = (mx / mLen) * PUSH;
          const pushY = (my / mLen) * PUSH;
          const pushZ = (mz / mLen) * PUSH;
          a.x -= pushX; a.y -= pushY; a.z -= pushZ;
          b.x += pushX; b.y += pushY; b.z += pushZ;
        }
      }
    }

    // Step 3: apply to billboards + opacity
    const opacity = opacityRef.current;
    for (let i = 0; i < centers.length; i++) {
      const group = billboardRefs.current[i];
      if (!group) continue;
      group.position.copy(projected[i]);
      group.visible = opacity > 0.01;
      // Text mesh is first child of Billboard group
      const text = group.children[0] as THREE.Mesh | undefined;
      if (text?.material) {
        (text.material as THREE.MeshBasicMaterial).opacity = opacity;
      }
    }
  });

  // Single click → open Codex
  const handleClick = useCallback((center: ConstellationCenter) => {
    if (dragState.distance > DRAG_THRESHOLD) return;
    usePanelStore.getState().selectObject({
      label: center.nameBg,
      type: 'constellation',
      rgb: [62, 218, 224],
    });
  }, []);

  // Double click → fly to constellation
  const handleDoubleClick = useCallback((center: ConstellationCenter) => {
    if (dragState.distance > DRAG_THRESHOLD) return;
    const rc = center.realCenter;
    const len = Math.sqrt(rc[0] * rc[0] + rc[1] * rc[1] + rc[2] * rc[2]);
    const dir = len > 0.001 ? (len * 0.7) / len : 0;
    _pos.set(rc[0] * dir, rc[1] * dir, rc[2] * dir);
    _lookAt.set(rc[0], rc[1], rc[2]);
    useAppStore.getState().setFlyTarget({
      position: _pos.clone(),
      lookAt: _lookAt.clone(),
      label: center.nameBg,
      constellationAbbr: center.abbr,
    });
  }, []);

  return (
    <group frustumCulled={false}>
      {centers.map((c, i) => (
        <Billboard
          key={c.abbr}
          ref={(el: THREE.Group | null) => { billboardRefs.current[i] = el; }}
          follow={true}
        >
          <Text
            fontSize={FONT_SIZE}
            color={LABEL_COLOR}
            anchorX="center"
            anchorY="middle"
            fillOpacity={0.5}
            outlineWidth={0.03}
            outlineColor="#000000"
            onClick={() => handleClick(c)}
            onDoubleClick={() => handleDoubleClick(c)}
            onPointerOver={(e) => {
              document.body.style.cursor = 'pointer';
              const mat = (e.object as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined;
              mat?.color?.set(LABEL_COLOR_HOVER);
            }}
            onPointerOut={(e) => {
              document.body.style.cursor = 'default';
              const mat = (e.object as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined;
              mat?.color?.set(LABEL_COLOR);
            }}
          >
            {c.nameBg}
          </Text>
        </Billboard>
      ))}
    </group>
  );
}
