# Code Quality & Simplification Audit Report

**Date:** 2026-03-20
**Auditor:** quality-specialist
**Scope:** src/components/, src/core/, src/hooks/, src/lib/, src/stores/, src/data/
**Exclusion:** Earth detail prototype (docs/EARTH_DETAIL_ARCHITECTURE.md)

---

## Executive Summary

The codebase is generally well-structured with a clear separation of concerns. However, there are several categories of duplicate logic, underutilized stack features, dead code, and code smells that should be addressed. The most impactful issues are:

1. **bvToTemperature is duplicated 4 times** across files with identical logic
2. **"Fly to star" pattern** is copy-pasted 3 times with minor variations
3. **Cursor management** (`document.body.style.cursor`) is scattered across 8+ components with no centralization
4. **Glow/star texture generation** is duplicated between ConstellationDetail and StarDetail
5. **useDisposeAll with inline arrays** violates CLAUDE.md rules in Planet.tsx
6. **Kepler solver** appears in two separate files
7. **Bulgarian constellation names** are hardcoded twice (ConstellationDetail + constellationNames)
8. **Parent body orbit calculation** is duplicated between Satellites.tsx and SpacecraftSprites.tsx
9. **Several modules have dead/unreachable code paths**
10. **Type assertions (`as`) bypass type safety** in multiple hot paths

**Estimated severity distribution:** 3 CRITICAL, 8 HIGH, 12 MEDIUM, 6 LOW

---

## Duplicate Logic Found

### D1. bvToTemperature — FOUR copies (HIGH)

The Ballesteros (2012) B-V to temperature formula appears in four files:

| File | Function | Line |
|------|----------|------|
| `src/lib/stellarPhysics.ts:5` | `bvToTemperature(bv)` | Canonical, clamped, rounded |
| `src/components/Starfield.tsx:10` | `bvToTemperature(bv)` | Identical formula, no clamp |
| `src/components/ConstellationDetail.tsx:8` | `bvToTemp(bv)` | Identical formula, different name |
| `src/components/StarDetail.tsx:170` | `bvToTemp(bv)` | Identical formula, different name |
| `src/components/WarpParticles.tsx:11` | `bvToTemp(bv)` | Identical formula, different name |

**Fix:** All four should import from `stellarPhysics.ts`. The canonical version adds clamping and rounding which is safer.

### D2. "Fly to star" pattern — 3 copies (HIGH)

The pattern of computing a fly-to position 40 units behind a star appears in:

| File | Lines | Context |
|------|-------|---------|
| `src/components/StarInteraction.tsx:150-168` | `flyToStar()` | Double-click to fly |
| `src/components/POIPanel.tsx:181-193` | `handleStarClick()` | POI panel star click |
| `src/components/POIPanel.tsx:207-219` | `handleSystemClick()` | POI panel system click |

All three do:
```ts
const starPos = _pos.clone();
const offset = starPos.clone().normalize().multiplyScalar(-40);
flyToTarget({ position: starPos.clone().add(offset), lookAt: starPos, ... });
```

**Fix:** Extract a `flyToStarPosition(position, options)` helper in `src/core/flyTo.ts`.

### D3. Canvas radial gradient glow texture — 2 copies (MEDIUM)

| File | Function | Lines |
|------|----------|-------|
| `src/components/ConstellationDetail.tsx:204-226` | `createStarTexture()` | 128x128 radial gradient |
| `src/components/StarDetail.tsx:190-211` | `createGlowTexture()` | 128x128 radial gradient |

Both create a 128x128 canvas with a radial gradient from white center to transparent edge. The gradient stops differ slightly but the pattern is identical.

**Fix:** Extract shared `createGlowTexture(stops?)` in `src/lib/`.

### D4. Kepler equation solver — 2 copies (MEDIUM)

| File | Function | Lines |
|------|----------|-------|
| `src/components/Planet.tsx:167-173` | `solveKepler(M, e)` | Fixed-point iteration, 10 steps |
| `src/components/Oumuamua.tsx:50-56` | `solveKepler(M, e)` | Newton-Raphson, 15 steps |

Different algorithms for the same mathematical problem. The Newton-Raphson version converges faster.

**Fix:** Extract into `src/core/kepler.ts` using the Newton-Raphson version. Both components import from there.

### D5. Parent body orbit position — 2 copies (HIGH)

| File | Function | Lines |
|------|----------|-------|
| `src/components/Satellites.tsx:568-581` | `computeParentXZ()` | Full Kepler via `orbitSpeedFromPeriod` |
| `src/components/SpacecraftSprites.tsx:100-109` | Inline in `useFrame` | Same logic, inlined |

Both compute the same planet position for spacecraft parent bodies.

**Fix:** Export `computeParentXZ` from Satellites.tsx and import in SpacecraftSprites.tsx.

### D6. Bulgarian constellation names — 2 copies (MEDIUM)

| File | Lines |
|------|-------|
| `src/data/constellationNames.ts:11-44` | `CONSTELLATION_NAMES_BG` (27 entries) |
| `src/components/ConstellationDetail.tsx:63-91` | `NAMES_BG` (27 entries, identical) |

**Fix:** ConstellationDetail should import from `constellationNames.ts`.

### D7. HR-to-star-position lookup — 3 copies (MEDIUM)

| File | Lines |
|------|-------|
| `src/components/ConstellationLines.tsx:10-15` | `hrToStar` Map |
| `src/components/ConstellationDetail.tsx:42-52` | `hrToDir` Map |
| `src/data/constellationNames.ts:50-55` | `hrToPos` Map |

All three iterate `stars` to build HR -> position lookups at module load time.

**Fix:** Export a single `hrToPosition` map from `starPositions.ts`.

### D8. Cursor management — scattered (LOW)

`document.body.style.cursor = 'pointer'` / `'default'` / `'auto'` appears in:
- `Planet.tsx:452,463` (onPointerOver/Out)
- `StarLabels.tsx:51,54`
- `ConstellationLabels.tsx:54,57`
- `StarInteraction.tsx:176,243,257,326,349`
- `SunBeacon.tsx:131,135`
- `Oumuamua.tsx:135,136`
- `AsteroidBelt.tsx:219,224`
- `Satellites.tsx:129,130` (ClickableMoon)

Inconsistent values: some use `'default'`, some use `'auto'`.

**Fix:** Create a tiny `setCursor(type: 'pointer' | 'default')` utility. Low priority but reduces inconsistency.

---

## Simplification Opportunities

### S1. SunBeacon.handleClick — redundant branches (LOW)

`src/components/SunBeacon.tsx:95-126`: Three nearly identical branches all call `flyToTarget({ position: _sunPos.clone(), label: 'Слънце' })`. The only difference is whether `swapToGalaxy()` is called first.

```ts
// Current: 30 lines of repetition
if (store.activeScene.type === 'star-detail') { store.swapToGalaxy(); flyToTarget(...); return; }
if (store.activeScene.type === 'constellation-detail') { store.swapToGalaxy(); flyToTarget(...); return; }
flyToTarget(...);
```

**Simplify to:**
```ts
if (store.activeScene.type !== 'galaxy') store.swapToGalaxy();
flyToTarget({ position: _sunPos.clone(), label: 'Слънце' });
```

### S2. CameraController escape handler — cascade can be simplified (LOW)

`src/components/CameraController.tsx:232-241`: Three identical `store.swapToGalaxy()` calls for different scene types.

```ts
else if (store.activeScene.type === 'constellation-detail') { store.swapToGalaxy(); handled = true; }
else if (store.activeScene.type === 'star-detail') { store.swapToGalaxy(); handled = true; }
else if (store.activeScene.type === 'spacecraft-detail') { store.swapToGalaxy(); handled = true; }
```

**Simplify to:**
```ts
else if (store.activeScene.type !== 'galaxy') { store.swapToGalaxy(); handled = true; }
```

### S3. Constellation detail: Math.random() at module level (MEDIUM)

`src/components/ConstellationDetail.tsx:17-25`: Uses `Math.random()` at module level to generate background star positions. ESLint forbids `Math.random()` in useMemo/render (per CLAUDE.md). While module-level is technically OK (runs once), this is fragile — if moved into a component it breaks.

**Fix:** Use the seeded random from `src/lib/seededRandom.ts`.

### S4. Planet.tsx useDisposeAll with mutable deps (CRITICAL)

`src/components/Planet.tsx:342`:
```ts
useDisposeAll([planetGeo, atmosGeo, planetMat, atmosMat, ringGeo, ringMat]);
```

Per CLAUDE.md: "useDisposeAll with inline array disposes on re-render because the array reference changes." This exact anti-pattern is documented as forbidden. The inline array `[...]` creates a new reference every render, causing `useEffect` cleanup to fire, which disposes ALL resources prematurely.

**Fix:** Use individual `useDispose()` calls per resource (as MoonMesh correctly does on lines 157-158).

### S5. swapToConstellation/swapToStarSystem — new THREE objects in Zustand (MEDIUM)

`src/stores/useAppStore.ts:157-163, 203-212`:

```ts
const lookDir = new THREE.Vector3(0, 0, -1);
const lookMat = new THREE.Matrix4().lookAt(new THREE.Vector3(), lookDir, new THREE.Vector3(0, 1, 0));
```

These allocate 4-5 new THREE.js objects per call. While not in useFrame (so not per-frame), they could use module-level scratch vectors.

**Fix:** Use module-level scratch objects like the rest of the codebase.

### S6. Satellites.tsx — SPACECRAFT.find in useFrame loop (HIGH)

`src/components/Satellites.tsx:655`:
```ts
const data = SPACECRAFT.find((s) => s.nameBg === nameBg);
```

This is called every frame for every visible spacecraft. Linear search by string in a render loop.

**Fix:** Pre-build a `Map<string, SpacecraftData>` at module level.

---

## drei Underutilization

### U1. Manual dispose patterns vs. useDispose hook inconsistency (MEDIUM)

Some components use the `useDispose` hook, others use manual `useEffect` return cleanup:

| File | Pattern |
|------|---------|
| `Starfield.tsx:69-74` | Manual `useEffect(() => { return () => { geo.dispose(); mat.dispose(); }; })` |
| `ConstellationDetail.tsx:323-328` | Manual `useEffect` |
| `ConstellationLines.tsx:61-66` | Manual `useEffect` |
| `Sun.tsx:40` | `useDisposeAll` |
| `Planet.tsx:342` | `useDisposeAll` (BROKEN — see S4) |
| `OrbitRing.tsx:33` | `useDispose` |

**Fix:** Standardize on `useDispose`/`useDisposeAll` across all components.

### U2. No `<PerformanceMonitor>` or `<AdaptiveDpr>` (LOW)

CLAUDE.md lists these as available but unused. Not a code quality issue per se, but mentioned in the drei table as recommended.

### U3. Manual shooting star quad geometry instead of drei `<Trail>` (LOW)

`ShootingStars.tsx` builds manual quad geometry with custom shaders. drei's `<Trail>` provides similar visual trails. However, the current implementation has specific requirements (sky-radius positioning, custom fade), so this is marked LOW.

---

## Dead Code

### DC1. StarLabels.handleClick does nothing (HIGH)

`src/components/StarLabels.tsx:13-17`:
```ts
const handleClick = useCallback((position: [number, number, number]) => {
  if (dragState.distance > DRAG_THRESHOLD) return;
  void position; // <- explicitly discarded!
}, []);
```

The click handler is bound to every star label but does nothing. The TODO comment says "Fly-to not yet adapted for floating origin." This is misleading — StarInteraction already handles star fly-to.

**Fix:** Either implement the fly-to or remove the handler and onClick prop.

### DC2. galaxyUniforms.u_cameraPosition never written (MEDIUM)

`src/core/galaxyRefs.ts:8`: `u_cameraPosition: { value: new THREE.Vector3() }` is declared but never updated by CameraController or any other component. Only `starOpacity` is used.

**Fix:** Remove if unused, or wire it up if needed.

### DC3. Unused imports/variables in multiple files (LOW)

- `AsteroidBelt.tsx:161`: Parameter `nameBg` renamed to `_nameBg` (unused)
- `AsteroidBelt.tsx:202-213`: `glassTorus` and `glassMat` created but never rendered (comment says "Glass fill removed")

### DC4. starColors.ts — alternative B-V conversion unused? (MEDIUM)

`src/lib/starColors.ts` exports `bvToRgb()` which uses the Hernandez-Andres CIE approximation. Meanwhile, the entire codebase uses `specrend.ts`'s `getRgbFromTemperature()` via the bvToTemp + specrend pipeline. No file imports from `starColors.ts`.

**Fix:** Verify with `knip` — if truly unused, delete it.

### DC5. NebulaEffect.tsx — imported nowhere (LOW)

`src/components/NebulaEffect.tsx` exists but the import in `SolarSystem.tsx:6` is commented out with a TODO.

---

## Type Safety Issues

### T1. Type assertions in hot paths (MEDIUM)

| File:Line | Code | Risk |
|-----------|------|------|
| `Planet.tsx:409` | `as THREE.ShaderMaterial` | Safe if gas giant, but no guard |
| `Planet.tsx:454` | `as THREE.MeshStandardMaterial \| THREE.MeshLambertMaterial` | Assumes material type |
| `StarDetail.tsx:591` | `as THREE.ShaderMaterial` | Safe per template clone pattern |
| `SunLensFlare.tsx:143` | `as THREE.PerspectiveCamera` | Camera might be Orthographic |
| `WarpParticles.tsx:97-102` | `as THREE.InterleavedBufferAttribute` | Internal three.js structure |

### T2. Non-null assertions (!) in module-level data (LOW)

Multiple files use `!` on Map.get() results:
- `ConstellationLines.tsx:77`: `hrToStar.get(hrA)!`
- `ConstellationDetail.tsx:136`: `hrToDir.get(hr)!`

These are safe because the data is pre-validated, but a Map wrapper with `getOrThrow()` would be cleaner.

---

## Spaghetti Code Hotspots

### SC1. CameraController.tsx — 635 lines, single useFrame (CRITICAL)

This is the most complex component in the codebase. The single `useFrame` callback handles:
1. Flight initialization (lines 280-371)
2. Alignment phase (lines 374-393)
3. Pause phase (lines 396-406)
4. Flying phase (lines 409-518)
5. Planet follow/orbit mode (lines 521-572)
6. WASD movement (lines 574-616)
7. Q/E roll (lines 619-625)
8. Floating origin sync (lines 628-629)

This is a 360-line useFrame function. Each phase has its own state machine, refs, and scratch vectors. The phases interact through shared mutable refs.

**Risk:** HIGH — any change to flight or follow logic risks breaking other phases.

**Recommendation:** Extract flight phases into separate functions: `handleFlightInit()`, `handleAligning()`, `handlePausing()`, `handleFlying()`, `handleFollowing()`, `handleWASD()`. Each reads/writes the shared refs but has a clear scope.

### SC2. StarDetail.tsx — 700+ lines, mixed concerns (HIGH)

Contains:
- System resolution logic (curatedToUnified, resolveSystem)
- Layout computation (computeSystemLayout, visualOrbitRadius)
- Color conversion (starColor, bvToTemp)
- Glow texture generation (createGlowTexture)
- Main component (StarDetail)
- Sub-components (HostStarMesh, CompanionStarMesh, ExoplanetMesh)

**Recommendation:** Extract layout utils into `src/core/systemLayout.ts`, color utils already exist in `stellarPhysics.ts`, glow texture into shared lib.

### SC3. Satellites.tsx — 550+ lines dominated by data (MEDIUM)

The `SPACECRAFT` array (lines 32-550) is 520 lines of data declarations. The actual component logic is only ~180 lines.

**Recommendation:** Move `SPACECRAFT` data to `src/data/spacecraft.ts`. The component becomes ~180 lines.

---

## Critical/High/Medium/Low Issues Summary

### CRITICAL (3)
| ID | Issue | File |
|----|-------|------|
| S4 | `useDisposeAll` with inline array causes premature disposal | `Planet.tsx:342` |
| SC1 | CameraController — 360-line useFrame, no phase separation | `CameraController.tsx:272-630` |
| D1 | bvToTemperature duplicated 4x with subtle differences | 4 files |

### HIGH (8)
| ID | Issue | File |
|----|-------|------|
| D2 | Fly-to-star pattern duplicated 3x | StarInteraction, POIPanel |
| D5 | Parent body orbit duplicated | Satellites, SpacecraftSprites |
| DC1 | StarLabels.handleClick is a no-op | StarLabels.tsx:13 |
| S6 | SPACECRAFT.find in every-frame loop | Satellites.tsx:655 |
| SC2 | StarDetail.tsx mixed concerns, 700+ lines | StarDetail.tsx |
| D7 | HR-to-position lookup built 3 times | 3 files |
| S5 | new THREE objects in Zustand actions | useAppStore.ts |
| DC4 | starColors.ts potentially completely unused | starColors.ts |

### MEDIUM (12)
| ID | Issue | File |
|----|-------|------|
| D3 | Glow texture duplicated | ConstellationDetail, StarDetail |
| D4 | Kepler solver duplicated (different algorithms) | Planet, Oumuamua |
| D6 | Bulgarian constellation names duplicated | ConstellationDetail, constellationNames |
| S3 | Math.random() at module level | ConstellationDetail.tsx:18 |
| S5 | THREE allocations in Zustand store actions | useAppStore.ts:157 |
| U1 | Inconsistent dispose patterns across components | Multiple |
| DC2 | galaxyUniforms.u_cameraPosition never written | galaxyRefs.ts:8 |
| DC5 | NebulaEffect.tsx unused component | NebulaEffect.tsx |
| T1 | Type assertions in render/frame loops | Multiple |
| SC3 | Satellites.tsx data mixed with component | Satellites.tsx |
| -- | `SpaceBackdrop` prop `showConstellationLabels` always true | SpaceBackdrop.tsx:29 |
| -- | WarpParticles module-level geometry/material never disposed | WarpParticles.tsx:92-111 |

### LOW (6)
| ID | Issue | File |
|----|-------|------|
| D8 | Cursor management scattered, inconsistent values | 8+ files |
| S1 | SunBeacon.handleClick redundant branches | SunBeacon.tsx:95 |
| S2 | CameraController escape cascade can be simplified | CameraController.tsx:232 |
| DC3 | Unused vars/dead geometry in AsteroidBelt | AsteroidBelt.tsx |
| T2 | Non-null assertions on Map.get() | Multiple |
| U2 | No PerformanceMonitor/AdaptiveDpr | SolarSystem.tsx |

---

## Fragile Components

### FRAGILE: CameraController.tsx
The flight state machine (aligning -> pausing -> flying) uses ~15 mutable refs with complex interdependencies. Phase transitions happen via `cameraState.current = 'next'` inside useFrame. Any modification risks breaking:
- Scene swap timing (swapFrac computation)
- Warp particle synchronization (flightState.intensity)
- Planet follow blend (followBlend.current)
- Galaxy camera save/restore

**Simplify with extreme caution.** Extract phases into named functions but keep the ref state structure.

### FRAGILE: Scene swap flow (SolarSystem.tsx + useAppStore.ts)
The double-buffer slot system (viewingStar/pendingStarSystem) with SceneCompiler and loadingGate is tightly coupled:
1. CameraController pre-mounts during alignment phase
2. SceneCompiler triggers compileAsync
3. loadingGate.ready gates the pause->flying transition
4. swapDone.current prevents double swaps

Modifying any part of this pipeline without understanding the full flow will break scene transitions.

### FRAGILE: StarInteraction.tsx
Hover detection uses octree ray query + angular threshold + rendered-size filter + frame skipping. The shader constants (SHADER_BASE, SHADER_SENSITIVITY) must match `star.vert.glsl`. Changes to the star shader require synchronized updates here.

---

## Recommended Refactoring Plan (ordered by safety)

### Phase 1: Safe, zero-risk deduplication
1. **Extract bvToTemperature** — single canonical export from `stellarPhysics.ts`, update all 4 consumers
2. **Extract fly-to-star helper** — `flyToStarPosition()` in `core/flyTo.ts`
3. **Import CONSTELLATION_NAMES_BG** in ConstellationDetail instead of redeclaring
4. **Export hrToPosition** from `starPositions.ts`, replace 3 local copies
5. **Move SPACECRAFT data** to `src/data/spacecraft.ts`

### Phase 2: Low-risk fixes
6. **Fix useDisposeAll in Planet.tsx** — replace with individual useDispose calls (CRITICAL)
7. **Build spacecraft lookup Map** in Satellites.tsx instead of SPACECRAFT.find in useFrame
8. **Remove StarLabels.handleClick no-op** — remove onClick prop entirely
9. **Delete starColors.ts** if `knip` confirms unused
10. **Use seeded random** for ConstellationDetail background stars

### Phase 3: Moderate-risk improvements
11. **Standardize dispose patterns** — all components use useDispose/useDisposeAll
12. **Extract glow texture factory** to shared lib
13. **Extract Kepler solver** to core/kepler.ts
14. **Simplify SunBeacon.handleClick** — single branch
15. **Use module-level scratch vectors** in useAppStore swap functions

### Phase 4: High-risk structural (needs thorough testing)
16. **Split CameraController useFrame** into named phase handlers
17. **Extract StarDetail layout/color utils** into separate modules
18. **Review WarpParticles module-level state** — geometry/material never disposed (app-lifetime singletons may be intentional)
