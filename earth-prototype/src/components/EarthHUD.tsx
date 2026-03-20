import { useEffect } from 'react'
import { useState } from 'react'
import { CountryInfoPanel } from './CountryInfoPanel'
import { SearchBar } from './SearchBar'
import { WikiPanel } from './WikiPanel'
import { EarthLayerToggle } from './EarthLayerToggle'
import { SeismicExplorer } from './SeismicExplorer'
import { MeteoExplorer } from './MeteoExplorer'
import { navigateToCountry } from './EarthGlobe'
import { useEarthStore } from '../stores/useEarthStore'
import { fetchCountryByCode } from '../lib/earthDataService'

/** Fetch REST Countries data when a country code is selected */
function CountryDataFetcher() {
  const selectedCountryCode = useEarthStore((s) => s.selectedCountryCode)

  useEffect(() => {
    if (!selectedCountryCode) return
    const store = useEarthStore.getState()
    if (!store.countryDataCache.has(selectedCountryCode)) {
      void fetchCountryByCode(selectedCountryCode).then((data) => {
        if (data) {
          useEarthStore.getState().setCountryData(selectedCountryCode, data)
        }
      })
    }
  }, [selectedCountryCode])

  return null
}

export function EarthHUD() {
  const [meteoLayer, setMeteoLayer] = useState<string | null>(null)
  // Expose to EarthDetail via module-level ref (avoids prop drilling through Canvas)
  meteoLayerRef.current = meteoLayer

  return (
    <div className="pointer-events-none fixed inset-0 z-10">
      <SearchBar onNavigate={(lat, lon, name, altitude) => navigateToCountry(lat, lon, name, altitude)} />
      <CountryInfoPanel />
      <EarthLayerToggle />
      <SeismicExplorer />
      <MeteoExplorer activeLayer={meteoLayer} onLayerChange={setMeteoLayer} />
      <WikiPanel />
      <CountryDataFetcher />
    </div>
  )
}

/** Module-level ref for cross-boundary access (HUD → Canvas) */
export const meteoLayerRef = { current: null as string | null }
