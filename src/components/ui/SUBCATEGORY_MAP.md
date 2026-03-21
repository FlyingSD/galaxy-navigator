# Subcategory Map — All Data Sources

Generated: 2026-03-21. Reference document for UI-expert (tasks #5, #6, #7, #8).

---

## Category: Слънчева система

### Subcategory: Слънце
- Source: `src/data/planets.ts` → `SUN_DATA`
- Count: 1
- Educational: `public/data/educational-content.json` → `solarSystem.sun`
- Notes: Spectral type G2V, uses specrend pipeline

### Subcategory: Планети (8 основни)
- Source: `src/data/planets.ts` → `PLANETS.filter(p => !DWARF_PLANETS includes it)`
- Count: 8 (Mercury, Venus, Earth, Mars, Jupiter, Saturn, Uranus, Neptune)
- Educational: `public/data/educational-content.json` → `solarSystem` (keys: sun, mercury, venus, earth, moon, mars, jupiter, saturn, uranus, neptune — 10 total)
- Overlay data:
  - Moons: from `planet.moons[]` — total 22 named moons in PLANETS array:
    - Earth: Moon (1)
    - Mars: Phobos, Deimos (2)
    - Jupiter: Io, Europa, Ganymede, Callisto (4)
    - Saturn: Mimas, Enceladus, Tethys, Dione, Rhea, Titan, Iapetus (7)
    - Uranus: Miranda, Ariel, Umbriel, Titania, Oberon (5)
    - Neptune: Triton (1)
    - Mercury: 0, Venus: 0
  - Rings: Saturn, Uranus (proceduralRing shader)

### Subcategory: Джуджета планети (5)
- Source: `src/data/planets.ts` → `DWARF_PLANETS`
- Count: 5 (Ceres, Pluto, Eris, Haumea, Makemake)
- Educational: `public/data/cosmic-objects.json` → `dwarfPlanets` (keys: pluto, eris, makemake, haumea, sedna — **Sedna** is in cosmic-objects but NOT in DWARF_PLANETS)
- Notes: Pluto has Charon moon. Ceres is also in cosmic-objects.asteroids.

### Subcategory: Спътници (избрани 9)
- Source: `public/data/cosmic-objects.json` → `moons`
- Count: 9 (io, europa, ganymede, titan, enceladus, triton, charon, phobos, deimos)
- Notes: Rich Wikipedia content. Subset of the 22 moons in PLANETS.

### Subcategory: Астероиди (10)
- Source: `public/data/cosmic-objects.json` → `asteroids`
- Count: 10 (ceres, vesta, pallas, eros, bennu, ryugu, psyche, itokawa, + 2 more)
- Notes: Full Wikipedia text (intro, discovery, characteristics, science, observation)

### Subcategory: Комети (8)
- Source: `public/data/cosmic-objects.json` → `comets`
- Count: 8 (halley, hale-bopp, neowise, churyumov-gerasimenko, shoemaker-levy-9, + 3 more)

### Subcategory: Метеори и дъждове (9)
- Source: `public/data/cosmic-objects.json` → `meteors`
- Count: 9 (meteor-shower, perseids, leonids, geminids, eta-aquariids, + 4 more)

### Subcategory: Пояси и региони (5)
- Source: `public/data/cosmic-objects.json` → `beltsAndRegions`
- Count: 5 (asteroid-belt, kuiper-belt, oort-cloud, scattered-disc, heliosphere)
- Visual data: `src/data/planets.ts` → `ASTEROID_BELT`, `KUIPER_BELT` (rendering params)

---

## Category: Съзвездия

### Subcategory: Зодиакални (12)
- Source: `src/data/constellationNames.ts` → `CONSTELLATION_NAMES_BG` (zodiac keys)
- IDs: Ari, Tau, Gem, Cnc, Leo, Vir, Lib, Sco, Sgr, Cap, Aqr, Psc
- Educational: `public/data/educational-content.json` → `constellations` (27 entries, includes all 12 zodiac)
- Extra: `public/data/educational-extra.json` → `constellations` (57 additional entries)
- Mythology: `public/data/stellarium-mythology.json` → `cultures`
- Line data: `public/data/constellations.lines.json` (via three-starmap)

### Subcategory: Известни (15 rendered)
- Source: `src/data/constellationNames.ts` → `CONSTELLATION_NAMES_BG` (non-zodiac keys)
- IDs: Ori, UMa, UMi, Cas, Cyg, Aql, Lyr, And, Per, Peg, Dra, Her, CMa, Cru, Cen
- Educational: same educational-content.json + educational-extra.json sources
- Notes: `CONSTELLATION_NAMES_BG` has 27 total (12 zodiac + 15 famous). All 88 IAU constellations exist in line data.

### Subcategory: Всички 88 (IAU)
- Source: `public/data/constellations.json` (full IAU list)
- Educational extra: `public/data/educational-extra.json` → `constellations` (57 keys)
  - Covered in educational-extra: antlia, apus, ara, caelum, camelopardalis, canis_minor, carina, and more
  - educational-content.json covers 27 constellations
  - Total coverage: ~84 out of 88 (some overlap between the two files)

---

## Category: Звезди

### Subcategory: Именувани ярки звезди (21)
- Source: `src/data/brightStars.ts` → `BRIGHT_NAMES_BG` (21 HR numbers)
- Names: Сириус, Канопус, Арктур, Ригил Кентавър, Вега, Капела, Ригел, Процион, Ахернар, Бетелгейз, Хадар, Алтаир, Акрукс, Алдебаран, Спика, Антарес, Полукс, Фомалхаут, Мимоза, Денеб, Регул
- Positions: Real 3D from HYG catalog (PARSEC_TO_UNIT=200)

### Subcategory: Куриран звездни системи (22)
- Source: `src/data/starSystems.ts` → `STAR_SYSTEMS`
- Count: 22 systems
- IDs: alpha-centauri, sirius, capella, procyon, rigel, achernar, betelgeuse, hadar, acrux, spica, antares, pollux, fomalhaut, aldebaran, regulus, mimosa, canopus, arcturus, vega, altair, deneb, sagittarius-a
- Educational: `public/data/educational-content.json` → `stars` (21 entries, same star names)
- Facts: `public/data/system-facts.json` → `systems`
- Gaia: `public/data/gaia-enrichment.json` → `systems`

### Subcategory: HYG каталог (119,600 звезди)
- Source: `public/data/hyg_v42.csv` (raw), processed via `src/core/starPositions.ts`
- Rendered as: `src/components/Starfield.tsx` (THREE.Points, 1 draw call)
- Notes: NOT individual clickable items — background starfield only

### Subcategory: Типове звезди (10 концепции)
- Source: `public/data/cosmic-extras.json` → `starTypes`
- Count: 10 (brown-dwarf, wolf-rayet, cepheid-variable, binary-star, variable-star, t-tauri, hypergiant, uy-scuti, stephenson-2-18, + 1 more)
- Notes: These are concept/educational entries, not individual stars

---

## Category: Екзопланети

### Subcategory: NASA архив (4560 системи)
- Source: `public/data/exoplanets.json` (array of 4560 objects)
- Processed via: `src/data/exoplanetLoader.ts`
- Educational: `public/data/educational-content.json` → `exoplanets` (34 featured systems)
- Extra: `public/data/educational-extra.json` → `exoplanets` (4 entries: kepler_186f, hat_p_7b, wasp_17b, gj_3470_b)

### Subcategory: Концепции за екзопланети (14)
- Source: `public/data/educational-content.json` → `concepts`
- Count: 14 (habitable-zone, transit-method, spectral-classification, keplers-laws, hertzsprung-russell, main-sequence, red-giant, white-dwarf, neutron-star, supernova, black-hole, exoplanet, radial-velocity, parallax)

---

## Category: Дълбок космос

### Subcategory: Мъглявини (15 куриран)
- Source: `src/data/nebulae.ts` → `NEBULAE`
- Count: 15
- Types: emission (5), planetary (3), supernova_remnant (2+), reflection, dark, cluster, galaxy
- Instances: orion_nebula (M42), lagoon_nebula (M8), eagle_nebula (M16), carina_nebula (NGC 3372), rosette_nebula (NGC 2237), ring_nebula (M57), helix_nebula (NGC 7293), cats_eye_nebula (NGC 6543), crab_nebula (M1), + 6 more
- Educational: `public/data/educational-extra.json` → `deepSkyObjects` (20 entries)

### Subcategory: Дълбокоорбитни обекти / DSO (32 ярки)
- Source: `public/data/dsos.bright.json` (GeoJSON FeatureCollection, 32 objects)
- Types breakdown: oc=19 (open clusters), gc=3 (globular clusters), sfr=4 (star-forming regions), s=2 (galaxies), sd=1 (LMC-type), en=1 (emission nebula), i=1 (irregular), pos=1
- Educational: `public/data/educational-extra.json` → `deepSkyObjects` (covers major ones: andromeda_galaxy, orion_nebula, pleiades, crab_nebula, eagle_nebula, ring_nebula, whirlpool_galaxy, triangulum_galaxy, omega_centauri, 47_tucanae, messier_13, lagoon_nebula, horsehead_nebula, carina_nebula, pillars_of_creation, sombrero_galaxy, ngc_253, large_magellanic_cloud, small_magellanic_cloud, sagittarius_a)

### Subcategory: Типове галактики (8 концепции)
- Source: `public/data/cosmic-extras.json` → `galaxyTypes`
- Count: 8 (spiral-galaxy, elliptical-galaxy, irregular-galaxy, dwarf-galaxy, active-galactic-nucleus, + 3 more)

### Subcategory: Мъглявини и купове (типове) (9 концепции)
- Source: `public/data/cosmic-extras.json` → `nebulaeAndClusters`
- Count: 9 (emission-nebula, reflection-nebula, dark-nebula, protoplanetary-disk, open-cluster, + 4 more)

### Subcategory: Структури на Вселената (7)
- Source: `public/data/cosmic-objects.json` → `structures`
- Count: 7 (local-group, virgo-supercluster, laniakea, great-attractor, cosmic-web, bootes-void, galaxy-filament)

### Subcategory: Тъмна вселена (5)
- Source: `public/data/cosmic-objects.json` → `darkUniverse`
- Count: 5 (dark-matter, dark-energy, cosmic-microwave-background, big-bang, cosmic-inflation)

### Subcategory: Явления (14)
- Source: `public/data/cosmic-objects.json` → `phenomena`
- Count: 14 (solar-wind, aurora, solar-flare, coronal-mass-ejection, cosmic-ray, gamma-ray-burst, gravitational-wave, magnetar, pulsar, quasar, solar-eclipse, lunar-eclipse, planetary-nebula, supernova-remnant)

### Subcategory: Теоретични концепции (10)
- Source: `public/data/cosmic-extras.json` → `theoretical`
- Count: 10 (wormhole, event-horizon, spaghettification, hawking-radiation, antimatter, + 5 more)

---

## Category: Мисии

### Subcategory: Космически апарати — куриран (13)
- Source: `public/data/cosmic-objects.json` → `spacecraft`
- Count: 13 (voyager-1, voyager-2, james-webb, hubble, iss, parker-solar-probe, new-horizons, cassini, juno, curiosity, perseverance, gaia-spacecraft, kepler)
- 3D models: `public/models/spacecraft/` (GLB files for voyager, hubble, cassini, juno, new-horizons, parker-solar-probe, and 70+ more)

### Subcategory: Слънчева активност (8 концепции)
- Source: `public/data/cosmic-extras.json` → `solarActivity`
- Count: 8 (sunspot, solar-cycle, solar-prominence, coronal-hole, geomagnetic-storm, + 3 more)

### Subcategory: Орбитална механика (8 концепции)
- Source: `public/data/cosmic-extras.json` → `orbitalMechanics`
- Count: 8 (lagrange-points, roche-limit, tidal-locking, tidal-force, precession, + 3 more)

### Subcategory: Опасности (7 концепции)
- Source: `public/data/cosmic-extras.json` → `hazards`
- Count: 7 (space-debris, kessler-syndrome, near-earth-object, potentially-hazardous, impact-event, + 2 more)

---

## Category: Земна астрономия

### Subcategory: Земни явления (8 концепции)
- Source: `public/data/cosmic-extras.json` → `earthAstronomy`
- Count: 8 (zodiacal-light, gegenschein, midnight-sun, solstice, equinox, + 3 more)

---

## Grand Total Object Count

| Source | Count |
|--------|-------|
| PLANETS (8 main) | 8 |
| SUN_DATA | 1 |
| DWARF_PLANETS | 5 |
| Moons in PLANETS | 22 |
| STAR_SYSTEMS (curated) | 22 |
| BRIGHT_STARS (named) | 21 |
| NEBULAE (curated) | 15 |
| HYG starfield | 119,600 |
| exoplanets.json | 4,560 |
| cosmic-objects.json | 84 |
| cosmic-extras.json | 68 |
| educational-content.json | 106 |
| educational-extra.json | 81 |
| dsos.bright.json | 32 |
| constellationNames.ts (rendered) | 27 |
| **Navigable/unique objects** | **~4,900+** |
| **Total with HYG** | **~124,600+** |

---

## contentAccess.ts — Current Lazy-Load Coverage

| Data file | Loaded? | Function |
|-----------|---------|----------|
| educational-content.json | YES | `getEducationalContent()` |
| educational-extra.json | YES | `getExtraContent()` |
| system-facts.json | YES | `getSystemFacts()` |
| gaia-enrichment.json | YES | `getGaiaEnrichment()` |
| stellarium-mythology.json | YES | `getStellariumMythology()` |
| **cosmic-objects.json** | **NO — Task #2** | needs `getCosmicObjectsData()` |
| **cosmic-extras.json** | **NO — Task #2** | needs `getCosmicExtrasData()` |

---

## Notes for UI-Expert

### Task #5 (Solar System subcategories)
- Use `PLANETS` for 8 planets + moons
- Use `DWARF_PLANETS` for 5 dwarf planets
- Use `cosmic-objects.json` → asteroids, comets, meteors, beltsAndRegions, dwarfPlanets, moons (after Task #2 connects it)
- Educational text from `getSystemContent()` / `getPlanetContent()` (already in contentAccess.ts)

### Task #6 (Constellations subcategories)
- 27 rendered constellations from `CONSTELLATION_NAMES_BG`
- Full 88 in `constellations.json`
- Educational: `getConstellationContent()` already in contentAccess.ts
- Stellarium mythology: `getStellariumMythology()`

### Task #7 (Deep Space subcategories)
- `NEBULAE` (15) from nebulae.ts
- `dsos.bright.json` (32) — NOT yet in contentAccess.ts, needs adding or direct fetch
- Educational: `educational-extra.json` → `deepSkyObjects` (20 entries) via `getExtraContent()`
- `cosmic-objects.json` → structures, darkUniverse, phenomena (after Task #2)
- `cosmic-extras.json` → galaxyTypes, nebulaeAndClusters, theoretical (after Task #2)

### Task #8 (Missions + spacecraft)
- `cosmic-objects.json` → `spacecraft` (13 entries with full Wikipedia text)
- 3D GLB models available in `public/models/spacecraft/` (70+ models)
- After Task #2, use `getCosmicObjectsData()` → `.spacecraft`
