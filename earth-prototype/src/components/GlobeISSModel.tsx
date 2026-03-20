// ---------------------------------------------------------------------------
// ISS position indicator — glowing dot + label on the globe
// ---------------------------------------------------------------------------

import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import * as THREE from 'three'
import { useEarthStore } from '../stores/useEarthStore'
import { fetchISSPosition } from '../lib/earthDataService'

const DEG2RAD = Math.PI / 180

// Module-level scratch vector — NEVER allocate in useFrame
const _issPos = new THREE.Vector3()

/** ISS orbits at ~408 km; Earth radius ~ 6371 km */
const ISS_ALTITUDE_FRACTION = 408 / 6371

const POLL_INTERVAL_MS = 10_000

interface GlobeISSModelProps {
  globeRadius?: number
}

/**
 * Convert geodetic lat/lng to 3D position on globe surface (+ ISS altitude).
 */
function geoToVec3(
  lat: number,
  lng: number,
  globeRadius: number,
  out: THREE.Vector3,
): THREE.Vector3 {
  const phi = (90 - lat) * DEG2RAD
  const theta = (lng + 180) * DEG2RAD
  const r = globeRadius * (1 + ISS_ALTITUDE_FRACTION)
  out.x = -r * Math.sin(phi) * Math.cos(theta)
  out.y = r * Math.cos(phi)
  out.z = r * Math.sin(phi) * Math.sin(theta)
  return out
}

export function GlobeISSModel({ globeRadius = 1 }: GlobeISSModelProps) {
  const showISS = useEarthStore((s) => s.showISS)
  const issPosition = useEarthStore((s) => s.issPosition)
  const setISSPosition = useEarthStore((s) => s.setISSPosition)

  const groupRef = useRef<THREE.Group>(null)

  // Poll ISS position on mount, then every 10s
  useEffect(() => {
    let cancelled = false

    const poll = () => {
      fetchISSPosition().then((pos) => {
        if (!cancelled && pos != null) {
          setISSPosition(pos)
        }
      })
    }

    poll()
    const interval = setInterval(poll, POLL_INTERVAL_MS)

    return () => {
      cancelled = true
      clearInterval(interval)
    }
  }, [setISSPosition])

  const geometry = useMemo(() => new THREE.SphereGeometry(1.2, 12, 12), [])

  const material = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: 0xffcc00,
        transparent: true,
        opacity: 1,
        depthWrite: false,
      }),
    [],
  )

  // Dispose GPU resources on unmount
  useEffect(() => () => { geometry.dispose() }, [geometry])
  useEffect(() => () => { material.dispose() }, [material])

  // Update group position each frame — mesh + label move together
  useFrame(() => {
    if (!groupRef.current) return

    const pos = useEarthStore.getState().issPosition
    if (pos == null) return

    geoToVec3(pos.lat, pos.lng, globeRadius, _issPos)
    groupRef.current.position.copy(_issPos)
  })

  if (!showISS || issPosition == null) return null

  return (
    <group ref={groupRef}>
      <mesh geometry={geometry} material={material} />
      <Html
        center
        distanceFactor={300}
        style={{
          color: '#ffcc00',
          fontSize: '10px',
          fontWeight: 'bold',
          textShadow: '0 0 4px rgba(0,0,0,0.8)',
          pointerEvents: 'none',
          whiteSpace: 'nowrap',
          userSelect: 'none',
        }}
        position={[0, 3, 0]}
      >
        МКС
      </Html>
    </group>
  )
}
