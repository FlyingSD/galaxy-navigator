# Data Flow Architecture

Complete documentation of every data source, routing layer, and UI consumer in the project.

---

## 1. Data Sources Inventory

### 1.1 JSON Files in `public/data/`

| File | Entries | Key Format | Description |
|------|---------|------------|-------------|
| `educational-content.json` | 106 | Lowercase EN name (`sun`, `mercury`, IAU abbr `Ori`) | Wikipedia-sourced educational text. Sections: `solarSystem`, `constellations`, `stars`, `exoplanets`, `concepts`. Each entry has `id`, `lang`, `description`, `thumbnail`, `intro`, `mythology`, `discovery`, `characteristics`, `observation`, `features`. |
| `educational-extra.json` | 81 | Lowercase EN name with underscores (`antlia`, `canis_minor`) | Overflow from educational-content. Sections: `constellations` (62 IAU constellations not in main file), `deepSkyObjects`, `exoplanets`. |
| `cosmic-objects.json` | 84 | Lowercase kebab-case (`ceres`, `halley`, `asteroid-belt`, `voyager-1`) | Wikipedia data for solar system objects. Sections: `asteroids`, `comets`, `beltsAndRegions`, `meteors`, `darkUniverse`, `phenomena`, `structures`, `spacecraft`, `dwarfPlanets`, `moons`. |
| `cosmic-extras.json` | 68 | Lowercase kebab-case (`brown-dwarf`, `wolf-rayet`, `cepheid-variable`) | Concept encyclopedia. Sections: `starTypes`, `galaxyTypes`, `nebulaeAndClusters`, `solarActivity`, `orbitalMechanics`, `theoretical`, `earthAstronomy`, `hazards`. |
| `system-facts.json` | 4,560 systems / 18,069 facts | Lowercase kebab-case (`koi-351`, `trappist-1`) | Generated Bulgarian facts and tags from NASA numeric data. Each entry: `{ facts: string[], tags: string[] }`. |
| `gaia-enrichment.json` | 2,309 enriched / 2,854 facts | Lowercase kebab-case (`tyc-1422-614-1`) | Gaia DR3 astrophysical parameters: `teff`, `logg`, `metallicity`, `radius`, `age`, `mass`, `evolStage`, element abundances, generated facts. |
| `stellarium-mythology.json` | 17 cultures | Culture slug (`western`, `egyptian`, `chinese`, `norse`) | Cross-cultural constellation mythology from Stellarium sky cultures. Each culture has `name`, `nameBg`, `description`, `descriptionBg`, `constellationNames`. |
| `exoplanets.json` | 4,553 systems | Array of objects, `id` field is kebab-case (`koi-351`) | Full NASA Exoplanet Archive dump. Each entry: `id`, `name`, `ra`, `dec`, `distance`, `distanceLy`, star properties, planets array with mass/radius/period/eccentricity. |
| `constellations.json` | 88 features | IAU 3-letter abbreviation as `id` (`And`, `Ant`) | GeoJSON FeatureCollection with IAU constellation boundaries and English names. Used by `MainHUDContent.tsx` to populate the full 88-constellation list. |
| `constellations.lines.json` | - | - | Constellation stick-figure line data (GeoJSON). Used by `ConstellationLines.tsx` for sky-sphere projection. |
| `dsos.bright.json` | ~200 features | Catalog designation as `id` (`Cr 140`, `NGC 224`) | GeoJSON FeatureCollection of bright deep-sky objects. Properties: `desig`, `type`, `mag`, `dim`, `morph`, `bv`. Used by `DeepSpaceContent` DSO tab. |
| `messier.json` | 110 features | Messier number as `id` (`M1` through `M110`) | GeoJSON FeatureCollection of all Messier objects with `name`, `desig` (NGC), `alt` (common name), `type`, `mag`, `dim`. |
| `starnames.json` | ~10,000+ | - | Star name lookup data (large). Used for star identification. |
| `stars.6.json` | - | - | Star data subset (visual magnitude limit). |
| `mw.json` | - | - | Milky Way outline data for rendering. |
| `hyg_stars_strings.json` | - | - | HYG catalog string data (companion to binary `gaia_stars.bin`). |
| `solar-system-orbits.json` | - | - | JPL Horizons orbital elements for solar system bodies. |

### 1.2 TypeScript Data Files in `src/data/`

| File | Export | Entries | Used By |
|------|--------|---------|---------|
| `planets.ts` | `PLANETS: PlanetData[]` | 8 planets with full orbital elements, moons, `info` block (BG facts) | `Planet.tsx`, `MainHUD.tsx`, `StellarCodex.tsx` |
| `planets.ts` | `DWARF_PLANETS: DwarfPlanetData[]` | 5 dwarf planets (Ceres, Pluto, Eris, Haumea, Makemake) | `AsteroidBelt.tsx` (Kuiper belt) |
| `planets.ts` | `SUN_DATA` | Sun properties and BG facts | `Sun.tsx`, `InfoPanel.tsx` |
| `starSystems.ts` | `STAR_SYSTEMS: Record<string, StarSystem>` | 21 curated star systems with stars, planets, BG descriptions | `StarDetail.tsx`, `MainHUDContent.tsx`, `StellarCodex.tsx` |
| `starSystems.ts` | `HR_TO_SYSTEM: Record<number, string>` | 21 HR-number-to-system-ID mappings | `StarInteraction.tsx` (click star -> find system) |
| `brightStars.ts` | `BRIGHT_STARS: BrightStar[]` | 21 named stars (mag < 1.5) with BG names | `MainHUDContent.tsx` (stars tab), label display |
| `brightStars.ts` | `BRIGHT_NAMES_BG: Record<number, string>` | HR number -> Bulgarian name map | `StellarCodex.tsx` (`resolveToId`), `StarInteraction.tsx` |
| `nebulae.ts` | `NEBULAE: NebulaData[]` | 15 deep-sky objects with RA/Dec/distance/color | `SpaceBackdrop.tsx`, `MainHUDContent.tsx` (nebulae tab) |
| `constellationNames.ts` | `CONSTELLATION_NAMES_BG: Record<string, string>` | 25 unique constellations (12 zodiac + 13 famous), IAU abbr -> BG name | `ConstellationLabels.tsx`, `MainHUD.tsx`, `StellarCodex.tsx` |
| `constellationNames.ts` | `VISIBLE_CONSTELLATIONS: Set<string>` | Same 25 abbreviations as a Set | `ConstellationLines.tsx` (filter which lines to render) |
| `contentAccess.ts` | (see section 2) | N/A - routing layer | `StellarCodex.tsx`, `MainHUD.tsx`, `MainHUDContent.tsx`, `MissionsContent.tsx` |

### 1.3 Live API Services in `src/services/`

| File | Functions | API | Purpose |
|------|-----------|-----|---------|
| `wikiService.ts` | `wikiSmartFetch(title)`, `translateArticle(article)` | Wikipedia BG/EN API, MyMemory translation | Fetch full article extract, BG-first with EN fallback and auto-translation |
| `wikiMappings.ts` | `getWikiTitle(id, lang)`, `hasWikiMapping(id)` | None (static map) | 100+ curated object-ID-to-Wikipedia-article-title mappings for safe disambiguation |
| `nasaService.ts` | `fetchSmallBody(name)` | JPL SBDB (Small-Body Database) | Asteroid/comet physical params, discovery info |
| `nasaService.ts` | `fetchNasaImages(query, limit)` | NASA Image Library | Official NASA photos for gallery tab |
| `nasaService.ts` | `fetchExoplanetDetails(hostname)` | NASA Exoplanet Archive TAP | Live exoplanet data (discovery method, facility, planet params) |
| `nasaService.ts` | `enrichMission(id, name)` | Mars Rover API, NASA Images, TheSpaceDevs LL2 | Mission enrichment: rover manifests, thumbnails, history |

---

## 2. contentAccess.ts Routing

The `contentAccess.ts` module is the single data access layer between JSON files and UI components. It lazy-loads each JSON file on first access, caches in memory, and prevents duplicate fetches.

### 2.1 Public Functions

#### `getSystemContent(systemId: string) -> SystemContent | null`

**Searches (in order):**
1. `educational-content.json` -> `stars[systemId]`
2. `educational-content.json` -> `exoplanets[systemId]`
3. `educational-extra.json` -> `exoplanets[systemId]`
4. `educational-extra.json` -> `exoplanets[underscored]` (dashes replaced with underscores)
5. `system-facts.json` -> `systems[systemId]`
6. `gaia-enrichment.json` -> `systems[systemId]`

**Expected ID format:** Lowercase kebab-case (`alpha-centauri`, `trappist-1`, `koi-351`).

**Known ID handling:** Converts dashes to underscores when searching `extra.exoplanets` (e.g., `trappist-1` -> `trappist_1`).

#### `getConstellationContent(abbr: string) -> ConstellationContent | null`

**Searches (in order):**
1. `educational-content.json` -> `constellations[abbr]` (expects IAU abbreviation like `Ori`)
2. `educational-extra.json` -> `constellations[abbrLower]` (lowercase full name like `ophiuchus`)
3. `educational-extra.json` -> scan all entries where `entry.id.toLowerCase() === abbrLower`
4. `stellarium-mythology.json` -> all cultures, matching constellation names that end with the abbreviation

**Expected ID format:** IAU 3-letter abbreviation (`Ori`, `UMa`, `Sco`).

**ID mismatch issue:** `educational-content.json` uses IAU abbreviations as keys, but `educational-extra.json` uses lowercase English full names (`antlia`, `canis_minor`). The function handles this by trying both formats.

#### `getPlanetContent(planetId: string) -> PlanetContent | null`

**Searches (in order):**
1. `educational-content.json` -> `solarSystem[planetId]` (lowercase EN name: `sun`, `mercury`, `earth`)
2. Fallback: `getCosmicObjectContent(planetId)` (for dwarf planets and moons in `cosmic-objects.json`)

**Expected ID format:** Lowercase English name (`mercury`, `jupiter`, `pluto`).

#### `getDSOContent(dsoId: string) -> DSOContent | null`

**Searches:**
1. `educational-extra.json` -> `deepSkyObjects[dsoId]` (as-is)
2. `educational-extra.json` -> `deepSkyObjects[underscored]` (dashes -> underscores)
3. `educational-extra.json` -> `deepSkyObjects[dashed]` (underscores -> dashes)

**Expected ID format:** Lowercase with dashes or underscores (`orion-nebula` or `orion_nebula`).

#### `getConceptContent(conceptId: string) -> ConceptContent | null`

**Searches:** `educational-content.json` -> `concepts[conceptId]`.

**Expected ID format:** Lowercase kebab-case.

#### `getCosmicObjectContent(objectId: string) -> ConceptContent | null`

**Searches all 10 categories of `cosmic-objects.json`:**
`asteroids` -> `comets` -> `beltsAndRegions` -> `meteors` -> `darkUniverse` -> `phenomena` -> `structures` -> `spacecraft` -> `dwarfPlanets` -> `moons`.

**Expected ID format:** Lowercase kebab-case (`ceres`, `halley`, `asteroid-belt`, `voyager-1`).

#### `getCosmicExtraContent(conceptId: string) -> ConceptContent | null`

**Searches all 8 categories of `cosmic-extras.json`:**
`starTypes` -> `galaxyTypes` -> `nebulaeAndClusters` -> `solarActivity` -> `orbitalMechanics` -> `theoretical` -> `earthAstronomy` -> `hazards`.

**Expected ID format:** Lowercase kebab-case (`brown-dwarf`, `wolf-rayet`).

#### `searchContent(query: string) -> { systems, constellations, planets, dsos, concepts, cosmicObjects }`

Cross-file text search (case-insensitive) across all JSON files. Returns matching IDs grouped by type.

#### `getCosmicObjectsByCategory(category) -> Record<string, EducationalEntry>`

Returns all entries from a specific `cosmic-objects.json` category. Used by `MainHUD.tsx` and `MainHUDContent.tsx` to populate Atlas lists (asteroids, comets, moons, dwarf planets, spacecraft, etc.).

#### `getCosmicExtrasByCategory(category) -> Record<string, EducationalEntry>`

Returns all entries from a specific `cosmic-extras.json` category. Used by `DeepSpaceContent` (galaxyTypes tab).

---

## 3. StellarCodex Data Loading

The `StellarCodex` component (`src/components/ui/StellarCodex.tsx`) is the detail panel that appears when a user selects an object for deep reading. It implements a 3-phase loading pipeline.

### 3.1 Phase 1: Static JSON Loading (`loadContent`)

Routing by `type` parameter (from `SelectedObject.type`):

| Type | Loader Function | contentAccess Call | ID Resolution |
|------|----------------|-------------------|---------------|
| `planet`, `sun`, `moon` | `loadPlanetContent(label)` | `getPlanetContent(planetId)` | `PLANETS.find(p => p.nameBg === label)?.name.toLowerCase()` |
| `constellation` | `loadConstellationContent(label)` | `getConstellationContent(abbr)` | `CONSTELLATION_NAMES_BG` reverse lookup: BG name -> IAU abbr |
| `dso` | `loadDSOContent(label)` | `getDSOContent(id)`, fallback `getCosmicObjectContent(dashId)` + `getCosmicExtraContent(dashId)` | `label.toLowerCase().replace(/\s+/g, '_')` for DSO, then `replace(/\s+/g, '-')` for cosmic fallback |
| `star` | `loadStarContent(label)` | `getSystemContent(id)` | `resolveToId(label)` (see below) |
| `mission` | `loadMissionContent(label)` | `getCosmicObjectContent(id)` + `getConceptContent(id)` + `enrichMission(id, label)` | `label.toLowerCase().replace(/\s+/g, '-')` |
| (fallback) | Tries star -> cosmic object -> cosmic extra | Chain of `getSystemContent`, `getCosmicObjectContent`, `getCosmicExtraContent` | `resolveToId(label)` |

### 3.2 `resolveToId(label)` — Label-to-ID Conversion

This function converts a display label (often Bulgarian) to a JSON lookup key:

1. **Planet check:** If `PLANETS.find(p => p.nameBg === label)` matches, returns `planet.name.toLowerCase()` (e.g., `"Юпитер"` -> `"jupiter"`).
2. **Star system check:** Iterates `STAR_SYSTEMS` entries; if `sys.nameBg === label || sys.name === label`, returns the system ID (e.g., `"Сириус"` -> `"sirius"`).
3. **Bright star check:** Iterates `BRIGHT_NAMES_BG`; if BG name matches, returns `"star-hr-{HR}"` (e.g., `"Алдебаран"` -> `"star-hr-1457"`).
4. **Default:** `label.toLowerCase().replace(/\s+/g, '-')`.

**Known gap:** Step 3 produces IDs like `star-hr-1457` that do NOT match any key in the JSON files (`system-facts.json` and `gaia-enrichment.json` use system IDs like `aldebaran`, not `star-hr-1457`). This means bright stars that are also in `STAR_SYSTEMS` are handled by step 2, but any bright star NOT in `STAR_SYSTEMS` will get a non-matching ID.

### 3.3 Phase 2: Wikipedia Enrichment (`enrichFromWiki`)

Fires when `needsWikiEnrichment(data)` returns true (missing `intro`, `mythology`, or `discovery`).

**Safety rules:**
1. **Curated mapping required** for most objects. Checks `hasWikiMapping(id)` from `wikiMappings.ts`. If yes, fetches the exact article title (BG preferred, EN fallback).
2. **Constellations** are safe to search by BG name + `" (съзвездие)"` suffix.
3. **Catalog designations** matching `SAFE_CATALOG_RE` (HR, HD, HIP, TYC, KOI, TOI, Kepler, TRAPPIST, GJ, WASP, HAT-P, etc.) are searched but result title is verified against query.
4. **Star proper names** (uncurated) get `" (star)"` suffix and result verification.
5. **DSO** tries `" (nebula)"` then `" (galaxy)"` then bare label; rejects disambiguation pages.
6. **Everything else** — no Wikipedia search attempted (avoids wrong articles like "Castor" -> beaver).

**Article processing:**
- If article is in English, auto-translated via `translateArticle()` (MyMemory API, 6 chunks max).
- `parseWikiSections()` extracts structured sections using regex matching for both BG and EN section headers: `Митология/Mythology`, `Откритие/Discovery`, `Характеристики/Characteristics`, `Наблюдение/Observation`, `Особености/Features`.
- Static data takes priority; Wikipedia fills only null fields.

### 3.4 Phase 3: NASA API Enrichment

After Wikipedia, the Codex also fetches:

1. **JPL SBDB** (`fetchSmallBody`): For `dso` and `planet` types. Adds diameter, density, albedo, rotation period, spectral type, orbit class, PHA status. Citation text fills `mythology` field; discovery text fills `discovery` field.

2. **NASA Exoplanet Archive** (`fetchExoplanetDetails`): For `star` types where `isSafeCatalogName(label)` is true. Adds discovery method, facility, telescope, reference, spectral type, age, and per-planet data (mass, radius, insolation, density).

3. **NASA Image Library** (`fetchNasaImages`): If thumbnail is still null after all above, fetches first matching NASA image as thumbnail. Also powers the GALLERY tab (12 images on demand).

---

## 4. Atlas -> Codex Data Path

**Complete example: User clicks "Юпитер" in Atlas**

```
Step 1: User clicks "Юпитер" row in SolarSystemContent
    -> setOverlayPlanet('Jupiter')
    -> PlanetOverlay shows quick stats from PLANETS[4].info

Step 2: User clicks "Повече" in PlanetOverlay
    -> onDetail('Юпитер', 'planet')
    -> handleItemDetail('Юпитер', 'planet')
    -> usePanelStore.selectObject({ label: 'Юпитер', type: 'planet', rgb: [62,218,224] })

Step 3: StellarCodex receives selectedObject = { label: 'Юпитер', type: 'planet' }
    -> loadContent('Юпитер', 'planet')
    -> loadPlanetContent('Юпитер')
    -> PLANETS.find(p => p.nameBg === 'Юпитер') -> found (name: 'Jupiter')
    -> planetId = 'jupiter'
    -> getPlanetContent('jupiter')
    -> educational-content.json -> solarSystem['jupiter']
    -> Returns EducationalEntry with intro, mythology, discovery, characteristics, thumbnail
    -> planetInfo = PLANETS[4].info (diameter, temperature, facts, etc.)

Step 4: resolveSubtitle('Юпитер', 'planet')
    -> PLANETS.find(p => p.nameBg === 'Юпитер').info.type -> 'Газов гигант'

Step 5: Wikipedia enrichment (if intro/mythology/discovery missing)
    -> resolveToId('Юпитер') -> 'jupiter'
    -> hasWikiMapping('jupiter') -> true (in WIKI_SOLAR_SYSTEM)
    -> getWikiTitle('jupiter', 'bg') -> 'Юпитер_(планета)'
    -> wikiSmartFetch('Юпитер_(планета)')
    -> Fills empty fields, static data takes priority

Step 6: NASA enrichment skipped (type is 'planet', not 'star')
    -> fetchSmallBody('Юпитер') -> null (Jupiter is not in SBDB)
    -> If thumbnail still null -> fetchNasaImages('Юпитер', 1)
```

**Complete example: User clicks "Плутон" in Atlas**

```
Step 1: Pluto is in SolarSystemContent under "dwarfPlanets" section
    -> getCosmicObjectsByCategory('dwarfPlanets') loaded on mount
    -> User clicks Pluto entry -> cosmicOverlay = { id: 'pluto', entry: ..., sectionTitle: 'Джуджета планети' }

Step 2: User clicks "Повече" in overlay
    -> onDetail('Плутон', 'dso')
    -> usePanelStore.selectObject({ label: 'Плутон', type: 'dso' })

Step 3: StellarCodex loadContent('Плутон', 'dso')
    -> loadDSOContent('Плутон')
    -> id = 'плутон' (lowercase BG!)
    -> getDSOContent('плутон') -> null (educational-extra deepSkyObjects has no 'плутон' key)
    -> Fallback: dashId = 'плутон'
    -> getCosmicObjectContent('плутон') -> null (cosmic-objects uses 'pluto', not 'плутон')
    -> getCosmicExtraContent('плутон') -> null
    -> Returns empty CodexData

    BUG: The label 'Плутон' (BG) never gets converted to 'pluto' (EN) for DSO type.
    If the type were 'planet', loadPlanetContent would find it via DWARF_PLANETS lookup
    or cosmic-objects fallback with correct ID. The issue is the type passed is 'dso'
    because the overlay's onMore callback passes 'dso'.
```

**Complete example: User clicks "Сириус" (bright star) in stars tab**

```
Step 1: ConstellationsContent -> stars tab
    -> BRIGHT_STARS listed with star.nameBg = 'Сириус'
    -> onClick -> onDetail('Сириус', 'star')

Step 2: StellarCodex loadContent('Сириус', 'star')
    -> loadStarContent('Сириус')
    -> resolveToId('Сириус')
    -> Checks STAR_SYSTEMS: sirius.nameBg === 'Сириус' -> returns 'sirius'
    -> getSystemContent('sirius')
    -> educational-content.json -> stars['sirius'] (if exists)
    -> system-facts.json -> systems['sirius'] (if exists)
    -> gaia-enrichment.json -> systems['sirius'] (if exists)
    -> Merges all sources

Step 3: Wikipedia enrichment
    -> hasWikiMapping('sirius') -> true
    -> getWikiTitle('sirius', 'bg') -> 'Сириус'
    -> wikiSmartFetch('Сириус')
```

**Complete example: User clicks "Орион" (constellation)**

```
Step 1: ConstellationsContent -> constellations tab
    -> Entry: { abbr: 'Ori', nameBg: 'Орион' }
    -> onClick -> setOverlayAbbr('Ori')
    -> Overlay shows quick stats (stars, visibility)
    -> User clicks "Повече" -> onDetail('Орион', 'constellation')

Step 2: StellarCodex loadContent('Орион', 'constellation')
    -> loadConstellationContent('Орион')
    -> CONSTELLATION_NAMES_BG reverse lookup: 'Орион' -> 'Ori'
    -> getConstellationContent('Ori')
    -> educational-content.json -> constellations['Ori'] (if exists)
    -> educational-extra.json -> checked but 'Ori' is in main file
    -> stellarium-mythology.json -> cross-cultural entries collected

Step 3: Wikipedia enrichment
    -> resolveToId('Орион') -> 'орион' (default kebab-case, BG text)
    -> hasWikiMapping('орион') -> false (mappings use IAU abbr 'Ori')
    -> But objType === 'constellation' -> special case
    -> wikiSmartFetch('Орион (съзвездие)') -> finds BG Wikipedia article
```

---

## 5. Known Routing Issues (Fixed and Remaining)

### 5.1 Fixed Issues

1. **Underscore vs dash in educational-extra exoplanets:**
   `getSystemContent` now converts `systemId.replace(/-/g, '_')` when searching `extra.exoplanets`. JSON uses underscores (`trappist_1`) but system IDs use dashes (`trappist-1`).

2. **DSO underscore/dash normalization:**
   `getDSOContent` now tries all three formats: original, underscored, and dashed.

3. **Constellation name format mismatch:**
   `educational-content.json` uses IAU abbreviations (`Ori`), but `educational-extra.json` uses lowercase full names (`antlia`, `canis_minor`). `getConstellationContent` handles both by first checking `edu.constellations[abbr]`, then falling back to `extra.constellations[abbrLower]` and scanning by `entry.id`.

4. **Cosmic-objects search for dwarf planets/moons:**
   `getPlanetContent` now falls back to `getCosmicObjectContent` when `educational-content.json` -> `solarSystem` does not contain the ID (e.g., `pluto` is in `cosmic-objects.json` -> `dwarfPlanets`, not in `solarSystem`).

5. **Wikipedia disambiguation protection:**
   `enrichFromWiki` now only searches Wikipedia when there is a curated mapping or the name matches `SAFE_CATALOG_RE`. This prevents fetching wrong articles (e.g., "Castor" matching the beaver, not the star).

6. **Article title verification:**
   `articleMatchesQuery()` verifies that the Wikipedia result title matches the query, rejecting fuzzy matches for catalog names and star proper names.

7. **DSO fallback chain:**
   `loadDSOContent` now has a fallback chain: `getDSOContent` -> `getCosmicObjectContent` -> `getCosmicExtraContent`.

8. **Mission content merging:**
   `loadMissionContent` merges data from `cosmic-objects.json` (spacecraft section), `cosmic-extras.json` (concepts), and three NASA APIs (Mars Rover, NASA Images, TheSpaceDevs).

9. **Constellation Wikipedia safe search:**
   Constellations bypass the curated-mapping-only requirement because BG constellation names with `" (съзвездие)"` suffix are unambiguous.

### 5.2 Remaining Issues

1. **Pluto via DSO type path:**
   When `SolarSystemContent` opens the Pluto overlay and the user clicks "Повече", the type passed is `'dso'`. This sends the Bulgarian label `'Плутон'` through `loadDSOContent`, which lowercases it to `'плутон'` (Cyrillic). No JSON file has a `'плутон'` key. The correct path would be `loadPlanetContent('Плутон')` or the label should be resolved to `'pluto'` before lookup. This affects all dwarf planets and moons shown in the solar system category of the Atlas.

2. **Bright stars not in STAR_SYSTEMS:**
   `resolveToId` for bright stars not in `STAR_SYSTEMS` produces `star-hr-{HR}` IDs (e.g., `star-hr-1457`). These IDs do not exist in any JSON file. Currently all 21 bright stars ARE in `STAR_SYSTEMS`, so this is not triggered, but adding a bright star without a corresponding system entry would break.

3. **Constellation abbreviation for Wikipedia enrichment:**
   When `enrichFromWiki` is called for a constellation, `resolveToId('Орион')` returns `'орион'` (BG lowercase). `hasWikiMapping('орион')` returns false because `WIKI_CONSTELLATIONS` uses IAU abbreviations (`Ori`). The code handles this via the `objType === 'constellation'` special case, but the constellation abbreviation is not passed to `enrichFromWiki` -- only the BG label is. The function works around this by searching Wikipedia directly with `label + ' (съзвездие)'`.

4. **Mission name resolution:**
   Mission "Повече" button passes `mission.name` (English, e.g., `'Voyager 1'`), which `loadMissionContent` converts to `'voyager-1'`. But `cosmic-objects.json` -> `spacecraft` may use a different key (e.g., the MISSIONS array has `id: 'voyager'` while cosmic-objects may have `'voyager-1'`). The `COSMIC_ID_TO_MISSION_ID` map handles known mismatches (`'voyager-1' -> 'voyager'`, `'james-webb' -> 'jwst'`), but this map is in `MissionsContent.tsx` (for display), not in the data loading path.

5. **ExoplanetGateway search not connected to Codex:**
   The exoplanets tab in `ConstellationsContent` has a search gateway for 4,553 NASA systems, but clicking an exoplanet system passes the system name to `onDetail(name, 'star')`. The Codex then does `resolveToId(name)` which falls through to the default kebab-case conversion. This works for systems like "TRAPPIST-1" (-> `trappist-1`) but may not match for systems with unusual characters.

6. **No `concepts` section in `educational-content.json`:**
   The `getConceptContent` function searches `edu.concepts[conceptId]`, but it is unclear whether the `concepts` section is populated. If empty, concept lookups always fall through.

### 5.3 Summary: ID Format Mismatches by File

| Data Source | Key Format | Example |
|-------------|------------|---------|
| `educational-content.json` -> `solarSystem` | Lowercase EN | `sun`, `mercury`, `jupiter` |
| `educational-content.json` -> `constellations` | IAU abbr | `Ori`, `UMa`, `Sco` |
| `educational-content.json` -> `stars` | Lowercase kebab | `sirius`, `alpha-centauri` |
| `educational-content.json` -> `exoplanets` | Lowercase kebab | `trappist-1` |
| `educational-extra.json` -> `constellations` | Lowercase EN full name | `antlia`, `canis_minor` |
| `educational-extra.json` -> `deepSkyObjects` | Lowercase with underscores | `orion_nebula` |
| `educational-extra.json` -> `exoplanets` | Lowercase with underscores | `trappist_1` |
| `cosmic-objects.json` (all sections) | Lowercase kebab | `ceres`, `voyager-1`, `asteroid-belt` |
| `cosmic-extras.json` (all sections) | Lowercase kebab | `brown-dwarf`, `wolf-rayet` |
| `system-facts.json` -> `systems` | Lowercase kebab | `koi-351`, `trappist-1` |
| `gaia-enrichment.json` -> `systems` | Lowercase kebab | `tyc-1422-614-1` |
| `STAR_SYSTEMS` (TS) | Lowercase kebab | `alpha-centauri`, `sirius` |
| `PLANETS` (TS) | PascalCase `name` | `Mercury`, `Jupiter` |
| `BRIGHT_NAMES_BG` (TS) | HR number (integer) | `2491`, `1708` |
| `CONSTELLATION_NAMES_BG` (TS) | IAU abbr | `Ori`, `UMa` |
| `NEBULAE` (TS) | snake_case `id` | `orion_nebula`, `crab_nebula` |
| `MISSIONS` (TS, `MissionsContent.tsx`) | Lowercase kebab `id` | `iss`, `jwst`, `voyager` |
| UI labels passed to Codex | Bulgarian display name | `Юпитер`, `Сириус`, `Орион` |
