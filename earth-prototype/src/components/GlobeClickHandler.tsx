// ---------------------------------------------------------------------------
// GlobeClickHandler — click on globe → detect country/place
// ---------------------------------------------------------------------------
// GlobeControls captures all pointer events, so R3F onClick doesn't work.
// We listen on canvas (capture phase) and do our own raycasting against
// the WGS84 ellipsoid, then resolve lat/lon → country + place name.
//
// Zoom-aware: camera ratio → Nominatim zoom level
//   Far (>3)       → only countries
//   Medium (1.5-3) → countries + large cities
//   Close (<1.5)   → everything (rivers, peaks, huts, dams...)
//
// Nominatim returns `extratags.wikipedia` and `extratags.wikidata`
// which give us the EXACT Wikipedia article — zero ambiguity.
// ---------------------------------------------------------------------------

import { useEffect, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { WGS84_ELLIPSOID } from '3d-tiles-renderer/three'
import { WGS84_RADIUS } from '3d-tiles-renderer/core'
import { useEarthStore } from '../stores/useEarthStore'
import {
  findCountryAtLatLng,
  getCachedFeatures,
  fetchCountryFeatures,
} from '../lib/countryGeo'
import { fetchCountryByCode } from '../lib/earthDataService'

// --- Module-level scratch objects (zero allocations in handlers) ---
const _raycaster = new THREE.Raycaster()
const _pointer = new THREE.Vector2()
const _hitPoint = new THREE.Vector3()

// Click vs drag detection
const CLICK_MAX_DIST = 5    // px
const CLICK_MAX_TIME = 400  // ms

const RAD2DEG = 180 / Math.PI

// ---------------------------------------------------------------------------
// Camera ratio → Nominatim zoom mapping
// ---------------------------------------------------------------------------

function ratioToNominatimZoom(ratio: number): number {
  // ratio = camera distance / Earth radius
  // ratio 1.0 ≈ surface, ratio 5.0 ≈ 5x Earth radii away
  if (ratio > 5) return 3       // country only
  if (ratio > 3) return 5       // state/region
  if (ratio > 2) return 6       // large city
  if (ratio > 1.5) return 8     // city
  if (ratio > 1.1) return 10    // town
  if (ratio > 1.02) return 12   // village/suburb
  return 14                     // neighborhood (never go to street/building)
}

// Types that are too granular or meaningless for a globe view
const IGNORE_TYPES = new Set([
  'residential', 'unclassified', 'tertiary', 'secondary', 'primary',
  'path', 'track', 'footway', 'cycleway', 'service',
  'fitness_station', 'camp_site', 'place_of_worship', 'parking',
  'bus_stop', 'bench', 'waste_basket', 'toilets', 'drinking_water',
  'information', 'viewpoint', 'picnic_site', 'shelter',
])

// ---------------------------------------------------------------------------
// Nominatim reverse geocoding — full response with extratags
// ---------------------------------------------------------------------------

interface NominatimResult {
  display_name: string
  name?: string
  type?: string
  osm_type?: string
  address?: {
    country_code?: string
    country?: string
    city?: string
    town?: string
    village?: string
    state?: string
  }
  extratags?: {
    wikipedia?: string   // e.g. "bg:Витоша" or "en:Vitosha"
    wikidata?: string    // e.g. "Q214976"
    population?: string
    elevation?: string
  }
}

async function reverseGeocode(
  lat: number,
  lon: number,
  zoom: number,
): Promise<NominatimResult | null> {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=json&accept-language=bg&zoom=${zoom}&extratags=1&addressdetails=1`,
      { headers: { 'User-Agent': 'SolarSystemExplorer/1.0' } },
    )
    if (!res.ok) return null
    return (await res.json()) as NominatimResult
  } catch {
    return null
  }
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function GlobeClickHandler() {
  const { camera, gl } = useThree()
  const downPosRef = useRef<{ x: number; y: number; time: number } | null>(null)

  // Ensure country GeoJSON is loaded
  useEffect(() => {
    if (!getCachedFeatures()) {
      void fetchCountryFeatures()
    }
  }, [])

  useEffect(() => {
    const canvas = gl.domElement

    const onPointerDown = (e: PointerEvent) => {
      downPosRef.current = { x: e.clientX, y: e.clientY, time: Date.now() }
    }

    const onPointerUp = (e: PointerEvent) => {
      const down = downPosRef.current
      if (!down) return
      downPosRef.current = null

      // Check if this was a click (not a drag)
      const dx = e.clientX - down.x
      const dy = e.clientY - down.y
      const dist = Math.sqrt(dx * dx + dy * dy)
      const elapsed = Date.now() - down.time

      if (dist > CLICK_MAX_DIST || elapsed > CLICK_MAX_TIME) return

      // Convert screen → normalized device coords
      const rect = canvas.getBoundingClientRect()
      _pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1
      _pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1

      // Raycast against WGS84 ellipsoid
      _raycaster.setFromCamera(_pointer, camera)
      const hit = WGS84_ELLIPSOID.intersectRay(_raycaster.ray, _hitPoint)

      if (!hit) return

      // Convert 3D point → lat/lon
      const cartographic = {} as { lat: number; lon: number; height: number }
      WGS84_ELLIPSOID.getPositionToCartographic(_hitPoint, cartographic)
      const lat = cartographic.lat * RAD2DEG
      const lon = cartographic.lon * RAD2DEG

      // Camera distance ratio
      const ratio = camera.position.length() / WGS84_RADIUS
      const nomZoom = ratioToNominatimZoom(ratio)

      console.debug(`[GlobeClick] ${lat.toFixed(2)}°, ${lon.toFixed(2)}° | ratio=${ratio.toFixed(1)} | nomZoom=${nomZoom}`)

      // Step 0: Check if click is near an earthquake epicenter
      const store0 = useEarthStore.getState()
      if (store0.showEarthquakes && store0.earthquakes.length > 0) {
        // Find nearest earthquake within ~2° (~220km)
        const MAX_DIST_DEG = 2.0
        let nearest: typeof store0.earthquakes[0] | null = null
        let nearestDist = MAX_DIST_DEG

        for (const q of store0.earthquakes) {
          const dlat = q.lat - lat
          const dlon = q.lng - lon
          const dist = Math.sqrt(dlat * dlat + dlon * dlon)
          if (dist < nearestDist) {
            nearestDist = dist
            nearest = q
          }
        }

        if (nearest) {
          store0.selectEarthquake(nearest)
          console.debug(`[GlobeClick] earthquake: M${nearest.magnitude} at ${nearest.place}`)
          return // earthquake click takes priority
        }
      }
      store0.selectEarthquake(null)

      // Step 1: Instant — find country from GeoJSON (always, regardless of zoom)
      const features = getCachedFeatures()
      const countryCode = features
        ? findCountryAtLatLng(lat, lon, features)
        : null

      if (countryCode) {
        const store = useEarthStore.getState()
        store.selectCountry(countryCode)

        if (!store.countryDataCache.has(countryCode)) {
          void fetchCountryByCode(countryCode).then((data) => {
            if (data) {
              useEarthStore.getState().setCountryData(countryCode, data)
            }
          })
        }
      }

      // Step 2: Async — Nominatim reverse with zoom-appropriate detail level
      void reverseGeocode(lat, lon, nomZoom).then((result) => {
        if (!result) return

        const type = result.type ?? ''
        const name = result.name ?? ''

        console.debug(`[GlobeClick] Nominatim:`, {
          name, type,
          wikipedia: result.extratags?.wikipedia,
          wikidata: result.extratags?.wikidata,
        })

        // Skip meaningless types (roads, fitness stations, etc.)
        if (IGNORE_TYPES.has(type) || !name) {
          console.debug(`[GlobeClick] skipped: type="${type}" name="${name}"`)
          return
        }

        const store = useEarthStore.getState()
        store.setClickedPlace(result.display_name, lat, lon)

        // If Nominatim gives us a Wikipedia link, store it for "Научи повече"
        const wikiTag = result.extratags?.wikipedia
        const wikidata = result.extratags?.wikidata
        if (wikiTag || wikidata) {
          store.setClickedWiki(
            wikiTag ?? null,
            wikidata ?? null,
            name,
            type,
          )
        }
      })
    }

    canvas.addEventListener('pointerdown', onPointerDown, { capture: true })
    canvas.addEventListener('pointerup', onPointerUp, { capture: true })

    return () => {
      canvas.removeEventListener('pointerdown', onPointerDown, { capture: true })
      canvas.removeEventListener('pointerup', onPointerUp, { capture: true })
    }
  }, [camera, gl])

  return null
}
