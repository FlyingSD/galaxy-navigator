// ---------------------------------------------------------------------------
// GlobeMarkers — reusable point markers on WGS84 ellipsoid (Z-up GEO frame)
// Used for earthquakes, EONET events, cities, ISS
// Single THREE.Points draw call per layer
// ---------------------------------------------------------------------------

import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import * as THREE from 'three'
import { WGS84_RADIUS } from '3d-tiles-renderer/core'
import { useEarthStore } from '../stores/useEarthStore'
import { fetchEarthquakes, fetchEONETEvents, fetchISSPosition } from '../lib/earthDataService'

const DEG2RAD = Math.PI / 180
const SURFACE_OFFSET = WGS84_RADIUS * 1.002

// ---------------------------------------------------------------------------
// Coordinate conversion: lat/lon → GEO frame (Z-up)
// ---------------------------------------------------------------------------

function latLonToGeo(lat: number, lon: number, radius: number, out: THREE.Vector3): void {
  const phi = lat * DEG2RAD
  const lambda = lon * DEG2RAD
  out.x = radius * Math.cos(phi) * Math.cos(lambda)
  out.y = radius * Math.cos(phi) * Math.sin(lambda)
  out.z = radius * Math.sin(phi)
}

// Module-level scratch
const _pos = new THREE.Vector3()
const _camDir = new THREE.Vector3()

// ---------------------------------------------------------------------------
// Earthquake layer
// ---------------------------------------------------------------------------

const EQ_REFRESH_MS = 300_000 // 5 min

export function EarthquakeMarkers() {
  const show = useEarthStore((s) => s.showEarthquakes)
  const earthquakes = useEarthStore((s) => s.earthquakes)
  const pointsRef = useRef<THREE.Points>(null)

  // Fetch data
  useEffect(() => {
    if (!show) return
    let cancelled = false
    const load = () => {
      void fetchEarthquakes().then((q) => {
        if (!cancelled) useEarthStore.getState().setEarthquakes(q)
      })
    }
    load()
    const id = setInterval(load, EQ_REFRESH_MS)
    return () => { cancelled = true; clearInterval(id) }
  }, [show])

  // Build geometry
  const { geometry, material } = useMemo(() => {
    if (earthquakes.length === 0) return { geometry: null, material: null }

    const positions = new Float32Array(earthquakes.length * 3)
    const colors = new Float32Array(earthquakes.length * 3)
    const sizes = new Float32Array(earthquakes.length)

    for (let i = 0; i < earthquakes.length; i++) {
      const q = earthquakes[i]
      latLonToGeo(q.lat, q.lng, SURFACE_OFFSET, _pos)
      positions[i * 3] = _pos.x
      positions[i * 3 + 1] = _pos.y
      positions[i * 3 + 2] = _pos.z

      // Depth color: shallow=red, deep=blue
      const t = Math.min(1, Math.max(0, q.depth / 300))
      colors[i * 3] = 1 - t
      colors[i * 3 + 1] = t * 0.27
      colors[i * 3 + 2] = t

      // Size by magnitude (in world units = meters)
      sizes[i] = 20000 + Math.max(0, q.magnitude - 2.5) * 40000
    }

    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    geo.setAttribute('size', new THREE.Float32BufferAttribute(sizes, 1))

    const mat = new THREE.PointsMaterial({
      vertexColors: true,
      size: 4,
      sizeAttenuation: false,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })

    return { geometry: geo, material: mat }
  }, [earthquakes])

  useEffect(() => () => {
    geometry?.dispose()
    material?.dispose()
  }, [geometry, material])

  if (!show || !geometry || !material) return null

  return <points ref={pointsRef} geometry={geometry} material={material} renderOrder={200} />
}

// ---------------------------------------------------------------------------
// EONET events layer
// ---------------------------------------------------------------------------

export function EONETMarkers() {
  const show = useEarthStore((s) => s.showEONET)
  const events = useEarthStore((s) => s.eonetEvents)

  // Fetch once
  useEffect(() => {
    if (!show) return
    if (useEarthStore.getState().eonetEvents.length > 0) return
    let cancelled = false
    void fetchEONETEvents().then((ev) => {
      if (!cancelled) useEarthStore.getState().setEONETEvents(ev)
    })
    return () => { cancelled = true }
  }, [show])

  const { geometry, material } = useMemo(() => {
    if (events.length === 0) return { geometry: null, material: null }

    const positions = new Float32Array(events.length * 3)
    const colors = new Float32Array(events.length * 3)

    const catColors: Record<string, [number, number, number]> = {
      Wildfires: [1, 0.27, 0.27],
      'Severe Storms': [0.27, 0.53, 1],
      Volcanoes: [1, 0.53, 0],
      'Sea and Lake Ice': [0.8, 0.9, 1],
    }
    const defaultColor: [number, number, number] = [0.67, 0.67, 0.67]

    for (let i = 0; i < events.length; i++) {
      const e = events[i]
      latLonToGeo(e.lat, e.lng, SURFACE_OFFSET, _pos)
      positions[i * 3] = _pos.x
      positions[i * 3 + 1] = _pos.y
      positions[i * 3 + 2] = _pos.z

      const c = catColors[e.category] ?? defaultColor
      colors[i * 3] = c[0]
      colors[i * 3 + 1] = c[1]
      colors[i * 3 + 2] = c[2]
    }

    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))

    const mat = new THREE.PointsMaterial({
      vertexColors: true,
      size: 5,
      sizeAttenuation: false,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })

    return { geometry: geo, material: mat }
  }, [events])

  useEffect(() => () => {
    geometry?.dispose()
    material?.dispose()
  }, [geometry, material])

  if (!show || !geometry || !material) return null

  return <points geometry={geometry} material={material} renderOrder={201} />
}

// ---------------------------------------------------------------------------
// City markers (20 major world cities)
// ---------------------------------------------------------------------------

const CITIES = [
  { name: 'София', lat: 42.70, lon: 23.32 },
  { name: 'Лондон', lat: 51.51, lon: -0.13 },
  { name: 'Париж', lat: 48.86, lon: 2.35 },
  { name: 'Берлин', lat: 52.52, lon: 13.41 },
  { name: 'Москва', lat: 55.76, lon: 37.62 },
  { name: 'Токио', lat: 35.68, lon: 139.65 },
  { name: 'Пекин', lat: 39.90, lon: 116.41 },
  { name: 'Ню Йорк', lat: 40.71, lon: -74.01 },
  { name: 'Кайро', lat: 30.04, lon: 31.24 },
  { name: 'Сидни', lat: -33.87, lon: 151.21 },
  { name: 'Рио', lat: -22.91, lon: -43.17 },
  { name: 'Мумбай', lat: 19.08, lon: 72.88 },
  { name: 'Истанбул', lat: 41.01, lon: 28.98 },
  { name: 'Дубай', lat: 25.20, lon: 55.27 },
  { name: 'Торонто', lat: 43.65, lon: -79.38 },
  { name: 'Мексико', lat: 19.43, lon: -99.13 },
  { name: 'Буенос Айрес', lat: -34.60, lon: -58.38 },
  { name: 'Найроби', lat: -1.29, lon: 36.82 },
  { name: 'Лос Анджелис', lat: 34.05, lon: -118.24 },
  { name: 'Сингапур', lat: 1.35, lon: 103.82 },
]

export function CityMarkers() {
  const show = useEarthStore((s) => s.showCities)
  const { camera } = useThree()

  const { geometry, material, positions3D } = useMemo(() => {
    const posArr = new Float32Array(CITIES.length * 3)
    const pos3D: THREE.Vector3[] = []

    for (let i = 0; i < CITIES.length; i++) {
      const c = CITIES[i]
      latLonToGeo(c.lat, c.lon, SURFACE_OFFSET, _pos)
      posArr[i * 3] = _pos.x
      posArr[i * 3 + 1] = _pos.y
      posArr[i * 3 + 2] = _pos.z
      pos3D.push(_pos.clone())
    }

    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3))

    const mat = new THREE.PointsMaterial({
      color: 0xffaa44,
      size: 6000,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    })

    return { geometry: geo, material: mat, positions3D: pos3D }
  }, [])

  useEffect(() => () => {
    geometry.dispose()
    material.dispose()
  }, [geometry, material])

  // Determine which labels are visible (facing camera + close enough)
  const [visibleLabels, setVisibleLabels] = useState<number[]>([])

  useFrame(() => {
    const ratio = camera.position.length() / WGS84_RADIUS
    if (ratio > 3) {
      if (visibleLabels.length > 0) setVisibleLabels([])
      return
    }

    _camDir.copy(camera.position).normalize()
    const vis: number[] = []
    for (let i = 0; i < positions3D.length; i++) {
      _pos.copy(positions3D[i]).normalize()
      if (_pos.dot(_camDir) > 0.3) vis.push(i)
    }
    setVisibleLabels(vis)
  })

  if (!show) return null

  return (
    <group>
      <points geometry={geometry} material={material} renderOrder={202} />
      {visibleLabels.map((i) => (
        <Html
          key={i}
          position={positions3D[i]}
          center
          distanceFactor={WGS84_RADIUS * 2}
          style={{ pointerEvents: 'none', userSelect: 'none' }}
        >
          <span className="text-[9px] font-semibold text-amber-400/80" style={{ textShadow: '0 0 4px rgba(0,0,0,0.9)' }}>
            {CITIES[i].name}
          </span>
        </Html>
      ))}
    </group>
  )
}

// ---------------------------------------------------------------------------
// ISS marker (real-time position, updates every 10s)
// ---------------------------------------------------------------------------

const ISS_POLL_MS = 10_000
const ISS_ALT = WGS84_RADIUS * 1.065 // ~408km above surface
const _issPos = new THREE.Vector3()

export function ISSMarker() {
  const show = useEarthStore((s) => s.showISS)
  const issPosition = useEarthStore((s) => s.issPosition)
  const groupRef = useRef<THREE.Group>(null)

  // Poll ISS position
  useEffect(() => {
    if (!show) return
    let cancelled = false
    const poll = () => {
      void fetchISSPosition().then((pos) => {
        if (!cancelled && pos) useEarthStore.getState().setISSPosition(pos)
      })
    }
    poll()
    const id = setInterval(poll, ISS_POLL_MS)
    return () => { cancelled = true; clearInterval(id) }
  }, [show])

  const geometry = useMemo(() => new THREE.SphereGeometry(WGS84_RADIUS * 0.001, 8, 8), [])
  const material = useMemo(() => new THREE.MeshBasicMaterial({
    color: 0xffcc00,
    transparent: true,
    opacity: 1,
    depthWrite: false,
  }), [])

  useEffect(() => () => { geometry.dispose() }, [geometry])
  useEffect(() => () => { material.dispose() }, [material])

  useFrame(() => {
    if (!groupRef.current) return
    const pos = useEarthStore.getState().issPosition
    if (!pos) return
    latLonToGeo(pos.lat, pos.lng, ISS_ALT, _issPos)
    groupRef.current.position.copy(_issPos)
  })

  if (!show || !issPosition) return null

  return (
    <group ref={groupRef}>
      <mesh geometry={geometry} material={material} />
      <Html
        center
        distanceFactor={WGS84_RADIUS * 2}
        position={[0, 0, WGS84_RADIUS * 0.008]}
        style={{ pointerEvents: 'none', userSelect: 'none' }}
      >
        <span className="text-[10px] font-bold text-yellow-400" style={{ textShadow: '0 0 4px rgba(0,0,0,0.8)' }}>
          МКС
        </span>
      </Html>
    </group>
  )
}
