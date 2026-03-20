import { EarthGlobe } from './EarthGlobe'
import { GlobeCoordinateGrid } from './GlobeCoordinateGrid'
import { GlobeClimateZones } from './GlobeClimateZones'
import { GlobeClickHandler } from './GlobeClickHandler'
import { EONETMarkers, ISSMarker } from './GlobeMarkers'
import { EarthquakeLayer } from './EarthquakeLayer'
import { TectonicPlatesLayer } from './TectonicPlatesLayer'
import { GlobeWeatherLayer } from './GlobeWeatherLayer'
import { useEarthStore } from '../stores/useEarthStore'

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
    </>
  )
}
