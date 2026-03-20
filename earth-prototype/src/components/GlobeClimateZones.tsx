// ---------------------------------------------------------------------------
// GlobeClimateZones — colored translucent bands showing climate zones
// Educational: equatorial, tropical, temperate, polar
// Adapted for 3d-tiles-renderer GEO frame (Z-up)
// ---------------------------------------------------------------------------

import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { WGS84_RADIUS } from '3d-tiles-renderer/core'

const DEG2RAD = Math.PI / 180
const ZONE_RADIUS = WGS84_RADIUS * 1.0005 // just above surface
const SEGMENTS = 64

// Climate zone definitions: [latMin, latMax, color, label]
const CLIMATE_ZONES: Array<{
  latMin: number
  latMax: number
  color: string
  label: string
}> = [
  // Polar
  { latMin: 66.5634, latMax: 90, color: '#4fc3f7', label: 'Полярен пояс (Север)' },
  { latMin: -90, latMax: -66.5634, color: '#4fc3f7', label: 'Полярен пояс (Юг)' },
  // Temperate
  { latMin: 23.4366, latMax: 66.5634, color: '#66bb6a', label: 'Умерен пояс (Север)' },
  { latMin: -66.5634, latMax: -23.4366, color: '#66bb6a', label: 'Умерен пояс (Юг)' },
  // Tropical
  { latMin: 0, latMax: 23.4366, color: '#ffa726', label: 'Тропичен пояс (Север)' },
  { latMin: -23.4366, latMax: 0, color: '#ffa726', label: 'Тропичен пояс (Юг)' },
]

function latLonToGeoFrame(lat: number, lon: number, radius: number): THREE.Vector3 {
  const phi = lat * DEG2RAD
  const lambda = lon * DEG2RAD
  return new THREE.Vector3(
    radius * Math.cos(phi) * Math.cos(lambda),
    radius * Math.cos(phi) * Math.sin(lambda),
    radius * Math.sin(phi),
  )
}

function createZoneBand(latMin: number, latMax: number): THREE.BufferGeometry {
  const positions: number[] = []
  const indices: number[] = []

  // Create a strip of quads between latMin and latMax
  for (let i = 0; i <= SEGMENTS; i++) {
    const lon = (i / SEGMENTS) * 360 - 180
    const vBottom = latLonToGeoFrame(latMin, lon, ZONE_RADIUS)
    const vTop = latLonToGeoFrame(latMax, lon, ZONE_RADIUS)

    positions.push(vBottom.x, vBottom.y, vBottom.z)
    positions.push(vTop.x, vTop.y, vTop.z)

    if (i < SEGMENTS) {
      const base = i * 2
      // Two triangles per quad
      indices.push(base, base + 1, base + 2)
      indices.push(base + 1, base + 3, base + 2)
    }
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setIndex(indices)
  return geo
}

export function GlobeClimateZones() {
  const zones = useMemo(
    () =>
      CLIMATE_ZONES.map((zone) => ({
        geometry: createZoneBand(zone.latMin, zone.latMax),
        color: zone.color,
        label: zone.label,
      })),
    [],
  )

  useEffect(
    () => () => {
      for (const z of zones) z.geometry.dispose()
    },
    [zones],
  )

  return (
    <group>
      {zones.map((zone, i) => (
        <mesh
          key={i}
          geometry={zone.geometry}
          renderOrder={80}
          raycast={() => undefined}
        >
          <meshBasicMaterial
            color={zone.color}
            transparent
            opacity={0.08}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
      ))}
    </group>
  )
}

export { CLIMATE_ZONES }
