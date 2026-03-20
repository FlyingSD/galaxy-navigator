// ---------------------------------------------------------------------------
// Earth Detail — shared TypeScript types
// ---------------------------------------------------------------------------

// Zoom levels (camera distance → detail granularity)
export type GlobeZoom = 'space' | 'globe' | 'continent' | 'country' | 'terrain';

// Toggleable data-overlay layers
export type EarthLayerKey =
  | 'earthquakes'
  | 'satellites'
  | 'weather'
  | 'cities'
  | 'iss'
  | 'eonet'
  | 'grid'
  | 'climate'
  | 'labels'
  | 'borders'
  | 'tectonics';

// REST Countries (v3.1) — normalised subset
export interface CountryData {
  code: string; // ISO 3166-1 alpha-2
  name: string; // Bulgarian common name (name.translations.bul.common)
  nameEnglish: string; // English common name (always unambiguous for Wikipedia)
  nameOfficial: string;
  capital: string;
  population: number;
  area: number; // km²
  region: string;
  subregion: string;
  languages: Record<string, string>;
  currencies: Record<string, { name: string; symbol: string }>;
  borders: string[]; // neighbouring ISO alpha-2 codes
  flagSvg: string; // URL to SVG flag
  latlng: [number, number];
}

// USGS Earthquake Hazards — GeoJSON feature (flattened)
export interface EarthquakeFeature {
  id: string;
  magnitude: number;
  depth: number; // km
  lat: number;
  lng: number;
  place: string;
  time: number; // unix timestamp ms
}

// NASA EONET (Earth Observatory Natural Event Tracker)
export interface EONETEvent {
  id: string;
  title: string;
  category: string;
  lat: number;
  lng: number;
  date: string; // ISO 8601
}

// ISS real-time position
export interface ISSPosition {
  lat: number;
  lng: number;
  timestamp: number; // unix timestamp
}

// Two-Line Element set (satellite orbit)
export interface TLERecord {
  name: string;
  line1: string;
  line2: string;
}

// Weather overlay data point
export interface WeatherData {
  temperature: number; // Celsius
  feelsLike: number; // apparent temperature
  windSpeed: number; // m/s
  windDirection: number; // degrees
  windGusts: number; // m/s
  cloudCover: number; // 0–100 %
  humidity: number; // 0–100 %
  pressure: number; // hPa
  uvIndex: number;
  precipitation: number; // mm
  visibility: number; // km
  description: string;
}

// 7-day forecast entry
export interface ForecastDay {
  date: string; // YYYY-MM-DD
  tempMax: number;
  tempMin: number;
  precipitation: number; // mm
  windMax: number; // m/s
  uvMax: number;
  weatherCode: number; // WMO code
}

// Major city marker
export interface CityData {
  name: string; // Bulgarian
  lat: number;
  lng: number;
  population: number;
  countryCode: string; // ISO alpha-2
}
