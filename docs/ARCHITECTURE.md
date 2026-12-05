# How Galactic Navigator works

Galactic Navigator is a single-page React application that renders the Solar System, ~120,000 real stars and thousands of exoplanet systems with Three.js through React Three Fiber. Everything runs in the browser; the only server-side code is three small PHP proxies used in production.

This document explains the main pieces and how they fit together. File paths point to the code that implements each part.

## At a glance

| Layer | Where | What it does |
|-------|-------|--------------|
| App shell | `src/main.tsx`, `src/App.tsx` | Landing page, keyboard shortcuts, lazy loading of the 3D scene and the HUD |
| 3D scene | `src/components/SolarSystem.tsx` | The `<Canvas>`: Sun, planets, starfield, nebulae, detail scenes, post-processing |
| Camera | `src/components/CameraController.tsx`, `src/core/cameraPhases.ts`, `src/core/floatingOrigin.ts` | Free flight, fly-to animations, intro, teleport, precision at large distances |
| Star data | `src/core/starWorker.ts`, `src/core/starPositions.ts`, `src/core/Octree.ts` | Loads the star catalogue off the main thread and indexes it for picking |
| State | `src/stores/*.ts` (Zustand) and small module-level stores in `src/core/` | Scene, selection, panels, minimap, quizzes and quests |
| UI | `src/components/ui/` | HUD, Codex, navigator, holographic minimap, help, quizzes |
| Live data | `src/services/` | NASA, JPL, TheSpaceDevs and Wikipedia clients with caching |
| Build-time data | `scripts/`, `public/data/` | Scripts that download and pre-process catalogues into compact files |

## Startup

Getting 120,000 stars and dozens of shaders ready without freezing the page is the main concern at startup. The work is spread out so the landing page stays smooth:

1. **Star catalogue in a worker.** Importing `src/core/starPositions.ts` starts a Web Worker (`src/core/starWorker.ts`). The worker fetches `public/data/hyg_stars.bin` (a pre-computed binary, 11 floats per star) and `hyg_stars_strings.json` (names and constellations), converts each star's B–V colour index to a temperature and then to RGB, and sends back GPU-ready `Float32Array`s as transferable buffers, so nothing is copied.
2. **Two waves of star objects.** As soon as the worker answers, only the stars from the HR catalogue (the bright, named ones needed for labels and constellation lines) are turned into JavaScript objects. The remaining ~110,000 wait until the user enters the app (`startDeferredProcessing()`), and are then created in chunks of 5,000 every 80 ms. The octree used for picking is built the same way, 3,000 stars per chunk.
3. **Shaders compiled before they are needed.** The canvas mounts invisibly after the landing page has settled. `SolarSystem.tsx` keeps the render loop paused and calls `gl.compileAsync()` to compile every shader up front, so the first frames of the flight do not stutter.
4. **Lazy chunks.** The scene, the HUD, the navigator, the scale axis, the Codex and the breadcrumb are separate chunks loaded with `React.lazy` (`src/App.tsx`).
5. **Intro flight.** Clicking "Ново изследване" starts the fly-in from outside the Solar System; "Продължи" restores the previous session from `src/core/saveState.ts` instead.

## Scenes and navigation

The scene the canvas shows is `activeScene` in `src/stores/useAppStore.ts`:

| Scene | What is shown |
|-------|---------------|
| `galaxy` (default) | The Solar System inside the starfield of the Milky Way |
| `star-detail` | Any star or exoplanet system, opened from the 3D view, the Codex or search (`src/components/StarDetail.tsx`) |
| `constellation-detail` | A constellation with its star map (`src/components/ConstellationDetail.tsx`) |
| `spacecraft-detail` | A spacecraft model (`src/components/SpacecraftDetail.tsx`) |

On top of the scene, a zoom level of `GALAXY`, `SYSTEM` or `DETAIL` is derived from the camera's distance to the Sun (`src/hooks/useZoomLevel.ts`, `src/core/cameraDistance.ts`). It decides which layers and HUD elements are visible.

Navigation always goes through the store: `flyTo()` (`src/core/flyTo.ts`) sets a fly target, and `CameraController` picks it up inside the render loop. The phases of a flight (intro, fly-to, teleport with a flash, returning) live in `src/core/cameraPhases.ts`. Which objects can be flown to is decided in `src/core/flyability.ts`.

## Scale and precision

- **Real proportions.** One parsec is 200 scene units (`PARSEC_TO_UNIT` in `src/core/starPositions.ts`); unit conversions and visual scale formulas are collected in `src/lib/scaleUtils.ts`.
- **Floating origin.** Distances of thousands of parsecs break 32-bit float precision on the GPU and make objects jitter. The camera therefore always stays at (0, 0, 0) and the whole world is moved by the opposite offset (`src/core/floatingOrigin.ts`).
- **Simulated time.** Planet positions come from orbital elements and a simulation clock with two modes: a fast "simulation" mode and a "live" mode with real positions for a chosen date (`src/core/simTime.ts`).

## Rendering

**Stars.** The whole catalogue is one `THREE.Points` object with a custom shader (`src/components/Starfield.tsx`, `src/shaders/star.vert.glsl`, `star.frag.glsl`) and additive blending. Position, colour and absolute magnitude come straight from the worker's buffers, so 120,000 stars are a single draw call.

**Picking.** Clicking or hovering a star queries the octree (`src/core/Octree.ts`) along the mouse ray instead of testing every star (`src/components/StarInteraction.tsx`). Hover state is a plain module (`src/core/starHoverState.ts`), not React state, so moving the mouse does not re-render components.

**Solar System.** The Sun has a procedural surface and lens flare (`sun.*.glsl`, `lensflare.frag.glsl`, noise from `src/lib/starLUT.ts`). Planets use separate shaders for rocky, gas giant and Earth-like worlds, with atmospheres and procedural rings (`rockyPlanet`, `gasPlanet`, `gasGiant`, `earthlike`, `atmosphere`, `proceduralRing` in `src/shaders/`). The asteroid belt, orbit rings, moons and spacecraft are separate components in `src/components/`. Bloom is added with `@react-three/postprocessing`.

**Exoplanet systems.** Most exoplanets have never been photographed, so their look is generated: `src/lib/exoplanetClassifier.ts` classifies each planet from the measured data available for it and its host star (size, density, the star's temperature, metallicity, age and spectral type) and picks a matching palette, and `src/lib/noiseTextureGenerator.ts` gives each planet its own 3D noise texture. Star colours use a black-body spectrum to RGB conversion (`src/lib/specrend.ts`, `src/lib/stellarPhysics.ts`).

**Deep sky.** Nebulae (billboard and volumetric shaders), a black hole, shooting stars and the sky background have their own shaders in `src/shaders/`.

Several shaders are adapted from Cosmos Journeyer (AGPL-3.0); they are listed in [`THIRD_PARTY_LICENSES.md`](../THIRD_PARTY_LICENSES.md).

## State

Application state lives in Zustand stores:

| Store | Responsibility |
|-------|----------------|
| `useAppStore` | Active scene, selected and highlighted objects, fly target, exoplanet selection, preview sphere |
| `usePanelStore` | Which panels are open, which the user opened by hand, and their state before a flight minimises them |
| `useMinimapStore` | Path and selection inside the holographic minimap |
| `useEngagementStore` | Objects the user has explored and data for quizzes |
| `useQuestStore` | Exploration quests and their timing |

Values that change every frame (camera distance, planet positions, the projected position of the scanner readout, galaxy shader uniforms) are kept in small modules in `src/core/` and read with `useSyncExternalStore` or directly in the render loop. This keeps React out of the 60 fps path.

User preferences (audio, visual quality) are stored in `localStorage` by `src/core/userSettings.ts`; the last session (camera and scene) by `src/core/saveState.ts`.

## Interface

| Part | Where |
|------|-------|
| Landing page with the Milky Way, about panel and contact form | `src/components/ui/LandingPage.tsx` |
| HUD | `src/components/ui/MainHUD.tsx` |
| Codex: science, mythology, observation and gallery tabs for every object | `src/components/ui/DetailPanel.tsx`, `StellarCodex.tsx` |
| Navigator (Tab) with the object tree and tools | `src/components/ui/MainHUD.tsx`, `WorkspacePanel.tsx` |
| Scale axis from the Milky Way down to the Solar System | `src/components/ui/SingularityAxis.tsx` |
| Holographic minimap: a globe of Voronoi plates with drill-down | `src/components/HoloMinimap.tsx`, `src/core/spaceTree.ts` |
| Universal search over 11,715 indexed objects and named stars | `src/components/ui/UniversalSearch.tsx`, `src/core/searchIndex.ts` |
| Quizzes and quests | `src/core/quizGenerator.ts`, `src/core/questGenerator.ts` |
| Help overlay (?) | `src/components/ui/HelpOverlay.tsx` |

## Data

### Built ahead of time

The catalogues are downloaded and pre-processed by Node scripts in `scripts/` and committed to `public/data/`, so the app needs no database.

| File | Built by | Source |
|------|----------|--------|
| `hyg_stars.bin`, `hyg_stars_strings.json` | `build-hyg-stars.mjs` → `build-star-binary.mjs` | HYG star database |
| `exoplanets.json` | `fetch-exoplanets.mjs` | NASA Exoplanet Archive (TAP) |
| `gaia-enrichment.json` | `fetch-gaia-enrichment.mjs` | ESA Gaia DR3, for exoplanet host stars |
| `educational-content.json`, `educational-extra.json` | `fetch-educational-content.mjs`, `fetch-extra-content.mjs` | Wikipedia (Bulgarian and English) |
| `stellarium-mythology.json`, constellation files | various `scripts/*.mjs` | Stellarium sky cultures |
| `src/data/dataIndex.ts` | `build-data-index.mjs` | All of the above, merged into one index |

Textures are converted to KTX2 (`scripts/convert-to-ktx2.mjs`) and spacecraft models are simplified and Draco-compressed (`scripts/optimize-models.mjs`). At runtime `src/lib/TextureManager.ts` loads them with an LRU cache of 40 textures and frees GPU memory for the ones it drops.

`public/data/gaia_stars.bin` and `public/data/octree/` come from an earlier Gaia starfield experiment (`src/_archive/`) and are not loaded by the current app.

### Fetched live

`src/services/nasaService.ts` talks to the NASA Image Library, the Mars rover API, TheSpaceDevs Launch Library, the Exoplanet Archive and the JPL Small-Body Database, with timeouts and a 15-minute in-memory cache. `src/services/wikiService.ts` loads Wikipedia articles in Bulgarian first and falls back to English, translating when needed. In production the Exoplanet Archive, JPL and translation requests go through the PHP proxies in `public/api/` to avoid CORS problems; the translation proxy also caches results on the server. Configuration is described in the [README](../README.md#configuration).

## Data flow

```mermaid
flowchart LR
  subgraph Build["Build time (scripts/)"]
    HYG[HYG catalogue] --> BIN[hyg_stars.bin]
    NASA[(NASA / Gaia / Wikipedia)] --> JSON[public/data/*.json]
    JSON --> IDX[dataIndex.ts]
  end
  subgraph Browser
    BIN --> W[starWorker<br/>B-V to RGB, GPU arrays]
    W --> SP[starPositions<br/>star objects, octree]
    SP --> SF[Starfield<br/>THREE.Points + shader]
    SP --> SI[StarInteraction<br/>octree picking]
    SI --> ST[Zustand stores]
    UI[HUD, Codex, Navigator, Search] <--> ST
    IDX --> UI
    ST --> CAM[CameraController<br/>floating origin]
    CAM --> SCENE[3D scene]
    SF --> SCENE
    SVC[services: NASA, JPL, Wikipedia] --> UI
  end
```

## Performance techniques

- Star catalogue processed in a Web Worker with transferable buffers (`starWorker.ts`)
- Deferred, chunked creation of star objects and the octree (`starPositions.ts`)
- Shaders compiled up front with `gl.compileAsync()` while the loop is paused (`SolarSystem.tsx`)
- One draw call for all stars (`Starfield.tsx`)
- Octree queries instead of brute-force picking (`Octree.ts`, `StarInteraction.tsx`)
- Per-frame values outside React state (`src/core/*` module stores)
- GPU tier detection that adjusts quality on weak hardware (`src/core/gpuTier.ts`), plus drei's `PerformanceMonitor` and `AdaptiveDpr`
- KTX2 textures with an LRU cache and Draco-compressed models (`TextureManager.ts`, `scripts/`)
- Lazy-loaded UI and scene chunks (`App.tsx`)
- Recovery from a lost WebGL context (`WebGLContextHandler` in `SolarSystem.tsx`)

## Testing

- **Unit tests:** Vitest with jsdom, 13 test files next to the code, for example `src/core/quizGenerator.test.ts`, `src/core/flyability.test.ts`, `src/lib/TextureManager.test.ts` and `src/stores/useAppStore.test.ts`.
- **End-to-end:** Playwright specs in `e2e/` (smoke test, first-time user, UX walkthrough).
- `npm run check` runs type checking, ESLint, Prettier, knip (unused code) and the unit tests in one go.

## Project layout

```
src/
  App.tsx            app shell, shortcuts, lazy loading
  components/        3D components (scene, planets, stars, detail views)
    ui/              HUD, Codex, navigator, search, landing page
  core/              camera, stars, octree, time, search, quizzes, settings
  stores/            Zustand stores
  services/          NASA, JPL, TheSpaceDevs and Wikipedia clients
  lib/               texture manager, stellar physics, exoplanet classifier
  shaders/           GLSL shaders
  data/              generated indexes and static data modules
public/
  data/              pre-processed catalogues
  textures/, models/ textures (KTX2) and 3D models (GLB)
  api/               PHP proxies used in production
scripts/             data download and build scripts
e2e/                 Playwright tests
docs/                documentation
```

For more detail, see [`DATA_FLOW.md`](DATA_FLOW.md), [`COORDINATE_SYSTEM.md`](COORDINATE_SYSTEM.md) and the other notes listed in [`docs/README.md`](README.md).
