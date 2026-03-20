// ---------------------------------------------------------------------------
// GlobeCountryLabels — Bulgarian country names rendered on the globe
// Uses drei <Html> for crisp text that scales with zoom
// Only shows labels when zoomed close enough (continent/country level)
// ---------------------------------------------------------------------------

import { useEffect, useState, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import * as THREE from 'three'
import { WGS84_RADIUS } from '3d-tiles-renderer/core'
import { fetchAllCountryCodes } from '../lib/earthDataService'
import { useEarthStore } from '../stores/useEarthStore'

const DEG2RAD = Math.PI / 180
const LABEL_RADIUS = WGS84_RADIUS * 1.003

interface CountryLabel {
  code: string
  name: string
  position: THREE.Vector3
}

function latLonToGeoFrame(lat: number, lon: number, radius: number): THREE.Vector3 {
  const phi = lat * DEG2RAD
  const lambda = lon * DEG2RAD
  return new THREE.Vector3(
    radius * Math.cos(phi) * Math.cos(lambda),
    radius * Math.cos(phi) * Math.sin(lambda),
    radius * Math.sin(phi),
  )
}

// Scratch vectors for visibility check
const _labelDir = new THREE.Vector3()
const _cameraDir = new THREE.Vector3()

export function GlobeCountryLabels() {
  const [labels, setLabels] = useState<CountryLabel[]>([])
  const [visibleLabels, setVisibleLabels] = useState<CountryLabel[]>([])
  const groupRef = useRef<THREE.Group>(null)
  const { camera } = useThree()

  // Fetch country list
  useEffect(() => {
    let cancelled = false
    void fetchAllCountryCodes().then((countries) => {
      if (cancelled) return
      setLabels(
        countries.map((c) => ({
          code: c.code,
          name: c.name,
          position: latLonToGeoFrame(c.latlng[0], c.latlng[1], LABEL_RADIUS),
        })),
      )
    })
    return () => { cancelled = true }
  }, [])

  // Update visible labels based on camera distance and facing
  useFrame(() => {
    const dist = camera.position.length()
    const ratio = dist / WGS84_RADIUS

    // Only show labels when zoomed to continent level (ratio < 4)
    if (ratio > 4 || labels.length === 0) {
      if (visibleLabels.length > 0) setVisibleLabels([])
      return
    }

    // Max labels based on zoom
    const maxLabels = ratio < 1.5 ? 8 : ratio < 2.5 ? 20 : 40

    // Filter: only labels facing the camera (dot product > 0)
    _cameraDir.copy(camera.position).normalize()

    const visible = labels.filter((label) => {
      _labelDir.copy(label.position).normalize()
      return _labelDir.dot(_cameraDir) > 0.3 // must be on visible hemisphere
    })

    // Sort by distance to camera center (closest first)
    visible.sort((a, b) => {
      const da = a.position.distanceToSquared(camera.position)
      const db = b.position.distanceToSquared(camera.position)
      return da - db
    })

    setVisibleLabels(visible.slice(0, maxLabels))
  })

  // Handle label click → select country → trigger wiki
  const handleClick = useMemo(
    () => (code: string) => {
      const store = useEarthStore.getState()
      store.selectCountry(code)
    },
    [],
  )

  if (visibleLabels.length === 0) return null

  return (
    <group ref={groupRef}>
      {visibleLabels.map((label) => (
        <Html
          key={label.code}
          position={label.position}
          center
          distanceFactor={WGS84_RADIUS * 2}
          style={{ pointerEvents: 'auto' }}
        >
          <button
            type="button"
            onClick={() => handleClick(label.code)}
            className="cursor-pointer whitespace-nowrap rounded-md border border-white/10 bg-black/50 px-2 py-0.5 text-[10px] font-semibold text-white/70 backdrop-blur-sm transition-all hover:border-white/30 hover:bg-black/70 hover:text-white"
            style={{ userSelect: 'none' }}
          >
            {label.name}
          </button>
        </Html>
      ))}
    </group>
  )
}
