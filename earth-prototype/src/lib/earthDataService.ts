// ---------------------------------------------------------------------------
// Earth Detail — API fetch functions (all failures are non-fatal)
// ---------------------------------------------------------------------------

import type {
  CountryData,
  EarthquakeFeature,
  EONETEvent,
  ISSPosition,
  TLERecord,
  WeatherData,
} from '../data/earthTypes'

// ---------------------------------------------------------------------------
// Inline response shapes (no `any`)
// ---------------------------------------------------------------------------

interface RestCountryResponse {
  cca2: string
  name: {
    common: string
    official: string
    translations?: Record<string, { common?: string; official?: string }>
  }
  capital?: string[]
  population: number
  area: number
  region: string
  subregion: string
  languages?: Record<string, string>
  currencies?: Record<string, { name: string; symbol: string }>
  borders?: string[]
  flags: { svg: string }
  latlng: [number, number]
}

interface USGSResponse {
  features: Array<{
    id: string
    properties: { mag: number; place: string; time: number }
    geometry: { coordinates: [number, number, number] }
  }>
}

interface ISSResponse {
  iss_position: { latitude: string; longitude: string }
  timestamp: number
}

interface EONETResponse {
  events: Array<{
    id: string
    title: string
    categories: Array<{ title: string }>
    geometry: Array<{ coordinates: [number, number]; date: string }>
  }>
}

interface OpenMeteoResponse {
  current: {
    temperature_2m: number
    apparent_temperature: number
    wind_speed_10m: number
    wind_direction_10m: number
    wind_gusts_10m: number
    cloud_cover: number
    relative_humidity_2m: number
    surface_pressure: number
    uv_index: number
    precipitation: number
    visibility: number
  }
  daily?: {
    time: string[]
    temperature_2m_max: number[]
    temperature_2m_min: number[]
    precipitation_sum: number[]
    wind_speed_10m_max: number[]
    uv_index_max: number[]
    weather_code: number[]
  }
}

// ---------------------------------------------------------------------------
// 1. Fetch single country by ISO alpha-2 code
// ---------------------------------------------------------------------------

const COUNTRY_FIELDS =
  'name,capital,population,area,region,subregion,languages,currencies,borders,flags,latlng,cca2'

export async function fetchCountryByCode(
  code: string,
): Promise<CountryData | null> {
  try {
    const res = await fetch(
      `https://restcountries.com/v3.1/alpha/${encodeURIComponent(code)}?fields=${COUNTRY_FIELDS}`,
    )
    if (!res.ok) return null

    const data: RestCountryResponse = await res.json()

    const bulName = data.name.translations?.['bul']?.common
    const name = bulName ?? data.name.common

    return {
      code: data.cca2,
      name,
      nameEnglish: data.name.common,
      nameOfficial: data.name.official,
      capital: data.capital?.[0] ?? '',
      population: data.population,
      area: data.area,
      region: data.region,
      subregion: data.subregion,
      languages: data.languages ?? {},
      currencies: data.currencies ?? {},
      borders: data.borders ?? [],
      flagSvg: data.flags.svg,
      latlng: data.latlng,
    }
  } catch (err: unknown) {
    console.warn('[earthDataService] fetchCountryByCode failed:', err)
    return null
  }
}

// ---------------------------------------------------------------------------
// 2. Fetch all country codes (lightweight list)
// ---------------------------------------------------------------------------

export async function fetchAllCountryCodes(): Promise<
  Array<{ code: string; name: string; latlng: [number, number] }>
> {
  try {
    const res = await fetch(
      'https://restcountries.com/v3.1/all?fields=cca2,name,latlng',
    )
    if (!res.ok) return []

    const data: Array<{
      cca2: string
      name: { common: string; translations?: Record<string, { common?: string }> }
      latlng: [number, number]
    }> = await res.json()

    return data.map((c) => ({
      code: c.cca2,
      name: c.name.translations?.['bul']?.common ?? c.name.common,
      latlng: c.latlng,
    }))
  } catch (err: unknown) {
    console.warn('[earthDataService] fetchAllCountryCodes failed:', err)
    return []
  }
}

// ---------------------------------------------------------------------------
// 3. Fetch recent earthquakes (M2.5+ in last 24h)
// ---------------------------------------------------------------------------

export async function fetchEarthquakes(): Promise<EarthquakeFeature[]> {
  try {
    const res = await fetch(
      'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson',
    )
    if (!res.ok) return []

    const data: USGSResponse = await res.json()

    return data.features.map((f) => ({
      id: f.id,
      magnitude: f.properties.mag,
      depth: f.geometry.coordinates[2],
      lat: f.geometry.coordinates[1],
      lng: f.geometry.coordinates[0],
      place: f.properties.place,
      time: f.properties.time,
    }))
  } catch (err: unknown) {
    console.warn('[earthDataService] fetchEarthquakes failed:', err)
    return []
  }
}

// ---------------------------------------------------------------------------
// 4. Fetch ISS real-time position
// ---------------------------------------------------------------------------

export async function fetchISSPosition(): Promise<ISSPosition | null> {
  try {
    const res = await fetch('https://api.open-notify.org/iss-now.json')
    if (!res.ok) return null

    const data: ISSResponse = await res.json()

    return {
      lat: parseFloat(data.iss_position.latitude),
      lng: parseFloat(data.iss_position.longitude),
      timestamp: data.timestamp,
    }
  } catch (err: unknown) {
    console.warn('[earthDataService] fetchISSPosition failed:', err)
    return null
  }
}

// ---------------------------------------------------------------------------
// 5. Fetch Starlink satellite TLEs from CelesTrak
// ---------------------------------------------------------------------------

const MAX_TLE_RECORDS = 500

export async function fetchSatelliteTLEs(): Promise<TLERecord[]> {
  try {
    const res = await fetch(
      'https://celestrak.org/NORAD/elements/gp.php?GROUP=starlink&FORMAT=tle',
    )
    if (!res.ok) return []

    const text = await res.text()
    const lines = text.trim().split('\n')

    const records: TLERecord[] = []

    // TLE format: groups of 3 lines (name, line1, line2)
    for (let i = 0; i + 2 < lines.length && records.length < MAX_TLE_RECORDS; i += 3) {
      const name = lines[i].trim()
      const line1 = lines[i + 1].trim()
      const line2 = lines[i + 2].trim()

      // Basic validation: line1 starts with "1 ", line2 starts with "2 "
      if (line1.startsWith('1 ') && line2.startsWith('2 ')) {
        records.push({ name, line1, line2 })
      }
    }

    return records
  } catch (err: unknown) {
    console.warn('[earthDataService] fetchSatelliteTLEs failed:', err)
    return []
  }
}

// ---------------------------------------------------------------------------
// 6. Fetch active EONET natural events
// ---------------------------------------------------------------------------

export async function fetchEONETEvents(): Promise<EONETEvent[]> {
  try {
    const res = await fetch(
      'https://eonet.gsfc.nasa.gov/api/v3/events?limit=50&status=open',
    )
    if (!res.ok) return []

    const data: EONETResponse = await res.json()

    return data.events
      .filter((e) => e.geometry.length > 0)
      .map((e) => ({
        id: e.id,
        title: e.title,
        category: e.categories[0]?.title ?? 'Unknown',
        lng: e.geometry[0].coordinates[0],
        lat: e.geometry[0].coordinates[1],
        date: e.geometry[0].date,
      }))
  } catch (err: unknown) {
    console.warn('[earthDataService] fetchEONETEvents failed:', err)
    return []
  }
}

// ---------------------------------------------------------------------------
// 7. Fetch weather for a lat/lon (Open-Meteo, no API key)
// ---------------------------------------------------------------------------

function describeCloudCover(cloudCover: number): string {
  if (cloudCover < 25) return 'ясно'
  if (cloudCover < 50) return 'частично облачно'
  if (cloudCover < 75) return 'облачно'
  return 'много облачно'
}

export async function fetchWeather(
  lat: number,
  lon: number,
): Promise<WeatherData | null> {
  try {
    const res = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
      `&current=temperature_2m,apparent_temperature,wind_speed_10m,wind_direction_10m,wind_gusts_10m,cloud_cover,relative_humidity_2m,surface_pressure,uv_index,precipitation,visibility`,
    )
    if (!res.ok) return null

    const data: OpenMeteoResponse = await res.json()
    const c = data.current

    return {
      temperature: c.temperature_2m,
      feelsLike: c.apparent_temperature,
      windSpeed: c.wind_speed_10m,
      windDirection: c.wind_direction_10m,
      windGusts: c.wind_gusts_10m,
      cloudCover: c.cloud_cover,
      humidity: c.relative_humidity_2m,
      pressure: c.surface_pressure,
      uvIndex: c.uv_index,
      precipitation: c.precipitation,
      visibility: c.visibility / 1000, // m → km
      description: describeCloudCover(c.cloud_cover),
    }
  } catch (err: unknown) {
    console.warn('[earthDataService] fetchWeather failed:', err)
    return null
  }
}

/** Fetch 7-day forecast for a location */
export async function fetchForecast(
  lat: number,
  lon: number,
): Promise<import('../data/earthTypes').ForecastDay[] | null> {
  try {
    const res = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
      `&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,wind_speed_10m_max,uv_index_max,weather_code` +
      `&timezone=auto`,
    )
    if (!res.ok) return null

    const data: OpenMeteoResponse = await res.json()
    if (!data.daily) return null

    const d = data.daily
    return d.time.map((date, i) => ({
      date,
      tempMax: d.temperature_2m_max[i],
      tempMin: d.temperature_2m_min[i],
      precipitation: d.precipitation_sum[i],
      windMax: d.wind_speed_10m_max[i],
      uvMax: d.uv_index_max[i],
      weatherCode: d.weather_code[i],
    }))
  } catch (err: unknown) {
    console.warn('[earthDataService] fetchForecast failed:', err)
    return null
  }
}
