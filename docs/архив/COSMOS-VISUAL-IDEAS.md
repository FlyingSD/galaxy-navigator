# Космически визуални ефекти — приложими за MilkyWay/Solar System

Извлечени от CosmosJourneyer (AGPLv3) + други Three.js проекти.
Всички шейдъри и текстури са в `Desktop/assets/`.

---

## Zoom нива — какво се появява кога

```
Galaxy view (далеч от origin)
│  ✅ Млечен път skybox (milkyway.env / equirect JPG)
│  ✅ 9000+ звезди (Points + GLSL star shader)
│  ✅ Constellation lines + labels
│  ⬜ Nebula fog post-process (screen-space, 1/4 res)
│
├─ Scroll по-близо → звезди с diffraction spikes
│
├─ Warp/fly to star system
│  │  ⬜ God rays от звездата (volumetric light)
│  │  ⬜ Lens flare при поглед към звездата
│  │  ✅ Планети орбитират (orbital mechanics)
│  │  ✅ Процедурни шейдъри (gas giant, rocky, earth-like)
│  │
│  ├─ Scroll към планета
│  │  │  ⬜ Atmosphere scattering (Rayleigh/Mie)
│  │  │  ⬜ Процедурни пръстени (ring shader)
│  │  │  ✅ Flat atmosphere glow (текущо)
│  │  │
│  │  ├─ Scroll още по-близо
│  │  │     ⬜ Flat clouds layer
│  │  │     ⬜ Ocean post-process (habitable планети)
│  │  │     ⬜ 3D астероиди в пръстените
│  │
│  ├─ Black hole (Sagittarius A* или екзо)
│  │     ⬜ Гравитационно лещоване (14KB shader!)
│  │     ⬜ Акреционен диск
│  │     ⬜ Matter jets
```

✅ = имаме | ⬜ = за добавяне

---

## TIER 1 — Лесни за интеграция, голям визуален ефект

### 1. Nebula Fog (post-process)

- **Какво:** Фина космическа мъглявина видима при galaxy view
- **Как работи:** Screen-space ray march в 3D noise на 1/4 резолюция
- **GPU cost:** Нисък (quarter res)
- **Шейдъри:** `shaders/starmapNebulaFog.glsl` + `starmapNebulaComposite.glsl`
- **За R3F:** Custom `Effect` class за `@react-three/postprocessing` EffectComposer
- **Uniforms:** cameraPosition, intensity (0.02), nebula_cell_size (2048), cell_id, cell_offset
- **Floating origin:** Да — ползва cell-based offset за безкрайна мъглявина

### 2. Lens Flare

- **Какво:** Блясък когато камерата гледа към звезда
- **Шейдър:** `shaders/lensflare.glsl` (4.4KB)
- **Алтернатива:** `@react-three/drei` има Lensflare компонент
- **GPU cost:** Нисък
- **Кога се вижда:** Винаги когато звезда е в полезрението

### 3. God Rays (Volumetric Light Scattering)

- **Какво:** Лъчи от звездата, видими при приближаване
- **CJ подход:** Babylon.js VolumetricLightScatteringPostProcess (100 samples)
- **За R3F:** `@react-three/postprocessing` има `<GodRays>` — plug-and-play
- **Uniforms:** exposure, decay, excludedMeshes
- **GPU cost:** Среден
- **Кога се вижда:** При star detail view, когато звездата е видима

---

## TIER 2 — Средна сложност, трансформиращ ефект

### 4. Atmosphere Scattering (Rayleigh/Mie)

- **Какво:** Реалистична атмосфера вместо flat glow — синя за Earth-like, оранжева за горещи
- **Шейдър:** `shaders/atmosphericScatteringFragment.glsl` (8.2KB)
- **Помощни:** `shaders/utils/atmosphere.glsl`, `textures/atmosphereLUT.glsl`
- **LUT текстури:** `textures/misc/LUT/atmosphere.png` (67KB)
- **Uniforms:** planetRadius, atmosphereRadius, rayleighScaleHeight, mieScaleHeight, starPosition, starColor
- **GPU cost:** Среден (ray march през атмосфера)
- **Заменя:** Текущия `AtmosphereGlow` компонент (flat полупрозрачна BackSide сфера)
- **CJ подход:** Post-process (screen-space), не geometry

### 5. Процедурни пръстени

- **Какво:** Уникални пръстени за всяка планета от seed (не само Saturn текстура)
- **Шейдъри:**
  - `shaders/ringsFragment.glsl` (7.2KB) — основен ring рендеринг + сянка от планетата
  - `shaders/rings/rings.glsl` — pattern generation от noise
  - `shaders/rings/ringsPatternLookup.glsl` — LUT lookup
  - `textures/ringsPatternLUT.glsl` — процедурен LUT генератор
- **Логика:** Газови гиганти с mass > 50 M⊕ получават пръстени автоматично
- **GPU cost:** Нисък (post-process)
- **CJ подход:** Post-process с depth test (пръстени зад планетата не се рисуват)

### 6. Asteroid Belt (3D обекти в пръстените)

- **Какво:** При zoom към планета с пръстени → 3D астероиди се появяват
- **Модели:** `models/asteroid.glb` (1.9MB) + `models/asteroid2.glb` (2.2MB)
- **CJ подход:**
  - Patch система: 30km × 30km квадрати
  - Streaming: радиус 2 patches около камерата
  - Batch: 10 астероида/кадър (не всички наведнъж)
  - LOD: далеч = ring shader only, близо = 3D instances
  - Всеки астероид: random rotation axis + speed
  - Patch thickness: 2000м (тънък диск)
- **GPU cost:** Зависи от брой видими (instanced mesh = ефективно)
- **За R3F:** `<InstancedMesh>` с useFrame за rotation

### 7. Flat Clouds Layer

- **Какво:** 2D облачен слой върху планета
- **Шейдър:** `shaders/flatCloudsFragment.glsl` (8.1KB)
- **LUT:** `textures/flatCloudLUT.glsl` (1.3KB)
- **GPU cost:** Нисък
- **Кога:** Earth-like и газови гиганти при среден zoom
- **CJ подход:** Post-process, noise-based coverage

---

## TIER 3 — Амбициозно, голям WOW фактор

### 8. Black Hole + Gravitational Lensing

- **Какво:** Черна дупка изкривява фона + акреционен диск + matter jets
- **Шейдъри:**
  - `shaders/blackhole.glsl` (14KB!) — гравитационно лещоване чрез ray bending
  - `shaders/matterjet.glsl` (9.3KB) — джетове от полюсите
- **Текстури:**
  - `textures/misc/blackholeParticle.png` (2.6MB) — акреционен диск particle
  - `textures/misc/blackholeParticleSmall.png` (13KB) — за starmap view
- **Приложение:** Sagittarius A\* в центъра на Млечния път
- **GPU cost:** Висок (ray marching + lensing)
- **CJ подход:** Post-process с background cubemap като вход за distortion

### 9. Ocean Post-Process

- **Какво:** Водна повърхност с вълни, отражения, specular от звездата
- **Шейдър:** `shaders/oceanFragment.glsl` (custom)
- **Текстури:** `textures/misc/waterNormalMap3.jpg` + `waterNormalMap4.jpg` (за вълни)
- **Uniforms:** waterLevel, depth, waveAmplitude, starPosition
- **GPU cost:** Среден
- **Кога:** Earth-like екзопланети при close zoom
- **CJ подход:** Post-process (screen-space raycast срещу сфера на водно ниво)

### 10. Volumetric Clouds (3D)

- **Какво:** Реалистични 3D облаци чрез ray marching
- **Шейдър:** `shaders/volumetricCloudsFragment.glsl` (7.6KB)
- **GPU cost:** Висок (ray march)
- **Кога:** Само при много близък zoom до планета
- **Алтернатива:** Flat clouds (Tier 2) е 90% от визуалния ефект при 10% от GPU cost

### 11. Warp Cone (визуален ефект при летене)

- **Какво:** Светещ конус около камерата при warp/fly-to
- **Шейдъри:** `shaders/warpConeMaterial/fragment.glsl` + `vertex.glsl`
- **Как:** FBM noise + rays, синьо-бяло сияние, scrollва се по UV.y с time
- **GPU cost:** Нисък
- **Текущо:** Имаме `WarpParticles` компонент — може да се допълни или замени

---

## Налични ресурси в тази папка

### Шейдъри (`assets/shaders/`) — 25+ GLSL файла

```
├── starMaterial/          → звезда повърхност (fragment + vertex + LUT)
├── telluricPlanetMaterial/→ скалиста планета (fragment + vertex + temperature + water + LUT)
├── gasPlanetMaterial/     → газов гигант (fragment + vertex)
├── rings/                 → планетарни пръстени (pattern + lookup)
├── warpConeMaterial/      → warp ефект (fragment + vertex)
├── textures/              → LUT генератори (atmosphere, clouds, rings)
├── utils/                 → noise, atmosphere, PBR, ray march, stars, worley...
├── blackhole.glsl         → черна дупка (14KB)
├── matterjet.glsl         → акреционни джетове (9.3KB)
├── lensflare.glsl         → lens flare (4.4KB)
├── atmosphericScatteringFragment.glsl → атмосфера Rayleigh/Mie (8.2KB)
├── flatCloudsFragment.glsl           → 2D облаци (8.1KB)
├── volumetricCloudsFragment.glsl     → 3D облаци (7.6KB)
├── oceanFragment.glsl               → океан (custom)
├── ringsFragment.glsl               → пръстени + сянка (7.2KB)
├── shadowFragment.glsl              → сянка от планета (4.9KB)
├── starmapNebulaFog.glsl            → мъглявина fog (7.1KB)
└── starmapNebulaComposite.glsl      → мъглявина composite (1.2KB)
```

### 3D Модели (`assets/models/`) — 2 файла

```
├── asteroid.glb    (1.9MB)
└── asteroid2.glb   (2.2MB)
```

### Текстури (`assets/textures/`) — 42+ файла

```
├── rockMaterial/   → 9 PBR текстури (albedo, normal, roughness, AO, height, metallic)
├── iceMaterial/    → 9 PBR текстури за ледени планети
├── sol/textures/   → Jupiter, Saturn, Uranus, Neptune + rings (saturn_rings, uranus_rings)
├── skybox/         → milkyway.env (Babylon.js CubeTexture, 3.7MB)
└── misc/
    ├── LUT/        → atmosphere.png + 3 legacy версии
    ├── blackholeParticle.png      (2.6MB)
    ├── blackholeParticleSmall.png (13KB)
    ├── starParticle.png           (11KB)
    ├── waterNormalMap3.jpg         (147KB)
    └── waterNormalMap4.jpg         (158KB)
```

---

## Бележки за портване

### Babylon.js → Three.js/R3F разлики

- **Post-process** → R3F: custom `Effect` class за `@react-three/postprocessing`
- **ShaderMaterial** → Three.js: `THREE.ShaderMaterial` (почти 1:1)
- **CubeTexture (.env)** → Three.js: не поддържа .env, ползвай equirect JPG или HDR
- **floatingOriginMode** → Вече имаш `floatingOrigin.ts` (worldOffset)
- **InstancedMesh** → R3F: `<instancedMesh>` + useFrame
- **onBindObservable** → R3F: `useFrame` + ref.current.material.uniforms

### Лиценз

- CosmosJourneyer шейдъри: **AGPLv3** — ако ползваш директно, проектът трябва да е open source
- Алтернатива: пренапиши с referene (същите техники, различен код)
- Текстурите (rockMaterial, iceMaterial) — проверяй оригиналния лиценз
- asteroid.glb модели — AGPLv3 (от CosmosJourneyer repo)

---

## Приоритетен ред за имплементация

| #   | Ефект                 | Сложност | GPU    | Визуален ефект |
| --- | --------------------- | -------- | ------ | -------------- |
| 1   | Nebula fog            | Средна   | Нисък  | ★★★★★          |
| 2   | Lens flare            | Ниска    | Нисък  | ★★★☆☆          |
| 3   | God rays              | Ниска    | Среден | ★★★★☆          |
| 4   | Atmosphere scattering | Средна   | Среден | ★★★★★          |
| 5   | Процедурни пръстени   | Средна   | Нисък  | ★★★★☆          |
| 6   | Flat clouds           | Средна   | Нисък  | ★★★☆☆          |
| 7   | Asteroid belt         | Средна   | Среден | ★★★★☆          |
| 8   | Black hole + lensing  | Висока   | Висок  | ★★★★★          |
| 9   | Ocean                 | Средна   | Среден | ★★★★☆          |
| 10  | Volumetric clouds     | Висока   | Висок  | ★★★★☆          |
| 11  | Warp cone подобрение  | Ниска    | Нисък  | ★★☆☆☆          |

---

## TypeScript Utilities (`assets/utils/`) — 39 файла

Всички са framework-agnostic (чист TypeScript), могат директно да се импортнат в R3F проект.
Лиценз: AGPLv3 (от CosmosJourneyer) — за production трябва или open source, или rewrite.

### Математика и RNG

```
├── math.ts             → clamp, sigmoid, smoothstep, remap, findMinimumNewtonRaphson
├── random.ts           → wheelOfFortune (weighted choice), uniformToExponential, randomPieChart
├── hash.ts             → hashVec3 (XOR-based), hashArray (FNV-1a 32-bit)
├── getRngFromSeed.ts   → seeded squirrel noise RNG (npm: squirrel-noise)
├── generationSteps.ts  → константи за детерминистична генерация (ORBIT=200, RADIUS=1000, RINGS=1200...)
├── colors.ts           → hsvToRgb, RGBColor, HSVColor
├── specrend.ts         → blackbody температура → RGB (CIE color matching, public domain John Walker)
├── types.ts            → Result<T,E>, DeepReadonly<T>, Vector3Like
├── itemPool.ts         → generic object pool (get/release)
└── priorityQueue.ts    → binary heap PriorityQueue<T>
```

### Физика (`utils/physics/`)

```
├── orbit.ts            → keplerEquation, getOrbitalPeriod, getSemiMajorAxis, getEccentricity
├── blackHole.ts        → getSchwarzschildRadius, getKerrMetricA, getErgosphereRadius
├── stellarTypes.ts     → getStellarTypeFromTemperature → O/B/A/F/G/K/M класификация
├── thermodynamics.ts   → Stefan-Boltzmann, blackbody luminosity, irradiance, hasLiquidWater
├── unitConversions.ts  → metersToLightYears, celsiusToKelvin, astronomicalUnitToMeters, barToPascal
└── constants/
    ├── fundamental.ts  → C (speed of light), G (gravitational), Planck, Boltzmann
    ├── astrophysics.ts → AU, EarthMass, JupiterMass, SolarMass/Radius/Temp, SolarLuminosity
    └── derived.ts      → StefanBoltzmannConstant, LightYearInMeters
```

### Текстови генератори (`utils/strings/`)

```
├── starNameGenerator.ts    → generateStarName(rng) → "α Andromeda", "β Aquila" (150+ съзвездия)
├── romanNumerals.ts        → romanNumeral(n) → "I", "IV", "XIV"
├── parseToStrings.ts       → parseDistance (m → ly), parseSpeed (m/s → c units)
└── illustriousFigures.ts   → 144 известни учени/изследователи (имена за станции)
```

### Процедурни генератори (`utils/generators/`)

#### Звездни системи

```
├── starSystemModelGenerator.ts     → generateStarSystemModel(rng, coords)
│   Генерира цяла система от seed: 0-7 планети (50/50 rocky/gas),
│   0-3 луни на планета, 4% шанс за аномалия (фрактали)
│   Stellar objects: 0.06% black hole, 0.26% neutron star, останалото звезди
│
├── stellarObjects/
│   ├── starModelGenerator.ts       → Температура/радиус по спектрален клас
│   │   M: 76.5% (2100-3400K), K: 12.1%, G: 7.6% (Sun-like), F: 3%, A-O: <1%
│   ├── blackHoleModelGenerator.ts  → Маса, angular momentum, Kerr параметри
│   └── neutronStarModelGenerator.ts
```

#### Планети

```
├── telluricPlanetModelGenerator.ts → Скалиста планета от seed
│   Генерира: radius (normal μ=1.0 R⊕), mass (radius³), pressure,
│   temperature (min/max + greenhouse), water, ocean depth, clouds,
│   terrain settings (continent freq/frag, mountain height, bump freq),
│   rings (60% шанс), orbit (от snow line)
│
├── gasPlanetModelGenerator.ts      → Газов гигант от seed
│   3-color HSV palette: hue1=normalRandom(240,30), hue2=normalRandom(0,180)
│   Sharpness: 4.0-8.0, Radius: 4-20 R⊕, Rings: 80% шанс
│
├── telluricSatelliteModelGenerator.ts → Луни (0.03-0.25 R⊕)
```

#### Орбити

```
├── orbits/
│   ├── gasPlanetOrbitGenerator.ts     → Snow line + log-uniform sampling
│   │   1% Hot Jupiters (0.02-0.1 AU), 99% отвъд snow line
│   └── telluricPlanetOrbitGenerator.ts → Habitable zone estimation
│       Долна граница: 3-5× stellar radius, горна: snow line
```

#### Пръстени и терен

```
├── orbitalObjects/
│   ├── ringsModel.ts          → newSeededRingsModel(radius, rng)
│   │   innerRadius: 1.8-2.2× planet, width: 0.2-1.0× planet
│   │   Цвят: ice albedo (бял) + dust albedo (warm/cold bias)
│   └── terrainSettings.ts     → Terrain параметри interface
│       continent_frequency, fragmentation, mountain_height, bump_frequency
```

#### Аномалии (фрактали — WOW ефект)

```
└── anomalies/
    ├── mandelbulbModelGenerator.ts    → 3D фрактал (power 7-10)
    ├── juliaSetModelGenerator.ts      → Julia Set параметри
    ├── mandelboxModelGenerator.ts     → Mandelbox fold/scale
    ├── sierpinskiPyramidModelGenerator.ts
    ├── mengerSpongeModelGenerator.ts
    └── darkKnightModelGenerator.ts
```

### Какво е най-полезно за нас

| Utility                           | Заменя/Подобрява                                         | Приоритет |
| --------------------------------- | -------------------------------------------------------- | --------- |
| `specrend.ts`                     | По-точен от текущия `bvToRgb` — физически blackbody цвят | ★★★★★     |
| `orbit.ts` + constants            | Kepler equation за реални орбити                         | ★★★★★     |
| `stellarTypes.ts`                 | Спектрална класификация O-M за 9000 звезди               | ★★★★☆     |
| `thermodynamics.ts`               | `hasLiquidWater()` за 4000 екзопланети                   | ★★★★☆     |
| `ringsModel.ts`                   | Процедурни пръстени от seed за всяка планета             | ★★★★☆     |
| `gasPlanetModelGenerator.ts`      | 3-color palette за газови гиганти                        | ★★★★☆     |
| `telluricPlanetModelGenerator.ts` | Цялостна планета от seed (terrain, ocean, clouds)        | ★★★★★     |
| `hash.ts` + `getRngFromSeed.ts`   | Детерминистична генерация от координати                  | ★★★★☆     |
| `starNameGenerator.ts`            | Bayer designation за процедурни звезди                   | ★★★☆☆     |
| `unitConversions.ts`              | AU↔m, ly↔m, K↔°C конверсии                               | ★★★☆☆     |
| Anomaly generators                | Фрактали в космоса (мега WOW, но нисък приоритет)        | ★★☆☆☆     |

### RNG система (как работи детерминизма)

```
seed (от звездни координати)
  → seededSquirrelNoise(seed)
    → rng(ORBIT + index)      → орбитален радиус
    → rng(RADIUS + index)     → планетен радиус
    → rng(RINGS + index)      → има ли пръстени?
    → rng(TEMPERATURE + index)→ температура
```

Всяка стъпка ползва уникален offset → един seed генерира цяла система идентично всеки път.

### npm зависимости (за генераторите)

- `squirrel-noise` — seeded noise (за getRngFromSeed)
- `extended-random` — normalRandom, uniformRandBool, randRange, randRangeInt

---

## Интеграция в нашия код — къде какво влиза

### Карта на файловете

```
SolarSystem.tsx (Canvas)
│
├── EffectComposer
│   ├── Bloom ✅ (имаме)
│   └── NebulaFogEffect ← НОВО (galaxy мъглявина)
│
├── GalaxyContent ✅ (имаме)
│   └── angular size culling ← НОВО (2 реда в useFrame)
│
└── StarDetail.tsx ✅ (имаме)
    ├── Star
    │   ├── Lensflare ← НОВО (drei компонент или lensflare.glsl)
    │   └── GodRays ← НОВО (@react-three/postprocessing)
    │
    ├── Planet
    │   ├── proceduralShader ✅ (имаме gas/rocky/earthlike)
    │   ├── AtmosphereScattering ← НОВО (заменя flat glow)
    │   ├── RingMesh ← НОВО (RingGeometry + ringsFragment.glsl)
    │   ├── FlatClouds ← НОВО (earth-like планети)
    │   └── ObjectLabel ← НОВО (floating име + разстояние)
    │
    └── CameraController.tsx
        └── cameraShake ← НОВО (5 реда при arrive)
```

### Конкретни промени по файл

#### 1. Атмосфера → `StarDetail.tsx`

- **Сега**: `AtmosphereGlow` = полупрозрачна BackSide сфера, еднакъв цвят от всички страни
- **Промяна**: Заменя се със ShaderMaterial от `atmosphericScatteringFragment.glsl`
- **Подава се**: `starPosition`, `planetRadius`, `atmosphereRadius`, `starColor`
- **Резултат**: Синя от страната на звездата, тъмна от другата. Оранжева за горещи планети.

```
Преди:  <mesh><sphereGeometry /><meshBasicMaterial color="синьо" opacity={0.3} side={BackSide} /></mesh>
След:   <mesh><sphereGeometry /><shaderMaterial fragmentShader={atmosphereGlsl} uniforms={...} /></mesh>
```

#### 2. Процедурни пръстени → `StarDetail.tsx`

- **Сега**: Само Saturn има пръстени (текстура). 4000 екзопланети — нито една.
- **Промяна**: Добавя се проверка `if (planet.mass > 50 Earths)` → рендерирай `<RingMesh>`
- **RingMesh**: `THREE.RingGeometry` + ShaderMaterial от `ringsFragment.glsl`
- **Seed**: От името на планетата → уникален ring pattern

```
if (planet.mass > 50) {
  <mesh rotation={[Math.PI/2, 0, 0]}>
    <ringGeometry args={[innerR, outerR, 128]} />
    <shaderMaterial fragmentShader={ringsGlsl} uniforms={{ seed, planetRadius, starPos }} />
  </mesh>
}
```

#### 3. Nebula Fog → `SolarSystem.tsx`

- **Сега**: Galaxy view = звезди на черен фон
- **Промяна**: Нов custom `Effect` в `<EffectComposer>`
- **Файлове**: `starmapNebulaFog.glsl` + `starmapNebulaComposite.glsl`
- **Как**: Screen-space ray march в 3D noise, 1/4 резолюция за бързина

```
<EffectComposer>
  <Bloom ... />
  <NebulaFogEffect intensity={0.02} cellSize={2048} />
</EffectComposer>
```

#### 4. Angular Size Culling → `StarDetail.tsx` useFrame

- **Сега**: Рендерира всички планети дори ако са 1 пиксел
- **Промяна**: 2 реда в useFrame преди рендериране

```
const angularSize = 2 * Math.atan(planet.radius / distanceToCamera)
planet.visible = (angularSize / camera.fov) > 0.005  // >0.5% от екрана
```

#### 5. Object Labels → нов `ObjectLabel.tsx`

- **Сега**: `StarTooltip.tsx` показва име само при hover
- **Промяна**: Нов компонент — floating label ВИНАГИ видим за всеки обект
- **Как**: 3D позиция → `vector.project(camera)` → DOM елемент на тези координати
- **Показва**: Име, разстояние (AU/ly), тип (газов гигант, скалиста...)
- **Слага се**: В `StarDetail.tsx` за всяка планета и звезда

#### 6. Lens Flare → `StarDetail.tsx` до звездата

- **Сега**: Звездата свети, без блясък
- **Вариант А** (лесен): `@react-three/drei` `<Lensflare>` компонент — 3 реда код
- **Вариант Б** (красив): Custom ShaderMaterial от `lensflare.glsl`

```
// Вариант А — до <Sun> mesh-а:
<Lensflare>
  <LensflareElement texture={flareTexture} size={300} color="white" />
  <LensflareElement texture={flareTexture} size={60} color="orange" distance={0.6} />
</Lensflare>
```

#### 7. God Rays → `SolarSystem.tsx` EffectComposer

- **Сега**: Няма лъчи от звездата
- **Промяна**: `@react-three/postprocessing` има `<GodRays>` — plug-and-play

```
<EffectComposer>
  <GodRays sun={starMeshRef} exposure={0.6} decay={0.92} blur />
</EffectComposer>
```

- **Кога**: Само в star-detail view

#### 8. Camera Shake → `CameraController.tsx`

- **Сега**: Warp свършва → камерата спира. Край.
- **Промяна**: 5 реда код при `flightPhase: 'flying' → 'idle'`

```
if (justArrived) {
  shakeIntensity = 0.02
  camera.rotation.x += Math.sin(elapsed * 10) * shakeIntensity
  camera.rotation.y += Math.sin(elapsed * 10 + 1.5) * shakeIntensity
  shakeIntensity *= 0.9  // затихва за ~0.3s
}
```

#### 9. Flat Clouds → `StarDetail.tsx` earth-like планети

- **Сега**: Earth-like планети са голи (без облаци)
- **Промяна**: Втора сфера (1.005× radius) с cloud ShaderMaterial
- **Шейдър**: `flatCloudsFragment.glsl` — noise-based coverage
- **Кога**: Само за `planet.type === 'earthlike'`

#### 10. Incremental Loading → `StarDetail.tsx`

- **Сега**: Всички планети се mount-ват наведнъж → може да дръпне
- **Промяна**: Mount по 1 планета на кадър

```
// Преди:
planets.map(p => <PlanetMesh key={p.name} ... />)

// След:
const [loaded, setLoaded] = useState(1)
useFrame(() => { if (loaded < planets.length) setLoaded(l => l + 1) })
planets.slice(0, loaded).map(p => <PlanetMesh key={p.name} ... />)
```

---

### CJ UI/UX идеи (приложими за нас)

| UI система               | Какво прави                                   | Къде влиза                    | Сложност |
| ------------------------ | --------------------------------------------- | ----------------------------- | -------- |
| **Object Target Cursor** | Floating маркер с име + разстояние + тип      | Нов `ObjectLabel.tsx`         | Ниска    |
| **Notification toasts**  | "Нова система!" / "Habitable планета!"        | Нов `NotificationManager.tsx` | Ниска    |
| **Loading screen**       | Spinner + progress при зареждане на NASA data | `App.tsx` overlay             | Ниска    |
| **Radial choice menu**   | Кръгово SVG меню за бърза навигация           | Нов `RadialMenu.tsx`          | Средна   |
| **Tutorial panels**      | Multi-step onboarding (как да навигираш)      | Нов `TutorialOverlay.tsx`     | Средна   |

### CJ UI/UX идеи (НЕ ни трябват)

- Spaceship HUD (throttle, fuel, speed) — нямаме кораб
- Space Station UI (trading, hangar, missions) — нямаме станции
- Mission tracking — нямаме мисии
- Save/Load файлове — нямаме save state
- Pause menu — нямаме пауза
- Interaction prompts ([E] Open Door) — нямаме интеракция от първо лице
- Control rebinding — прекалено за MVP

---

### CJ Rendering техники (приложими)

| Техника                     | Какво прави                                           | Къде влиза                  | Сложност |
| --------------------------- | ----------------------------------------------------- | --------------------------- | -------- |
| **Post-process per body**   | Различни ефекти на различни планети                   | `EffectComposer` pipeline   | Висока   |
| **Angular size culling**    | Скрий обекти <0.5% от екрана                          | `useFrame` — 2 реда         | Ниска    |
| **Incremental loading**     | Mount по 1 обект/кадър                                | `StarDetail.tsx`            | Ниска    |
| **Lens flare occlusion**    | Physics raycast проверява дали звездата е зад планета | `CameraController`          | Средна   |
| **Camera shake**            | Вибрация при пристигане от warp                       | `CameraController` — 5 реда | Ниска    |
| **Quadtree terrain LOD**    | Детайлен терен при close zoom                         | Нов `TerrainChunk.tsx`      | Висока   |
| **Asteroid field chunking** | 3D астероиди в пръстени при zoom                      | Нов `AsteroidField.tsx`     | Средна   |

### CJ Rendering техники (НЕ ни трябват сега)

- Gravity system — нямаме физика/ходене
- Star field box (renderingGroupId = -1) — ние ползваме EXR background
- Scene incremental init (1e10 offset) — нашият double-buffer е по-чист

---

## Референтни проекти (Three.js, за допълнителни идеи)

| Проект                                | Типове                                               | URL                                              |
| ------------------------------------- | ---------------------------------------------------- | ------------------------------------------------ |
| eashba/planets-generator              | 11 типа процедурни планети (Three.js)                | github.com/eashba/planets-generator              |
| jsulpis/realtime-planet-shader        | Earth, Mars, Jupiter, Venus + procedural (чист GLSL) | github.com/jsulpis/realtime-planet-shader        |
| dgreenheck/threejs-procedural-planets | Terrain + ocean + atmosphere (Three.js)              | github.com/dgreenheck/threejs-procedural-planets |
| aitech-lab/gas-planet                 | Gas giant bands shader                               | github.com/aitech-lab/gas-planet                 |
| THRASTRO/thrastro-shaders             | Astronomy-accurate atmosphere + rings                | github.com/THRASTRO/thrastro-shaders             |
| Shadertoy lava planet                 | Molten cracks shader                                 | shadertoy.com/view/ldBfDR                        |
| Shadertoy gas planet                  | Band shader                                          | shadertoy.com/view/wlGGzK                        |
