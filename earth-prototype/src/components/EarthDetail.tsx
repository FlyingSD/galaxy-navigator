import { useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { EarthGlobe } from './EarthGlobe'
import { GlobeCoordinateGrid } from './GlobeCoordinateGrid'
import { GlobeClimateZones } from './GlobeClimateZones'
import { GlobeClickHandler } from './GlobeClickHandler'
import { EONETMarkers, ISSMarker } from './GlobeMarkers'
import { EarthquakeLayer } from './EarthquakeLayer'
import { TectonicPlatesLayer } from './TectonicPlatesLayer'
import { MeteoOverlay } from './MeteoOverlay'
import { GlobeWeatherLayer } from './GlobeWeatherLayer'
import { meteoLayerRef } from './EarthHUD'
import { useEarthStore } from '../stores/useEarthStore'

/** Reads meteoLayerRef from HUD side (module-level, no re-render needed) */
function MeteoOverlayBridge() {
  const [layerKey, setLayerKey] = useState<string | null>(null)

  // Poll the ref every frame (lightweight — just a string comparison)
  useFrame(() => {
    const current = meteoLayerRef.current
    if (current !== layerKey) setLayerKey(current)
  })

  if (!layerKey) return null
  return <MeteoOverlay layerKey={layerKey} />
}

export function EarthDetail() {
  const showGrid = useEarthStore((s) => s.showGrid)
  const showClimate = useEarthStore((s) => s.showClimate)
  const showTectonics = useEarthStore((s) => s.showTectonics)

  return (
    <>
      <ambientLight intensity={0.8} />
      <directionalLight position={[1e8, 1e8, 1e8]} intensity={1.5} />
      <EarthGlobe />
      <GlobeClickHandler />
      {showGrid && <GlobeCoordinateGrid />}
      {showClimate && <GlobeClimateZones />}
      {showTectonics && <TectonicPlatesLayer />}
      <EarthquakeLayer />
      <EONETMarkers />
      <ISSMarker />
      <GlobeWeatherLayer />
      <MeteoOverlayBridge />
    </>
  )
}
