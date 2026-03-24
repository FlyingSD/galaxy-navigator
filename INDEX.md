# Codebase Index

Пълен индекс на файловете в проекта — кое къде е и за какво отговаря.

---

## Entry Point

| Файл | Описание |
|------|----------|
| `index.html` | HTML entry point с `<div id="root">` |
| `src/main.tsx` | React createRoot + StrictMode → App |
| `src/App.tsx` | Root компонент — UI overlays, warp transition, scene dispatch |

---

## 3D Scene — Canvas & Dispatch

| Файл | Описание |
|------|----------|
| `src/components/SolarSystem.tsx` | R3F `<Canvas>` wrapper, WebGL setup, scene dispatcher: MainScene vs ConstellationDetail vs StarDetail |
| `src/components/CameraController.tsx` | Камера — idle/flying/orbiting/viewing states, free-flight, fly-to анимации, planet following |
| `src/components/SpaceBackdrop.tsx` | Постоянен космически фон (Starfield + ConstellationLines + Labels + SunBeacon). Никога не се dispose-ва |

---

## 3D Scene — Звезди & Съзвездия

| Файл | Описание |
|------|----------|
| `src/components/Starfield.tsx` | 83K+ звезди като `THREE.Points` с B-V цветове и GLSL shaders |
| `src/components/ConstellationLines.tsx` | Линии на съзвездия върху сфера r=800, свързани по HR номер |
| `src/components/ConstellationLabels.tsx` | Billboard текст за 25 важни съзвездия (български), clickable fly-to |
| `src/components/StarLabels.tsx` | Етикети за 20+ ярки звезди с distance-based fade |
| `src/components/SunBeacon.tsx` | Златна точка в origin (Слънце), clickable навигация |
| `src/components/ConstellationDetail.tsx` | 2D проекция на съзвездие — tangent-plane mapping, sprite звезди, glow |

---

## 3D Scene — Звездни системи & Екзопланети

| Файл | Описание |
|------|----------|
| `src/components/StarDetail.tsx` | Data-driven визуализация на звездна система — host star, companion stars, планети с орбити. Adaptive layout (`computeSystemLayout`) |
| `src/components/Planet.tsx` | Планета в Слънчевата система — орбитална механика, луни, пръстени (Сатурн), LOD сфера |
| `src/components/Sun.tsx` | Слънце — жълта сфера r=4 с два point lights |
| `src/components/OrbitRing.tsx` | Орбитален пръстен — кръгова линия за Solar System планети |

---

## 3D Scene — Фон

| Файл | Описание |
|------|----------|
| `src/components/MilkyWayBackground.tsx` | Тъмен box 5500 units следващ камерата |

---

## UI Panels

| Файл | Описание |
|------|----------|
| `src/components/InfoPanel.tsx` | Десен slide-in панел — статистики и факти за избрана планета |
| `src/components/POIPanel.tsx` | Навигация — 4 таба (Съзвездия, Звезди, Системи, Планети), търсене, филтри. Lazy-load на NASA данни |
| `src/components/Telemetry.tsx` | FPS и статус дисплей долу-ляво |

---

## Error Handling & Debug

| Файл | Описание |
|------|----------|
| `src/components/WebGLErrorBoundary.tsx` | Error boundary за WebGL runtime грешки |
| `src/components/WebGLErrorFallback.tsx` | Fallback UI при WebGL crash (български) |
| `src/components/OctreeVisualization.tsx` | Debug wireframe на octree nodes (сив=inactive, зелен=active) |

---

## Core — Камера & Полет

| Файл | Описание |
|------|----------|
| `src/core/types.ts` | `CameraState`, `FlyTarget`, `POI` типове |
| `src/core/flyTo.ts` | `flyToTarget()`, `flyToPosition()`, `cancelFlight()` — тригерират камерни преходи |
| `src/core/sCurve.ts` | `sCurve(t)` smooth step интерполация + `flightDuration(distance)` |
| `src/core/cameraRef.ts` | Глобален ref към CameraControls (`cameraControlsRef`) |

---

## Core — Звездни данни & Пространствено разделяне

| Файл | Описание |
|------|----------|
| `src/core/starPositions.ts` | Зарежда HYG каталог (83K+ звезди), логаритмична компресия (LOG_SCALE=800), създава octree |
| `src/core/Octree.ts` | Octree структура — `insert()`, `queryRadius()`, `allNodes()`. maxObjects=6, maxDepth=5 |
| `src/core/starDepth.ts` | `catalogTo3D()` — конвертира сферични позиции в 3D с детерминистична дълбочина |
| `src/core/galaxyRefs.ts` | Споделени uniforms за shaders (starOpacity, u_cameraPosition) |
| `src/core/buildPOIData.ts` | Помощни функции за изграждане на POI данни |

---

## Data — Статични данни

| Файл | Описание |
|------|----------|
| `src/data/planets.ts` | Слънчева система — 8 планети с български имена, текстури, физика, факти. `PLANETS[]`, `SUN_DATA`, `MOON_DATA` |
| `src/data/constellationNames.ts` | 25 съзвездия — абревиатури, български имена, `computeConstellationCenters()` |
| `src/data/brightStars.ts` | 20+ най-ярки звезди (mag < 1.5) с български имена и 3D позиции |
| `src/data/starSystems.ts` | 21 curated звездни системи — companion stars, екзопланети, описания. `STAR_SYSTEMS`, `HR_TO_SYSTEM` |
| `src/data/exoplanetLoader.ts` | Зарежда NASA JSON + merge с curated. `loadAllSystems()`, `getAllSystemsCached()`, `UnifiedSystem` |

---

## State Management

| Файл | Описание |
|------|----------|
| `src/stores/useAppStore.ts` | Zustand store — selectedPlanet, cameraTarget, flyTarget, viewingStar, viewingConstellation, sceneFading, showOctree, webglLost |

---

## Hooks

| Файл | Описание |
|------|----------|
| `src/hooks/useDispose.ts` | `useDispose()` и `useDisposeAll()` — cleanup на THREE ресурси при unmount |

---

## Libraries

| Файл | Описание |
|------|----------|
| `src/lib/starColors.ts` | `bvToRgb(bv)` — B-V color index → RGB чрез Kelvin температура |
| `src/lib/TextureManager.ts` | LRU текстурен кеш (max 8), `initKTX2(gl)` |

---

## Shaders

| Файл | Описание |
|------|----------|
| `src/shaders/star.vert.glsl` | Vertex shader за звезди — `gl_PointSize` от size attribute, `u_opacity` |
| `src/shaders/star.frag.glsl` | Fragment shader за звезди — цвят с opacity, point glow ефект |

---

## TypeScript Declarations

| Файл | Описание |
|------|----------|
| `src/types/glsl.d.ts` | Декларации за `.glsl` imports |
| `src/types/three-starmap.d.ts` | Типове за `three-starmap` библиотеката |

---

## Scripts

| Файл | Описание |
|------|----------|
| `scripts/fetch-exoplanets.mjs` | Build-time скрипт — fetch от NASA TAP API → `public/data/exoplanets.json` (4553 системи, 6089 планети) |

---

## Public Data

| Файл | Описание |
|------|----------|
| `public/data/exoplanets.json` | 2.19 MB — NASA екзопланети (статичен JSON) |
| `public/data/hyg_v41.csv` | HYG звезден каталог v41 |
| `public/data/hyg_v42.csv` | HYG звезден каталог v42 |
| `public/data/constellations.json` | Данни за съзвездия |
| `public/data/constellations.lines.json` | Линии на съзвездия (chain формат) |
| `public/data/stars.6.json` | Звезден каталог (three-starmap формат) |
| `public/data/starnames.json` | Имена на звезди |
| `public/data/messier.json` | Messier каталог (deep sky objects) |
| `public/data/dsos.bright.json` | Ярки deep sky objects |
| `public/data/mw.json` | Контури на Млечния път |
| `public/models/voyager.glb` | GLB модел на Voyager |

---

## Config

| Файл | Описание |
|------|----------|
| `vite.config.ts` | Vite 7 + React + Tailwind + GLSL plugin |
| `eslint.config.js` | ESLint strict — no `any`, eqeqeq (null ignored), type-checked |
| `tsconfig.json` | TypeScript strict mode |
| `tailwind.config.js` | Tailwind CSS 4 с custom анимации |
| `.prettierrc` | Prettier — tabs, semicolons, single quotes |

---

## Dependency Graph

```
main.tsx → App.tsx → SolarSystem.tsx (Canvas)
                      ├── SpaceBackdrop (permanent)
                      │   ├── Starfield (83K Points)
                      │   ├── ConstellationLines
                      │   ├── StarLabels / ConstellationLabels
                      │   └── SunBeacon
                      └── Scene Dispatcher
                          ├── MainSceneContent (Sun + Planets + Orbits)
                          ├── ConstellationDetail (2D projection)
                          └── StarDetail (exoplanet system)

Data Flow:
  starPositions.ts (HYG → octree) ← Starfield, ConstellationDetail, StarLabels
  exoplanetLoader.ts (NASA + curated) ← POIPanel, StarDetail
  useAppStore (Zustand) ← all components

UI Layer:
  App.tsx → InfoPanel, POIPanel, Telemetry, WebGLErrorBoundary
```
