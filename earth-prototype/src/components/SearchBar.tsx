import { useState, useCallback, useRef } from 'react'
import { useEarthStore } from '../stores/useEarthStore'
import { fetchCountryByCode } from '../lib/earthDataService'

interface SearchResult {
  lat: number
  lon: number
  name: string
  countryCode: string | null
  altitude: number // meters above surface — calculated from boundingbox
  type: string | null
  wikiTag: string | null
  wikidataId: string | null
}

interface SearchBarProps {
  onNavigate: (lat: number, lon: number, name: string, altitude?: number) => void
}

/** Calculate fly-to altitude from Nominatim boundingbox */
function altitudeFromBBox(bbox: [string, string, string, string] | undefined): number {
  if (!bbox) return 3_000_000 // default: country level

  const latMin = parseFloat(bbox[0])
  const latMax = parseFloat(bbox[1])
  const lonMin = parseFloat(bbox[2])
  const lonMax = parseFloat(bbox[3])

  // Size of the feature in degrees
  const latSpan = Math.abs(latMax - latMin)
  const lonSpan = Math.abs(lonMax - lonMin)
  const maxSpan = Math.max(latSpan, lonSpan)

  // Map span → altitude
  // 180° (whole earth) → 20,000 km
  // 30° (continent)    → 5,000 km
  // 5° (country)       → 1,500 km
  // 1° (region)        → 400 km
  // 0.1° (city)        → 80 km
  // 0.01° (town)       → 20 km
  // 0.001° (POI)       → 5 km

  // Min 150km — below this GlobeControls gets stuck
  if (maxSpan > 50) return 15_000_000
  if (maxSpan > 10) return 5_000_000
  if (maxSpan > 3) return 2_000_000
  if (maxSpan > 1) return 800_000
  if (maxSpan > 0.3) return 300_000
  return 150_000 // peaks, lakes, small features — 150km minimum
}

interface NominatimSearchResult {
  lat: string
  lon: string
  display_name: string
  type?: string
  boundingbox?: [string, string, string, string]
  address?: { country_code?: string }
  extratags?: {
    wikipedia?: string
    wikidata?: string
  }
}

export function SearchBar({ onNavigate }: SearchBarProps) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<SearchResult[]>([])
  const [open, setOpen] = useState(false)
  const timerRef = useRef<ReturnType<typeof setTimeout>>(null)

  const search = useCallback((q: string) => {
    if (q.length < 2) { setResults([]); return }
    fetch(
      `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=json&limit=6&accept-language=bg&addressdetails=1&extratags=1`,
      { headers: { 'User-Agent': 'SolarSystemExplorer/1.0' } },
    )
      .then((r) => r.json())
      .then((data: NominatimSearchResult[]) => {
        setResults(data.map((d) => ({
          lat: parseFloat(d.lat),
          lon: parseFloat(d.lon),
          name: d.display_name,
          countryCode: d.address?.country_code?.toUpperCase() ?? null,
          altitude: altitudeFromBBox(d.boundingbox),
          type: d.type ?? null,
          wikiTag: d.extratags?.wikipedia ?? null,
          wikidataId: d.extratags?.wikidata ?? null,
        })))
        setOpen(true)
      })
      .catch(() => setResults([]))
  }, [])

  const handleInput = (value: string) => {
    setQuery(value)
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => search(value), 400)
  }

  const handleSelect = (r: SearchResult) => {
    setQuery(r.name.split(',')[0])
    setOpen(false)
    setResults([])

    // Navigate camera to the location at appropriate altitude
    onNavigate(r.lat, r.lon, r.name, r.altitude)

    // Store wiki info from Nominatim (if available)
    const store = useEarthStore.getState()
    if (r.wikiTag || r.wikidataId) {
      store.setClickedWiki(r.wikiTag, r.wikidataId, r.name.split(',')[0], r.type)
    }
    store.setClickedPlace(r.name, r.lat, r.lon)

    // Fetch country data if we have a code
    if (r.countryCode) {
      const code = r.countryCode
      store.selectCountry(code)

      if (!store.countryDataCache.has(code)) {
        void fetchCountryByCode(code).then((data) => {
          if (data) {
            useEarthStore.getState().setCountryData(code, data)
          }
        })
      }
    }
  }

  return (
    <div className="pointer-events-auto absolute left-1/2 top-4 z-20 -translate-x-1/2">
      <input
        type="text"
        value={query}
        onChange={(e) => handleInput(e.target.value)}
        onFocus={() => results.length > 0 && setOpen(true)}
        placeholder="Търси държава или място..."
        className="w-80 rounded-xl border border-white/20 bg-black/60 px-4 py-2.5 text-sm text-white placeholder-white/40 backdrop-blur-xl outline-none focus:border-white/40"
      />
      {open && results.length > 0 && (
        <div className="absolute left-0 right-0 top-full mt-1 max-h-72 overflow-y-auto rounded-xl border border-white/10 bg-black/80 backdrop-blur-xl">
          {results.map((r, i) => (
            <button
              key={i}
              type="button"
              onClick={() => handleSelect(r)}
              className="block w-full px-4 py-2.5 text-left text-xs text-white/80 hover:bg-white/10"
            >
              <div className="truncate">{r.name}</div>
              {r.type && (
                <span className="text-[10px] text-white/30">{r.type}</span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
