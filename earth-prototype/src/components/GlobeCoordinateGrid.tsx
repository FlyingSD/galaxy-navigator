// ---------------------------------------------------------------------------
// GlobeCoordinateGrid — lat/lon grid lines on the globe (1 draw call)
// Educational: shows parallels (latitude) and meridians (longitude)
// Adapted for 3d-tiles-renderer GEO frame (Z-up)
// ---------------------------------------------------------------------------

import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { WGS84_RADIUS } from '3d-tiles-renderer/core'

const DEG2RAD = Math.PI / 180
const GRID_RADIUS = WGS84_RADIUS * 1.001 // slightly above surface
const SEGMENTS_PER_LINE = 72 // smoothness of each line

// Special latitudes for labels
const SPECIAL_LATITUDES = [
  { lat: 90, label: 'Северен полюс' },
  { lat: 66.5634, label: 'Северен полярен кръг' },
  { lat: 23.4366, label: 'Тропик на Рака' },
  { lat: 0, label: 'Екватор' },
  { lat: -23.4366, label: 'Тропик на Козирога' },
  { lat: -66.5634, label: 'Южен полярен кръг' },
  { lat: -90, label: 'Южен полюс' },
]

// Standard grid: every 30° lat, every 30° lon
const GRID_LATS = [-60, -30, 0, 30, 60]
const GRID_LONS = Array.from({ length: 12 }, (_, i) => i * 30 - 180) // -180 to 150

function latLonToGeoFrame(lat: number, lon: number, radius: number, out: THREE.Vector3): void {
  // GEO frame: X = lon 0, Y = lon 90E, Z = north pole
  const phi = lat * DEG2RAD
  const lambda = lon * DEG2RAD
  out.x = radius * Math.cos(phi) * Math.cos(lambda)
  out.y = radius * Math.cos(phi) * Math.sin(lambda)
  out.z = radius * Math.sin(phi)
}

export function GlobeCoordinateGrid() {
  const { geometry, specialGeometry } = useMemo(() => {
    const positions: number[] = []
    const specialPositions: number[] = []
    const a = new THREE.Vector3()
    const b = new THREE.Vector3()

    // Helper: draw a latitude circle
    function drawLatLine(lat: number, target: number[]) {
      for (let i = 0; i < SEGMENTS_PER_LINE; i++) {
        const lon1 = (i / SEGMENTS_PER_LINE) * 360 - 180
        const lon2 = ((i + 1) / SEGMENTS_PER_LINE) * 360 - 180
        latLonToGeoFrame(lat, lon1, GRID_RADIUS, a)
        latLonToGeoFrame(lat, lon2, GRID_RADIUS, b)
        target.push(a.x, a.y, a.z, b.x, b.y, b.z)
      }
    }

    // Helper: draw a longitude (meridian) line
    function drawLonLine(lon: number, target: number[]) {
      for (let i = 0; i < SEGMENTS_PER_LINE; i++) {
        const lat1 = (i / SEGMENTS_PER_LINE) * 180 - 90
        const lat2 = ((i + 1) / SEGMENTS_PER_LINE) * 180 - 90
        latLonToGeoFrame(lat1, lon, GRID_RADIUS, a)
        latLonToGeoFrame(lat2, lon, GRID_RADIUS, b)
        target.push(a.x, a.y, a.z, b.x, b.y, b.z)
      }
    }

    // Regular grid lines
    for (const lat of GRID_LATS) drawLatLine(lat, positions)
    for (const lon of GRID_LONS) drawLonLine(lon, positions)

    // Special latitude lines (equator, tropics, polar circles)
    for (const s of SPECIAL_LATITUDES) {
      if (Math.abs(s.lat) < 89) {
        drawLatLine(s.lat, specialPositions)
      }
    }

    // Prime meridian (lon=0) as special
    drawLonLine(0, specialPositions)

    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))

    const specialGeo = new THREE.BufferGeometry()
    specialGeo.setAttribute('position', new THREE.Float32BufferAttribute(specialPositions, 3))

    return { geometry: geo, specialGeometry: specialGeo }
  }, [])

  useEffect(() => () => {
    geometry.dispose()
    specialGeometry.dispose()
  }, [geometry, specialGeometry])

  return (
    <group>
      {/* Regular grid — subtle */}
      <lineSegments geometry={geometry} renderOrder={90} raycast={() => undefined}>
        <lineBasicMaterial
          color="#ffffff"
          transparent
          opacity={0.06}
          depthWrite={false}
        />
      </lineSegments>

      {/* Special lines — equator, tropics, polar circles, prime meridian */}
      <lineSegments geometry={specialGeometry} renderOrder={91} raycast={() => undefined}>
        <lineBasicMaterial
          color="#ffd700"
          transparent
          opacity={0.15}
          depthWrite={false}
        />
      </lineSegments>
    </group>
  )
}

export { SPECIAL_LATITUDES }
