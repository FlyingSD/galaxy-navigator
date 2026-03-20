// ---------------------------------------------------------------------------
// TectonicPlatesLayer — plate boundary lines on WGS84 globe
// ---------------------------------------------------------------------------
// Data: Peter Bird's PB2002 dataset (GeoJSON LineStrings)
// Source: https://github.com/fraxen/tectonicplates
// Renders as ONE THREE.LineSegments draw call, Z-up GEO frame.
// ---------------------------------------------------------------------------

import { useEffect, useMemo, useState } from 'react'
import * as THREE from 'three'
import { WGS84_RADIUS } from '3d-tiles-renderer/core'

const DEG2RAD = Math.PI / 180
const PLATE_RADIUS = WGS84_RADIUS * 1.005 // slightly above surface
const DATA_URL = 'https://raw.githubusercontent.com/fraxen/tectonicplates/master/GeoJSON/PB2002_boundaries.json'

interface GeoJSONLineString {
  type: 'LineString'
  coordinates: [number, number][]
}

interface GeoJSONFeature {
  type: 'Feature'
  geometry: GeoJSONLineString
}

interface GeoJSONCollection {
  type: 'FeatureCollection'
  features: GeoJSONFeature[]
}

function latLonToGeo(lat: number, lon: number, radius: number, out: THREE.Vector3): void {
  const phi = lat * DEG2RAD
  const lambda = lon * DEG2RAD
  out.x = radius * Math.cos(phi) * Math.cos(lambda)
  out.y = radius * Math.cos(phi) * Math.sin(lambda)
  out.z = radius * Math.sin(phi)
}

export function TectonicPlatesLayer() {
  const [geojson, setGeojson] = useState<GeoJSONCollection | null>(null)

  // Fetch GeoJSON
  useEffect(() => {
    let cancelled = false
    void fetch(DATA_URL)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`)
        return r.json()
      })
      .then((data: GeoJSONCollection) => {
        if (!cancelled) setGeojson(data)
      })
      .catch((err) => console.warn('[TectonicPlates] fetch failed:', err))
    return () => { cancelled = true }
  }, [])

  // Build line geometry
  const geometry = useMemo(() => {
    if (!geojson) return null

    // Count segments
    let segmentCount = 0
    for (const feature of geojson.features) {
      const coords = feature.geometry?.coordinates
      if (coords && coords.length > 1) {
        segmentCount += coords.length - 1
      }
    }

    const positions = new Float32Array(segmentCount * 2 * 3)
    let offset = 0
    const a = new THREE.Vector3()
    const b = new THREE.Vector3()

    for (const feature of geojson.features) {
      const coords = feature.geometry?.coordinates
      if (!coords || coords.length < 2) continue

      for (let i = 0; i < coords.length - 1; i++) {
        // GeoJSON: [lon, lat]
        latLonToGeo(coords[i][1], coords[i][0], PLATE_RADIUS, a)
        latLonToGeo(coords[i + 1][1], coords[i + 1][0], PLATE_RADIUS, b)

        positions[offset++] = a.x
        positions[offset++] = a.y
        positions[offset++] = a.z
        positions[offset++] = b.x
        positions[offset++] = b.y
        positions[offset++] = b.z
      }
    }

    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    return geo
  }, [geojson])

  useEffect(() => () => { geometry?.dispose() }, [geometry])

  if (!geometry) return null

  return (
    <lineSegments geometry={geometry} renderOrder={190} raycast={() => undefined}>
      <lineBasicMaterial
        color="#ff4422"
        transparent
        opacity={0.45}
        depthWrite={false}
      />
    </lineSegments>
  )
}
