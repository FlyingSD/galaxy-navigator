# Solar System → Galaxy Explorer

## Проект

Интерактивен 3D explorer: от Млечния път и съзвездия → Слънчева система → повърхност на планети → държави на Земята. React 19 + TypeScript + Three.js (R3F + drei) + Vite 7 + Tailwind CSS 4.

## Език

- UI текстове, имена на планети/държави, факти — на **български**
- Код (променливи, функции, коментари) — на **английски**
- Commit messages — на английски

---

## КРИТИЧНИ ПРАВИЛА ЗА GPU/VRAM ОПТИМИЗАЦИЯ

### 1. НИКОГА не зареждай всичко наведнъж

- Текстури се зареждат САМО когато zoom level ги изисква
- GLB модели (ISS, JWST) се зареждат САМО при приближаване
- При отдалечаване — `texture.dispose()`, `geometry.dispose()`, `material.dispose()`
- Използвай `TextureManager` (LRU cache с бюджет max 8 текстури едновременно)

### 2. LOD (Level of Detail) е задължителен

- Всяка планета има 3 нива текстури: `_64.jpg`, `_256.jpg`, `_1k.jpg`
- Sphere segments по zoom level: далеч=16, средно=32, близо=64
- Galaxy stars: `THREE.Points` с един draw call, НЕ отделни meshes
- Constellation lines: един `THREE.LineSegments`, НЕ отделни линии

### 3. Zoom Level система (0-6)

```
0: Galaxy      (>50K units)  — instanced stars, constellation lines
1: Star Area   (500-50K)     — Alpha Centauri, близки звезди с labels
2: Solar Sys   (100-500)     — планети като малки сфери, ниска резолюция
3: Approach    (10-100)      — целева планета medium detail, останалите = точки
4: Surface     (1-10)        — high detail планета, сателити, named locations
5: Country     (0.1-1)       — GeoJSON граници, държави clickable (само Земя)
6: Satellite   (<2 от ISS)   — ISS модел + NASA livestream iframe
```

### 4. Геометрия — строги правила

- **ЗАБРАНЕНО** е `scene.clone()` за GLB модели — дублира VRAM
- **ЗАБРАНЕНО** е да се създават нови `Vector3`/`Matrix4` в `useFrame` — reuse refs
- Използвай `THREE.InstancedMesh` или `THREE.Points` за повтарящи се обекти (звезди, астероиди)
- `BufferGeometry` ВИНАГИ се dispose-ва при unmount
- `useMemo` за всяка геометрия/материал, НИКОГА inline в JSX

### 5. Камера

- Dynamic `near`/`far` planes по zoom level (предотвратява Z-fighting):
  - Galaxy: near=10, far=200000
  - Solar System: near=0.1, far=1000
  - Surface: near=0.001, far=100
- `camera.updateProjectionMatrix()` след всяка промяна
- Fly-to анимации с lerp/bezier, НЕ teleport

### 6. Canvas настройки (НЕ ПРОМЕНЯЙ без причина)

```tsx
dpr={1}
gl={{ powerPreference: 'low-power', antialias: false, stencil: false, depth: true }}
```

- `antialias: false` — спестява VRAM
- `dpr={1}` — без retina rendering
- Ако добавяш `PerformanceMonitor` — авто-намалявай quality при FPS drop

### 7. useFrame правила

- НИКОГА `new THREE.Vector3()` вътре в useFrame — алокира всеки кадър → GC spikes
- Използвай `useRef` за temporary vectors и ги reuse-вай
- Проверявай `ref.current` преди достъп
- Тежки изчисления (octree query, GeoJSON) — НЕ в useFrame, а при zoom level промяна

---

## ФАЙЛОВА СТРУКТУРА

```
src/
  core/           — ZoomLevelManager, TextureManager, CameraController, SceneCanvas
  stores/         — Zustand store (appStore.ts)
  layers/
    galaxy/       — GalaxyStars, Constellations, StarLabel
    solar-system/ — SolarSystemView, Sun, Planet, OrbitRing
    planet-detail/ — PlanetSurface, CountryBorders, CountryMesh, NamedLocations
    satellites/   — SatelliteManager, ISSModel, ISSLiveStream
  data/           — planets.ts, stars.ts, countries.ts, locations.ts
  ui/             — InfoPanel, CountryPanel, LiveStreamPanel, ZoomIndicator
  shaders/        — .vert/.frag files (atmosphere, star points)
```

## КОНВЕНЦИИ ЗА КОД

### TypeScript

- **strict mode** — вече е включен, НЕ го изключвай
- `any` е забранен — използвай конкретни типове или `unknown`
- Interfaces за props, type aliases за unions/utility types
- Всеки компонент експортва named export (не default), освен App.tsx

### React / R3F

- Функционални компоненти САМО
- `React.memo()` за компоненти, които получават стабилни props
- `useCallback` / `useMemo` за handlers и тежки изчисления
- `<Suspense>` обвивка около всеки lazy-loaded 3D layer
- Conditional rendering по zoom level — НЕ рендерирай невидими layers

### Стилове

- Tailwind CSS за UI overlays (InfoPanel, CountryPanel)
- НЕ използвай inline styles в 3D компоненти
- CSS анимации в `App.css`, Tailwind utility classes навсякъде другаде

### State Management

- **Zustand** за глобален state (zoom level, selection, camera state)
- Прост ref-based store (`cameraStore`) е OK за per-frame data (позиция на камера)
- НЕ слагай per-frame данни в Zustand — причинява re-render

### Imports

- Групирай: 1) React/hooks, 2) R3F/drei, 3) THREE, 4) stores/data, 5) components
- `import type` за type-only imports
- НЕ дублирай imports от един модул — обединявай: `import { PLANETS, type PlanetData } from '...'`

### Тестове (Vitest)

- Всяка нова utility функция или data модул ТРЯБВА да има `.test.ts` файл
- Тест файлове: до source файла — `planets.ts` → `planets.test.ts`
- 3D компоненти (R3F) НЕ се тестват с unit tests — те се тестват визуално
- Тествай: data validation, store logic, utility functions, calculations
- `npm run test` — еднократно, `npm run test:watch` — при разработка

### Quality Scripts

```bash
npm run check        # Пълен pipeline: tsc → eslint → prettier → knip → vitest
npm run lint         # Само eslint
npm run format       # Prettier format всичко
npm run format:check # Prettier проверка без write
npm run test         # Vitest run
npm run test:watch   # Vitest watch mode
npm run test:coverage # Vitest с coverage report
npm run knip         # Unused code/deps detection
```

---

## БИБЛИОТЕКИ

| Библиотека          | Цел                                                              | Статус                |
| ------------------- | ---------------------------------------------------------------- | --------------------- |
| `three-starmap`     | Реални звездни позиции + constellation lines                     | Инсталирана           |
| `vite-plugin-glsl`  | GLSL shader imports                                              | Инсталирана           |
| `zustand`           | Global state management                                          | Да се добави          |
| `d3-geo`            | GeoJSON → сферични координати за държави                         | Да се добави          |
| `three-mesh-bvh`    | BVH/octree за ефективен ray casting и culling                    | Да се добави          |
| `3d-tiles-renderer` | NASA 3D Tiles — LOD terrain streaming, LRU cache, R3F компоненти | Да се добави (Фаза 2) |
| `topojson-client`   | Декомпресия на TopoJSON за държави                               | Да се добави          |
| `@tweenjs/tween.js` | Camera fly-to анимации                                           | Да се добави          |

## ФАЗИ НА РАЗРАБОТКА

1. **Стабилизация** — Zustand store, TextureManager, fix VRAM leaks, WebGL context loss handling
2. **Zoom система** — ZoomLevelManager, dynamic near/far, conditional rendering по layers
3. **Galaxy** — HYG star catalog, instanced Points, constellation lines, named stars
4. **Planet Surface** — high-poly Earth, displacement map, GeoJSON граници, clickable държави
5. **Сателити** — LOD-aware loading, ISS livestream iframe
6. **Polish** — bezier camera paths, atmosphere shaders, minimap

---

## РЕСУРСИ И ИЗТОЧНИЦИ

### 3D модели (NASA, безплатни, attribution "NASA")

- **NASA 3D Resources**: https://nasa3d.arc.nasa.gov — 227+ GLB модели
- **NASA 3D Resources GitHub**: https://github.com/nasa/NASA-3D-Resources
- Ключови модели: ISS, JWST, Parker Solar Probe, Voyager, Juno, Cassini, Curiosity, Perseverance, Hubble, Bennu, Vesta

### 3D Tiles Renderer (LOD streaming)

- **3DTilesRendererJS**: https://github.com/NASA-AMMOS/3DTilesRendererJS
- Има **R3F компоненти** — директна интеграция
- Поддържа: Google Globe Tiles (Земя), Cesium Moon/Mars terrain, GeoJSON overlay
- Вграден LRU cache + priority queue за VRAM management
- Използвай за zoom level 4-5 (планетарни терени), НЕ за galaxy/solar system нива

### Текстури

- **Solar System Scope**: https://www.solarsystemscope.com/textures/ — планетни текстури CC BY 4.0 (текущите ни текстури са оттам)

### Звезди и съзвездия

- **three-starmap**: npm пакет (вече инсталиран) — реални звездни позиции + constellation lines

### Безплатни API-та (без ключ)

| API              | URL                                         | Какво дава                                        |
| ---------------- | ------------------------------------------- | ------------------------------------------------- |
| REST Countries   | https://restcountries.com                   | Данни за държави (население, столица, флаг, площ) |
| Where the ISS At | https://wheretheiss.at/w/developer          | ISS позиция в реално време (lat/lon/alt)          |
| Open-Meteo       | https://open-meteo.com                      | Метео данни по координати                         |
| USGS Earthquakes | https://earthquake.usgs.gov/fdsnws/event/1/ | Земетресения в реално време                       |
| NASA APOD        | https://api.nasa.gov (DEMO_KEY)             | Astronomy Picture of the Day                      |

### API правила

- Всички API-та са безплатни и БЕЗ ключ (APOD ползва DEMO_KEY)
- Fetch-вай при събитие (клик на държава, отваряне на панел), НЕ на интервал
- Кеширай отговорите в Zustand store — НЕ fetch-вай едни и същи данни повторно
- ISS позиция: poll на 5 секунди САМО когато zoom level >= 4 и Earth е активна
- При fetch error — показвай cached/static данни, НЕ чупи UI-а

---

---

## GIT WORKFLOW

### Branches

```
main              — стабилна версия, НИКОГА директен push
develop           — интеграционен branch, тук се мърджват features
feature/<name>    — нова функционалност (от develop)
fix/<name>        — bug fix (от develop)
hotfix/<name>     — спешен fix (от main, мърджва се в main И develop)
```

### Правила

- Всеки feature/fix е в **отделен branch**
- Branch naming: `feature/zoom-level-system`, `feature/galaxy-stars`, `fix/vram-leak`
- Commit messages на английски, кратко и ясно: `feat:`, `fix:`, `refactor:`, `chore:`
- **НЕ push-вай директно в `main`** — винаги през PR от `develop`
- Мърджвай feature → develop с **squash merge** (чиста история)
- Мърджвай develop → main с **merge commit** (запазва milestone)
- Изтривай branch след merge

### Feature branch workflow

```bash
# 1. Създай feature branch от develop
git checkout develop
git pull origin develop
git checkout -b feature/my-feature

# 2. Работи, комитвай
git add <files>
git commit -m "feat: add zoom level manager"

# 3. Push и PR
git push -u origin feature/my-feature
# → Създай PR: feature/my-feature → develop

# 4. След одобрение — squash merge в develop
# 5. Изтрий feature branch
```

### Commit message формат

```
feat: add galaxy star instancing
fix: dispose textures on zoom level change
refactor: extract TextureManager to core/
chore: add zustand dependency
docs: update CLAUDE.md with git workflow
perf: reduce sphere segments at overview distance
```

### Планирани feature branches (по фази)

```
feature/stabilize-zustand-store       — Фаза 1
feature/texture-manager               — Фаза 1
feature/webgl-context-recovery        — Фаза 1
feature/zoom-level-system             — Фаза 2
feature/3d-tiles-integration          — Фаза 2
feature/galaxy-stars                  — Фаза 3
feature/constellations                — Фаза 3
feature/planet-surface-detail         — Фаза 4
feature/earth-countries               — Фаза 4
feature/satellites-iss-livestream     — Фаза 5
feature/camera-animations             — Фаза 6
feature/atmosphere-shaders            — Фаза 6
```

---

## ВАЖНО

- При blackscreen → ПЪРВО провери VRAM usage, НЕ добавяй нови features
- Тествай на `powerPreference: 'low-power'` винаги
- Всеки нов 3D компонент ТРЯБВА да има dispose логика
- Max texture resolution: 1K (1024x1024) — НИКОГА 2K/4K за този проект
- `3DTilesRendererJS` да се ползва за планетарни терени при zoom level 4-5, НЕ за далечни нива
