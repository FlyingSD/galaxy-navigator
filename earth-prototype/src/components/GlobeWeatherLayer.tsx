// ---------------------------------------------------------------------------
// GlobeWeatherLayer — data-only component that fetches weather for the
// currently selected country and pushes it into the store's weatherCache.
// Renders null — weather data is consumed by CountryInfoPanel.
// ---------------------------------------------------------------------------

import { useEffect, useRef } from 'react'
import { useEarthStore } from '../stores/useEarthStore'
import { fetchWeather } from '../lib/earthDataService'

export function GlobeWeatherLayer() {
  const selectedCountryCode = useEarthStore((s) => s.selectedCountryCode)
  const selectedCountryData = useEarthStore((s) => s.selectedCountryData)
  const setWeather = useEarthStore((s) => s.setWeather)

  const fetchingRef = useRef<string | null>(null)

  useEffect(() => {
    if (selectedCountryCode == null || selectedCountryData == null) return

    const code = selectedCountryCode

    // Check cache imperatively — avoids Map in dependency array
    if (useEarthStore.getState().weatherCache.has(code)) return
    if (fetchingRef.current === code) return

    const [lat, lon] = selectedCountryData.latlng
    fetchingRef.current = code

    fetchWeather(lat, lon)
      .then((data) => {
        if (data != null) {
          setWeather(code, data)
        }
      })
      .finally(() => {
        if (fetchingRef.current === code) {
          fetchingRef.current = null
        }
      })
  }, [selectedCountryCode, selectedCountryData, setWeather])

  return null
}
