# Earth Detail System — Architecture Plan

> Status: DRAFT — needs discussion before implementation

---

## Overview

Interactive Earth globe view inside the existing R3F solar system explorer. Two renderers switch by zoom level:

- **r3f-globe** — data visualization (countries, earthquakes, satellites, labels)
- **3d-tiles-renderer** — photorealistic terrain at deep zoom

Entry: click Earth in solar system → warp transition → Earth Detail scene.

---

## Zoom Level System

| Level | Altitude | What's Visible | Renderer |
|-------|----------|----------------|----------|
| SPACE | >100K km | Earth sphere, approach animation | r3f-globe |
| GLOBE | 10K–100K km | Country polygons, Starlink particles, atmosphere | r3f-globe |
| CONTINENT | 2K–10K km | Labels, capitals, earthquake heatmap, weather | r3f-globe |
| COUNTRY | 200–2K km | Full info panel, "Explore terrain" button | r3f-globe |
| TERRAIN | <200 km | OSM tiles, 3D elevation, atmosphere scattering | 3d-tiles-renderer |

---

## Data Sources

### Free, No API Key

| Source | Data | Format | Refresh |
|--------|------|--------|---------|
| **world-atlas** (npm) | Country borders (Natural Earth 1:110m) | TopoJSON ~500KB | Offline/static |
| **REST Countries** (restcountries.com) | Name, capital, population, area, flag, currencies, languages, borders, latlng | JSON | Once per session |
| **USGS Earthquakes** | Real-time earthquakes (mag, depth, coords) | GeoJSON | Every 5 min |
| **NASA EONET** | Natural events (fires, volcanoes, storms, icebergs) | JSON | Once per session |
| **Open Notify** | ISS current position (lat, lon) | JSON | Every 10s |
| **CelesTrak** | TLE data for 30K+ satellites | TLE/JSON | Once per session |
| **Open-Meteo** | Weather for any lat/lon (temp, wind, clouds) | JSON | On demand per country |
| **OSM Tiles** | Satellite/map imagery (slippy map) | PNG tiles | Streaming |
| **Mapzen Terrarium** (AWS) | Global elevation 30m resolution | RGB-encoded PNG | Streaming |

### Optional, Needs API Key

| Source | Data | Key |
|--------|------|-----|
| NASA EPIC | Daily full-disc Earth photo (2048px) | NASA API key (free, instant) |
| Google 3D Tiles | Photorealistic buildings for 2500+ cities | Google Cloud key + billing |
| Cesium Ion | World terrain + OSM buildings | Cesium token (free tier) |

---

## r3f-globe Layers

| Layer | Data Source | Props Used | Zoom Visibility |
|-------|-----------|------------|-----------------|
| **Polygons** (countries) | world-atlas TopoJSON | `polygonsData`, `polygonCapColor`, `polygonStrokeColor`, `onPolygonClick`, `onPolygonHover` | GLOBE+ |
| **Points** (capitals/cities) | Static JSON (~500 cities) | `pointsData`, `pointLat/Lng`, `pointColor`, `pointAltitude` | CONTINENT+ |
| **Points** (earthquakes) | USGS GeoJSON | `pointsData`, magnitude → size, depth → color | GLOBE+ |
| **Rings** (earthquake ripples) | USGS GeoJSON | `ringsData`, `ringMaxRadius` scaled by mag, `ringPropagationSpeed` | GLOBE+ |
| **Points** (EONET events) | NASA EONET | `pointsData`, category → color (fire=red, storm=blue, volcano=orange) | GLOBE+ |
| **Particles** (Starlink) | CelesTrak TLE + satellite.js SGP4 | `particlesData`, propagated lat/lon/alt per frame | GLOBE+ |
| **3D Objects** (ISS) | Open Notify + GLB model | `objectsData`, `objectThreeObject` = ISS GLB | GLOBE+ |
| **Labels** (country names) | REST Countries (Bulgarian) | `labelsData`, `labelText` = name.bg | CONTINENT+ |
| **Heatmap** (weather) | Open-Meteo | `heatmapsData`, temperature → color | CONTINENT+ |
| **HTML Elements** (tooltips) | REST Countries | `htmlElementsData`, custom DOM | On hover |

---

## REST Countries — Country Info Panel

On country click, fetch from `https://restcountries.com/v3.1/alpha/{code}`:

```
🇧🇬 България
━━━━━━━━━━━━━━━━━━━━━━━━━━
Столица:     София
Население:   6,927,288
Площ:        110,879 km²
Регион:      Европа / Югоизточна Европа
Езици:       български
Валута:      лев (BGN)
Граничи с:   Румъния, Сърбия, С. Македония, Гърция, Турция

🌡️ Метео (Open-Meteo):
12°C, облачно, вятър 15 km/h
```

Fields used from REST Countries response:
- `name.translations.bul.common` → Bulgarian name
- `capital[0]` → capital
- `population` → population
- `area` → area in km²
- `region` + `subregion` → region
- `languages` → language names
- `currencies` → currency name + symbol
- `borders` → ISO codes → resolve to Bulgarian names from cache
- `flags.svg` → flag image
- `latlng` → center coordinates (for camera fly-to)

---

## 3d-tiles-renderer — Terrain Phase

Activates at TERRAIN zoom level. Separate canvas overlaying the R3F canvas.

### Plugins Used

| Plugin | Source | Cost |
|--------|--------|------|
| `TMSTilesPlugin` | OpenStreetMap `https://tile.openstreetmap.org/{z}/{x}/{y}.png` | Free |
| `QuantizedMeshPlugin` | Mapzen Terrarium `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png` | Free |
| `TilesFadePlugin` | — | Smooth tile transitions |
| `GLTFExtensionsPlugin` | — | DRACO support (for future Google tiles) |

### Atmosphere

`@takram/three-atmosphere` (MIT) — Bruneton precomputed atmospheric scattering model. R3F compatible. Adds physically-based sky, sun light, and atmospheric haze.

### Navigation

`GlobeControls` from 3d-tiles-renderer — Google Earth-like navigation (drag, zoom, tilt, inertia).

---

## Component Tree

```
SolarSystem.tsx (Canvas — single WebGL context)
├── CameraController
├── SceneCompiler
├── Suspense
│   └── SceneContent
│       ├── ...existing scenes (galaxy, star-detail, constellation-detail)
│       └── [activeScene.type === 'earth-detail']
│           └── EarthDetail                    ← new R3F root
│               ├── EarthGlobe                 ← r3f-globe wrapper
│               │   ├── GlobeCountryLayer      ← TopoJSON polygons
│               │   ├── GlobeCityLayer         ← 500 cities (static)
│               │   ├── GlobeEarthquakeLayer   ← USGS rings + points
│               │   ├── GlobeEONETLayer        ← NASA natural events
│               │   ├── GlobeSatelliteLayer    ← satellite.js SGP4
│               │   ├── GlobeISSModel          ← GLB + real-time position
│               │   └── GlobeWeatherLayer      ← Open-Meteo heatmap
│               └── EarthDetailController      ← zoom level tracker
│
└── EffectComposer (Bloom)

[DOM overlay — outside Canvas]
├── EarthHUD                                   ← glassmorphism UI
│   ├── CountryInfoPanel                       ← REST Countries data
│   ├── GlobeZoomIndicator                     ← altitude readout
│   ├── EarthLayerToggle                       ← show/hide layers
│   ├── TerrainDiveButton                      ← "Разгледай терена"
│   └── EarthBackButton                        ← back to solar system
│
└── TerrainViewer                              ← SEPARATE canvas
    ├── [canvas element]                       ← vanilla Three.js
    ├── TilesRenderer + plugins                ← OSM + Mapzen
    ├── @takram/three-atmosphere               ← sky/scattering
    ├── GlobeControls                          ← Google Earth nav
    └── TerrainBackButton                      ← back to r3f-globe
```

---

## State Design

### useAppStore additions

```typescript
// New CanvasScene variant
type CanvasScene =
  | { type: 'galaxy' }
  | { type: 'star-detail'; systemId: string; galaxyPosition: [number, number, number] }
  | { type: 'constellation-detail'; abbr: string }
  | { type: 'earth-detail' }  // ← NEW

// New action
swapToEarth(): void
// - saves galaxy camera
// - sets worldOffset to Earth's solar system position
// - sets activeScene = { type: 'earth-detail' }
```

### useEarthStore (new, separate Zustand store)

```typescript
interface EarthState {
  // Zoom
  globeZoom: 'space' | 'globe' | 'continent' | 'country' | 'terrain'

  // Country
  hoveredCountryCode: string | null        // ISO alpha-2
  selectedCountryCode: string | null
  selectedCountryData: CountryData | null
  countryDataCache: Map<string, CountryData>

  // Live data
  earthquakes: EarthquakeFeature[]         // USGS, refreshed 5min
  eonetEvents: EONETEvent[]                // NASA, once per session
  issPosition: ISSPosition | null          // Open Notify, 10s
  satelliteTLEs: TLERecord[]               // CelesTrak, once

  // Weather
  weatherCache: Map<string, WeatherData>   // per country, on demand

  // Layer toggles
  showEarthquakes: boolean
  showSatellites: boolean
  showWeather: boolean
  showCities: boolean
  showISS: boolean

  // Terrain
  terrainActive: boolean
  terrainCountryCode: string | null

  // Actions
  setGlobeZoom(zoom: GlobeZoom): void
  hoverCountry(code: string | null): void
  selectCountry(code: string | null): void
  fetchCountryData(code: string): Promise<void>
  refreshEarthquakes(): Promise<void>
  refreshISSPosition(): Promise<void>
  fetchSatelliteTLEs(): Promise<void>
  fetchEONET(): Promise<void>
  fetchWeather(code: string, lat: number, lon: number): Promise<void>
  setTerrainActive(active: boolean, countryCode?: string): void
  toggleLayer(layer: EarthLayerKey): void
}
```

---

## Data Flow

### Entry: Solar System → Earth Detail

```
Planet.tsx: click Earth
  → useAppStore.swapToEarth()
  → saveGalaxyCamera()
  → worldOffset = Earth's orbital position
  → activeScene = { type: 'earth-detail' }
  → CameraController: fly-to approach
  → SceneCompiler: gl.compileAsync (EarthDetail)
  → Warp transition (CSS scale + blur + fade)
  → EarthDetail mounts
  → Initial fetches: REST Countries (all), CelesTrak TLEs, EONET
  → Start intervals: USGS (5min), ISS (10s)
```

### Country Interaction

```
GlobeCountryLayer: onHover(code)
  → useEarthStore.hoverCountry(code)
  → polygon recolors (highlight)

GlobeCountryLayer: onClick(code)
  → useEarthStore.selectCountry(code)
  → if cached: show immediately
  → else: fetch REST Countries → cache → show
  → fetch Open-Meteo weather → cache → show
  → CountryInfoPanel renders with Bulgarian data
```

### Terrain Transition

```
TerrainDiveButton: click
  → useEarthStore.setTerrainActive(true, countryCode)
  → CSS fade transition
  → TerrainViewer mounts (separate canvas)
    → THREE.WebGLRenderer on <canvas ref>
    → TilesRenderer + TMSTilesPlugin + QuantizedMeshPlugin
    → GlobeControls centered on country latlng
    → @takram/three-atmosphere
  → R3F canvas: display:none (NOT unmounted)

TerrainBackButton: click
  → CSS fade transition
  → TerrainViewer: dispose all → unmount
  → R3F canvas: display:block
  → useEarthStore.setTerrainActive(false)
```

### Exit: Earth Detail → Solar System

```
ESC key or EarthBackButton
  → if terrainActive: exit terrain first → r3f-globe
  → if r3f-globe: warp transition → restore galaxy camera
  → activeScene = { type: 'galaxy' }
  → useEarthStore: reset all
  → Intervals cleared (USGS, ISS)
```

---

## New Files

### Components (17)

```
src/components/EarthDetail.tsx           — R3F root, mounts in SceneContent
src/components/EarthGlobe.tsx            — r3f-globe wrapper, configures radius
src/components/EarthDetailController.tsx — useFrame zoom tracker (returns null)
src/components/GlobeCountryLayer.tsx     — TopoJSON polygons + hover/click
src/components/GlobeCityLayer.tsx        — Static cities dataset
src/components/GlobeEarthquakeLayer.tsx  — USGS rings + points
src/components/GlobeEONETLayer.tsx       — NASA natural events
src/components/GlobeSatelliteLayer.tsx   — satellite.js SGP4 propagation
src/components/GlobeISSModel.tsx         — ISS GLB + Open Notify position
src/components/GlobeWeatherLayer.tsx     — Open-Meteo heatmap
src/components/TerrainViewer.tsx         — Standalone Three.js + 3d-tiles-renderer
src/components/EarthHUD.tsx              — DOM overlay container
src/components/CountryInfoPanel.tsx      — Glassmorphism country info
src/components/GlobeZoomIndicator.tsx    — Altitude + zoom level display
src/components/EarthLayerToggle.tsx      — Layer on/off switches
src/components/TerrainDiveButton.tsx     — "Разгледай терена"
src/components/EarthBackButton.tsx       — Back to solar system
```

### Data & Logic (4)

```
src/stores/useEarthStore.ts              — Zustand Earth state
src/lib/earthDataService.ts              — All API fetch functions
src/data/earthTypes.ts                   — TypeScript interfaces
src/data/cities.ts                       — 500 world cities (name_bg, lat, lon)
```

### Modified Files (5)

```
src/core/types.ts                        — Add 'earth-detail' to CanvasScene
src/stores/useAppStore.ts                — Add swapToEarth() action
src/components/SolarSystem.tsx           — Add EarthDetail scene slot
src/components/Planet.tsx                — Earth click → swapToEarth()
src/components/CameraController.tsx      — ESC handler for earth-detail
```

---

## New npm Packages

```bash
npm install r3f-globe                     # Globe in R3F Canvas
npm install topojson-client               # TopoJSON → GeoJSON conversion
npm install satellite.js                  # SGP4/SDP4 orbit propagation
npm install 3d-tiles-renderer             # NASA terrain tiles for Three.js
npm install @takram/three-atmosphere      # Physical atmosphere scattering
npm install -D @types/topojson-client     # TypeScript types
```

---

## Implementation Phases

### Phase 1 — Foundation
- [ ] Add `earth-detail` to `CanvasScene` union type
- [ ] Create `earthTypes.ts` with all interfaces
- [ ] Create `useEarthStore.ts` (state shape, stub actions)
- [ ] Create `earthDataService.ts` (stub functions)
- [ ] Add `swapToEarth()` to `useAppStore`
- [ ] Add `EarthDetail` slot in `SceneContent`
- [ ] Create `EarthDetail.tsx` (returns null)

### Phase 2 — Globe Renders
- [ ] Install packages: `r3f-globe`, `topojson-client`
- [ ] Create `EarthGlobe.tsx` with r3f-globe at correct radius
- [ ] Wire `Planet.tsx` Earth click → `swapToEarth()` + warp
- [ ] Verify: solar system → earth globe transition works

### Phase 3 — Countries + Interaction
- [ ] Create `GlobeCountryLayer.tsx` (TopoJSON polygons)
- [ ] Implement `fetchCountryByCode()` in `earthDataService.ts`
- [ ] Complete country selection in `useEarthStore`
- [ ] Create `CountryInfoPanel.tsx` (Bulgarian names, flag, stats)
- [ ] Create `EarthHUD.tsx`, add to App.tsx
- [ ] Test: hover highlights, click shows panel

### Phase 4 — Live Data Layers
- [ ] Implement all fetch functions in `earthDataService.ts`
- [ ] Create `GlobeEarthquakeLayer.tsx` (USGS rings + points)
- [ ] Create `GlobeSatelliteLayer.tsx` (SGP4 in useFrame)
- [ ] Create `GlobeISSModel.tsx` (GLB + position polling)
- [ ] Create `GlobeCityLayer.tsx` (static dataset)
- [ ] Create `GlobeEONETLayer.tsx` (NASA events)
- [ ] Create `EarthLayerToggle.tsx`

### Phase 5 — Zoom System
- [ ] Create `EarthDetailController.tsx` (altitude → zoom level)
- [ ] Wire zoom to conditional layer rendering
- [ ] Create `GlobeZoomIndicator.tsx`
- [ ] Create `GlobeWeatherLayer.tsx` (Open-Meteo on demand)

### Phase 6 — Terrain Handoff
- [ ] Install `3d-tiles-renderer`, `@takram/three-atmosphere`
- [ ] Create `TerrainViewer.tsx` (standalone Three.js canvas)
- [ ] Wire `TerrainDiveButton` → terrain mount
- [ ] Verify: OSM tiles + Mapzen elevation render correctly
- [ ] Add @takram/three-atmosphere to terrain scene
- [ ] Create `TerrainBackButton` → terrain unmount

### Phase 7 — Polish
- [ ] Dispose audit: every geometry/material/texture
- [ ] VRAM profiling: baseline → globe → terrain → back
- [ ] `npm run check` clean pass
- [ ] Test on mid-tier GPU (target: 60 FPS at GLOBE zoom)

---

## Performance Budget

### r3f-globe phase (heaviest at GLOBE zoom)

| Element | Count | GPU Cost |
|---------|-------|----------|
| Country polygons | ~195 features | ~200 meshes, moderate triangles |
| Earthquake points | ~100 | Merged if >500 |
| Earthquake rings | ~50 active | Lightweight geometry |
| Starlink particles | 500 max | Point sprites (1 draw call) |
| ISS GLB model | 1 | ~10K triangles |
| City points | ~500 | Merged (`pointsMerge=true`) |
| Labels | ~50 visible | TextGeometry |

Safety valves:
- Satellites capped at 500 (visual subset of Starlink)
- Points merged when count >500
- Weather heatmap only at CONTINENT+ zoom
- Labels only at CONTINENT+ zoom

### TerrainViewer phase

Separate WebGL context. `3d-tiles-renderer` handles LOD automatically:
- Frustum culling
- Distance-based tile loading/unloading
- `TilesFadePlugin` for smooth transitions
- `TileCompressionPlugin` for VRAM savings

On unmount: full disposal mandatory (renderer, scene, tiles).

---

## Critical Architectural Notes

### Scale Mismatch

r3f-globe: radius ~100 units (configurable).
3d-tiles-renderer: radius ~6,371,000 units (real meters).
Solar system: Earth radius = 1.1 units.

Solution: r3f-globe radius configured to match Planet.tsx Earth radius. TerrainViewer is a separate canvas with its own coordinate space.

### r3f-globe Compatibility Risk

r3f-globe wraps `three-globe` which MAY create its own internal Three.js renderer. If it conflicts with R3F v9's Canvas, fallback plan: render as DOM component over the canvas (like TerrainViewer). Test in Phase 2 before committing.

### Camera Controller Conflict

r3f-globe does NOT manage camera — we provide OrbitControls from drei.
TerrainViewer uses GlobeControls (its own, separate canvas).
Our CameraController must be disabled/unmounted during earth-detail scene.

### Error Handling

All API failures are non-fatal:
- REST Countries 4xx/5xx → show "Данни недостъпни" in panel
- USGS failure → keep last successful data
- ISS failure → hide ISS model
- No API failures crash the scene

### Security

No API keys in source code. Optional NASA EPIC key via `VITE_NASA_API_KEY` in `.env`.

---

## Open Questions

> Items to discuss before implementation:

1. **r3f-globe vs custom LineSegments**: Should we use r3f-globe's polygon layer (convenient but 200 separate meshes) or our own `three-geojson-geometry` + `LineSegments` (1 draw call, more work)?

2. **TerrainViewer as separate canvas**: Is the two-canvas approach acceptable? Or should we try to fit 3d-tiles-renderer inside the R3F Canvas with scene swap?

3. **Satellite count**: Starlink has 6000+. Cap at 500 for visuals? Or find a way to render all 6000 as point sprites?

4. **City dataset**: Bundle 500 cities in JSON (~50KB) or fetch from GeoNames API?

5. **Weather visualization**: Heatmap (built-in) vs custom hex grid vs simple icons per city?

6. **Bulgarian translations**: REST Countries has `name.translations.bul` but not for all 250 countries. Fallback to English? Or maintain our own translation map?

7. **ISS model**: Use our existing `voyager.glb` or find/create a proper ISS GLB?

8. **Terrain data source priority**: Start with Mapzen Terrarium (free, no key) or go directly for Cesium Ion (free tier, needs token)?

9. **Globe texture**: NASA Blue Marble (static) or NASA EPIC daily photo (needs API key)?

10. **Mobile support**: Is this desktop-only or should we plan for touch controls?
