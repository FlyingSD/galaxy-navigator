import { useMemo, useEffect, useCallback, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Text, Billboard } from '@react-three/drei';
import * as THREE from 'three';
import { flyToTarget } from '../core/flyTo';
import { useAppStore } from '../stores/useAppStore';
import { worldOffset, dragState, DRAG_THRESHOLD } from '../core/floatingOrigin';

const _sunPos = new THREE.Vector3(0, 5, 20);

// Distance threshold: beyond this, Sun mesh is hidden and beacon takes over
const BEACON_SHOW_DIST = 250;

// Screen-constant sizing: sprite scale = distance * SCREEN_FACTOR
// This makes the beacon appear as ~30px on screen regardless of distance.
// FOV=60 → 2*tan(30°)=1.155; 30px / 1080 ≈ 0.028; factor ≈ 0.032
const SCREEN_FACTOR = 0.032;
const HOVER_BOOST = 1.4;
// Label offset scales with sprite so it stays just above
const LABEL_OFFSET_FACTOR = 0.7;

/** Bright glowing beacon at the origin — marks the Sun from anywhere in the galaxy. */
export function SunBeacon() {
  const spriteRef = useRef<THREE.Sprite>(null);
  const labelRef = useRef<THREE.Group>(null);
  const labelBillboardRef = useRef<THREE.Group>(null);
  const labelTextRef = useRef<THREE.Mesh>(null);
  const isVisible = useRef(false);
  const isHovered = useRef(false);

  const spriteMat = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;

    // Bright circular glow
    const outer = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    outer.addColorStop(0, 'rgba(255, 240, 140, 1)');
    outer.addColorStop(0.15, 'rgba(255, 220, 60, 0.9)');
    outer.addColorStop(0.4, 'rgba(255, 180, 0, 0.3)');
    outer.addColorStop(0.7, 'rgba(255, 140, 0, 0.08)');
    outer.addColorStop(1, 'rgba(255, 100, 0, 0)');
    ctx.fillStyle = outer;
    ctx.fillRect(0, 0, 128, 128);

    const tex = new THREE.CanvasTexture(canvas);
    return new THREE.SpriteMaterial({
      map: tex,
      blending: THREE.AdditiveBlending,
      depthTest: false,
      depthWrite: false,
      transparent: true,
    });
  }, []);

  useEffect(() => {
    return () => {
      spriteMat.map?.dispose();
      spriteMat.dispose();
    };
  }, [spriteMat]);

  // Distance-based visibility + screen-constant sizing + pulse
  useFrame(({ clock }) => {
    const dist = worldOffset.length();
    const shouldShow = dist > BEACON_SHOW_DIST;
    isVisible.current = shouldShow;

    if (spriteRef.current) {
      spriteRef.current.visible = shouldShow;
      if (shouldShow) {
        const pulse = 1 + Math.sin(clock.elapsedTime * 2.5) * 0.12;
        const hover = isHovered.current ? HOVER_BOOST : 1;
        // Scale proportional to distance → constant screen size
        const s = dist * SCREEN_FACTOR * pulse * hover;
        spriteRef.current.scale.set(s, s, 1);
      }
    }
    if (labelRef.current) {
      labelRef.current.visible = shouldShow;
      if (shouldShow && labelBillboardRef.current) {
        // Keep label just above the beacon, scaled to distance
        const offset = dist * SCREEN_FACTOR * LABEL_OFFSET_FACTOR;
        labelBillboardRef.current.position.set(0, offset, 0);
      }
      if (shouldShow && labelTextRef.current) {
        // Scale text with distance so it stays readable
        const textScale = dist * 0.005;
        labelTextRef.current.scale.set(textScale, textScale, 1);
      }
    }
  });

  const handleClick = useCallback(() => {
    if (dragState.distance > DRAG_THRESHOLD) return;
    if (!isVisible.current) return;
    const store = useAppStore.getState();

    // If we're in a star system → swap to galaxy, then fly to Sun
    if (store.activeScene.type === 'star-detail') {
      store.swapToGalaxy();
      // Now in galaxy at saved camera position → fly to Sun
      flyToTarget({
        position: _sunPos.clone(),
        label: 'Слънце',
      });
      return;
    }

    // If in constellation detail → swap to galaxy, then fly to Sun
    if (store.activeScene.type === 'constellation-detail') {
      store.swapToGalaxy();
      flyToTarget({
        position: _sunPos.clone(),
        label: 'Слънце',
      });
      return;
    }

    // Already in galaxy main scene → fly to Sun
    flyToTarget({
      position: _sunPos.clone(),
      label: 'Слънце',
    });
  }, []);

  const handlePointerOver = useCallback(() => {
    if (!isVisible.current) return;
    isHovered.current = true;
    document.body.style.cursor = 'pointer';
  }, []);

  const handlePointerOut = useCallback(() => {
    isHovered.current = false;
    document.body.style.cursor = 'default';
  }, []);

  return (
    <group>
      <sprite
        ref={spriteRef}
        material={spriteMat}
        visible={false}
        renderOrder={10}
        onDoubleClick={handleClick}
        onPointerOver={handlePointerOver}
        onPointerOut={handlePointerOut}
      />
      <group ref={labelRef} visible={false}>
        <Billboard ref={labelBillboardRef} position={[0, 14, 0]} follow={true}>
          <Text
            ref={labelTextRef}
            fontSize={8}
            color="#ffd700"
            anchorX="center"
            anchorY="bottom"
            fillOpacity={0.85}
            outlineWidth={0.03}
            outlineColor="#000000"
          >
            ☀ Слънце
          </Text>
        </Billboard>
      </group>
    </group>
  );
}
