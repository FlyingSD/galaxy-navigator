# Solar System → Galaxy Explorer

## Проект

Интерактивен 3D explorer: от Млечния път и съзвездия → Слънчева система → повърхност на планети → държави на Земята. React 19 + TypeScript + Three.js (R3F + drei) + Vite 7 + Tailwind CSS 4. Лиценз: AGPL-3.0.

## Език

- UI текстове, имена на планети/държави, факти — на **български**
- Код (променливи, функции, коментари) — на **английски**
- Commit messages — на английски

---

## ЗАДЪЛЖИТЕЛЕН SKILL — /milkyway-dev

**ВИНАГИ** извиквай `/milkyway-dev` преди да пишеш R3F/Three.js/shader/texture/useFrame код. Skill-ът е на `~/.claude/skills/milkyway-dev/` и съдържа:
- GPU safety rules (blackscreen prevention)
- TextureManager patterns (LRU, refCount, dispose)
- useFrame правила (module-level scratch vectors, getState)
- LOD система (zoom levels, conditional rendering)
- 9 reference файла (r3f-patterns, performance, asset-catalog, etc.)

Без него рискуваш VRAM crash на consumer hardware.

---

## ЗАДЪЛЖИТЕЛНИ MCP TOOLS — ползвай преди промени

### Serena (символно навигиране)
**ПРЕДИ** да промениш функция, **ВИНАГИ** провери кой я ползва:
```
mcp__plugin_serena_serena__find_referencing_symbols(name_path="selectPlanet", relative_path="src/stores/useAppStore.ts")
```
Ако не знаеш какво има във файл:
```
mcp__plugin_serena_serena__get_symbols_overview(relative_path="src/components/Planet.tsx")
```
Ако търсиш pattern в целия код:
```
mcp__plugin_serena_serena__search_for_pattern(substring_pattern="setCameraTarget")
```

### context7 (документация на библиотеки)
Преди да ползваш R3F/drei/Three.js feature — провери документацията:
```
mcp__plugin_context7_context7__resolve-library-id(libraryName="@react-three/drei")
mcp__plugin_context7_context7__query-docs(context7CompatibleLibraryID="...", topic="Html component")
```

---

## ЗАДЪЛЖИТЕЛНИ ПРОВЕРКИ — ПРЕДИ И СЛЕД ВСЯКА ПРОМЯНА

### 1. Serena ПЪРВО — преди да пипнеш функция
**НЕ ПРОМЕНЯЙ функция без да провериш кой я ползва.** Това е #1 причина за бъгове.
```bash
# Кой вика selectPlanet? Кой чете selectedExoplanet?
mcp__plugin_serena_serena__find_referencing_symbols(name_path="selectPlanet", relative_path="src/stores/useAppStore.ts")
# Какво има във файла?
mcp__plugin_serena_serena__get_symbols_overview(relative_path="src/components/StarDetail.tsx", depth=1)
```
**НЕ ползвай Grep/Read за code navigation** когато Serena може. Grep е за текст, Serena е за символни връзки.

### 2. ESLint ПРЕДИ commit
```bash
# Провери САМО променените файлове:
npx eslint src/components/Planet.tsx src/components/SensorReadout.tsx
# Пълен check:
npm run lint
```
**ZERO нови errors** в променените файлове. Pre-existing errors са ОК но НЕ добавяй нови.

### 3. TypeScript ПРЕДИ commit
```bash
npx tsc --noEmit
```
**ZERO errors.** Ако добавиш нов store field — провери че всички `set()` calls го включват.

### 4. npm run check ПРЕДИ push (full pipeline)
```bash
npm run check  # tsc → eslint → prettier → knip → vitest
```

### 5. knip — dead code detection
```bash
npm run knip
```
Провери дали промените ти не са създали нов dead code (unused imports, exports, files).

### 6. Consistency между scenes
**Galaxy view и StarDetail ТРЯБВА да имат еднакво поведение:**
- Single click = info (SensorReadout), Double click = follow + orbit
- PlanetContextBar работи и в двете сцени
- Zoom limits еднакви (базирани на visual size)
- SensorReadout показва данни за planets И exoplanets
- ESC деселектира и в двата случая
**При промяна в единия — провери другия с Serena.**

### 7. SensorReadout auto-dismiss правила
SensorReadout dismiss-ва при click на canvas. **Всеки UI panel ТРЯБВА да има `data-ui-panel` атрибут** за да не бъде dismiss-нат:
- `data-ui-panel="navigator"` — MainHUD (open + minimized)
- `data-ui-panel="codex"` — DetailPanel
- `data-ui-panel="planet-context"` — PlanetContextBar
**Ако добавиш нов UI panel — добави `data-ui-panel`!**

### 8. Store field checklist при добавяне на ново поле
Когато добавяш ново поле в useAppStore:
1. Добави в `interface AppState`
2. Добави initial value в `create<AppState>()`
3. Добави action (setter)
4. Провери `swapToGalaxy()` — трябва ли да чисти новото поле?
5. Провери ESC handler в `CameraController.tsx` — трябва ли да го чисти?
6. Обнови `docs/CODE_CONNECTIONS.md` с новите writers/readers

---

## ЗАДЪЛЖИТЕЛНА ДОКУМЕНТАЦИЯ — прочети ПРЕДИ да пишеш код

| Документ | Какво съдържа | Кога да го четеш |
|----------|--------------|-----------------|
| `docs/DEVELOPER_MAP.md` | Component tree, scene system, store connections, event flows, file index, quick lookup | **Винаги** — за бързо ориентиране: "къде е X?" |
| `docs/CODE_CONNECTIONS.md` | Store fields, listeners, useFrame order, critical paths | **Винаги** — преди да пипнеш store или event handler |
| `docs/ENGINE_FLOWS.md` | 21 user flows — expected vs actual behavior | Преди UI промени — проверявай дали flow-ът ще работи |
| `docs/VISUAL_BUGS.md` | 20 known бъга с file:line | Преди да маркираш "complete" — не въвеждаш ли нов? |
| `docs/UX_REQUIREMENTS.md` | User experience specs, feedback matrix, error states | Преди нова функционалност — спазваш ли UX правилата? |
| `docs/COORDINATE_SYSTEM.md` | Units, floating origin, common mistakes | Преди камера/позиция код — правилни ли са мащабите? |
| `docs/DATA_FLOW.md` | JSON routing, contentAccess, ID formats | Преди data промени — правилен ли е routing-ът? |
| `docs/stack/STACK_REFERENCE.md` | R3F/drei/Three.js/Zustand patterns + pitfalls | Преди да ползваш stack feature — знаеш ли gotchas? |
| `docs/stack/USE_CASES.md` | 16 use cases — защо ползваме какво | Преди алтернативен подход — вече имаме ли решение? |
| `docs/GAMEDEV_UX_PATTERNS.md` | Camera, HUD, selection patterns от игри | За вдъхновение при UX решения |
| `docs/TEST_CHECKLIST.md` | 132 manual test items | След промени — минавай checklist-а |
| `docs/PRD_UI_UX_OVERHAUL.md` | Feature spec за UI/UX overhaul | PRD е spec-ът — следвай го |

---

## СТАК — ПОЗНАВАЙ ГО ПРЕДИ ДА ПИШЕШ РЪЧНО

### Задължително ползвай drei компоненти вместо ръчни решения:

| Вместо ръчно...                                 | Ползвай drei                                   |
| ----------------------------------------------- | ---------------------------------------------- |
| Inverted sphere skybox + useFrame camera follow | `<Environment files="..." background />`       |
| Ръчен scene.background = cubeTexture            | `<Environment files={[6 faces]} background />` |
| Ръчен renderOrder/depthWrite за фон             | `<Environment>` го прави автоматично           |
| Декоративни звезди                              | `<Stars>` (НЕ за реални — ползвай Starfield)   |
| Атмосферно небе                                 | `<Sky>`                                        |
| Плаващ обект                                    | `<Float>`                                      |
| Светеща опашка                                  | `<Trail>`                                      |
| Блестящи частици                                | `<Sparkles>`                                   |
| BVH raycast acceleration                        | `<Bvh>` wrapper                                |
| FPS мониторинг + авто DPR                       | `<PerformanceMonitor>` + `<AdaptiveDpr>`       |
| Контур на селектиран обект                      | `<Outlines>`                                   |
| Рендер към текстура                             | `<RenderTexture>`                              |
| HUD overlay в 3D                                | `<Hud>`                                        |

### Пълен списък инсталирани библиотеки:

| Библиотека                       | Цел                           | Ползваме?                                                                                         |
| -------------------------------- | ----------------------------- | ------------------------------------------------------------------------------------------------- |
| `three` r183                     | 3D двигател                   | Да — навсякъде                                                                                    |
| `@react-three/fiber` v9          | React обвивка за Three.js     | Да — Canvas, useFrame, useThree                                                                   |
| `@react-three/drei` v10          | 100+ готови R3F компонента    | **Частично** — ползваме Html/Text/Billboard/Cloud, НЕ ползваме Environment/Bvh/PerformanceMonitor |
| `@react-three/postprocessing` v3 | Ефекти                        | Да — Bloom. Може: Vignette, GodRays, ChromaticAberration                                          |
| `zustand` v5                     | State management              | Да — useAppStore                                                                                  |
| `three-mesh-bvh` v0.9            | BVH raycast ускорение         | **Инсталиран, НЕ ползван** — нужен за 120K звезди                                                 |
| `three-shadertoy-material` v1.3  | Shadertoy → Three.js material | **Инсталиран, НЕ ползван**                                                                        |
| `three-starmap` v0.0.5           | Constellation line данни      | Да                                                                                                |
| `vite-plugin-glsl` v1.5          | GLSL import в Vite            | Да                                                                                                |
| `sharp` (dev)                    | Image resizing за текстури    | Да — скриптове                                                                                    |
| `tailwindcss` v4                 | CSS за UI overlays            | Да                                                                                                |

---

## КРИТИЧНИ ПРАВИЛА ЗА GPU/VRAM ОПТИМИЗАЦИЯ

### 1. НИКОГА не зареждай всичко наведнъж

- Текстури се зареждат САМО когато zoom level ги изисква
- GLB модели (ISS, JWST) се зареждат САМО при приближаване
- При отдалечаване — `texture.dispose()`, `geometry.dispose()`, `material.dispose()`
- `TextureManager` (LRU cache, max 40 текстури едновременно)

### 2. LOD (Level of Detail) е задължителен

- Планетни текстури: `_256.jpg` (далеч), `_1k.jpg` (близо)
- Sphere segments по zoom: далеч=16, средно=32, близо=64
- Galaxy stars: `THREE.Points` — 1 draw call за 120K звезди
- Constellation lines: `THREE.LineSegments` — 1 draw call

### 3. Геометрия — строги правила

- **ЗАБРАНЕНО** е `scene.clone()` за GLB модели — дублира VRAM
- **ЗАБРАНЕНО** е `new Vector3/Matrix4` в `useFrame` — module-level scratch vectors
- `useMemo` за всяка геометрия/материал, НИКОГА inline в JSX
- `useDispose(resource)` за отделни ресурси, НЕ `useDisposeAll([...])` с inline масив (причинява dispose при всеки re-render)

### 4. Canvas настройки

```tsx
camera={{ position: [0, 0, 0], fov: 60, near: 0.01, far: 500000 }}
```

### 5. useFrame правила

- НИКОГА `new THREE.*()` вътре — module-level scratch vectors
- `useStore.getState()` за Zustand, НЕ hook selector (re-render)
- Проверявай `ref.current` преди достъп
- Тежки изчисления — НЕ в useFrame, а при zoom level промяна

---

## РЕАЛНА ФАЙЛОВА СТРУКТУРА

```
src/
  components/       — React/R3F компоненти
    SolarSystem.tsx    — Root Canvas + EffectComposer (Bloom)
    SpaceBackdrop.tsx  — Galaxy backdrop: Starfield + Nebulae + labels + constellations
    CameraController.tsx — Free-flight camera, fly-to, scene swap
    WorldGroup.tsx     — Floating origin wrapper
    Planet.tsx         — Planet mesh + MoonMesh + rings + atmosphere
    Sun.tsx            — Sun with lens flare
    Starfield.tsx      — 120K HYG stars as Points with custom shader
    ConstellationLines.tsx — Sky-sphere projected lines (useFrame per-frame)
    Nebulae.tsx        — Sky layers (Milky Way + nebulae)
    StarDetail.tsx     — Star system detail view
    ConstellationDetail.tsx — Constellation 2D view
    AsteroidBelt.tsx   — Instanced asteroid meshes
    POIPanel.tsx       — Navigation/search panel
    InfoPanel.tsx      — Planet/star info overlay
  core/              — Engine/framework
    starPositions.ts   — HYG catalog → 3D positions (PARSEC_TO_UNIT=200)
    floatingOrigin.ts  — World offset for camera-relative rendering
    Octree.ts          — Spatial index for stars
    flyTo.ts           — Camera fly-to animation
    galaxyRefs.ts      — Module-level shared uniforms
  stores/
    useAppStore.ts     — Zustand global state
  data/
    planets.ts         — 8 planets + 5 dwarf planets + moons (JPL orbital elements)
    nebulae.ts         — 15 nebulae with RA/Dec/color/type
    starSystems.ts     — 21 hand-curated star systems (Bulgarian)
    constellationNames.ts — 88 constellations (EN + BG)
    exoplanetLoader.ts — NASA exoplanet merge (4553 systems)
    contentAccess.ts   — Educational content validator
  hooks/
    useTexture.ts      — TextureManager hook (LRU cache)
    useDispose.ts      — GPU resource disposal on unmount
  lib/
    TextureManager.ts  — LRU texture cache (max 40)
    generateSpaceSkybox.ts — Procedural nebula cubemap (space-3d port)
    specrend.ts        — B-V color → RGB temperature
  shaders/             — Active GLSL shaders
    star.vert/frag     — Star point sprites (brightness, color, size)
    atmosphere.vert/frag — Fresnel rim glow
    gasGiant.vert/frag — Jupiter/Saturn storm animation
    proceduralRing.vert/frag — Noise-based Saturn/Uranus rings
    sun.vert/frag      — Sun surface
    lensflare.frag     — Sun lens flare
    spaceSkyboxNebula.vert/frag — Cubemap nebula generator (space-3d port)
  shaders/cosmos/      — Cosmos Journeyer shaders (AGPL-3.0, NOT YET INTEGRATED)
    telluricPlanetMaterial/ — Procedural rocky planet surface
    starMaterial/      — Procedural sun
    gasPlanetMaterial/ — Procedural gas giant
    rings/             — Procedural ring pattern LUT
    atmosphericScatteringFragment.glsl — Realistic atmosphere
    oceanFragment.glsl — Ocean for Earth-like planets
    starmapNebulaFog.glsl — Volumetric nebula (ray march, heavy)
    blackhole.glsl     — Gravitational lensing
    warpConeMaterial/  — Warp effect
assets/                — Cosmos Journeyer source assets (AGPL-3.0)
  shaders/             — Original GLSL (same as src/shaders/cosmos/)
  utils/generators/    — TypeScript model generators (rings, planets, stars, anomalies)
  textures/            — PBR textures (ice, rock), LUT, skybox, particles
  models/              — asteroid.glb, asteroid2.glb, oumuamua.glb
public/
  textures/            — Runtime textures
    *.jpg/ktx2          — Planet textures (1K max)
    moons/              — 22 moon textures (NASA/USGS, 1K + 256)
    cosmos/             — Milky Way panoramas (4K/8K JPG, EXR)
    cosmos/skybox/      — 6-face cubemap (512x512, old)
    nebulae/            — NASA nebula images
  data/                — Static JSON data
    exoplanets.json     — 4553 NASA exoplanet systems (4.4MB)
    solar-system-orbits.json — JPL Horizons orbital elements
    hyg_stars.json      — 119,600 stars from HYG catalog (8.3MB)
    cosmic-objects.json — Deep sky objects descriptions (BG)
    educational-content.json — Educational templates (BG)
    system-facts.json   — Star system facts (BG)
    gaia-enrichment.json — Gaia DR3 data
    stellarium-mythology.json — Constellation mythology
  models/              — GLB models (ISS, JWST, asteroids)
scripts/               — Data fetch/processing scripts
  fetch-moon-textures.mjs — Download NASA moon textures
  fetch-solar-system.mjs  — JPL Horizons orbital data
  fetch-exoplanets.mjs    — NASA Exoplanet Archive
  build-hyg-stars.mjs     — Compile HYG star catalog
  convert-to-ktx2.mjs     — Texture GPU compression
  resize-textures.sh      — Batch texture resizing
```

---

## АРХИТЕКТУРА

### Scene система

```
SolarSystem.tsx (Canvas)
├── SpaceBackdrop (galaxy environment — renders in ALL scenes)
│   ├── Nebulae (sky layers: Milky Way + nebula overlay)
│   ├── Starfield (120K HYG stars as Points)
│   ├── StarLabels + StarInteraction (clickable star names)
│   ├── ConstellationLabels
│   └── SunBeacon
├── WorldGroup (floating origin)
│   ├── Sun + SunLensFlare
│   ├── Planet × 8 (+ MoonMesh per moon)
│   ├── OrbitRing × 8
│   ├── AsteroidBelt + KuiperBelt
│   └── Satellites (ISS, JWST)
├── ConstellationLines (sky-sphere projected, outside WorldGroup)
├── ConstellationDetail (scene swap: 2D constellation view)
├── StarDetail (scene swap: star system view)
└── EffectComposer (Bloom)
```

### Scene swap

Conditional render: `MainScene` ↔ `ConstellationDetail` ↔ `StarDetail`.
Warp transition: CSS scale+blur+fade на canvas wrapper.

### Координатна система

- `PARSEC_TO_UNIT = 200` (1 parsec = 200 Three.js units)
- Звезди на реални 3D позиции от HYG catalog
- Constellation lines проектирани на sky sphere (r=450,000) всеки кадър
- Solar system около origin (0,0,0), Neptune ≈ 160 units
- Free-flight: scroll = fly forward/backward, drag = rotate

---

## КОНВЕНЦИИ ЗА КОД

### TypeScript

- **strict mode** — НЕ изключвай
- `any` е забранен — конкретни типове или `unknown`
- Interfaces за props, type aliases за unions
- Named exports (не default), освен App.tsx

### React / R3F / drei

- Функционални компоненти САМО
- **Ползвай drei** преди да пишеш ръчно (Environment, Bvh, Stars, Float, Trail, etc.)
- `useMemo` за геометрия/материал, `useCallback` за handlers
- `<Suspense>` обвивка около lazy-loaded layers
- Conditional rendering по zoom level — НЕ `visible={false}`

### State Management

- **Zustand** за глобален state (zoom, selection, camera state)
- `useStore.getState()` в useFrame, НЕ hook selector
- Per-frame данни в ref, НЕ в Zustand

### Imports

- Групирай: 1) React/hooks, 2) R3F/drei, 3) THREE, 4) stores/data, 5) components
- `import type` за type-only imports
- Обединявай: `import { PLANETS, type PlanetData } from '...'`

### Quality Scripts

```bash
npm run dev          # Vite dev server
npm run check        # tsc → eslint → prettier → knip → vitest
npm run lint         # ESLint
npm run format       # Prettier format
npm run test         # Vitest
npm run knip         # Unused code/deps detection
```

---

## GIT WORKFLOW

```
main              — стабилна версия, НИКОГА директен push
develop           — интеграционен branch
feature/<name>    — нова функционалност (от develop)
fix/<name>        — bug fix (от develop)
```

Commit format: `feat:`, `fix:`, `refactor:`, `chore:`, `perf:`, `docs:`

---

## ВАЖНО

- При blackscreen → ПЪРВО провери VRAM usage
- Всеки нов 3D компонент ТРЯБВА да има dispose логика
- Max texture: 1K (1024x1024), 4K само за skybox
- `useDispose(resource)` поотделно, НЕ `useDisposeAll([inline array])`
- Cosmos Journeyer шейдъри (assets/, src/shaders/cosmos/) са AGPL-3.0
- Проектът ще бъде AGPL лиценз
