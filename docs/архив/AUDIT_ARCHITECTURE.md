# Architecture & Communication Audit Report

**Date:** 2026-03-20
**Branch:** `earthcloseup`
**Auditor:** architecture-specialist

---

## Executive Summary

The codebase has a well-designed floating-origin camera system and a clean scene-swap architecture. However, several **CRITICAL** issues were identified around module-level mutable shared state that lacks synchronization, a god-component `CameraController` that owns too many responsibilities, race conditions in async scene transitions, and fragile coordination between `useAppStore` state and module-level imperative state in `floatingOrigin.ts`. The store itself is well-structured but has redundant/parallel state fields (`viewingStar` / `pendingStarSystem` double-buffer) that create complex invariants without validation.

**Top findings:**
1. **CRITICAL:** `useDisposeAll` with inline array causes dispose on every re-render (Planet.tsx line 342)
2. **CRITICAL:** Module-level mutable state (`floatingOrigin.ts`, `starHoverState.ts`, `galaxyRefs.ts`) accessed concurrently from store actions and useFrame without synchronization
3. **CRITICAL:** `CameraController` ESC handler and `StarInteraction` ESC handler compete on the same key without coordination
4. **HIGH:** `CameraController` is a 635-line god component with 7+ responsibilities
5. **HIGH:** Scene swap state machine has no validation — invalid transitions silently corrupt state
6. **HIGH:** Star detail double-buffer (`viewingStar` + `pendingStarSystem`) has complex invariants that are easy to violate

---

## Component Tree

```
App.tsx (HTML root)
├── SolarSystem.tsx (Canvas)
│   ├── CameraController (useFrame logic, no render)
│   ├── SceneCompiler (shader pre-compile, no render)
│   ├── <Suspense>
│   │   └── SceneContent
│   │       ├── ConstellationLines (outside WorldGroup, camera-centered)
│   │       ├── WorldGroup (floating origin transform)
│   │       │   ├── SpaceBackdrop
│   │       │   │   ├── Starfield (120K HYG points)
│   │       │   │   ├── Nebulae (drei Environment)
│   │       │   │   ├── StarLabels (Billboard Text)
│   │       │   │   ├── StarInteraction (hover/click, sprite highlight)
│   │       │   │   ├── ConstellationLabels (Billboard Text)
│   │       │   │   ├── ShootingStars (quad mesh)
│   │       │   │   └── SunBeacon (sprite)
│   │       │   ├── <Bvh>
│   │       │   │   └── GalaxyContent
│   │       │   │       ├── Sun (ShaderMaterial)
│   │       │   │       ├── OrbitRing x8 (line geometry)
│   │       │   │       ├── Planet x8 (mesh + MoonMesh + ClickableMoon)
│   │       │   │       ├── AsteroidBelt (InstancedRocks x2 + BeltHitzone x2)
│   │       │   │       ├── SpacecraftSprites (InstancedMesh)
│   │       │   │       └── Oumuamua (GLB Clone)
│   │       │   ├── StarDetail [slot A] (at galaxy position, visible gated)
│   │       │   └── StarDetail [slot B / pending] (double buffer for star-to-star)
│   │       ├── WorldGroup [constellation]
│   │       │   ├── ConstellationDetail (2D projected stars + lines)
│   │       │   └── SunBeacon
│   │       ├── SpacecraftDetail (GLB + OrbitControls + Environment)
│   │       └── WarpParticles (LineSegments2, module-level geo/mat)
│   ├── SunLensFlare (imperative fullscreen quad)
│   └── EffectComposer > Bloom
├── StarTooltip (DOM, rAF loop)
├── DebugOverlay (DOM, interval polling)
├── POIPanel (DOM, navigation)
├── InfoPanel (DOM, planet info)
├── SolarCompass (DOM, UI component)
└── WebGLErrorBoundary (error boundary around Canvas)
```

---

## Data Flow Map

### Store (`useAppStore`) Field Inventory

| Field | Type | Writers | Readers (hook selector) | Readers (getState) |
|-------|------|---------|------------------------|--------------------|
| `selectedPlanet` | `PlanetData \| null` | Planet.onClick, POIPanel, InfoPanel, swapTo* | InfoPanel, Planet, App, SceneContent | CameraController, SunBeacon, AsteroidBelt, Oumuamua, Satellites, POIPanel |
| `cameraTarget` | `{position, radius} \| null` | Planet, ClickableMoon, Oumuamua, Satellites, AsteroidBelt, swapTo* | SceneContent | CameraController, Planet, ClickableMoon, Oumuamua, Satellites |
| `flyTarget` | `FlyTarget \| null` | flyToTarget(), CameraController, swapToStarSystem | SceneContent | CameraController |
| `activeScene` | `CanvasScene` | swapTo* actions | SceneContent, App | CameraController, GalaxyContent, SunLensFlare, StarInteraction, DebugOverlay |
| `viewingStar` | `string \| null` | setViewingStar, swapTo* | SceneContent | CameraController, swapToStarSystem |
| `viewingStarGalaxyPos` | `tuple \| null` | setViewingStar, swapTo* | SceneContent | - |
| `pendingStarSystem` | `string \| null` | setPendingStarSystem, swapTo* | SceneContent, SceneCompiler | CameraController |
| `pendingStarGalaxyPos` | `tuple \| null` | setPendingStarSystem, swapTo* | SceneContent | - |
| `viewingConstellation` | `string \| null` | setViewingConstellation, swapTo* | SceneContent, App, SceneCompiler | CameraController, POIPanel |
| `focusedConstellation` | `string \| null` | setFocusedConstellation, swapTo* | App | CameraController |
| `viewingSpacecraft` | `string \| null` | swapToSpacecraft, swapToGalaxy | SceneContent | - |
| `sceneFading` | `boolean` | setSceneFading, swapTo* | App | - |
| `showOctree` | `boolean` | toggleOctree | GalaxyContent, App | - |
| `showConstellations` | `boolean` | toggleConstellations | SpaceBackdrop, SceneContent, App | - |
| `webglLost` | `boolean` | setWebGLLost | - | - |

### Module-Level Shared Mutable State

| Module | Variable | Writers | Readers | Concern |
|--------|----------|---------|---------|---------|
| `floatingOrigin.ts` | `worldOffset` | CameraController.useFrame, swapToStarSystem, swapToConstellation, swapToGalaxy | WorldGroup, ConstellationLines, OrbitRing, StarInteraction, SunLensFlare, SunBeacon, Satellites, ShootingStars, DebugOverlay | **CRITICAL:** Written from store actions AND useFrame in same frame |
| `floatingOrigin.ts` | `cameraQuat` | CameraController.useFrame, swapToStarSystem, swapToConstellation | SunLensFlare, DebugOverlay | Same as above |
| `floatingOrigin.ts` | `flightState` | CameraController.useFrame | WarpParticles, StarInteraction, DebugOverlay | Write-many-read-many pattern |
| `floatingOrigin.ts` | `dragState` | CameraController events | Planet, StarInteraction, StarLabels, ConstellationLabels, SunBeacon, Oumuamua, AsteroidBelt | Safe — written on main thread events |
| `floatingOrigin.ts` | `loadingGate` | SceneCompiler, CameraController | CameraController | Flag without versioning |
| `starHoverState.ts` | `starHoverState` | StarInteraction.useFrame, StarInteraction events | StarTooltip.rAF | Version counter is good |
| `galaxyRefs.ts` | `galaxyUniforms` | CameraController (implicit via shader) | Starfield shader | Safe — uniform ref |
| `worldGroupRef.ts` | `_worldGroup` | WorldGroup | (unused currently) | Unused code |

---

## Store Analysis

### Positive patterns:
- `getState()` consistently used in useFrame (no hook selectors in render loops)
- Actions are well-separated (selectPlanet, setCameraTarget, setFlyTarget, etc.)
- Scene swap actions batch multiple field updates in a single `set()` call
- Scratch vector `_scratchVec3` avoids allocations in `setCameraTarget`

### Issues:

**1. Double-buffer complexity without invariant enforcement (HIGH)**
The `viewingStar`/`pendingStarSystem` double-buffer pattern for star-to-star hops is clever but has complex invariants:
- Only one of the two should match `activeScene.systemId` at a time
- The "inactive" slot is used for pre-mounting
- `swapToStarSystem` has a 15-line conditional to figure out which slot to use

There is no validation that these invariants hold. A missed code path could leave both slots pointing to the same system, or neither matching the active scene.

**2. `swapToStarSystem` allocates `new THREE.Vector3/Matrix4` (MEDIUM)**
Lines 157-213 in `useAppStore.ts` create `new THREE.Vector3()` and `new THREE.Matrix4()` inside a store action. These are called infrequently (only on scene swap), so it's not a performance issue, but it violates the project's own rule about allocations.

**3. `swapToGalaxy` clears too much state simultaneously (MEDIUM)**
`swapToGalaxy()` sets 8 fields to null/false in one `set()`. If any consumer reads partial state between React renders, it could see inconsistent combinations. Zustand batches within `set()`, so this is safe for React selectors, but `getState()` callers in useFrame could theoretically see intermediate state if a store action runs mid-frame.

---

## Component Communication Patterns

### Pattern 1: Store-mediated (React-safe)
`Planet.onClick` -> `selectPlanet(data)` -> `InfoPanel` reads `selectedPlanet`
Clean, unidirectional. Used for most UI interactions.

### Pattern 2: Module-level imperative (bypasses React)
`CameraController.useFrame` writes `worldOffset` -> `WorldGroup.useFrame` reads `worldOffset`
Fast, zero-render, but creates invisible dependencies. Changes to write order break things silently.

### Pattern 3: Hybrid store + imperative
`swapToStarSystem` writes BOTH store fields AND `worldOffset`/`cameraQuat` in the same call.
This is the most fragile pattern — the store update triggers React re-renders while the imperative state is already changed.

### Pattern 4: Event-based (DOM)
`CameraController` registers DOM events on canvas. `StarInteraction` also registers DOM events on canvas.
**Both register `keydown` for ESC** — potential conflict (see Critical Issues).

---

## Interaction Flow Traces

### Flow 1: Click Planet
```
1. Planet.tsx onClick handler
2. dragState.distance check (abort if drag)
3. e.stopPropagation() (prevents Bvh/other handlers)
4. useAppStore.selectPlanet(data) — sets selectedPlanet
5. useAppStore.setCameraTarget(worldPos, radius) — sets cameraTarget
6. followingRef.current = true
7. [Next frame] CameraController.useFrame detects cameraTarget !== null
8. followInitialized becomes true
9. CameraController computes spherical orbit position
10. worldOffset lerps to orbit position
11. cameraQuat slerps to look-at planet
12. [React] InfoPanel re-renders with planet data
```

### Flow 2: Click Star (double-click to fly)
```
1. StarInteraction.onPointerUp — single click selects star
2. starHoverState.selected = star
3. StarTooltip.rAF detects version change → shows info
4. [User double-clicks]
5. StarInteraction.onDblClick
6. flyToStar() — computes systemId from HR_TO_SYSTEM or creates solo system
7. flyToTarget({ position, lookAt, systemId, galaxyPosition })
8. useAppStore.setFlyTarget(target)
9. [Next frame] CameraController.useFrame detects flyTarget
10. Pre-mount: store.setViewingStar(systemId, gp) → SceneContent renders StarDetail(visible=false)
11. SceneCompiler.useEffect → gl.compileAsync(scene, camera)
12. loadingGate.ready = true
13. CameraController enters 'aligning' → 'pausing' → 'flying'
14. At swapFrac: store.swapToStarSystem(systemId, gp)
15. worldOffset jumps to star galaxy position
16. cameraState → 'idle'
```

### Flow 3: ESC key
```
1. CameraController.onKeyDown fires first (registered on window)
2. Priority 1: Cancel flight (if flying/aligning/pausing)
3. Priority 2: Release planet follow (clear selectedPlanet + cameraTarget)
4. Priority 3: Clear focusedConstellation
5. Priority 4: Exit detail view (swapToGalaxy)
6. e.stopImmediatePropagation() if handled

BUT: StarInteraction also registers keydown on window for ESC
→ Both fire. CameraController uses stopImmediatePropagation,
   but only AFTER it handles the event. If CameraController doesn't
   handle it (e.g., no flight, no planet, no constellation), StarInteraction
   still gets the event and clears starHoverState.selected.
```

### Flow 4: Scene Transition (Galaxy → Star System)
```
1. flyToTarget with systemId triggers pre-mount
2. SceneContent renders StarDetail in slot A (visible=false)
3. SceneCompiler compiles shaders
4. loadingGate.ready = true
5. CameraController flies camera
6. At swapFrac: swapToStarSystem()
   - Saves galaxy camera (if not already saved)
   - Sets worldOffset to near star galaxy position
   - Sets cameraQuat to look at star
   - Computes flyTarget for approach phase
   - Sets activeScene to star-detail
7. SceneContent re-renders: StarDetail slot A becomes visible
8. GalaxyContent.useFrame hides solar system (activeScene !== 'galaxy')
9. CameraController picks up approach flyTarget → deceleration flight
```

---

## Critical Issues

### CRIT-1: `useDisposeAll` with inline array in Planet.tsx

**File:** `src/components/Planet.tsx:342`
```tsx
useDisposeAll([planetGeo, atmosGeo, planetMat, atmosMat, ringGeo, ringMat]);
```

The inline array `[...]` creates a new reference every render. `useDisposeAll` has `[resources]` as its dependency, so the cleanup function runs **every render**, disposing all GPU resources and immediately re-creating them. This causes visible flicker and GPU churn.

**Impact:** GPU resources disposed and re-allocated every render frame for all 8 planets.
**Fix:** Either use individual `useDispose()` calls (as done for MoonMesh), or memoize the array with `useMemo`.

### CRIT-2: Concurrent write to `worldOffset` from store action and useFrame

**Files:** `src/stores/useAppStore.ts` (swapToStarSystem, swapToConstellation, swapToGalaxy), `src/components/CameraController.tsx` (useFrame)

Store actions like `swapToStarSystem()` directly write `worldOffset.set(...)`. These store actions can be triggered by React event handlers (e.g., button click) which execute synchronously. If the click happens during the frame loop:

1. useFrame reads worldOffset at position A
2. Click event fires → swapToStarSystem writes worldOffset to position B
3. useFrame continues with stale position A in some scratch vectors but position B in worldOffset
4. Result: one frame of visual glitch or incorrect camera math

**Impact:** Rare visual glitch during scene transitions. Hard to reproduce but possible.
**Fix:** Store actions should set a "pending swap" flag; CameraController should read and apply the swap at the start of useFrame.

### CRIT-3: Competing ESC handlers between CameraController and StarInteraction

**Files:** `src/components/CameraController.tsx:199-246`, `src/components/StarInteraction.tsx:203-208`

Both components register `window.addEventListener('keydown', ...)` for ESC. CameraController calls `e.stopImmediatePropagation()` when it handles the event, but:

1. Registration order is non-deterministic (depends on mount order in useEffect)
2. If StarInteraction's handler fires first, it clears `starHoverState.selected` even when CameraController should handle the ESC (e.g., canceling a flight)
3. If CameraController doesn't handle ESC (falls through all priorities), StarInteraction still runs — which is correct, but the priority ordering is fragile

**Impact:** ESC may clear star selection when it should cancel a flight, or vice versa.
**Fix:** Use a single ESC handler (in CameraController) that also handles star deselection as a final priority.

---

## High Priority

### HIGH-1: CameraController is a god component (635 lines, 7+ responsibilities)

**File:** `src/components/CameraController.tsx`

Responsibilities mixed into a single component:
1. Mouse drag rotation
2. Scroll-to-fly (free camera)
3. Scroll-to-zoom (planet follow)
4. WASD movement
5. Q/E roll
6. Flight animation (align → pause → fly → swap)
7. Planet orbit follow
8. ESC handler (flight cancel, planet release, constellation clear, scene exit)
9. Warp intensity control
10. Pre-mount and shader compilation coordination

**Impact:** Any change to one behavior risks breaking others. Difficult to test in isolation.
**Suggestion:** Extract into focused hooks: `useFreeFlight`, `useFlightAnimation`, `usePlanetFollow`, `useInputHandlers`.

### HIGH-2: Scene swap state machine has no formal validation

**Files:** `src/stores/useAppStore.ts` (swap actions)

The scene system supports 4 states: `galaxy`, `star-detail`, `constellation-detail`, `spacecraft-detail`. Transitions are encoded implicitly in the swap actions, but there is no validation of:
- Whether a transition is valid (e.g., star-detail → constellation-detail directly)
- Whether prerequisite state is set (e.g., `viewingStar` must be set before `activeScene.type === 'star-detail'`)
- Whether cleanup of the previous scene is complete

Example: `swapToSpacecraft` can be called from any scene, but it doesn't check if a flight is in progress. If called mid-flight, `CameraController` has a stale `flyTarget` pointing to the old destination.

**Impact:** Edge cases in rapid navigation (clicking POI panel items quickly) could leave the app in an inconsistent state.
**Suggestion:** Add a state machine validator that asserts valid transitions and logs/blocks invalid ones.

### HIGH-3: `loadingGate` is a boolean flag without versioning

**File:** `src/core/floatingOrigin.ts:83-85`, `src/components/SolarSystem.tsx:191`

`loadingGate.ready` is set to `false` by SceneCompiler and `true` by the async compile callback. CameraController reads it in useFrame. Problems:
1. If two scenes mount rapidly, the second mount sets `ready = false` but the first compile callback sets `ready = true` — CameraController continues with the wrong (first) scene compiled
2. The 3-second safety timeout in CameraController (line 401-405) force-sets `ready = true` — this masks the real issue instead of surfacing it
3. `loadingGate` has no scene ID — it doesn't know WHICH scene it's gating

**Impact:** Rapid scene switching could show uncompiled shaders (white flash).
**Fix:** Add a version counter or scene ID to `loadingGate`.

### HIGH-4: `Satellite` component uses `SPACECRAFT.find()` in useFrame

**File:** `src/components/Satellites.tsx:655`

Inside the useFrame loop that runs every frame, `SPACECRAFT.find((s) => s.nameBg === nameBg)` does a linear search through 50+ spacecraft entries per visible spacecraft. With 10+ visible spacecraft, that's 500+ string comparisons per frame.

**Impact:** Unnecessary CPU work in the hot path.
**Fix:** Pre-build a `Map<string, SpacecraftData>` lookup.

---

## Medium Priority

### MED-1: `SceneContent` reads 7 store fields via individual selectors

**File:** `src/components/SolarSystem.tsx:102-109`

```tsx
const viewingConstellation = useAppStore((s) => s.viewingConstellation);
const activeScene = useAppStore((s) => s.activeScene);
const viewingStar = useAppStore((s) => s.viewingStar);
// ... 4 more
```

Each selector creates a separate subscription. When `swapToStarSystem` updates 6+ fields in one `set()`, SceneContent re-renders up to 7 times in a single batch. Zustand batches within React 18+ automatic batching, so this is mitigated, but the intention would be clearer with a single shallow selector.

**Impact:** Code clarity; potential extra re-renders in edge cases.

### MED-2: Duplicate Bulgarian constellation names

**Files:** `src/components/ConstellationDetail.tsx:63-91`, `src/App.tsx:14-42`

The `NAMES_BG` record mapping constellation abbreviations to Bulgarian names is defined identically in both files. This violates DRY and risks divergence if one is updated but not the other.

**Impact:** Maintenance burden; potential UI inconsistency.
**Fix:** Move to `src/data/constellationNames.ts` (which already exists and has similar data).

### MED-3: `StarDetail` creates glow texture per mount

**File:** `src/components/StarDetail.tsx:285`

```tsx
const glowTexture = useMemo(() => createGlowTexture(), []);
```

Every time `StarDetail` mounts (which happens on every star visit), a new 128x128 canvas texture is created. Since star-to-star hops use the double-buffer pattern, two glow textures exist simultaneously.

**Impact:** Minor VRAM waste (small textures), but the pattern should use a shared module-level texture.

### MED-4: `ConstellationDetail` creates per-star sprites in JSX

**File:** `src/components/ConstellationDetail.tsx:252-295`

Each star in the constellation pattern creates:
- A `<group>` wrapper
- A `<sprite>` with `<spriteMaterial>`
- A `<mesh>` with `<circleGeometry>` and `<meshBasicMaterial>`
- Optionally a `<Billboard>` with `<Text>`

For a 15-star constellation, that's ~60 Three.js objects created in JSX. This prevents batching and creates many draw calls.

**Impact:** Acceptable for small constellations, but could cause frame drops for large ones (50+ stars).

### MED-5: `useManagedTexture` calls `textureManager.touch()` during render

**File:** `src/hooks/useTexture.ts:35-37`

```tsx
if (path) {
  textureManager.touch(path);
}
```

This runs during the render phase (not in useEffect), which is a side effect during render. In React Strict Mode or concurrent rendering, this could execute multiple times.

**Impact:** Minor — `touch()` is idempotent (just updates LRU order), but it's a React anti-pattern.

### MED-6: No error boundary inside Canvas

**File:** `src/components/SolarSystem.tsx:231-238`

`WebGLErrorBoundary` wraps `SolarSystem` (the Canvas), but there is no error boundary INSIDE the Canvas for individual 3D components. If `StarDetail` throws during render, the entire Canvas unmounts — losing all GPU state, starfield, solar system, everything.

**Impact:** A single component error destroys the entire 3D scene.
**Fix:** Add error boundaries around `StarDetail`, `SpacecraftDetail`, and `ConstellationDetail`.

---

## Low Priority

### LOW-1: `scaleConstants.ts` exports are unused by main components

**File:** `src/core/scaleConstants.ts`

Exports `WORLD_SCALE`, `HALF_SIZE`, `LINE_RADIUS`, `AMBIENT_SHELL_RADIUS`, `MAX_CAMERA_DIST`, `CANVAS_FAR`, `CANVAS_NEAR` — but the main components use hardcoded values or values from `starPositions.ts` instead. Only `constellationNames.ts` imports `LINE_RADIUS` (as `CONSTELLATION_SKY_RADIUS`).

**Impact:** Dead code confusion. New developers might use these constants thinking they're authoritative.

### LOW-2: `worldGroupRef.ts` is unused

**File:** `src/core/worldGroupRef.ts`

`setWorldGroupRef` and `getWorldGroupRef` are exported but never called anywhere in the codebase.

**Impact:** Dead code.

### LOW-3: `useEngagementStore` is defined but never integrated

**File:** `src/stores/useEngagementStore.ts`

A complete engagement tracking + quiz system is implemented but never imported by any component. No tracking calls are made from Planet, StarDetail, ConstellationDetail, etc.

**Impact:** 330 lines of unused code.

### LOW-4: `Satellite.tsx` and `Satellites.tsx` naming confusion

**File:** `src/components/Satellite.tsx` exists alongside `src/components/Satellites.tsx`

Two files with near-identical names. `Satellite.tsx` appears to be an older/unused version while `Satellites.tsx` is the active one.

**Impact:** Developer confusion.

---

## Fragile Components

### 1. CameraController (FRAGILE)
**Risk:** Any change to flight phases, ESC handling, or planet follow can break the entire navigation system. The component manages a state machine (`cameraState` ref) with 6 states and complex transitions between them. The state machine has no formal definition — transitions are encoded as nested if/else blocks.

### 2. SceneContent in SolarSystem.tsx (FRAGILE)
**Risk:** The conditional rendering logic for star-detail slots, constellation detail, and spacecraft detail is deeply coupled to the store's double-buffer pattern. Adding a new scene type requires changes in SceneContent, swapTo* actions, CameraController ESC handler, and App.tsx.

### 3. swapToStarSystem store action (FRAGILE)
**Risk:** The most complex store action (45 lines). It writes module-level state (worldOffset, cameraQuat), computes positions using `lastFlightDirection`, manages the double-buffer slot system, and sets 7+ store fields. A bug here affects all star navigation.

### 4. StarInteraction (FRAGILE)
**Risk:** Owns hover detection (octree queries), click handling (select/deselect), double-click (fly-to), and dynamic system creation (`getOrCreateSoloSystem`). The `getOrCreateSoloSystem` function has a side effect (`registerDynamicSystem`) that permanently mutates the exoplanet loader's cache.

### 5. Planet.tsx (FRAGILE due to CRIT-1)
**Risk:** The `useDisposeAll` inline array bug means every Planet instance is continuously disposing and re-creating GPU resources. Fixing this bug will change render behavior, which may expose other issues that were masked by the constant re-creation.
