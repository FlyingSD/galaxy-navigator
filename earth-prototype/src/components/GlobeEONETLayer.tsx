// ---------------------------------------------------------------------------
// GlobeEONETLayer — NASA EONET natural events on the globe
// ---------------------------------------------------------------------------

import { useEffect, useRef } from 'react'
import { useEarthStore } from '../stores/useEarthStore'
import { fetchEONETEvents } from '../lib/earthDataService'
import type { EONETEvent } from '../data/earthTypes'

// ---------------------------------------------------------------------------
// Category → color mapping
// ---------------------------------------------------------------------------

const CATEGORY_COLORS: Record<string, string> = {
  Wildfires: '#ff4444',
  'Severe Storms': '#4488ff',
  Volcanoes: '#ff8800',
  'Sea and Lake Ice': '#ffffff',
}

const DEFAULT_COLOR = '#aaaaaa'

function categoryToColor(category: string): string {
  return CATEGORY_COLORS[category] ?? DEFAULT_COLOR
}

// ---------------------------------------------------------------------------
// Typed data object for r3f-globe points layer
// ---------------------------------------------------------------------------

export interface EONETPointDatum {
  lat: number
  lng: number
  color: string
  altitude: number
  radius: number
}

// ---------------------------------------------------------------------------
// Accessors for r3f-globe props (stable function references)
// ---------------------------------------------------------------------------

export const eonetPointColor = (d: object) => (d as EONETPointDatum).color
export const eonetPointAltitude = (d: object) => (d as EONETPointDatum).altitude
export const eonetPointRadius = (d: object) => (d as EONETPointDatum).radius

// ---------------------------------------------------------------------------
// Transform raw EONET events into r3f-globe data
// ---------------------------------------------------------------------------

export function eonetToPointsData(events: EONETEvent[]): EONETPointDatum[] {
  return events.map((e) => ({
    lat: e.lat,
    lng: e.lng,
    color: categoryToColor(e.category),
    altitude: 0.01,
    radius: 0.4,
  }))
}

// ---------------------------------------------------------------------------
// Component — one-time data fetch + store hydration
// ---------------------------------------------------------------------------

/**
 * Fetches NASA EONET events once per session (on mount) and stores
 * them in useEarthStore. Does not render JSX — the globe points are
 * rendered by EarthGlobe reading from the store.
 *
 * Only active when `useEarthStore.showEONET` is true.
 */
export function GlobeEONETLayer() {
  const showEONET = useEarthStore((s) => s.showEONET)
  const fetchedRef = useRef(false)

  useEffect(() => {
    if (!showEONET) return
    if (fetchedRef.current) return

    let cancelled = false

    const load = async () => {
      const events = await fetchEONETEvents()
      if (!cancelled) {
        fetchedRef.current = true
        useEarthStore.getState().setEONETEvents(events)
      }
    }

    void load()

    return () => {
      cancelled = true
    }
  }, [showEONET])

  // This component is purely a data-fetcher; rendering happens in EarthGlobe
  return null
}
