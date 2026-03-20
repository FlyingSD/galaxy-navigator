// ---------------------------------------------------------------------------
// GlobeEarthquakeLayer — real-time USGS earthquake data on the globe
// ---------------------------------------------------------------------------

import { useEffect, useRef } from 'react'
import { useEarthStore } from '../stores/useEarthStore'
import { fetchEarthquakes } from '../lib/earthDataService'
import type { EarthquakeFeature } from '../data/earthTypes'

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const REFRESH_INTERVAL_MS = 300_000 // 5 minutes

// Depth thresholds (km) for color mapping
const SHALLOW_DEPTH = 0
const DEEP_DEPTH = 300

/**
 * Map earthquake depth (km) to a color: shallow = red, deep = blue.
 * Linearly interpolates between #ff0000 and #0044ff.
 */
function depthToColor(depth: number): string {
  const t = Math.min(1, Math.max(0, (depth - SHALLOW_DEPTH) / (DEEP_DEPTH - SHALLOW_DEPTH)))
  const r = Math.round(255 * (1 - t))
  const g = Math.round(0 + 68 * t)
  const b = Math.round(0 + 255 * t)
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`
}

/**
 * Map magnitude to point radius (angular degrees).
 * M2.5 → 0.2°, M8+ → 1.2°
 */
function magnitudeToRadius(mag: number): number {
  return 0.2 + Math.max(0, mag - 2.5) * 0.18
}

/**
 * Map magnitude to ring max radius (angular degrees).
 * Larger earthquakes produce wider ripples.
 */
function magnitudeToRingMaxRadius(mag: number): number {
  return 2 + Math.max(0, mag - 2.5) * 1.5
}

// ---------------------------------------------------------------------------
// Typed data objects for r3f-globe layers
// ---------------------------------------------------------------------------

export interface EarthquakePointDatum {
  lat: number
  lng: number
  color: string
  altitude: number
  radius: number
}

export interface EarthquakeRingDatum {
  lat: number
  lng: number
  maxRadius: number
  propagationSpeed: number
  repeatPeriod: number
  color: string
}

// ---------------------------------------------------------------------------
// Accessors for r3f-globe props (stable function references)
// ---------------------------------------------------------------------------

export const earthquakePointColor = (d: object) => (d as EarthquakePointDatum).color
export const earthquakePointAltitude = (d: object) => (d as EarthquakePointDatum).altitude
export const earthquakePointRadius = (d: object) => (d as EarthquakePointDatum).radius
export const earthquakeRingMaxRadius = (d: object) => (d as EarthquakeRingDatum).maxRadius
export const earthquakeRingPropagationSpeed = (d: object) =>
  (d as EarthquakeRingDatum).propagationSpeed
export const earthquakeRingRepeatPeriod = (d: object) => (d as EarthquakeRingDatum).repeatPeriod
export const earthquakeRingColor = (d: object) =>
  (t: number) => {
    const base = (d as EarthquakeRingDatum).color
    // Fade out as ring expands
    const alpha = Math.max(0, 1 - t)
    return `${base}${Math.round(alpha * 255)
      .toString(16)
      .padStart(2, '0')}`
  }

// ---------------------------------------------------------------------------
// Transform raw earthquakes into r3f-globe data
// ---------------------------------------------------------------------------

export function earthquakesToPointsData(quakes: EarthquakeFeature[]): EarthquakePointDatum[] {
  return quakes.map((q) => ({
    lat: q.lat,
    lng: q.lng,
    color: depthToColor(q.depth),
    altitude: 0.01 + magnitudeToRadius(q.magnitude) * 0.02,
    radius: magnitudeToRadius(q.magnitude),
  }))
}

export function earthquakesToRingsData(quakes: EarthquakeFeature[]): EarthquakeRingDatum[] {
  return quakes.map((q) => ({
    lat: q.lat,
    lng: q.lng,
    maxRadius: magnitudeToRingMaxRadius(q.magnitude),
    propagationSpeed: 2,
    repeatPeriod: 1200,
    color: depthToColor(q.depth),
  }))
}

// ---------------------------------------------------------------------------
// Component — data fetching + store hydration (rendering via EarthGlobe)
// ---------------------------------------------------------------------------

/**
 * Fetches USGS earthquake data on mount (and every 5 minutes),
 * stores it in useEarthStore. Does not render any JSX — the actual
 * globe points/rings are rendered by EarthGlobe reading from the store.
 *
 * Only active when `useEarthStore.showEarthquakes` is true.
 */
export function GlobeEarthquakeLayer() {
  const showEarthquakes = useEarthStore((s) => s.showEarthquakes)
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => {
    if (!showEarthquakes) return

    let cancelled = false

    const load = async () => {
      const quakes = await fetchEarthquakes()
      if (!cancelled) {
        useEarthStore.getState().setEarthquakes(quakes)
      }
    }

    // Initial fetch
    void load()

    // Refresh interval
    intervalRef.current = setInterval(() => {
      void load()
    }, REFRESH_INTERVAL_MS)

    return () => {
      cancelled = true
      if (intervalRef.current !== null) {
        clearInterval(intervalRef.current)
        intervalRef.current = null
      }
    }
  }, [showEarthquakes])

  // This component is purely a data-fetcher; rendering happens in EarthGlobe
  return null
}
