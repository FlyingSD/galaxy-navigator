// ---------------------------------------------------------------------------
// EarthLayerToggle — UI panel with toggle switches for each data layer.
// ---------------------------------------------------------------------------

import { useEarthStore } from '../stores/useEarthStore'
import type { EarthLayerKey } from '../data/earthTypes'

interface LayerEntry {
  key: EarthLayerKey
  label: string
}

const LAYERS: LayerEntry[] = [
  { key: 'earthquakes', label: 'Земетресения' },
  { key: 'tectonics', label: 'Тектонски плочи' },
  { key: 'eonet', label: 'Природни събития' },
  { key: 'iss', label: 'МКС' },
  { key: 'grid', label: 'Координатна мрежа' },
  { key: 'climate', label: 'Климатични пояси' },
  { key: 'weather', label: 'Метео' },
]

export function EarthLayerToggle() {
  const toggleLayer = useEarthStore((s) => s.toggleLayer)
  const showEarthquakes = useEarthStore((s) => s.showEarthquakes)
  const showSatellites = useEarthStore((s) => s.showSatellites)
  const showWeather = useEarthStore((s) => s.showWeather)
  const showCities = useEarthStore((s) => s.showCities)
  const showISS = useEarthStore((s) => s.showISS)
  const showEONET = useEarthStore((s) => s.showEONET)

  const showGrid = useEarthStore((s) => s.showGrid)
  const showClimate = useEarthStore((s) => s.showClimate)
  const showLabels = useEarthStore((s) => s.showLabels)
  const showBorders = useEarthStore((s) => s.showBorders)

  const stateMap: Record<EarthLayerKey, boolean> = {
    earthquakes: showEarthquakes,
    satellites: showSatellites,
    weather: showWeather,
    cities: showCities,
    iss: showISS,
    eonet: showEONET,
    grid: showGrid,
    climate: showClimate,
    labels: showLabels,
    borders: showBorders,
    tectonics: useEarthStore((s) => s.showTectonics),
  }

  return (
    <div className="pointer-events-auto fixed right-6 top-1/2 -translate-y-1/2 rounded-2xl border border-white/10 bg-black/60 p-4 backdrop-blur-xl">
      <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-white/60">
        Слоеве
      </h3>
      <div className="flex flex-col gap-2.5">
        {LAYERS.map(({ key, label }) => {
          const isOn = stateMap[key]
          return (
            <button
              key={key}
              type="button"
              onClick={() => toggleLayer(key)}
              className="flex items-center justify-between gap-4"
            >
              <span className="text-sm text-white/90">{label}</span>
              <div
                className={`relative h-5 w-9 rounded-full transition-colors ${
                  isOn ? 'bg-green-500' : 'bg-gray-600'
                }`}
              >
                <div
                  className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform ${
                    isOn ? 'translate-x-4' : 'translate-x-0.5'
                  }`}
                />
              </div>
            </button>
          )
        })}
      </div>
    </div>
  )
}
