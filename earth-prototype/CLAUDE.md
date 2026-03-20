# Earth Detail Prototype

## Какво е това
Standalone прототип за Earth Detail view, който после ще се интегрира в главния Solar System проект (`Planet.tsx` → click Earth → scene swap). Работи на `localhost:5174`.

## Текущо състояние (март 2026)

### Работещо:
- **3d-tiles-renderer R3F** — OpenTopoMap tiles на WGS84 елипсоид (контурни линии + hillshading)
- **Planet texture overlay** — `earth_1k.jpg` от космоса, fade при zoom (rotateX π/2 за GEO frame alignment)
- **Atmosphere glow** — fresnel rim shader
- **GlobeControls** — Google Earth навигация (zoom, rotate, tilt)
- **Search bar** — Nominatim API (OSM geocoding), fly-to анимация
- **REST Countries API** — при search select → fetch country data → info panel (флаг, столица, население, площ, езици, валута, граници)
- **CountryInfoPanel** — glassmorphism panel вляво

### Архитектура:
```
App.tsx
├── Canvas (R3F)
│   └── EarthDetail
│       └── EarthGlobe
│           ├── TilesRenderer (3d-tiles-renderer R3F)
│           │   ├── XYZTilesPlugin (OpenTopoMap tiles via Vite proxy)
│           │   ├── TilesFadePlugin
│           │   ├── GlobeControls
│           │   └── PlanetOverlay (earth_1k.jpg sphere, fades on zoom)
│           ├── AtmosphereGlow (fresnel shader)
│           └── CameraNavigator (fly-to from search)
└── EarthHUD (DOM overlay)
    ├── SearchBar (Nominatim → navigate + REST Countries fetch)
    └── CountryInfoPanel (shows selected country data)
```

### Ключови технически решения:
1. **OpenTopoMap** вместо стандартен OSM — по-добър за образование (relief, контурни линии)
2. **Vite proxy** за OSM/Topo tiles (CORS) — `/topo-tiles/{z}/{x}/{y}.png` → `tile.opentopomap.org`
3. **3d-tiles-renderer R3F** компоненти (NASA) — `<TilesRenderer>`, `<GlobeControls>`, `<TilesPlugin>`
4. **Координатна система**: 3d-tiles-renderer работи в GEO frame (Z-up). Three.js SphereGeometry е Y-up. За alignment → `geometry.rotateX(Math.PI / 2)`
5. **args typing workaround**: `TilesPlugin args` очаква Array но приема Object → `as any` cast

### Какво предстои:
1. **Wikipedia/Wikidata integration** — резюме на български, известни личности при click на държава
2. **Образователни layers** — координатна мрежа, климатични пояси, природни зони (toggle)
3. **Country labels** — имена на държави на български при zoom
4. **По-добър info panel** — табове (Общо / География / Хора / Наука)
5. **Интеграция в главния проект** — Planet.tsx Earth click → scene swap → EarthDetail

### Отхвърлени подходи:
- **r3f-globe** — конфликт с OrbitControls, вътрешен radius 100, click events не работят
- **geo-three** — бъгав LOD в R3F, 429 rate limiting
- **OpenGlobus** — отделен WebGL context, не може в R3F Canvas
- **3D vertex displacement** (Mapzen Terrarium) — tile mesh-овете на 3d-tiles-renderer са прости квадрати, няма достатъчно вертекси
- **Custom border lines** (world-atlas TopoJSON) — 1:110M резолюция не съвпада с OpenTopoMap детайл

### Образователна цел:
Проектът покрива българската учебна програма по география (5-12 клас):
- 5 клас: координатна мрежа, континенти, климатични пояси
- 6 клас: държави по континенти, релеф, води, природни зони
- 8 клас: физическа география, строеж на Земята, тектоника
- 9 клас: социално-икономическа география
- 10 клас: България

### Безплатни API-та:
- **OpenTopoMap tiles** — карта с релеф, безплатно, без API key
- **REST Countries API** — 250+ държави, без API key, без rate limit
- **Nominatim** (OSM) — geocoding/search, безплатно
- **Wikipedia API** — резюмета на български (предстои)
- **Wikidata SPARQL** — structured data (предстои)
- **USGS Earthquakes** — реални земетресения (имаме earthDataService.ts)
- **NASA EONET** — природни събития (имаме earthDataService.ts)
- **Mapzen Terrarium** — elevation данни на AWS S3 (за бъдещо ползване)

### Dev:
```bash
npm run dev          # Vite dev server (port 5174)
npx tsc -b           # TypeScript check
```

### Vite proxy config:
```
/topo-tiles → tile.opentopomap.org (OpenTopoMap)
/osm-tiles  → tile.openstreetmap.org (стандартен OSM)
/hot-tiles  → tile.openstreetmap.fr/hot (хуманитарен)
/cycle-tiles → tile.openstreetmap.fr/cyclosm (велосипеден)
```
