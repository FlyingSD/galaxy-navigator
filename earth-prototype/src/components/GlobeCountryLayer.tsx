// ---------------------------------------------------------------------------
// GlobeCountryLayer — country borders as THREE.LineSegments (1 draw call)
// Adapted for 3d-tiles-renderer GEO frame (Z-up)
// ---------------------------------------------------------------------------

import { useEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js'
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js'
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js'
import { buildBorderGeometry } from '../lib/countryGeo'
import { useCountryFeatures } from '../hooks/useCountryFeatures'
import { WGS84_RADIUS } from '3d-tiles-renderer/core'

export function GlobeCountryLayer() {
  const features = useCountryFeatures()

  // Build fat lines using Line2 (supports linewidth in WebGL)
  const { line, material } = useMemo(() => {
    if (features.length === 0) return { line: null, material: null }

    // Build standard BufferGeometry first
    const thinGeo = buildBorderGeometry(features, WGS84_RADIUS)
    thinGeo.rotateX(Math.PI / 2) // Y-up → Z-up

    // Convert to LineSegmentsGeometry for fat lines
    const positions = thinGeo.getAttribute('position').array as Float32Array
    const fatGeo = new LineSegmentsGeometry()
    fatGeo.setPositions(positions)
    thinGeo.dispose()

    const mat = new LineMaterial({
      color: 0x222222,
      linewidth: 1.5,
      opacity: 0.7,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      resolution: new THREE.Vector2(window.innerWidth, window.innerHeight),
    })

    const ln = new LineSegments2(fatGeo, mat)
    ln.computeLineDistances()

    return { line: ln, material: mat }
  }, [features])

  const { camera } = useThree()

  // Update resolution + adaptive linewidth based on zoom
  useEffect(() => {
    if (!material) return
    const onResize = () => {
      material.resolution.set(window.innerWidth, window.innerHeight)
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [material])

  useFrame(() => {
    if (!material) return
    const dist = camera.position.length()
    const ratio = dist / WGS84_RADIUS
    // Far (ratio>5): 1px. Close (ratio~1): 2.5px
    const width = Math.max(1, Math.min(2.5, 4 - ratio))
    material.linewidth = width
  })

  // Dispose
  useEffect(() => () => {
    line?.geometry.dispose()
    material?.dispose()
  }, [line, material])

  if (!line) return null

  return <primitive object={line} renderOrder={100} raycast={() => undefined} />
}
