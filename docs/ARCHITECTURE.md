# How Galactic Navigator works

Galactic Navigator is a single-page React application that renders the Solar System, over 80,000 real stars and thousands of exoplanet systems with Three.js through React Three Fiber. Everything runs in the browser; the only server-side code is three small PHP proxies used in production.

This document explains the main pieces, how they fit together and the rules that keep them working. File paths point to the code that implements each part; it deliberately avoids line numbers and exact counts that change with every edit.

## At a glance

| Layer | Where | What it does |
|-------|-------|--------------|
| App shell | `src/main.tsx`, `src/App.tsx` | Landing page, keyboard shortcuts, lazy loading of the 3D scene and the HUD |
| 3D scene | `src/components/SolarSystem.tsx` | The `<Canvas>`: Sun, planets, starfield, nebulae, detail scenes, post-processing |
| Camera | `src/components/CameraController.tsx`, `src/core/cameraPhases.ts`, `src/core/floatingOrigin.ts` | Free flight, fly-to animations, intro, teleport, precision at large distances |
| Star data | `src/core/starWorker.ts`, `src/core/starPositions.ts`, `src/core/Octree.ts` | Loads the star catalogue off the main thread and indexes it for picking |
| State | `src/stores/*.ts` (Zustand) and small module-level stores in `src/core/` | Scene, selection, panels, minimap, quizzes and quests |
| UI | `src/components/ui/` | HUD readouts, Codex, catalogue, navigator ring, minimap, help, quizzes |
| Live data | `src/services/` | NASA, JPL, TheSpaceDevs and Wikipedia clients with caching |
| Build-time data | `scripts/`, `public/data/` | Scripts that download and pre-process catalogues into compact files |

## Startup

Getting more than 80,000 stars and dozens of shaders ready without freezing the page is the main concern at startup. The work is spread out so the landing page stays smooth:

1. **Star catalogue in a worker.** Importing `src/core/starPositions.ts` starts a Web Worker (`src/core/starWorker.ts`). The worker fetches `public/data/hyg_stars.bin` (a pre-computed binary, 11 floats per star) and `hyg_stars_strings.json` (names and constellations), converts each star's B–V colour index to a temperature and then to RGB, and sends back GPU-ready `Float32Array`s as transferable buffers, so nothing is copied.
2. **Two waves of star objects.** As soon as the worker answers, only the stars from the HR catalogue (the bright, named ones needed for labels and constellation lines) are turned into JavaScript objects. The remaining ~74,000 wait until the user enters the app (`startDeferredProcessing()`), and are then created in chunks of 5,000 every 80 ms. The octree used for picking is built the same way, 3,000 stars per chunk.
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

Navigation always goes through the store: `flyToTarget()` (`src/core/flyTo.ts`) sets a fly target, and `CameraController` picks it up inside the render loop. The flight phases (start, with an instant teleport and flash for long jumps; aligning; pausing until shaders are ready; flying; following a planet) and the keyboard flight controls live in `src/core/cameraPhases.ts`. The intro fly-in is in `CameraController.tsx`, and returning to the galaxy in the middle of a flight is `returnToGalaxyMidFlight` in `useAppStore`. Which objects can be flown to is decided in `src/core/flyability.ts`.

A single click selects an object and shows its information; a double click flies to it (and, for a planet, starts following it). Escape steps back one level at a time.

## Scale and precision

- **Real proportions.** One parsec is 200 scene units (`PARSEC_TO_UNIT` in `src/core/starPositions.ts`); unit conversions and visual scale formulas are collected in `src/lib/scaleUtils.ts`.
- **Floating origin.** Distances of thousands of parsecs break 32-bit float precision on the GPU and make objects jitter. The camera therefore always stays at (0, 0, 0) and the whole world is moved by the opposite offset (`src/core/floatingOrigin.ts`).
- **Simulated time.** Planet positions come from orbital elements and a simulation clock with two modes: a fast "simulation" mode and a "live" mode with real positions for a chosen date (`src/core/simTime.ts`).

## Rendering

**Stars.** The whole catalogue is one `THREE.Points` object with a custom shader (`src/components/Starfield.tsx`, `src/shaders/star.vert.glsl`, `star.frag.glsl`) and additive blending. Position, colour and absolute magnitude come straight from the worker's buffers, so all the stars are a single draw call.

**Picking.** Clicking or hovering a star queries the octree (`src/core/Octree.ts`) along the mouse ray instead of testing every star (`src/components/StarInteraction.tsx`). Hover state is a plain module (`src/core/starHoverState.ts`), not React state, so moving the mouse does not re-render components.

**Solar System.** The Sun has a procedural surface (`sun.*.glsl`, noise from `src/lib/starLUT.ts`) and a lens flare whose shader is written inline in `src/components/SunLensFlare.tsx`. The planets use their NASA/Solar System Scope textures; Jupiter and Saturn get an animated `gasGiant` shader, and Saturn and Uranus procedural rings (`proceduralRing`). The asteroid belt, orbit rings, moons and spacecraft are separate components in `src/components/`. Bloom is added with `@react-three/postprocessing` when the user's settings allow it.

**Exoplanet systems.** Most exoplanets have never been photographed, so their look is generated: `src/lib/exoplanetClassifier.ts` classifies each planet from the measured data available for it and its host star (size, density, the star's temperature, metallicity, age and spectral type) and picks a matching palette; `src/lib/noiseTextureGenerator.ts` gives each planet its own 3D noise texture; and the `rockyPlanet` and `gasPlanet` shaders render them. Star colours use a black-body spectrum to RGB conversion (`src/lib/specrend.ts`, `src/lib/stellarPhysics.ts`).

**Sky.** The Milky Way background is a panorama loaded with drei's `<Environment>` (`src/components/Nebulae.tsx`). Shooting stars have their own shader; the warp effect during flights is `WarpParticles`. `src/shaders/` also holds shaders that are not used at the moment (nebula, black hole, Earth-like planet and others) and `src/shaders/cosmos/`, unmodified reference copies from Cosmos Journeyer.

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

The names below are the ones the in-app help uses.

| Part | Where |
|------|-------|
| Landing page with the Milky Way, about panel and contact form | `src/components/ui/LandingPage.tsx` |
| Navigator: the ring of names around the screen that shows where you are, from the Milky Way down to a planet | `src/components/ui/SingularityAxis.tsx` |
| Catalogue (Tab): the full object tree with search and tools | `src/components/ui/WorkspacePanel.tsx` |
| Codex: science, mythology, observation and gallery tabs for every object | `src/components/ui/DetailPanel.tsx`, `StellarCodex.tsx` |
| Search over the generated index of objects and named stars | `src/components/ui/UniversalSearch.tsx` (inside the Codex), `src/core/searchIndex.ts` |
| HUD readouts: solar compass, coordinates, breadcrumb, planet bar, scanner readout, warp telemetry | `src/components/ui/` |
| Holographic minimap (M): a globe of Voronoi plates with drill-down | `src/components/HoloMinimap.tsx`, `src/core/spaceTree.ts` |
| Onboard computer: a built-in Wikipedia browser with a content filter | `src/components/ui/OnboardComputer.tsx`, `src/data/contentFilter.ts` |
| Notebook: personal notes shown as a 3D graph | `src/components/ui/NoteGraph.tsx` |
| Time console: simulation speed, live date, jump to a date | `src/components/ui/TimelineConsole.tsx`, `src/core/simTime.ts` |
| Quizzes and quests | `src/core/quizGenerator.ts`, `src/core/questGenerator.ts`, `src/components/ui/EduQuest.tsx` |
| Help and settings (?) | `src/components/ui/HelpOverlay.tsx` |

Some older UI components are still in the tree but not rendered (for example `MainHUD`, which returns nothing in every state, `POIPanel`, `NavigationSelector` and the `Globe*` components). `npm run knip` lists them; see the [roadmap](ROADMAP.md).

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

Not every file in `public/data/` is used. `gaia_stars.bin` and `octree/` come from an earlier Gaia starfield experiment (`src/_archive/`); the raw HYG CSV files, `mw.json`, `stars.6.json`, `messier.json`, `constellations.lines.json`, `quiz-misconceptions.json` and `solar-system-orbits.json` are not loaded either, `starnames.json` is read only by `build-data-index.mjs`, and `constellations.json` and `dsos.bright.json` are read only by a component that is no longer rendered. `docs/codex-data/` holds source datasets that `scripts/merge-codex-data.mjs` merges into the Codex JSON files.

### Fetched live

`src/services/nasaService.ts` talks to the NASA Image Library, the Mars rover API, TheSpaceDevs Launch Library, the Exoplanet Archive and the JPL Small-Body Database, with timeouts and a 15-minute in-memory cache. `src/services/wikiService.ts` loads Wikipedia articles in Bulgarian first, falls back to English and translates when needed; it also uses Wikimedia Commons for images, and the onboard computer filters articles through Wikidata. In development these services are called directly. In production the Exoplanet Archive, JPL and translation requests go through the PHP proxies in `public/api/` to avoid CORS problems; the translation proxy falls back from MyMemory to Lingva and caches results on the server. Configuration is described in [CONTRIBUTING.md](../CONTRIBUTING.md).

**Static asset paths.** `src/core/assetPath.ts` prefixes public files with Vite's base URL, but only the exoplanet loader and the content loader use it. Most code requests `/data/...`, `/textures/...`, `/audio/...`, `/basis/...` and `/draco/...` from the site root, so the app currently works only at the root of a domain or where those folders are also served at the root (see the [roadmap](ROADMAP.md)).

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

## Invariants

These rules keep the app fast and stable. Code that breaks one of them usually causes jitter, stutter, memory leaks or a black screen on weaker hardware.

1. **The camera stays at the origin.** Move `worldOffset` and `cameraQuat` (`src/core/floatingOrigin.ts`), never the camera. Positions inside `WorldGroup` are world positions; anything outside it must subtract `worldOffset` itself. Details in [COORDINATE_SYSTEM.md](COORDINATE_SYSTEM.md).
2. **No allocations in the render loop.** Do not create `Vector3`, `Quaternion`, `Matrix4` or other objects inside `useFrame`; reuse module-level scratch objects.
3. **No React state for per-frame values.** Values that change every frame live in small modules in `src/core/` (camera distance, planet positions, hover state, flight state). Inside `useFrame`, read Zustand with `getState()` (for example `useAppStore.getState()`), not with a hook.
4. **GPU memory is managed.** Load textures through `TextureManager` (`src/lib/TextureManager.ts`, reference-counted LRU of 40). Dispose every geometry, material and texture you create when the component unmounts. Show GLB models with drei's `<Clone>`, never `scene.clone()`.
5. **Star picking matches the shader.** `computeRenderedSize()` in `StarInteraction.tsx` repeats the point-size formula of `star.vert.glsl`; change both together.
6. **Panels protect the scanner readout.** A click on the canvas closes the scanner readout unless it lands inside an element with a `data-ui-panel` attribute. Every new UI panel needs one.
7. **Public files go through `assetPath()`.** New code must build URLs to `public/` with `assetPath()` so the app can live under a sub-path. Existing root-relative paths are a known issue.
8. **`src/_archive/` is dead code.** Nothing imports from it; do not start.
9. **Language.** Everything the user sees is in Bulgarian; code, comments and commit messages are in English.

## What is deliberately absent

- No backend or database: data is pre-built into static files, and live data comes from public APIs.
- No URL routing: the app is one page whose state lives in the stores.
- No user accounts: progress, notes and settings stay in the browser's `localStorage`.

## Testing

- **Unit tests:** Vitest with jsdom and Testing Library, next to the code (`*.test.ts`). Not all of them pass at the moment; the current state is in the [roadmap](ROADMAP.md).
- **End-to-end:** Playwright specs in `e2e/`. `@playwright/test` is not in `package.json` yet, so install it before running them.
- `npm run check` runs type checking, ESLint, Prettier, knip (unused code) and the unit tests, and stops at the first step that fails.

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
docs/                documentation, screenshots, source datasets
mockups/             static HTML mock-ups from the UI design work (not built)
prototypes/          standalone experiments; galaxy-menu/ is built as a second page
```

For more detail, see [COORDINATE_SYSTEM.md](COORDINATE_SYSTEM.md) for scale and camera, [DECISIONS.md](DECISIONS.md) for why things are built this way, and [ROADMAP.md](ROADMAP.md) for the current state.
