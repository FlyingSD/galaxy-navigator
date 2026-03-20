# Performance & Stack Optimization Audit Report

**Date:** 2026-03-20
**Auditor:** Performance Specialist (stability-audit team)
**Scope:** All `.tsx/.ts` files under `src/components/`, `src/core/`, `src/hooks/`, `src/lib/`, `src/stores/`, plus `App.tsx`, `package.json`, `tsconfig.json`
**Excludes:** Earth detail prototype

---

## Executive Summary

The codebase demonstrates strong awareness of GPU performance fundamentals: module-level scratch vectors, floating origin, octree-based star queries, instanced rendering for asteroids, and an LRU TextureManager. However, several CRITICAL and HIGH-severity issues exist that cause measurable frame drops under normal usage. The top three:

1. **ConstellationLines: per-frame geometry rebuild** (~700 line segments recomputed every frame via JS loops, even when camera is stationary)
2. **SceneContent: 8 individual Zustand selectors** causing cascading re-renders of the entire 3D scene tree
3. **`useDisposeAll` called with inline array** in Planet.tsx, triggering dispose+recreate every render

Installed but unused stack (three-mesh-bvh, PerformanceMonitor, AdaptiveDpr) could provide significant wins. The 8.3MB `hyg_stars.json` is parsed synchronously at import time, blocking initial load.

---

## 1. Render Performance Issues

### 1.1 SceneContent — Broad Zustand Selectors (CRITICAL)

**File:** `src/components/SolarSystem.tsx:101-109`

```tsx
function SceneContent() {
  const viewingConstellation = useAppStore((s) => s.viewingConstellation);
  const activeScene = useAppStore((s) => s.activeScene);
  const viewingStar = useAppStore((s) => s.viewingStar);
  const viewingStarGalaxyPos = useAppStore((s) => s.viewingStarGalaxyPos);
  const pendingStarSystem = useAppStore((s) => s.pendingStarSystem);
  const pendingStarGalaxyPos = useAppStore((s) => s.pendingStarGalaxyPos);
  const viewingSpacecraft = useAppStore((s) => s.viewingSpacecraft);
  const showConstellations = useAppStore((s) => s.showConstellations);
```

**Impact:** SceneContent is the root of the entire 3D scene tree. ANY change to any of these 8 store slices re-renders the ENTIRE tree: WorldGroup, SpaceBackdrop (Starfield + Nebulae + StarLabels + StarInteraction + ConstellationLabels + ShootingStars + SunBeacon), GalaxyContent (Sun + 8 Planets + OrbitRings + AsteroidBelt + SpacecraftSprites + Oumuamua), ConstellationLines, WarpParticles, all StarDetail instances. During flight, `activeScene` changes trigger a full cascade.

**Fix:** Split SceneContent into smaller sub-components, each subscribing to only the selectors they need. Or use a single combined selector returning a stable derived object.

### 1.2 GalaxyContent — selectedPlanet Selector Causes Re-render of All Planets (HIGH)

**File:** `src/components/SolarSystem.tsx:56`

```tsx
const selectedPlanetName = useAppStore((s) => s.selectedPlanet?.name);
```

When a planet is selected or deselected, `GalaxyContent` re-renders, causing ALL planets (8 `<Planet>` components + 8 `<OrbitRing>` components + `<AsteroidBelt>`) to re-evaluate their JSX. The planets are NOT wrapped in `React.memo`.

**Fix:** Wrap `Planet` in `React.memo` and move the `selectedPlanetName` check inside each Planet, or remove conditional rendering logic from the parent.

### 1.3 Planet.tsx — useDisposeAll with Inline Array (CRITICAL)

**File:** `src/components/Planet.tsx:342`

```tsx
useDisposeAll([planetGeo, atmosGeo, planetMat, atmosMat, ringGeo, ringMat]);
```

`useDisposeAll` takes the array as its dependency:

```tsx
export function useDisposeAll(resources: (Disposable | null)[]) {
  useEffect(() => {
    return () => { for (const r of resources) r?.dispose(); };
  }, [resources]); // <-- new array ref every render!
```

Every render of Planet creates a NEW array `[...]`, which changes `resources` identity, which triggers the cleanup effect, which **disposes all geometries and materials**, then recreates the effect. This causes GPU resources to be disposed and re-uploaded to the GPU every render cycle.

**Fix:** Use `useMemo` for the array, or switch to individual `useDispose()` calls (as already done for MoonMesh). The CLAUDE.md explicitly warns about this: "useDispose(resource) per resource, NOT useDisposeAll([inline array])".

### 1.4 App.tsx — Multiple Broad Zustand Selectors in Root Component (HIGH)

**File:** `src/App.tsx:45-53`

```tsx
const showOctree = useAppStore((s) => s.showOctree);
const toggleOctree = useAppStore((s) => s.toggleOctree);
const showConstellations = useAppStore((s) => s.showConstellations);
const toggleConstellations = useAppStore((s) => s.toggleConstellations);
const focusedConstellation = useAppStore((s) => s.focusedConstellation);
const viewingConstellation = useAppStore((s) => s.viewingConstellation);
const sceneFading = useAppStore((s) => s.sceneFading);
const activeScene = useAppStore((s) => s.activeScene);
```

App is the root of the DOM tree. Selecting function references (like `toggleOctree`) is a Zustand anti-pattern: function references change every time the store updates, causing App to re-render on EVERY state change. This triggers full DOM re-renders of InfoPanel, POIPanel, StarTooltip, DebugOverlay.

**Fix:** Select only data, not functions. Access functions via `useAppStore.getState()` in callbacks instead. Or use `useShallow` from Zustand for stable reference comparison.

### 1.5 StarLabels / ConstellationLabels — No Memoization or Virtualization (MEDIUM)

**Files:** `src/components/StarLabels.tsx`, `src/components/ConstellationLabels.tsx`

StarLabels renders a `<Billboard><Text>` for every bright star (~50+ items). ConstellationLabels renders ~88 constellation labels. Each `<Text>` component is an SDF text mesh with its own geometry. These are always rendered even when outside the camera frustum (Billboard disables frustum culling).

drei `<Text>` supports batching via `characters` prop, but this isn't used. No LOD or distance-based hiding is applied.

**Fix:** Implement distance-based visibility (hide labels for stars beyond a threshold from camera), or batch text using drei Instances.

### 1.6 StarInteraction — Two Separate useFrame Callbacks (LOW)

**File:** `src/components/StarInteraction.tsx:228, 363`

Two `useFrame` hooks are registered: one for hover detection (throttled to every 3rd frame) and one for pulse animation. The pulse animation runs every frame even when the sprite is hidden.

**Fix:** Merge into a single `useFrame` and skip pulse when `spriteRef.current?.visible === false`.

### 1.7 Satellites.tsx — SPACECRAFT.find() in useFrame (MEDIUM)

**File:** `src/components/Satellites.tsx:655`

```tsx
const data = SPACECRAFT.find((s) => s.nameBg === nameBg);
```

Linear search on every frame for every visible spacecraft. With ~50 spacecraft entries, this is O(N*M) per frame.

**Fix:** Pre-build a `Map<string, SpacecraftData>` at module level (similar to `_planetByName`).

---

## 2. Three.js Performance Issues

### 2.1 ConstellationLines — Per-Frame Geometry Rebuild via JS Loops (CRITICAL)

**File:** `src/components/ConstellationLines.tsx:68-102`

Every frame, ~700 line segment endpoints (4200 float values) are recomputed in JavaScript:
- For each segment: 2 Map lookups, 2 direction computations, 2 normalizations, 6 multiplications
- Then `posAttr.needsUpdate = true` triggers a GPU buffer upload

This runs unconditionally — even when the camera hasn't moved.

**Fix:**
1. Only recompute when `worldOffset` has changed (track previous value)
2. Consider moving projection to a vertex shader: pass star positions as attributes, pass `worldOffset` as a uniform, let GPU do the projection
3. At minimum: dirty-flag check (`worldOffset.distanceToSquared(prevOffset) > epsilon`)

### 2.2 OrbitRing — Per-Frame opacity check for 8 rings (MEDIUM)

**File:** `src/components/OrbitRing.tsx:35-46`

Each of 8 orbit rings has its own `useFrame` computing `worldOffset.length()` and setting opacity. This is 8 separate `useFrame` callbacks doing the same distance calculation.

**Fix:** Compute distance once in a parent, pass opacity via a shared ref or uniform. Or group all orbit rings into a single component with one `useFrame`.

### 2.3 Planet.tsx — keplerPosition Every Frame for 8+ Planets (MEDIUM)

**File:** `src/components/Planet.tsx:354-432`

Each Planet runs its own `useFrame` with Kepler equation solving (10-iteration loop), screen size calculation, moon positioning. With 8 planets and ~22 moons total, this is 8 separate `useFrame` callbacks.

**Fix:** Consider batching planet positioning into a single parent `useFrame` that iterates all planets, reducing callback overhead.

### 2.4 ConstellationDetail — Inline Geometry/Material per Star (MEDIUM)

**File:** `src/components/ConstellationDetail.tsx:252-294`

Each constellation star creates:
- A `<sprite>` with a new `<spriteMaterial>` (inline JSX = new material per star)
- A `<mesh>` with `<circleGeometry>` (inline = new geometry per star)

For a constellation with ~20 stars, this creates ~40 separate draw calls.

**Fix:** Use InstancedMesh for star cores, and a single Points/InstancedMesh for glow sprites.

### 2.5 Earth Cloud Layer — Inline Geometry (LOW)

**File:** `src/components/Planet.tsx:486-489`

```tsx
<sphereGeometry args={[data.radius * 1.01, segments, segments]} />
```

Inline JSX geometry is not memoized — recreated on every render. For Earth only, so low frequency, but violates CLAUDE.md conventions.

**Fix:** Memoize cloud geometry with `useMemo`.

### 2.6 Selection Ring — Inline Geometry/Material (LOW)

**File:** `src/components/Planet.tsx:510-519`

Ring geometry and material are created inline in JSX within a conditional render block. Every time a planet is selected/deselected, these are created/destroyed.

### 2.7 BeltHitzone — setFromPoints Creates New Geometry Data Each Render (MEDIUM, FRAGILE)

**File:** `src/components/AsteroidBelt.tsx:183-199`

`topRingGeo` and `bottomRingGeo` use `new THREE.BufferGeometry().setFromPoints(pts)` inside `useMemo`. The `pts` array creates 129 `new THREE.Vector3()` objects each. This is correctly memoized, but the intermediate allocations are wasteful.

**Fix:** Use a pre-allocated Float32Array and `geo.setAttribute('position', ...)` instead of `setFromPoints`.

### 2.8 Matrix Auto-Update (LOW)

No components explicitly set `matrixAutoUpdate = false` on static objects. The Sun, background spheres, and other non-animated meshes have their matrices recomputed every frame by Three.js even though they never move.

**Fix:** Set `matrixAutoUpdate={false}` on static groups/meshes and call `updateMatrix()` once.

---

## 3. Bundle/Load Performance

### 3.1 hyg_stars.json — Synchronous 8.3MB Parse at Module Load (CRITICAL)

**File:** `src/core/starPositions.ts:4,68-115`

```tsx
import hygData from '../data/hyg_stars.json';
// ...
const entries = hygData as HygEntry[];
for (const entry of entries) { ... octree.insert(...) }
```

At module import time (before React renders anything):
1. Vite bundles the 8.3MB JSON file into the JS bundle
2. The browser parses 119,600 entries
3. A for-loop creates 119,600 `StarPosition` objects
4. Each is inserted into an octree (with potential subdivisions)

This blocks the main thread for hundreds of milliseconds during initial load. No Suspense, no web worker, no lazy loading.

**Fix:**
1. Load `hyg_stars.json` dynamically (lazy import or fetch)
2. Use a binary format (Float32Array) instead of JSON (8x smaller, zero parse overhead)
3. Build the octree in a Web Worker
4. Show a loading screen during initialization

### 3.2 exoplanetHDs.json and hdToSystem.json — Additional Synchronous Imports (HIGH)

**Files:** `src/core/starPositions.ts:5`, `src/components/StarInteraction.tsx:7`

Additional JSON files loaded synchronously at module level.

### 3.3 Constellation Line Data — Module-Level Processing (MEDIUM)

**Files:** `src/components/ConstellationLines.tsx:10-28`, `src/components/ConstellationDetail.tsx:42-60`

Both files iterate the full star catalog at module level to build lookup maps. ConstellationDetail creates `hrToDir` (cloning Vector3 per star with HR number), `hrToStarData`. This runs even if the user never views a constellation.

**Fix:** Lazy-initialize these lookups.

### 3.4 WarpParticles — Module-Level Geometry Creation (LOW)

**File:** `src/components/WarpParticles.tsx:88-111`

`LineSegmentsGeometry`, `LineMaterial`, and all particle data arrays are created at module load time, even if the user never triggers a warp flight.

### 3.5 No Code Splitting for Detail Views (MEDIUM)

StarDetail, ConstellationDetail, SpacecraftDetail could be lazy-loaded with `React.lazy()`. They import heavy dependencies (exoplanetClassifier, noiseTextureGenerator, shaders) that are only needed when visiting those views.

### 3.6 Three.js Tree-Shaking (LOW)

`import * as THREE from 'three'` is used throughout. Modern Three.js supports tree-shaking with named imports. However, the project uses enough Three.js features that the savings may be minimal. Worth measuring.

---

## 4. Underutilized Stack

### 4.1 three-mesh-bvh — NOT Used (HIGH opportunity)

**Package:** `three-mesh-bvh@0.9.9` is installed but completely unused.

**Where it should be used:**
1. **Planet/Moon click detection:** Currently relies on R3F's default raycaster against SphereGeometry. BVH would speed up the raycast hierarchy traversal.
2. **BeltHitzone RingGeometry raycasting:** The invisible ring hit zones use standard raycasting against 64-segment rings.
3. **drei `<Bvh>` wrapper:** Already imported in SolarSystem.tsx and wrapping `GalaxyContent`, but `drei <Bvh>` only helps if BVH is actually configured. Verify it's actually accelerating raycasts.

### 4.2 drei PerformanceMonitor + AdaptiveDpr — NOT Used (HIGH opportunity)

The Canvas already has `dpr={[0.5, 1]}`, but this is static. `<PerformanceMonitor>` + `<AdaptiveDpr>` would dynamically adjust DPR based on actual frame rate, automatically downscaling on weaker GPUs.

```tsx
<PerformanceMonitor onDecline={() => setDpr(0.5)} onIncline={() => setDpr(1)}>
  <AdaptiveDpr pixelated />
</PerformanceMonitor>
```

### 4.3 drei Instances — NOT Used (MEDIUM opportunity)

**Where applicable:**
- ConstellationDetail star sprites (currently individual `<sprite>` per star)
- Selection rings (if multiple objects can be selected)
- Star labels could use instanced text if drei supports it

### 4.4 three-shadertoy-material — NOT Used (LOW)

Installed but unused. Could simplify shader porting from Shadertoy but is not a performance win.

### 4.5 drei `<Preload>` — NOT Used (LOW)

Could preload critical assets (planet textures, asteroid GLBs) to avoid hitches on first view.

### 4.6 Postprocessing Beyond Bloom (LOW)

Only Bloom is used. `<SelectiveBloom>` could reduce the cost by only applying bloom to emissive objects (Sun, stars) rather than the full scene.

---

## 5. Performance Anti-Patterns

### 5.1 setCameraTarget Creates new Vector3 on Every Call (MEDIUM)

**File:** `src/stores/useAppStore.ts:91-96`

```tsx
setCameraTarget: (position, radius) => {
  _scratchVec3.copy(position);
  set({ cameraTarget: { position: _scratchVec3.clone(), radius } });
},
```

Every call creates a new `Vector3` via `.clone()` and a new `{ position, radius }` object. This is called every frame during planet following (Planet.tsx:377). Each call triggers Zustand to notify all subscribers, though the position values haven't meaningfully changed.

**Fix:** Only update if position has actually changed (epsilon check), or store camera target as module-level mutable state (like `worldOffset`) rather than in Zustand.

### 5.2 Planet.tsx — setCameraTarget Called Every Frame While Following (HIGH)

**File:** `src/components/Planet.tsx:373-383`

```tsx
if (followingRef.current) {
  const store = useAppStore.getState();
  if (store.cameraTarget) {
    _worldPos.copy(groupRef.current.position);
    store.setCameraTarget(_worldPos, data.radius); // <-- every frame!
  }
}
```

Zustand `set()` is called 60x/sec while following a planet, even though position changes minimally between frames. Since `setCameraTarget` clones the vector, this creates 60 Vector3 objects/sec and triggers 60 store notifications/sec.

**Fix:** Mutate `cameraTarget.position` directly (it's already a module-level scratch vector pattern) instead of calling `set()`, or add an epsilon check.

### 5.3 ClickableMoon — useFrame for Every Moon (MEDIUM)

**File:** `src/components/Planet.tsx:114-123`

Each `ClickableMoon` runs a `useFrame` checking if it's the currently followed target. With 22 moons, this is 22 extra `useFrame` callbacks, most doing nothing.

**Fix:** Move moon target tracking into the parent Planet's single `useFrame`.

### 5.4 MilkyWayBackground Import — Commented Out But Still in SpaceBackdrop (TRIVIAL)

**File:** `src/components/SpaceBackdrop.tsx:1`

Dead import comment. Not a perf issue, just noise.

### 5.5 Constellation Data Imported from `three-starmap` at Module Level (MEDIUM)

**File:** `src/components/ConstellationLines.tsx:4`

```tsx
import { constelations } from 'three-starmap/src/data/ConstellationLines.js';
```

This imports the entire three-starmap constellation dataset at bundle time. The same import appears in ConstellationDetail.tsx, so it's loaded twice.

### 5.6 new THREE.Vector3/Matrix4/Color in Store Swap Functions (MEDIUM)

**File:** `src/stores/useAppStore.ts:157-163, 203-213`

`swapToConstellation` and `swapToStarSystem` create `new THREE.Vector3()` and `new THREE.Matrix4()` inside the function body. These are called infrequently (on scene swap), so the allocation isn't per-frame, but it violates the project's zero-allocation principle.

### 5.7 starPositions.ts — Module-Level Octree Build During Import (HIGH)

**File:** `src/core/starPositions.ts:70-115`

The octree is built synchronously during module evaluation. With maxDepth=8 and maxObjects=6, inserting 119,600 stars involves thousands of node subdivisions. This is a multi-hundred-millisecond blocking operation.

---

## 6. Critical / High / Medium / Low Summary

### CRITICAL (causes frame drops/hitches)
| # | Issue | File | Section |
|---|-------|------|---------|
| C1 | ConstellationLines per-frame geometry rebuild | ConstellationLines.tsx:68-102 | 2.1 |
| C2 | useDisposeAll with inline array in Planet.tsx | Planet.tsx:342 | 1.3 |
| C3 | hyg_stars.json 8.3MB synchronous parse | starPositions.ts:4,68-115 | 3.1 |

### HIGH (measurable performance impact)
| # | Issue | File | Section |
|---|-------|------|---------|
| H1 | SceneContent 8 Zustand selectors → full tree re-render | SolarSystem.tsx:101-109 | 1.1 |
| H2 | GalaxyContent re-renders all planets on selection | SolarSystem.tsx:56 | 1.2 |
| H3 | App.tsx selects Zustand functions → root re-render cascade | App.tsx:45-53 | 1.4 |
| H4 | setCameraTarget called every frame during planet follow | Planet.tsx:373-383 | 5.2 |
| H5 | exoplanetHDs.json / hdToSystem.json sync imports | starPositions.ts:5, StarInteraction.tsx:7 | 3.2 |
| H6 | three-mesh-bvh installed but unused | package.json | 4.1 |
| H7 | No PerformanceMonitor / AdaptiveDpr | - | 4.2 |
| H8 | Octree built synchronously during import | starPositions.ts:70-115 | 5.7 |

### MEDIUM (smoothness improvement)
| # | Issue | File | Section |
|---|-------|------|---------|
| M1 | StarLabels/ConstellationLabels no distance culling | StarLabels.tsx, ConstellationLabels.tsx | 1.5 |
| M2 | 8 OrbitRing useFrame callbacks | OrbitRing.tsx:35-46 | 2.2 |
| M3 | 8 Planet useFrame callbacks (Kepler) | Planet.tsx:354-432 | 2.3 |
| M4 | ConstellationDetail inline geometry per star | ConstellationDetail.tsx:252-294 | 2.4 |
| M5 | SPACECRAFT.find() in useFrame | Satellites.tsx:655 | 1.7 |
| M6 | 22 ClickableMoon useFrame callbacks | Planet.tsx:114-123 | 5.3 |
| M7 | Module-level constellation data processing | ConstellationLines.tsx:10-28 | 3.3 |
| M8 | No code splitting for detail views | - | 3.5 |
| M9 | setCameraTarget allocates on every call | useAppStore.ts:91-96 | 5.1 |
| M10 | new Vector3/Matrix4 in store swap functions | useAppStore.ts:157-213 | 5.6 |
| M11 | BeltHitzone setFromPoints intermediate Vector3 allocations | AsteroidBelt.tsx:183-199 | 2.7 |

### LOW (micro-optimization)
| # | Issue | File | Section |
|---|-------|------|---------|
| L1 | StarInteraction two useFrame hooks | StarInteraction.tsx:228,363 | 1.6 |
| L2 | Inline cloud geometry (Earth only) | Planet.tsx:486-489 | 2.5 |
| L3 | Inline selection ring geometry | Planet.tsx:510-519 | 2.6 |
| L4 | WarpParticles module-level geometry | WarpParticles.tsx:88-111 | 3.4 |
| L5 | No matrixAutoUpdate=false on static objects | Various | 2.8 |
| L6 | three-shadertoy-material unused | package.json | 4.4 |
| L7 | Three.js `import *` vs tree-shaking | Various | 3.6 |

---

## 7. Fragile Components

Components where optimization risks breaking behavior:

| Component | Why Fragile |
|-----------|-------------|
| **CameraController** | Complex 5-phase state machine (idle/aligning/pausing/flying/following). Any changes to the useFrame logic must preserve all flight phases, ESC behavior, and slot management. |
| **Planet.tsx** | Interleaves orbital positioning, dynamic scaling, gas giant shader updates, and moon positioning in a single useFrame. Splitting requires careful attention to execution order. |
| **StarInteraction** | Octree query + angular comparison + selected/hovered state machine. Frame-skip logic (every 3rd frame) is load-bearing. |
| **SceneContent** | Manages double-buffer star detail slots (viewingStar / pendingStarSystem). Visibility conditions are coupled to activeScene state. Incorrect memoization could hide content. |
| **useDisposeAll** | Fixing the inline array issue in Planet.tsx must ensure all 6 resources are still disposed on unmount. |
| **swapToStarSystem** | Camera positioning, slot management, and state transitions are tightly coupled. Changing to avoid allocations must preserve the warp arrival animation. |

---

## 8. Recommended Optimization Plan (Impact-Ordered)

### Phase 1 — Quick Wins (1-2 days, no refactoring)

1. **Fix Planet.tsx useDisposeAll** (C2) — Replace inline array with `useMemo` array or switch to individual `useDispose()` calls. Immediate fix for per-frame GPU resource churn.

2. **Add dirty flag to ConstellationLines** (C1) — Track `prevWorldOffset`, only recompute when camera has moved more than epsilon. 90%+ of frames will skip the loop.

3. **Fix setCameraTarget frequency** (H4) — Add epsilon check: only call `set()` if position moved > 0.01 units. Eliminates 60 Zustand notifications/sec during follow.

4. **Fix App.tsx Zustand selectors** (H3) — Replace function selectors with `getState()` in callbacks. Prevents root re-renders.

5. **Add PerformanceMonitor + AdaptiveDpr** (H7) — 5 lines of code, automatic DPR scaling on weak GPUs.

### Phase 2 — React Re-render Optimization (2-3 days)

6. **Split SceneContent** (H1) — Extract ConstellationLines gate, WorldGroup contents, star detail slots, and spacecraft detail into separate memoized sub-components.

7. **Wrap Planet in React.memo** (H2) — Prevent 8 planet re-renders when selection changes.

8. **Move camera target mutation out of Zustand** (M9) — Use module-level mutable object (like `worldOffset` pattern) for `cameraTarget.position`, since it changes every frame.

### Phase 3 — Loading Optimization (3-5 days)

9. **Convert hyg_stars.json to binary format** (C3) — Pre-process to Float32Array binary file. Load asynchronously. Build octree in Web Worker. Show loading indicator.

10. **Lazy-load detail view components** (M8) — `React.lazy()` for StarDetail, ConstellationDetail, SpacecraftDetail.

11. **Lazy-initialize constellation lookups** (M7) — Only build `hrToStar`, `hrToDir` maps when first needed.

### Phase 4 — Three.js Optimization (3-5 days)

12. **Move ConstellationLines projection to vertex shader** (C1 complete fix) — Pass star positions as attributes, worldOffset as uniform. GPU handles the projection, eliminating the JS loop entirely.

13. **Batch OrbitRing rendering** (M2) — Single component, single useFrame, single draw call with merged geometry.

14. **Consolidate Planet useFrame** (M3) — Single parent useFrame positions all planets and moons.

15. **Batch ConstellationDetail star rendering** (M4) — InstancedMesh for star glow + core points.

### Phase 5 — Stack Utilization (2-3 days)

16. **Integrate three-mesh-bvh** (H6) — Configure `<Bvh>` properly or use direct BVH API for planet/moon raycasting.

17. **Add distance-based label culling** (M1) — Hide StarLabels and ConstellationLabels beyond a view distance threshold.

18. **Evaluate SelectiveBloom** — Profile whether limiting bloom to emissive objects reduces GPU load.

---

## Appendix: Performance Profile (Estimated)

**Per-frame budget at 60fps:** 16.6ms

| Component | Estimated Cost | Notes |
|-----------|---------------|-------|
| ConstellationLines JS loop | ~2-4ms | 700 segments, Map lookups, sqrt, normalize |
| Star interaction (every 3rd frame) | ~1-2ms | Octree query, candidate loop |
| 8x Planet useFrame (Kepler + scale) | ~0.5-1ms | 10-iter Kepler per planet |
| 22x ClickableMoon useFrame | ~0.2ms | Mostly no-ops |
| 8x OrbitRing useFrame | ~0.1ms | Simple distance check |
| ShootingStars useFrame | ~0.3ms | 10 meteors, vertex update |
| WarpParticles useFrame (during flight) | ~1-2ms | 2300 particles, buffer update |
| SpacecraftSprites useFrame | ~0.3ms | ~35 instances |
| GPU: Bloom pass | ~2-4ms | Full-screen post-processing |
| GPU: 119K star points | ~1-2ms | Single draw call, good |
| GPU: Constellation lines | ~0.5ms | Single draw call |

**Total estimated JS per frame:** ~5-10ms (leaving ~7-12ms for GPU + React overhead)
**Bottleneck:** ConstellationLines + Zustand re-render cascades can push total past 16.6ms on mid-range hardware.
