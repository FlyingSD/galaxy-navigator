// ---------------------------------------------------------------------------
// Starlink satellite layer — SGP4 orbit propagation rendered as THREE.Points
// ---------------------------------------------------------------------------

import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  twoline2satrec,
  propagate,
  gstime,
  eciToGeodetic,
} from 'satellite.js'
import type { SatRec } from 'satellite.js'
import * as THREE from 'three'
import { useEarthStore } from '../stores/useEarthStore'
import { fetchSatelliteTLEs } from '../lib/earthDataService'

// Module-level scratch vector — NEVER allocate in useFrame
const _vec3 = new THREE.Vector3()

const DEG2RAD = Math.PI / 180
const RAD2DEG = 180 / Math.PI

// Earth radius in km — used to scale altitude to globe units
const EARTH_RADIUS_KM = 6371

// How much to scale satellite altitude relative to globe radius
// Starlink orbits at ~550 km → 550/6371 ≈ 0.086 globe radii
const ALTITUDE_SCALE = 1 / EARTH_RADIUS_KM

const MAX_SATELLITES = 500

interface GlobeSatelliteLayerProps {
  globeRadius?: number
}

/**
 * Convert geodetic lat/lng/alt to 3D position on a globe.
 * Writes result into the provided THREE.Vector3.
 */
function geoToVec3(
  lat: number,
  lng: number,
  alt: number,
  globeRadius: number,
  out: THREE.Vector3,
): THREE.Vector3 {
  const phi = (90 - lat) * DEG2RAD
  const theta = (lng + 180) * DEG2RAD
  const r = globeRadius + alt * ALTITUDE_SCALE * globeRadius
  out.x = -r * Math.sin(phi) * Math.cos(theta)
  out.y = r * Math.cos(phi)
  out.z = r * Math.sin(phi) * Math.sin(theta)
  return out
}

export function GlobeSatelliteLayer({
  globeRadius = 1,
}: GlobeSatelliteLayerProps) {
  const showSatellites = useEarthStore((s) => s.showSatellites)
  const satelliteTLEs = useEarthStore((s) => s.satelliteTLEs)
  const setSatelliteTLEs = useEarthStore((s) => s.setSatelliteTLEs)

  const pointsRef = useRef<THREE.Points>(null)
  const satRecsRef = useRef<SatRec[]>([])

  // Fetch TLEs on mount
  useEffect(() => {
    let cancelled = false
    fetchSatelliteTLEs().then((tles) => {
      if (!cancelled && tles.length > 0) {
        setSatelliteTLEs(tles)
      }
    })
    return () => {
      cancelled = true
    }
  }, [setSatelliteTLEs])

  // Parse TLEs into SatRec objects
  useEffect(() => {
    const recs: SatRec[] = []
    const count = Math.min(satelliteTLEs.length, MAX_SATELLITES)
    for (let i = 0; i < count; i++) {
      const tle = satelliteTLEs[i]
      try {
        const satrec = twoline2satrec(tle.line1, tle.line2)
        recs.push(satrec)
      } catch {
        // Skip invalid TLEs
      }
    }
    satRecsRef.current = recs
  }, [satelliteTLEs])

  // Static geometry — positions updated each frame
  const geometry = useMemo(() => {
    const geo = new THREE.BufferGeometry()
    const positions = new Float32Array(MAX_SATELLITES * 3)
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    geo.setDrawRange(0, 0)
    return geo
  }, [])

  const material = useMemo(
    () =>
      new THREE.PointsMaterial({
        color: 0x88ccff,
        size: 0.8,
        sizeAttenuation: true,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [],
  )

  // Dispose GPU resources on unmount
  useEffect(() => () => { geometry.dispose() }, [geometry])
  useEffect(() => () => { material.dispose() }, [material])

  // Propagate orbits each frame
  useFrame(() => {
    if (!pointsRef.current) return

    const recs = satRecsRef.current
    if (recs.length === 0) return

    const now = new Date()
    const gmst = gstime(now)

    const posAttr = geometry.getAttribute(
      'position',
    ) as THREE.BufferAttribute
    const positions = posAttr.array as Float32Array

    let validCount = 0

    for (let i = 0; i < recs.length; i++) {
      const result = propagate(recs[i], now)
      if (
        !result ||
        typeof result.position === 'boolean' ||
        !result.position
      ) {
        continue
      }

      const eci = result.position
      const geodetic = eciToGeodetic(eci, gmst)

      const lat = geodetic.latitude * RAD2DEG
      const lng = geodetic.longitude * RAD2DEG
      const alt = geodetic.height // km

      geoToVec3(lat, lng, alt, globeRadius, _vec3)

      const idx = validCount * 3
      positions[idx] = _vec3.x
      positions[idx + 1] = _vec3.y
      positions[idx + 2] = _vec3.z
      validCount++
    }

    geometry.setDrawRange(0, validCount)
    posAttr.needsUpdate = true
  })

  if (!showSatellites) return null

  return (
    <points ref={pointsRef} geometry={geometry} material={material} />
  )
}
