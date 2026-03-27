/**
 * MinimapMarkers — Points mapped on the holographic globe surface.
 *
 * Renders constellation centers (zoom 1), curated systems (zoom 2),
 * and exoplanet systems (zoom 3) as small spheres.
 * Hover → tooltip with name. Click → panel. Double-click → fly.
 * No permanent labels — clean globe with discoverable markers.
 */
import { useState, useRef, useMemo, useCallback } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import {
  getConstellationMarkers,
  getSystemMarkers,
  GLOBE_RADIUS,
  type GlobeMarker,
  type FlyData,
} from '../core/minimapData';
import { easing } from 'maath';
import { worldOffset } from '../core/floatingOrigin';
import { useDispose } from '../hooks/useDispose';

// ── Types ────────────────────────────────────────────────────────────────

interface MinimapMarkersProps {
  drillLevel: 'overview' | 'constellation' | 'system';
  selectedId: string | null;
  onSelect: (id: string, type: 'constellation' | 'system' | 'solar', pos: [number, number, number]) => void;
  onDoubleClick: (flyData: FlyData) => void;
}

// ── Marker dot ───────────────────────────────────────────────────────────

interface MarkerDotProps {
  marker: GlobeMarker;
  isSelected: boolean;
  isHovered: boolean;
  drillLevel: 'overview' | 'constellation' | 'system';
  onSelect: (id: string, type: 'constellation' | 'system' | 'solar', pos: [number, number, number]) => void;
  onDoubleClick: (flyData: FlyData) => void;
  onHover: (id: string | null) => void;
}

const DOT_SEGMENTS = 8;

function MarkerDot({ marker, isSelected, isHovered, drillLevel, onSelect, onDoubleClick, onHover }: MarkerDotProps) {
  const groupRef = useRef<THREE.Group>(null);
  const scaleRef = useRef(1);
  const opacityRef = useRef(1);

  // Compute target scale/opacity based on drill level and marker type
  const isConstellation = marker.type === 'constellation';
  const targetScale = isConstellation
    ? (drillLevel === 'overview' ? 1 : 0.4) // constellations ghost at deeper levels
    : (drillLevel !== 'overview' ? 1 : 0);  // systems visible at constellation/system levels
  const targetOpacity = isConstellation
    ? (drillLevel === 'overview' ? 0.9 : 0.15)
    : (drillLevel !== 'overview' ? 0.9 : 0);

  // Mesh ref for accessing material in useFrame
  const dotMeshRef = useRef<THREE.Mesh>(null);

  // Damp transitions in useFrame
  useFrame((_, dt) => {
    if (!groupRef.current) return;
    easing.damp(scaleRef, 'current', targetScale, 0.3, dt);
    easing.damp(opacityRef, 'current', targetOpacity, 0.3, dt);
    groupRef.current.scale.setScalar(Math.max(0.01, scaleRef.current));
    groupRef.current.visible = scaleRef.current > 0.02;
    if (dotMeshRef.current) {
      (dotMeshRef.current.material as THREE.MeshBasicMaterial).opacity = opacityRef.current;
    }
  });

  const dotGeo = useMemo(() => new THREE.SphereGeometry(marker.size, DOT_SEGMENTS, DOT_SEGMENTS), [marker.size]);
  useDispose(dotGeo);

  const dotMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(marker.color),
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    [marker.color],
  );
  useDispose(dotMat);

  // Glow for selected/hovered
  const glowGeo = useMemo(() => new THREE.SphereGeometry(marker.size * 3, DOT_SEGMENTS, DOT_SEGMENTS), [marker.size]);
  useDispose(glowGeo);
  const glowMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(marker.color),
        transparent: true,
        opacity: 0.25,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    [marker.color],
  );
  useDispose(glowMat);

  const glowRef = useRef<THREE.Mesh>(null);
  useFrame((state) => {
    if (!glowRef.current) return;
    if (isSelected) {
      const mat = glowRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.25 + Math.sin(state.clock.elapsedTime * 4) * 0.15;
    }
  });

  const handleClick = useCallback(
    (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      const zoneType = marker.type === 'exoplanet' ? ('system' as const) : marker.type;
      const pos: [number, number, number] = [marker.position.x, marker.position.y, marker.position.z];
      onSelect(marker.id, zoneType, pos);
    },
    [marker.id, marker.type, onSelect],
  );

  const handleDblClick = useCallback(
    (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      onDoubleClick(marker.flyData);
    },
    [marker.flyData, onDoubleClick],
  );

  const handlePointerOver = useCallback(
    (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      onHover(marker.id);
      document.body.style.cursor = 'pointer';
    },
    [marker.id, onHover],
  );

  const handlePointerOut = useCallback(() => {
    onHover(null);
    document.body.style.cursor = 'default';
  }, [onHover]);

  const [px, py, pz] = [marker.position.x, marker.position.y, marker.position.z];

  return (
    <group ref={groupRef} position={[px, py, pz]}>
      {/* Visible dot */}
      <mesh ref={dotMeshRef} geometry={dotGeo} material={dotMat} renderOrder={10} />

      {/* Large invisible hit sphere */}
      <mesh
        onClick={handleClick}
        onDoubleClick={handleDblClick}
        onPointerOver={handlePointerOver}
        onPointerOut={handlePointerOut}
      >
        <sphereGeometry args={[0.5, 8, 8]} />
        <meshBasicMaterial visible={false} />
      </mesh>

      {/* Glow — visible when selected or hovered */}
      {(isSelected || isHovered) && (
        <mesh ref={isSelected ? glowRef : undefined} geometry={glowGeo} material={glowMat} renderOrder={9} />
      )}

      {/* Hover tooltip — Html positioned above the dot */}
      {isHovered && (
        <Html
          position={[0, marker.size * 4 + 0.3, 0]}
          center
          distanceFactor={18}
          zIndexRange={[100, 0]}
          style={{ pointerEvents: 'none' }}
        >
          <div
            style={{
              background: 'rgba(6, 10, 18, 0.85)',
              border: `1px solid ${marker.color}40`,
              borderRadius: 3,
              padding: '3px 8px',
              whiteSpace: 'nowrap',
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: 11,
              fontWeight: 600,
              color: marker.color,
              textShadow: `0 0 8px ${marker.color}50`,
              letterSpacing: '0.04em',
            }}
          >
            {marker.nameBg}
          </div>
        </Html>
      )}
    </group>
  );
}

// ── "You are here" pulsating marker ──────────────────────────────────────

const _youPos = new THREE.Vector3();

function YouAreHere() {
  const groupRef = useRef<THREE.Group>(null);
  const dotRef = useRef<THREE.Mesh>(null);

  const geo = useMemo(() => new THREE.SphereGeometry(0.1, 10, 10), []);
  useDispose(geo);
  const mat = useMemo(() => new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 1,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }), []);
  useDispose(mat);

  const glowGeo = useMemo(() => new THREE.SphereGeometry(0.2, 10, 10), []);
  useDispose(glowGeo);
  const glowMat = useMemo(() => new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.3,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }), []);
  useDispose(glowMat);

  const glowMeshRef = useRef<THREE.Mesh>(null);

  // Update position from worldOffset + pulse
  useFrame((state) => {
    if (!groupRef.current || !dotRef.current) return;

    // worldOffset → normalize → globe surface
    const len = worldOffset.length();
    if (len < 0.001) {
      _youPos.set(0, 0, GLOBE_RADIUS);
    } else {
      _youPos.copy(worldOffset).normalize().multiplyScalar(GLOBE_RADIUS);
    }
    groupRef.current.position.copy(_youPos);

    // Pulse — access material via mesh refs
    const pulse = 0.7 + Math.sin(state.clock.elapsedTime * 3) * 0.3;
    if (glowMeshRef.current) {
      (glowMeshRef.current.material as THREE.MeshBasicMaterial).opacity = 0.3 * pulse;
    }
    if (dotRef.current) {
      (dotRef.current.material as THREE.MeshBasicMaterial).opacity = 0.7 + 0.3 * pulse;
    }
  });

  return (
    <group ref={groupRef}>
      <mesh ref={dotRef} geometry={geo} material={mat} renderOrder={15} />
      <mesh ref={glowMeshRef} geometry={glowGeo} material={glowMat} renderOrder={14} />
      <Html
        position={[0, 0.35, 0]}
        center
        distanceFactor={18}
        zIndexRange={[100, 0]}
        style={{ pointerEvents: 'none' }}
      >
        <span style={{
          fontSize: 11,
          fontWeight: 700,
          fontFamily: "'JetBrains Mono', monospace",
          color: '#ffffff',
          textShadow: '0 0 6px rgba(255,255,255,0.5)',
          letterSpacing: '0.1em',
        }}>ТУК</span>
      </Html>
    </group>
  );
}

// ── Main component ───────────────────────────────────────────────────────

export function MinimapMarkers({ drillLevel, selectedId, onSelect, onDoubleClick }: MinimapMarkersProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const constellations = useMemo(() => getConstellationMarkers(), []);
  const systems = useMemo(() => getSystemMarkers(), []);

  // All markers always present — damp transitions handle visibility per drill level
  const allMarkers = useMemo(() => {
    return [...constellations, ...systems];
  }, [constellations, systems]);

  return (
    <>
      {allMarkers.map((m) => (
        <MarkerDot
          key={m.id}
          marker={m}
          isSelected={selectedId === m.id}
          isHovered={hoveredId === m.id}
          drillLevel={drillLevel}
          onSelect={onSelect}
          onDoubleClick={onDoubleClick}
          onHover={setHoveredId}
        />
      ))}
      <YouAreHere />
    </>
  );
}
