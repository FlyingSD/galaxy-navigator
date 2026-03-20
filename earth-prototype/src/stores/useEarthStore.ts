import { create } from 'zustand'
import type {
  CountryData,
  EarthLayerKey,
  EarthquakeFeature,
  EONETEvent,
  GlobeZoom,
  ISSPosition,
  TLERecord,
  WeatherData,
} from '../data/earthTypes'
import type { WikiArticle, WikiSuggestion } from '../data/wikiTypes'

type BooleanLayerField = 'showEarthquakes' | 'showSatellites' | 'showWeather' | 'showCities' | 'showISS' | 'showEONET' | 'showGrid' | 'showClimate' | 'showLabels' | 'showBorders' | 'showTectonics'

const LAYER_FIELD_MAP: Record<EarthLayerKey, BooleanLayerField> = {
  earthquakes: 'showEarthquakes',
  satellites: 'showSatellites',
  weather: 'showWeather',
  cities: 'showCities',
  iss: 'showISS',
  eonet: 'showEONET',
  grid: 'showGrid',
  climate: 'showClimate',
  labels: 'showLabels',
  borders: 'showBorders',
  tectonics: 'showTectonics',
}

interface EarthState {
  // Zoom
  globeZoom: GlobeZoom

  // Country
  hoveredCountryCode: string | null
  selectedCountryCode: string | null
  selectedCountryData: CountryData | null
  countryDataCache: Map<string, CountryData>

  // Live data
  earthquakes: EarthquakeFeature[]
  eonetEvents: EONETEvent[]
  issPosition: ISSPosition | null
  satelliteTLEs: TLERecord[]

  // Weather
  weatherCache: Map<string, WeatherData>

  // Layer toggles
  showEarthquakes: boolean
  showSatellites: boolean
  showWeather: boolean
  showCities: boolean
  showISS: boolean
  showEONET: boolean
  showGrid: boolean
  showClimate: boolean
  showLabels: boolean
  showBorders: boolean
  showTectonics: boolean

  // Terrain
  terrainActive: boolean
  terrainCountryCode: string | null

  // Selected earthquake (from globe click)
  selectedEarthquake: EarthquakeFeature | null

  // Clicked place (from Nominatim reverse geocoding)
  clickedPlace: string | null
  clickedLat: number | null
  clickedLon: number | null
  // Wikipedia/Wikidata tag from Nominatim (e.g. "bg:Витоша", "Q214976")
  clickedWikiTag: string | null
  clickedWikidataId: string | null
  clickedPlaceName: string | null
  clickedPlaceType: string | null

  // Wiki
  wikiArticle: WikiArticle | null
  wikiLoading: boolean
  wikiError: string | null
  wikiSuggestions: WikiSuggestion[]
  wikiSearchQuery: string
  wikiHistory: string[]
  wikiOpen: boolean

  // Actions
  setGlobeZoom(zoom: GlobeZoom): void
  hoverCountry(code: string | null): void
  selectCountry(code: string | null): void
  setCountryData(code: string, data: CountryData): void
  setEarthquakes(quakes: EarthquakeFeature[]): void
  setISSPosition(pos: ISSPosition | null): void
  setSatelliteTLEs(tles: TLERecord[]): void
  setEONETEvents(events: EONETEvent[]): void
  setWeather(code: string, data: WeatherData): void
  setTerrainActive(active: boolean, countryCode?: string): void
  toggleLayer(layer: EarthLayerKey): void
  setWikiArticle(article: WikiArticle | null): void
  setWikiLoading(loading: boolean): void
  setWikiError(error: string | null): void
  setWikiSuggestions(suggestions: WikiSuggestion[]): void
  setWikiSearchQuery(query: string): void
  pushWikiHistory(title: string): void
  popWikiHistory(): string | undefined
  selectEarthquake(quake: EarthquakeFeature | null): void
  setClickedPlace(place: string | null, lat?: number, lon?: number): void
  setClickedWiki(wikiTag: string | null, wikidataId: string | null, name: string | null, type: string | null): void
  setWikiOpen(open: boolean): void
  clearWiki(): void
  reset(): void
}

const initialState: Omit<
  EarthState,
  | 'setGlobeZoom'
  | 'hoverCountry'
  | 'selectCountry'
  | 'setCountryData'
  | 'setEarthquakes'
  | 'setISSPosition'
  | 'setSatelliteTLEs'
  | 'setEONETEvents'
  | 'setWeather'
  | 'setTerrainActive'
  | 'toggleLayer'
  | 'setWikiArticle'
  | 'setWikiLoading'
  | 'setWikiError'
  | 'setWikiSuggestions'
  | 'setWikiSearchQuery'
  | 'pushWikiHistory'
  | 'popWikiHistory'
  | 'selectEarthquake'
  | 'setClickedPlace'
  | 'setClickedWiki'
  | 'setWikiOpen'
  | 'clearWiki'
  | 'reset'
> = {
  globeZoom: 'space',

  hoveredCountryCode: null,
  selectedCountryCode: null,
  selectedCountryData: null,
  countryDataCache: new Map(),

  earthquakes: [],
  eonetEvents: [],
  issPosition: null,
  satelliteTLEs: [],

  weatherCache: new Map(),

  showEarthquakes: false,
  showSatellites: false,
  showWeather: false,
  showCities: false,
  showISS: false,
  showEONET: false,
  showGrid: false,
  showClimate: false,
  showLabels: false,
  showBorders: false,
  showTectonics: false,

  terrainActive: false,
  terrainCountryCode: null,

  selectedEarthquake: null,

  clickedPlace: null,
  clickedLat: null,
  clickedLon: null,
  clickedWikiTag: null,
  clickedWikidataId: null,
  clickedPlaceName: null,
  clickedPlaceType: null,

  wikiArticle: null,
  wikiLoading: false,
  wikiError: null,
  wikiSuggestions: [],
  wikiSearchQuery: '',
  wikiHistory: [],
  wikiOpen: false,
}

export const useEarthStore = create<EarthState>((set) => ({
  ...initialState,

  setGlobeZoom(zoom) {
    set({ globeZoom: zoom })
  },

  hoverCountry(code) {
    set({ hoveredCountryCode: code })
  },

  selectCountry(code) {
    if (code === null) {
      set({ selectedCountryCode: null, selectedCountryData: null })
      return
    }
    set((state) => ({
      selectedCountryCode: code,
      selectedCountryData: state.countryDataCache.get(code) ?? null,
    }))
  },

  setCountryData(code, data) {
    set((state) => {
      const next = new Map(state.countryDataCache)
      next.set(code, data)
      return {
        countryDataCache: next,
        ...(state.selectedCountryCode === code
          ? { selectedCountryData: data }
          : {}),
      }
    })
  },

  setEarthquakes(quakes) {
    set({ earthquakes: quakes })
  },

  setISSPosition(pos) {
    set({ issPosition: pos })
  },

  setSatelliteTLEs(tles) {
    set({ satelliteTLEs: tles })
  },

  setEONETEvents(events) {
    set({ eonetEvents: events })
  },

  setWeather(code, data) {
    set((state) => {
      const next = new Map(state.weatherCache)
      next.set(code, data)
      return { weatherCache: next }
    })
  },

  setTerrainActive(active, countryCode) {
    set({
      terrainActive: active,
      terrainCountryCode: countryCode ?? null,
    })
  },

  toggleLayer(layer) {
    const field = LAYER_FIELD_MAP[layer]
    set((state) => ({ [field]: !state[field] }))
  },

  // Earthquake selection
  selectEarthquake(quake) {
    set({ selectedEarthquake: quake })
  },

  // Clicked place
  setClickedPlace(place, lat, lon) {
    set({
      clickedPlace: place,
      clickedLat: lat ?? null,
      clickedLon: lon ?? null,
    })
  },
  setClickedWiki(wikiTag, wikidataId, name, type) {
    set({
      clickedWikiTag: wikiTag,
      clickedWikidataId: wikidataId,
      clickedPlaceName: name,
      clickedPlaceType: type,
    })
  },

  // Wiki
  setWikiArticle(article) {
    set({ wikiArticle: article })
  },
  setWikiLoading(loading) {
    set({ wikiLoading: loading })
  },
  setWikiError(error) {
    set({ wikiError: error })
  },
  setWikiSuggestions(suggestions) {
    set({ wikiSuggestions: suggestions })
  },
  setWikiSearchQuery(query) {
    set({ wikiSearchQuery: query })
  },
  pushWikiHistory(title) {
    set((state) => ({
      wikiHistory: [...state.wikiHistory, title],
    }))
  },
  popWikiHistory() {
    let popped: string | undefined
    set((state) => {
      const next = [...state.wikiHistory]
      popped = next.pop()
      return { wikiHistory: next }
    })
    return popped
  },
  setWikiOpen(open) {
    set({ wikiOpen: open })
  },
  clearWiki() {
    set({
      wikiArticle: null,
      wikiLoading: false,
      wikiError: null,
      wikiSuggestions: [],
      wikiSearchQuery: '',
      wikiHistory: [],
      wikiOpen: false,
    })
  },

  reset() {
    set({
      ...initialState,
      countryDataCache: new Map(),
      weatherCache: new Map(),
    })
  },
}))
