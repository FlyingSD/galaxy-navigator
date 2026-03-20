// ---------------------------------------------------------------------------
// EarthGlobe — Educational globe with:
//   - OpenTopoMap tiles (relief + contour lines) via 3d-tiles-renderer R3F
//   - Planet texture overlay from space (fades on zoom)
//   - Atmosphere glow
//   - GlobeControls for navigation
// ---------------------------------------------------------------------------

import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { useTexture } from '@react-three/drei'
import * as THREE from 'three'
import {
  TilesRenderer,
  TilesPlugin,
  GlobeControls,
  TilesAttributionOverlay,
} from '3d-tiles-renderer/r3f'
import { XYZTilesPlugin, TilesFadePlugin } from '3d-tiles-renderer/plugins'
import { WGS84_ELLIPSOID } from '3d-tiles-renderer/three'
import { WGS84_RADIUS } from '3d-tiles-renderer/core'

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------

const EARTH_TEXTURE_URL = '/textures/earth_1k.jpg'

// OpenTopoMap — contour lines + hillshading, better for education
const TOPO_TILE_URL = '/topo-tiles/{z}/{x}/{y}.png'

const PLANET_VISIBLE = 3.0  // earth texture fully visible above 3x radius
const PLANET_GONE = 1.8     // fully transparent below 1.8x

// ---------------------------------------------------------------------------
// Navigation target — set from SearchBar, consumed by CameraNavigator
// ---------------------------------------------------------------------------

interface NavTarget { lat: number; lon: number; name: string; altitude: number }
let pendingNav: NavTarget | null = null

/**
 * Navigate the camera to a lat/lon position.
 * altitude: meters above surface (default 3,000,000 for country-level)
 */
export function navigateToCountry(lat: number, lon: number, name: string, altitude = 3_000_000) {
  pendingNav = { lat, lon, name, altitude }
}

// Smooth fly-to with proper north-up orientation
const _targetPos = new THREE.Vector3()
const _currentPos = new THREE.Vector3()
const _surfacePoint = new THREE.Vector3()
let flyProgress = -1 // -1 = not flying
const _startPos = new THREE.Vector3()

function CameraNavigator() {
  const { camera } = useThree()

  useFrame(() => {
    // Check for new navigation target
    if (pendingNav) {
      const { lat, lon, altitude } = pendingNav
      pendingNav = null

      WGS84_ELLIPSOID.getCartographicToPosition(
        lat * (Math.PI / 180),
        lon * (Math.PI / 180),
        altitude,
        _targetPos,
      )
      _startPos.copy(camera.position)
      flyProgress = 0
    }

    // Animate fly-to
    if (flyProgress >= 0 && flyProgress < 1) {
      flyProgress += 0.05 // ~20 frames = ~0.3 seconds
      const t = flyProgress >= 1 ? 1 : flyProgress
      // Ease in-out
      const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2

      _currentPos.lerpVectors(_startPos, _targetPos, eased)
      camera.position.copy(_currentPos)

      // Look at surface point below target (not center of Earth)
      WGS84_ELLIPSOID.getCartographicToPosition(
        Math.asin(_targetPos.clone().normalize().z) , // approximate lat
        Math.atan2(_targetPos.y, _targetPos.x),       // approximate lon
        0,
        _surfacePoint,
      )
      camera.lookAt(_surfacePoint)

      // Set up vector so north is up
      camera.up.set(0, 0, 1) // Z-up in geo frame

      if (flyProgress >= 1) flyProgress = -1
    }
  })

  return null
}

// ---------------------------------------------------------------------------
// Planet texture overlay (visible from space, fades on zoom)
// ---------------------------------------------------------------------------

function PlanetOverlay() {
  const meshRef = useRef<THREE.Mesh>(null)
  const { camera } = useThree()
  const earthMap = useTexture(EARTH_TEXTURE_URL)

  const geometry = useMemo(() => {
    const geo = new THREE.SphereGeometry(WGS84_RADIUS * 1.002, 64, 64)
    geo.rotateX(Math.PI / 2) // Y-up → Z-up to match 3d-tiles-renderer
    return geo
  }, [])

  const material = useMemo(
    () => new THREE.MeshStandardMaterial({
      map: earthMap,
      transparent: true,
      depthWrite: false,
    }),
    [earthMap],
  )

  useEffect(() => () => { geometry.dispose() }, [geometry])
  useEffect(() => () => { material.dispose() }, [material])

  useFrame(() => {
    if (!meshRef.current) return
    const ratio = camera.position.length() / WGS84_RADIUS
    const opacity = Math.max(0, Math.min(1,
      (ratio - PLANET_GONE) / (PLANET_VISIBLE - PLANET_GONE),
    ))
    material.opacity = opacity
    meshRef.current.visible = opacity > 0.01
  })

  return <mesh ref={meshRef} geometry={geometry} material={material} renderOrder={10} />
}

// ---------------------------------------------------------------------------
// Atmosphere glow (fresnel rim)
// ---------------------------------------------------------------------------

const atmosVert = /* glsl */ `
varying vec3 vNormal;
varying vec3 vViewDir;
void main() {
  vNormal = normalize(normalMatrix * normal);
  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
  vViewDir = normalize(-mvPos.xyz);
  gl_Position = projectionMatrix * mvPos;
}
`

const atmosFrag = /* glsl */ `
uniform vec3 uColor;
varying vec3 vNormal;
varying vec3 vViewDir;
void main() {
  float fresnel = 1.0 - dot(vNormal, vViewDir);
  fresnel = pow(fresnel, 4.0);
  gl_FragColor = vec4(uColor, fresnel * 0.35);
}
`

function AtmosphereGlow() {
  const geometry = useMemo(
    () => new THREE.SphereGeometry(WGS84_RADIUS * 1.008, 48, 48),
    [],
  )
  const material = useMemo(
    () => new THREE.ShaderMaterial({
      vertexShader: atmosVert,
      fragmentShader: atmosFrag,
      uniforms: { uColor: { value: new THREE.Color('#4da6ff') } },
      transparent: true,
      side: THREE.BackSide,
      depthWrite: false,
    }),
    [],
  )

  useEffect(() => () => { geometry.dispose() }, [geometry])
  useEffect(() => () => { material.dispose() }, [material])

  return <mesh geometry={geometry} material={material} renderOrder={20} raycast={() => undefined} />
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

export function EarthGlobe() {
  return (
    <>
      <AtmosphereGlow />
      <CameraNavigator />

      <TilesRenderer errorTarget={8}>
        {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
        <TilesPlugin plugin={XYZTilesPlugin} args={{ url: TOPO_TILE_URL, shape: 'ellipsoid', useRecommendedSettings: true } as any} />
        {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
        <TilesPlugin plugin={TilesFadePlugin} args={{ fadeDuration: 300 } as any} />
        <GlobeControls
          zoomSpeed={100}
          minDistance={10}
          cameraRadius={1}
          enableDamping={false}
        />
        <PlanetOverlay />
        <TilesAttributionOverlay>
          <span style={{ color: '#fff', fontSize: 11, opacity: 0.7 }}>
            © OpenStreetMap · OpenTopoMap contributors
          </span>
        </TilesAttributionOverlay>
      </TilesRenderer>
    </>
  )
}
