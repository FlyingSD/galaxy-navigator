# Developer Map

Quick-reference atlas of every file, function, and connection in the codebase.
Use Ctrl+F to find anything. Each section is self-contained.

---

## Table of Contents

1. [Component Tree](#1-component-tree)
2. [Scene System](#2-scene-system)
3. [Stores — State Fields & Connections](#3-stores)
4. [Core Systems](#4-core-systems)
5. [Data Layer](#5-data-layer)
6. [Hooks](#6-hooks)
7. [Libraries](#7-libraries)
8. [Services](#8-services)
9. [Shaders](#9-shaders)
10. [Keyboard Shortcuts](#10-keyboard-shortcuts)
11. [Event Flow Diagrams](#11-event-flow-diagrams)
12. [File Index](#12-file-index)

---

## 1. Component Tree

### App.tsx — Root (DOM layer)

```
App.tsx
├── LandingPage                     # Full-screen entry overlay, Enter/Space to dismiss
├── WebGLErrorBoundary              # Catches Canvas crashes
│   └── SolarSystem                 # <Canvas> root — see §2 for 3D tree
├── SolarCompass                    # Top-center arc compass (pure rAF, no re-renders)
├── MainHUD                         # Left panel — planet/constellation navigator
│   └── MainHUDContent              #   Tab content (Solar System, Constellations, DSO, Missions)
│       └── MissionsContent         #   Space missions tab
├── SingularityAxis                 # Concentric arc-ring navigator
│   └── ArcAxis                     #   Ring layout engine
│       ├── ArcCanvas               #     Canvas-drawn arc geometry (no interaction)
│       └── ArcRing × N             #     Interactive ring per depth level
├── DetailPanel                     # Right panel — Codex (educational content)
│   └── StellarCodex               #   Wikipedia/NASA/Gaia content loader + tabs
│       └── ImageLightbox           #     Full-screen image viewer (portal)
├── SensorReadout                   # Top-right stats card (planet/star info)
├── StarTooltip                     # Star hover name label (pure rAF)
├── PreviewCard                     # Floating planet preview on hover
├── POIPanel                        # Search/browse panel (constellations, stars, missions)
├── PlanetContextBar                # Bottom center — prev/current/next planet nav
├── GalacticCoordinates             # Bottom center — RA/Dec display (galaxy zoom only)
├── WarpTelemetry                   # Bottom center — speed/distance during flight (pure rAF)
├── Breadcrumb                      # Top center — "Млечен път › Слънчева система › Земя"
├── EscIndicator                    # ESC hint (context-dependent)
├── DebugOverlay                    # FPS + camera stats (~ key toggle)
└── NavigationSelector              # Navigation mode picker
```

### SolarSystem.tsx — Canvas (3D layer)

```
<Canvas>
├── <PerformanceMonitor>
├── <AdaptiveDpr>
├── CameraController                # Free-flight camera state machine
├── <Suspense>
│   └── SceneContent                # Conditional: renders ONE of the 4 scenes below
│       ├── [GALAXY] MainScene      # Default — solar system + stars
│       ├── [STAR-DETAIL] StarDetail           # Exoplanet system view
│       ├── [CONSTELLATION-DETAIL] ConstellationDetail  # 2D star map
│       └── [SPACECRAFT-DETAIL] SpacecraftDetail        # GLB model viewer
├── <EffectComposer>
│   └── <Bloom>                     # Glow post-processing
└── HoloMinimap                     # Holographic 3D globe (left side)
    ├── VoronoiShell                #   Tessellated globe surface
    ├── GlobeMaterial               #   Custom fresnel+grid shader
    ├── GlobeMarkers                #   InstancedMesh hex markers
    ├── MinimapMarkers              #   Text labels on globe
    ├── GlobeBackdrop               #   Background for globe
    └── MinimapPanel                #   DOM list of objects in zone
```

### MainScene (Galaxy view) — 3D subtree

```
MainScene
├── WorldGroup                      # Floating origin wrapper (-worldOffset each frame)
│   ├── Sun                         #   Central star + halo
│   │   └── SunLensFlare            #     Anamorphic lens flare (imperative mesh)
│   ├── Planet × 8                  #   Kepler orbits, rotation, atmosphere shader
│   │   └── MoonMesh × N            #     Per-planet moon meshes
│   ├── OrbitRing × 8               #   Visual orbit paths
│   ├── AsteroidBelt                #   InstancedMesh asteroids
│   ├── Satellites                  #   ISS, JWST, probes (GLB models)
│   ├── SpacecraftSprites           #   Billboard labels for spacecraft
│   ├── Oumuamua                    #   Interstellar visitor (tumble animation)
│   ├── BlackHole                   #   Black hole visual effect
│   └── PreviewSphere              #   Holographic scan sphere
├── SpaceBackdrop                   # Galaxy environment (renders in ALL scenes)
│   ├── Starfield                   #   119K HYG stars (Points + custom shader)
│   ├── Nebulae                     #   Milky Way inverted sphere + nebula layers
│   ├── StarLabels                  #   Billboard star names
│   ├── StarInteraction             #   Octree-based star hover/click
│   ├── ConstellationLabels         #   88 constellation names
│   ├── SunBeacon                   #   Sun indicator when far away
│   └── ShootingStars               #   Meteor particle effect
├── ConstellationLines              #   Sky-sphere projected (r=450K), outside WorldGroup
├── OctreeVisualization             #   Debug wireframe (O key toggle)
├── SensorProjector                 #   3D cone from camera to selected object
└── WarpParticles                   #   Light-speed flight particles
```

---

## 2. Scene System

### Scene Types (activeScene.type)

| Scene | Trigger | What renders | Return |
|-------|---------|-------------|--------|
| `galaxy` | Default, Backspace, ESC chain | MainScene + SpaceBackdrop | — |
| `constellation-detail` | Click constellation label | ConstellationDetail (2D star map) | ESC → galaxy |
| `star-detail` | Click star / fly to system | StarDetail (exoplanet orbits) | ESC → galaxy or constellation |
| `spacecraft-detail` | Click spacecraft | SpacecraftDetail (GLB viewer) | ESC → origin scene |

### Scene Swap Flow

```
User clicks star → flyToSystem()
  1. setPendingStarSystem(id)         — pre-mount next scene
  2. setFlyTarget(target)              — start flight
  3. sceneFading = true                — CSS warp effect (700ms)
  4. swapToStarSystem(id, galaxyPos)   — activeScene changes mid-flight
  5. Camera arrives                    — sceneFading = false (600ms)
  6. clearFlyTarget()                  — flight complete
```

### Warp Transition (CSS)

```
sceneFading=true  → .scene-warp  (scale 0.5, blur 24px, opacity 0)
sceneFading=false → .scene-normal (scale 1, blur 0, opacity 1)
+ .hud-warping class on HUD elements
```

---

## 3. Stores

### useAppStore (`src/stores/useAppStore.ts`)

| Field | Type | Writers | Readers |
|-------|------|---------|---------|
| **activeScene** | `CanvasScene` | `swapToGalaxy`, `swapToConstellation`, `swapToStarSystem`, `swapToSpacecraft` | App, CameraController, StarInteraction, useZoomLevel, SolarSystem, SpaceBackdrop |
| **selectedPlanet** | `PlanetData \| null` | App (1-8 keys), Planet.onClick, MainHUD, PlanetContextBar, SensorReadout, NavigationSelector | Planet, SolarSystem, App, SensorReadout, SensorProjector, PlanetContextBar, MainHUD |
| **selectedExoplanet** | `Exoplanet \| null` | StarDetail.onClick, CameraController.ESC | App, PlanetContextBar, SensorReadout |
| **cameraTarget** | `{position, radius} \| null` | setCameraTarget, clearCameraTarget, scene swaps | CameraController (orbit/zoom), Planet (follow updates) |
| **flyTarget** | `FlyTarget \| null` | flyToTarget(), scene swaps, CameraController.clear | CameraController (flight), App (panel coordination), WarpTelemetry, HoloMinimap |
| **sceneFading** | `boolean` | setSceneFading (scene swap timing) | App (CSS warp class) |
| **focusedConstellation** | `string \| null` | setFocusedConstellation, ESC | ConstellationLabels, App |
| **viewingConstellation** | `string \| null` | swapToConstellation, swapToGalaxy | App, POIPanel, useZoomLevel |
| **viewingStar** | `string \| null` | setViewingStar, scene swaps | StarDetail, breadcrumb |
| **viewingStarGalaxyPos** | `[n,n,n] \| null` | setViewingStar | Camera return position |
| **pendingStarSystem** | `string \| null` | setPendingStarSystem | SolarSystem (pre-mount) |
| **previewTarget** | `PlanetData \| null` | setPreviewTarget | PreviewSphere, PreviewCard |
| **previewLock** | `boolean` | setPreviewTarget | CameraController (blocks mouse) |
| **highlightedObject3D** | `{type, id} \| null` | setHighlightedObject, MainHUD hover | Planet (highlight glow) |
| **returnToConstellation** | `string \| null` | swapToConstellation | ESC handler (breadcrumb return) |
| **showOctree** | `boolean` | O key toggle | OctreeVisualization |
| **showConstellations** | `boolean` | C key toggle | ConstellationLines visibility |
| **sceneReady** | `boolean` | setSceneReady | LandingPage (dismiss) |
| **webglLost** | `boolean` | setWebGLLost | Error boundary |
| **viewingSpacecraft** | `string \| null` | swapToSpacecraft | SpacecraftDetail |

### usePanelStore (`src/stores/usePanelStore.ts`)

| Field | Type | Purpose |
|-------|------|---------|
| **panels** | `Record<PanelId, 'hidden'\|'minimized'\|'open'>` | State of all 8 panels |
| **zStack** | `PanelId[]` | Z-index ordering for overlapping panels |
| **selectedObject** | `{label, type, rgb} \| null` | Drives Codex content |
| **manuallyOpened** | `Record<PanelId, boolean>` | User-opened vs auto-opened tracking |
| **preFlightState** | `Record<PanelId, PanelState> \| null` | Saved state before flight minimize |
| **flightMinimized** | `boolean` | Panels hidden during flight |

**Panel IDs**: `atlas`, `codex`, `poi`, `info`, `telemetry`, `breadcrumb`, `scale`, `scale-nav`

**Key actions**: `open(id)`, `close(id)`, `minimize(id)`, `toggle(id)`, `selectObject(obj)`, `minimizeForFlight()`, `restoreAfterFlight()`

### useMinimapStore (`src/stores/useMinimapStore.ts`)

| Field | Type | Purpose |
|-------|------|---------|
| **visible** | `boolean` | M key toggle |
| **drillPath** | `string[]` | Breadcrumb: `['galaxy', 'solar-system', 'earth']` |
| **selectedId** | `string \| null` | Persistent selection → opens Codex |
| **highlightedId** | `string \| null` | Ephemeral hover state |
| **globeInteracting** | `boolean` | Blocks main camera during globe drag |
| **pointerOver** | `boolean` | Blocks star hover during globe hover |

**Key actions**: `drillIn(id)`, `drillOut()`, `goHome()`, `select(id)`, `highlight(id)`, `toggle()`, `collapse()`

### useEngagementStore (`src/stores/useEngagementStore.ts`)

| Field | Type | Purpose |
|-------|------|---------|
| **viewed** | `Map<string, ViewedObject>` | Tracking: duration, panels, reads |
| **engaged** | `Set<string>` | Objects past 5s threshold |
| **quizHistory** | `QuizRecord[]` | Correct/incorrect answers |
| **quizzedObjects** | `Set<string>` | Already-quizzed (no repeat) |
| **notificationVisible** | `boolean` | Quiz pill UI |
| **quizActive** | `boolean` | Quiz in progress |

---

## 4. Core Systems

### Camera & Flight

| File | Exports | Used by |
|------|---------|---------|
| `cameraPhases.ts` | `handleFlightInit`, `handleAligning`, `handlePausing`, `handleFlying`, `handleFollow`, `handleWASD`, `handleRoll` | CameraController |
| `cameraDistance.ts` | `cameraDistance` (module-level), `updateCameraDistance()`, `subscribeCameraDistance()` | useZoomLevel, App, CameraController |
| `flyTo.ts` | `flyToTarget(target)` | navigationHandlers, App (keyboard), Planet.onClick, ConstellationLabels, StarInteraction |
| `floatingOrigin.ts` | `worldOffset`, `cameraQuat`, `flightState`, `dragState`, `galaxySave/Restore` | CameraController, WorldGroup, ConstellationLines, SolarCompass, GalacticCoordinates, WarpTelemetry, GlobeMaterial |
| `sCurve.ts` | `sCurve(t)` — smooth flight easing | cameraPhases (flight duration) |

### Navigation

| File | Exports | Used by |
|------|---------|---------|
| `navigationHandlers.ts` | `flyToConstellation()`, `flyToBrightStar()`, `flyToSystem()`, `systemGalaxyPosition()` | POIPanel, MainHUD, ConstellationLabels, MinimapPanel, HoloMinimap |
| `types.ts` | `FlyTarget`, `CameraTarget`, `CanvasScene`, `ZoomLevel` | useAppStore, CameraController, flyTo |

### Spatial Data

| File | Exports | Used by |
|------|---------|---------|
| `starPositions.ts` | `stars[]`, `octree`, `STAR_COUNT`, `PARSEC_TO_UNIT`, `starDistanceLy()` | Starfield, StarLabels, StarInteraction, ConstellationLines, starViewpoint |
| `starViewpoint.ts` | `computeViewpointData()` — recalc 119K stars from arbitrary viewpoint | StarDetail (constellation lines from exoplanet) |
| `starWorker.ts` | Web Worker for loading HYG binary data | starPositions (async init) |
| `Octree.ts` | `Octree` class — 8-way spatial index | starPositions (builds it), StarInteraction (queryRay) |
| `spaceTree.ts` | `buildSpaceTree()`, `resolveNode()` — hierarchical navigation tree | HoloMinimap, MinimapPanel, SingularityAxis |
| `minimapData.ts` | `GlobeMarker[]`, constellation/system/exoplanet markers | HoloMinimap, GlobeMarkers, MinimapMarkers |
| `planetPositions.ts` | `getPlanetWorldPosition()` — real-time planet position in 3D | SensorProjector, MainHUD (dot indicators) |

### UI State

| File | Exports | Used by |
|------|---------|---------|
| `starHoverState.ts` | `hovered`, `selected`, screen coords, `version` counter | StarInteraction (writes), StarTooltip (reads via rAF) |
| `sensorState.ts` | Module-level sensor display state | SensorReadout, SensorProjector |
| `displayNames.ts` | `getDisplayName()` — Bulgarian names for objects | Breadcrumb, MainHUD, MinimapPanel |
| `debugLog.ts` | `debugLog()` — throttled debug output | DebugOverlay |
| `galaxyRefs.ts` | `galaxyUniforms` — shared THREE uniforms | Starfield, ConstellationLines |
| `buildPOIData.ts` | `buildPOIData()` — compiles all navigation targets | POIPanel |

---

## 5. Data Layer

| File | Exports | Records | Used by |
|------|---------|---------|---------|
| `planets.ts` | `PLANETS[]`, `SUN_DATA`, `DWARF_PLANETS`, `auToVisual()`, `TIME_SCALE` | 8 planets, 5 dwarfs, 200+ moons | Planet, App (keyboard), PlanetContextBar, MainHUD, navigationHandlers |
| `starSystems.ts` | `STAR_SYSTEMS`, `BRIGHT_STARS`, `HR_TO_SYSTEM`, `Exoplanet` interface | 21 curated systems | StarDetail, POIPanel, navigationHandlers, exoplanetLoader |
| `brightStars.ts` | `BRIGHT_NAMES_BG`, `BRIGHT_STARS[]` | 21 brightest stars (BG names) | StarLabels, POIPanel, MainHUD |
| `constellationNames.ts` | `CONSTELLATION_NAMES_BG`, `PROMINENT_CONSTELLATIONS` (27), `computeConstellationCenters()` | 88 IAU constellations | ConstellationLabels, POIPanel, MainHUD, spaceTree |
| `nebulae.ts` | `NEBULAE[]`, `nebulaPosition()`, `nebulaVisualRadius()` | ~15 famous nebulae | Nebulae, POIPanel |
| `exoplanetLoader.ts` | `loadAllSystems()`, `getAllSystemsCached()`, `UnifiedSystem` | 4553 NASA systems | StarDetail, POIPanel, minimapData |
| `contentAccess.ts` | `getSystemContent()`, `getConstellationContent()`, `getPlanetContent()`, `searchContent()` | 7 JSON files | StellarCodex, SensorReadout |

### Static JSON (`public/data/`)

| File | Size | Content |
|------|------|---------|
| `hyg_stars.json` | 8.3 MB | 119,600 HYG catalog stars |
| `exoplanets.json` | 4.4 MB | 4,553 NASA exoplanet systems |
| `solar-system-orbits.json` | — | JPL Horizons orbital elements |
| `cosmic-objects.json` | — | Deep sky objects (BG descriptions) |
| `educational-content.json` | — | Educational templates (BG) |
| `system-facts.json` | — | Star system facts (BG) |
| `gaia-enrichment.json` | — | Gaia DR3 supplemental data |
| `stellarium-mythology.json` | — | Constellation mythology |

---

## 6. Hooks

| Hook | File | Purpose | Used by |
|------|------|---------|---------|
| `useZoomLevel()` | `hooks/useZoomLevel.ts` | Returns `'GALAXY' \| 'SYSTEM' \| 'DETAIL'` from camera distance + activeScene | App (conditional UI), MainHUD, GalacticCoordinates, PlanetContextBar |
| `useManagedTexture(path)` | `hooks/useTexture.ts` | Loads texture via TextureManager LRU cache | Planet, Nebulae, terrain components |
| `useDispose(resource)` | `hooks/useDispose.ts` | GPU resource cleanup on unmount | Planet, Sun, custom shader meshes |

---

## 7. Libraries

| Library | File | Purpose | Used by |
|---------|------|---------|---------|
| `TextureManager` | `lib/TextureManager.ts` | LRU cache (max 40 textures), ref counting, KTX2 support | useTexture hook |
| `specrend` | `lib/specrend.ts` | B-V color → RGB (Planck radiation, CIE 1931) | Starfield (star colors), StarLabels |
| `stellarPhysics` | `lib/stellarPhysics.ts` | B-V→temperature, spectral type, radius/mass estimation | StarDetail, SensorReadout, StellarCodex |
| `starLUT` | `lib/starLUT.ts` | 256×256 value noise texture for star plasma | StarDetail (sun shader) |
| `noiseTextureGenerator` | `lib/noiseTextureGenerator.ts` | 32³ R8 3D noise per planet | StarDetail (planet shaders) |
| `exoplanetClassifier` | `lib/exoplanetClassifier.ts` | Sudarsky classification for gas giants | StarDetail (planet appearance) |

---

## 8. Services

| Service | File | Purpose | Used by |
|---------|------|---------|---------|
| `wikiService` | `services/wikiService.ts` | `wikiSmartFetch()` — Wikipedia BG/EN article retrieval | StellarCodex |
| `wikiMappings` | `services/wikiMappings.ts` | Exact Wikipedia article title mappings | wikiService |
| `wikiTypes` | `services/wikiTypes.ts` | TypeScript interfaces for wiki data | wikiService, StellarCodex |
| `nasaService` | `services/nasaService.ts` | `fetchSmallBody()`, `fetchNasaImages()`, `fetchExoplanetDetails()` | StellarCodex, SensorReadout |

---

## 9. Shaders

### Active (used in rendering)

| Shader | Component | Effect |
|--------|-----------|--------|
| `star.vert/frag` | Starfield | Point sprites — magnitude-based size + B-V color |
| `atmosphere.vert/frag` | Planet | Fresnel rim glow |
| `gasGiant.vert/frag` | Planet (Jupiter/Saturn/Uranus/Neptune) | Animated storm bands |
| `gasPlanet.vert/frag` | StarDetail (exo gas giants) | Procedural gas giant surface |
| `rockyPlanet.vert/frag` | StarDetail (exo rocky) | Procedural rocky surface |
| `earthlike.vert/frag` | StarDetail (habitable zone) | Procedural Earth-like surface |
| `proceduralRing.vert/frag` | Planet (Saturn/Uranus) | Noise-based ring pattern |
| `sun.vert/frag` | Sun | Animated sun surface |
| `lensflare.frag` | SunLensFlare | Anamorphic lens flare |
| `constellationLine.vert/frag` | ConstellationLines | Dashed line with worldOffset |
| `hologlobe.vert/frag` | GlobeMaterial | Fresnel + grid + scanlines for minimap |
| `background.vert` | SpaceBackdrop | Galaxy backdrop vertex |
| `shootingStar.vert/frag` | ShootingStars | Meteor trail |
| `blackhole.vert/frag` | BlackHole | Gravitational lensing |
| `nebulaBillboard.vert/frag` | Nebulae | Nebula billboard sprites |
| `spaceSkyboxNebula.vert/frag` | generateSpaceSkybox | Cubemap nebula generator |

### Cosmos Journeyer (AGPL, NOT yet integrated)

Located in `src/shaders/cosmos/` — telluric planet, star material, gas planet, rings, atmospheric scattering, ocean, volumetric clouds, warp cone, blackhole, Julia/Mandelbulb fractals, etc. See `assets/` for source.

---

## 10. Keyboard Shortcuts

| Key | Action | Handler |
|-----|--------|---------|
| `1`-`8` | Jump to planet (Mercury–Neptune) | App.tsx |
| `0` or `H` | Fly to Sun | App.tsx |
| `Backspace` | Return to galaxy | App.tsx → swapToGalaxy |
| `ESC` | Context-dependent close | CameraController.tsx (cascading: preview → exoplanet → planet → constellation → minimap drill → galaxy) |
| `M` | Toggle minimap | App.tsx → useMinimapStore.toggle |
| `Tab` | Toggle MainHUD | App.tsx → usePanelStore.toggle('atlas') |
| `O` | Toggle octree debug | App.tsx → toggleOctree |
| `C` | Toggle constellations | App.tsx → toggleConstellations |
| `?` / `Shift+/` | Help/landing page | App.tsx |
| `~` | Toggle debug overlay | DebugOverlay |
| `WASD` | Manual camera movement | CameraController (WASD phase) |
| `Arrow keys` | Camera rotation | CameraController |
| `Scroll` | Fly forward/backward (galaxy) or zoom (orbit) | CameraController |

---

## 11. Event Flow Diagrams

### Click Planet (Solar System)

```
Planet.tsx onClick
  → selectPlanet(data)              [useAppStore]
  → setCameraTarget(position, r)    [useAppStore]
  → selectObject({label, 'planet'}) [usePanelStore → opens Codex]
  → startViewing(id, 'planet')      [useEngagementStore]

  Side effects:
  → SensorReadout appears (reads selectedPlanet)
  → Planet.tsx useFrame starts follow mode (updates cameraTarget each frame)
  → MainHUD pulses indicator
  → CameraController enters 'orbiting' state
```

### Click Star (Galaxy view)

```
StarInteraction.tsx onClick
  → flyToSystem(systemId)           [navigationHandlers]
    → systemGalaxyPosition(sys)     [computes 3D position]
    → flyToTarget({position, systemId, galaxyPosition})
      → setFlyTarget(target)        [useAppStore]

  Mid-flight:
  → App.tsx detects flyTarget → minimizeForFlight()  [usePanelStore]
  → sceneFading = true → CSS warp
  → swapToStarSystem(id, pos)       [useAppStore — activeScene changes]
  → StarDetail mounts, begins rendering exoplanets

  On arrival:
  → CameraController clears flyTarget
  → sceneFading = false
  → restoreAfterFlight()            [usePanelStore]
```

### ESC Key (Cascading)

```
CameraController.tsx onKeyDown('Escape')
  1. previewLock? → clearPreview() → STOP
  2. selectedExoplanet? → selectExoplanet(null) → STOP
  3. selectedPlanet? → selectPlanet(null), clearCameraTarget() → STOP
  4. viewingConstellation/Star? → swapToGalaxy() → STOP
  5. minimap drillPath.length > 2? → drillOut() → STOP
  6. minimap visible? → collapse() → STOP
  7. Already in galaxy → nothing
```

### Flight Panel Coordination (PRD §9)

```
flyTarget becomes non-null:
  1. App.tsx effect detects change
  2. usePanelStore.minimizeForFlight()
     → saves preFlightState (current panel states)
     → all 'open' panels → 'minimized'
     → flightMinimized = true

flyTarget becomes null (arrival):
  1. App.tsx effect detects change
  2. usePanelStore.restoreAfterFlight()
     → restores panels from preFlightState
     → if selectedPlanet → opens Codex with planet info
     → flightMinimized = false
```

### Minimap Drill Navigation

```
User clicks globe marker:
  → useMinimapStore.drillIn('orion')
    → drillPath: ['galaxy'] → ['galaxy', 'orion']
    → selectedId = null (cleared)

  → Globe zooms to constellation
  → MinimapPanel shows constellation's objects

User clicks object in list:
  → useMinimapStore.select('betelgeuse')
  → usePanelStore.selectObject({label: 'Бетелгейз', type: 'star'})
  → Codex opens with star info
```

---

## 12. File Index

### Components (68 files)

| File | Layer | Purpose |
|------|-------|---------|
| `App.tsx` | DOM | Root: keyboard, HUD layout, landing page |
| `SolarSystem.tsx` | Canvas | Canvas root, Bloom, lazy scene loading |
| `CameraController.tsx` | Canvas | Camera state machine, input handling |
| `WorldGroup.tsx` | Canvas | Floating origin transform wrapper |
| `Planet.tsx` | Canvas | Planet mesh, orbit, moons, atmosphere |
| `Sun.tsx` | Canvas | Sun mesh, halo, click handler |
| `SunLensFlare.tsx` | Canvas | Anamorphic lens flare (imperative) |
| `SunBeacon.tsx` | Canvas | Sun indicator when far away |
| `OrbitRing.tsx` | Canvas | Visual orbit path |
| `AsteroidBelt.tsx` | Canvas | InstancedMesh asteroids |
| `Satellites.tsx` | Canvas | Moon orbital groups |
| `Satellite.tsx` | Canvas | Individual moon mesh |
| `SpacecraftSprites.tsx` | Canvas | Spacecraft billboard labels |
| `Oumuamua.tsx` | Canvas | Interstellar visitor |
| `BlackHole.tsx` | Canvas | Black hole visual |
| `PreviewSphere.tsx` | Canvas | Holographic scan sphere |
| `WarpParticles.tsx` | Canvas | Flight speed particles |
| `ShootingStars.tsx` | Canvas | Meteor particles |
| `SpaceBackdrop.tsx` | Canvas | Galaxy environment group |
| `Starfield.tsx` | Canvas | 119K star Points + shader |
| `StarLabels.tsx` | Canvas | Billboard star names |
| `StarInteraction.tsx` | Canvas | Octree hover/click for stars |
| `ConstellationLines.tsx` | Canvas | Sky-sphere projected lines |
| `ConstellationLabels.tsx` | Canvas | 88 constellation name labels |
| `Nebulae.tsx` | Canvas | Milky Way + nebula layers |
| `StarDetail.tsx` | Canvas | Exoplanet system view |
| `ConstellationDetail.tsx` | Canvas | 2D constellation star map |
| `SpacecraftDetail.tsx` | Canvas | GLB model viewer |
| `HoloMinimap.tsx` | Canvas+DOM | Holographic globe minimap |
| `VoronoiShell.tsx` | Canvas | Tessellated globe surface |
| `GlobeMaterial.tsx` | Canvas | Globe custom shader |
| `GlobeMarkers.tsx` | Canvas | InstancedMesh hex markers |
| `GlobeBackdrop.tsx` | Canvas | Globe background |
| `MinimapMarkers.tsx` | Canvas | Globe text labels |
| `MinimapPanel.tsx` | DOM | Object list panel for minimap |
| `SensorProjector.tsx` | Canvas | 3D cone projection |
| `OctreeVisualization.tsx` | Canvas | Debug wireframe |
| `SceneErrorBoundary.tsx` | DOM | Scene error fallback |
| `WebGLErrorBoundary.tsx` | DOM | WebGL error wrapper |
| `WebGLErrorFallback.tsx` | DOM | Error message display |
| **UI Components** | | |
| `ui/MainHUD.tsx` | DOM | Left panel navigator |
| `ui/MainHUDContent.tsx` | DOM | Tab content for MainHUD |
| `ui/MissionsContent.tsx` | DOM | Missions tab |
| `ui/DetailPanel.tsx` | DOM | Right panel (Codex wrapper) |
| `ui/StellarCodex.tsx` | DOM | Educational content + tabs |
| `ui/StellarProfile.tsx` | DOM | Profile cards |
| `ui/SingularityAxis.tsx` | DOM | Arc-ring navigator wrapper |
| `ui/singularity-axis/ArcAxis.tsx` | DOM | Ring layout engine |
| `ui/singularity-axis/ArcCanvas.tsx` | DOM | Canvas-drawn arcs |
| `ui/singularity-axis/ArcRing.tsx` | DOM | Interactive ring per depth |
| `ui/SolarCompass.tsx` | DOM | Top compass (pure rAF) |
| `ui/GalacticCoordinates.tsx` | DOM | RA/Dec display (pure rAF) |
| `ui/PlanetContextBar.tsx` | DOM | Planet prev/next navigator |
| `ui/WarpTelemetry.tsx` | DOM | Flight speed display (pure rAF) |
| `ui/Breadcrumb.tsx` | DOM | Navigation breadcrumb |
| `ui/EscIndicator.tsx` | DOM | ESC hint |
| `ui/ScaleIndicator.tsx` | DOM | Scale reference text |
| `ui/PreviewCard.tsx` | DOM | Hover preview card |
| `ui/ImageLightbox.tsx` | DOM | Full-screen image viewer |
| `ui/EduQuiz.tsx` | DOM | Quiz notification + UI |
| `ui/NavigationSelector.tsx` | DOM | Navigation mode picker |
| `ui/OrbitalSimSpeed.tsx` | DOM | Time scale slider |
| `ui/WelcomeBriefing.tsx` | DOM | Help/tutorial |
| `ui/LandingPage.tsx` | DOM | Welcome screen |
| `ui/HudAnimations.tsx` | DOM | Shared HUD animation utils |
| `ui/glass.css` | CSS | Glassmorphism design tokens |
| `SensorReadout.tsx` | DOM | Object stats card |
| `StarTooltip.tsx` | DOM | Star hover label (pure rAF) |
| `POIPanel.tsx` | DOM | Search/browse panel |
| `DebugOverlay.tsx` | DOM | Debug stats |

### Core (20 files)

| File | Purpose |
|------|---------|
| `cameraPhases.ts` | Camera state machine handlers (7 phases) |
| `cameraDistance.ts` | Camera distance tracking + subscriptions |
| `flyTo.ts` | Flight target initiation |
| `floatingOrigin.ts` | worldOffset, cameraQuat, flightState, dragState |
| `sCurve.ts` | Smooth easing function for flight |
| `navigationHandlers.ts` | High-level navigation: flyToConstellation/Star/System |
| `types.ts` | FlyTarget, CameraTarget, CanvasScene, ZoomLevel |
| `starPositions.ts` | 119K star array + octree from HYG |
| `starViewpoint.ts` | Recalculate stars from arbitrary viewpoint |
| `starWorker.ts` | Web Worker for star data loading |
| `Octree.ts` | 8-way spatial index |
| `spaceTree.ts` | Hierarchical navigation tree |
| `minimapData.ts` | Globe markers (constellation/system/exoplanet) |
| `planetPositions.ts` | Real-time planet world positions |
| `starHoverState.ts` | Module-level star hover/select state |
| `sensorState.ts` | Module-level sensor display state |
| `displayNames.ts` | Bulgarian display names |
| `debugLog.ts` | Throttled debug output |
| `galaxyRefs.ts` | Shared THREE uniforms |
| `buildPOIData.ts` | Compile all POI navigation targets |

### Stores (4 files)

| File | Purpose |
|------|---------|
| `useAppStore.ts` | Scene, selection, camera, flight (main store) |
| `usePanelStore.ts` | UI panels, z-stack, selectedObject |
| `useMinimapStore.ts` | Globe drill path, selection, interaction flags |
| `useEngagementStore.ts` | Educational tracking, quiz state |

### Data (7 files), Hooks (3), Libraries (6), Services (4), Shaders (90+)

See sections §5-§9 above.

---

## Quick Lookup

**"Where is X handled?"**

| Question | Answer |
|----------|--------|
| Where do planets render? | `Planet.tsx` (solar system), `StarDetail.tsx` (exoplanets) |
| Where is camera logic? | `CameraController.tsx` + `cameraPhases.ts` |
| Where are star positions? | `starPositions.ts` (loads from `hyg_stars.json`) |
| Where is the minimap? | `HoloMinimap.tsx` + `MinimapPanel.tsx` + `useMinimapStore.ts` |
| Where is educational content? | `StellarCodex.tsx` → `contentAccess.ts` → `public/data/*.json` |
| Where is Wikipedia integration? | `wikiService.ts` → `StellarCodex.tsx` |
| Where is the flight system? | `flyTo.ts` → `cameraPhases.ts` (handleFlying) → `CameraController.tsx` |
| Where are scene transitions? | `useAppStore.ts` (swapTo* actions) + `App.tsx` (CSS warp) |
| Where is panel management? | `usePanelStore.ts` + `App.tsx` (flight coordination) |
| Where are keyboard shortcuts? | `App.tsx` (1-8, 0, H, M, Tab, ?, Backspace) + `CameraController.tsx` (ESC, WASD) |
| Where is the compass? | `SolarCompass.tsx` (pure rAF, reads floatingOrigin) |
| Where is the quiz system? | `EduQuiz.tsx` + `useEngagementStore.ts` |
| Where are constellation lines? | `ConstellationLines.tsx` (projected on r=450K sphere each frame) |
| Where is texture caching? | `TextureManager.ts` (LRU max 40) → `useTexture.ts` hook |
| Where is the floating origin? | `floatingOrigin.ts` (module state) → `WorldGroup.tsx` (applies offset) |
