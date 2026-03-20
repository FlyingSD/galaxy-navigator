// ---------------------------------------------------------------------------
// CoordDebug — places colored markers at known lat/lng in both systems:
//   RED = Three.js SphereGeometry position (how earth texture maps it)
//   GREEN = 3d-tiles-renderer position (how OSM tiles map it)
// Compare where each color lands to find the exact offset.
// ---------------------------------------------------------------------------

import { useContext, useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { Html } from '@react-three/drei'
import { WGS84_ELLIPSOID } from '3d-tiles-renderer/three'
import { TilesRendererContext } from '3d-tiles-renderer/r3f'
import { WGS84_RADIUS } from '3d-tiles-renderer/core'

const DEG2RAD = Math.PI / 180

// Known reference points
const POINTS = [
  { name: 'Gulf of Guinea (0°,0°)', lat: 0, lng: 0 },
  { name: 'London (51.5°N, 0°W)', lat: 51.5, lng: 0 },
  { name: 'Tokyo (35.7°N, 139.7°E)', lat: 35.7, lng: 139.7 },
  { name: 'São Paulo (23.5°S, 46.6°W)', lat: -23.5, lng: -46.6 },
]

// Method 1: Three.js SphereGeometry UV mapping → 3D position
// This is how the earth texture maps lat/lng to 3D
function latLngToSphereGeometry(lat: number, lng: number, radius: number): THREE.Vector3 {
  // SphereGeometry uses: phi = u * 2π, theta = v * π
  // u = (lng + 180) / 360, v = (90 - lat) / 180
  const u = (lng + 180) / 360
  const v = (90 - lat) / 180
  const phi = u * Math.PI * 2     // azimuth
  const theta = v * Math.PI        // polar

  return new THREE.Vector3(
    -radius * Math.cos(phi) * Math.sin(theta),
    radius * Math.cos(theta),
    radius * Math.sin(phi) * Math.sin(theta),
  )
}

// Method 2: 3d-tiles-renderer Ellipsoid → 3D position
// This is how OSM tiles are positioned
function latLngToTilesRenderer(lat: number, lng: number): THREE.Vector3 {
  const target = new THREE.Vector3()
  WGS84_ELLIPSOID.getCartographicToPosition(
    lat * DEG2RAD,
    lng * DEG2RAD,
    50000, // 50km above surface for visibility
    target,
  )
  return target
}

function Marker({ position, color, label }: { position: THREE.Vector3; color: string; label: string }) {
  return (
    <group position={position}>
      <mesh>
        <sphereGeometry args={[WGS84_RADIUS * 0.015, 8, 8]} />
        <meshBasicMaterial color={color} />
      </mesh>
      <Html center distanceFactor={WGS84_RADIUS * 5} style={{ pointerEvents: 'none' }}>
        <div style={{ color, fontSize: 12, fontWeight: 'bold', textShadow: '0 0 4px black', whiteSpace: 'nowrap' }}>
          {label}
        </div>
      </Html>
    </group>
  )
}

export function CoordDebug() {
  const tiles = useContext(TilesRendererContext)
  const groupRef = useRef<THREE.Group>(null)
  const logged = useRef(false)

  // Compute positions once
  const markers = useMemo(() => {
    return POINTS.map((p) => ({
      name: p.name,
      sphere: latLngToSphereGeometry(p.lat, p.lng, WGS84_RADIUS * 1.01),
      tiles: latLngToTilesRenderer(p.lat, p.lng),
    }))
  }, [])

  // Log comparison once
  useEffect(() => {
    if (logged.current) return
    logged.current = true
    console.log('=== COORDINATE SYSTEM COMPARISON ===')
    markers.forEach((m) => {
      console.log(`\n${m.name}:`)
      console.log(`  SphereGeometry: (${m.sphere.x.toFixed(0)}, ${m.sphere.y.toFixed(0)}, ${m.sphere.z.toFixed(0)})`)
      console.log(`  TilesRenderer:  (${m.tiles.x.toFixed(0)}, ${m.tiles.y.toFixed(0)}, ${m.tiles.z.toFixed(0)})`)
    })
    console.log('\n=== END ===')
  }, [markers])

  // Apply tiles group world matrix to green markers
  useFrame(() => {
    if (!groupRef.current || !tiles) return
    groupRef.current.matrixAutoUpdate = false
    groupRef.current.matrix.copy(tiles.group.matrixWorld)
    groupRef.current.matrixWorldNeedsUpdate = true
  })

  return (
    <>
      {/* RED markers: SphereGeometry positions (texture) — no transform */}
      {markers.map((m) => (
        <Marker key={`s-${m.name}`} position={m.sphere} color="red" label={`🔴 ${m.name}`} />
      ))}

      {/* GREEN markers: TilesRenderer positions (OSM) — with tiles group transform */}
      <group ref={groupRef}>
        {markers.map((m) => (
          <Marker key={`t-${m.name}`} position={m.tiles} color="lime" label={`🟢 ${m.name}`} />
        ))}
      </group>
    </>
  )
}
