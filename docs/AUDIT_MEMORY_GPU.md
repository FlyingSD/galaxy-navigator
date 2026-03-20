# Memory & GPU Audit Report

**Date:** 2026-03-20
**Auditor:** memory-specialist
**Scope:** src/components/, src/core/, src/hooks/, src/lib/, src/stores/
**Exclusions:** Earth detail prototype

---

## Executive Summary

The codebase demonstrates strong awareness of GPU resource management: module-level scratch vectors, `useDispose`/`useDisposeAll` hooks, TextureManager with LRU eviction, and explicit cleanup in most `useEffect` returns. However, the audit found **3 critical** and **5 high** priority issues, primarily around:

1. **`useDisposeAll` with inline arrays** — the single most dangerous pattern, causing premature GPU disposal on every re-render in Planet.tsx and Sun.tsx
2. **WebGL context event listeners never removed** — SolarSystem.tsx leaks two listeners per mount
3. **Module-level textures never disposed** — Starfield.tsx `starTexture`, starLUT, and `_defaultNoiseTex` persist forever
4. **ConstellationDetail creates inline JSX geometries/materials** per star — no disposal on unmount

Overall GPU discipline is **above average** for an R3F project. Most issues are isolated and fixable without architectural changes.

---

## Critical Issues

### C-1. `useDisposeAll` with inline array in Planet.tsx — ACTIVE LEAK
**File:** `src/components/Planet.tsx:342`
```tsx
useDisposeAll([planetGeo, atmosGeo, planetMat, atmosMat, ringGeo, ringMat]);
```
**Problem:** `useDisposeAll` depends on `[resources]` (the array reference). Since the array is inline, React creates a new array every render. The `useEffect` cleanup fires, calling `.dispose()` on ALL six GPU resources — then immediately re-creates the effect. This means geometries and materials are disposed and re-uploaded to the GPU every single frame that triggers a re-render (e.g., when `isSelected` changes, or when `planetTexture` loads).

**Impact:** Planets flicker, GPU re-uploads geometry every selection toggle. Under rapid selection/deselection, can exhaust GPU memory from orphaned upload buffers.

**Fix:** Replace with individual `useDispose()` calls (already done correctly for MoonMesh at line 157-158):
```tsx
useDispose(planetGeo);
useDispose(atmosGeo);
useDispose(planetMat);
useDispose(atmosMat);
useDispose(ringGeo);
useDispose(ringMat);
```

---

### C-2. `useDisposeAll` with inline array in Sun.tsx — ACTIVE LEAK
**File:** `src/components/Sun.tsx:40`
```tsx
useDisposeAll([geometry, material]);
```
**Problem:** Same pattern as C-1. Inline array triggers cleanup on every re-render.

**Fix:** Replace with:
```tsx
useDispose(geometry);
useDispose(material);
```

---

### C-3. `useDisposeAll` with inline array in BlackHole.tsx — ACTIVE LEAK
**File:** `src/components/BlackHole.tsx:102`
```tsx
useDisposeAll([sphereGeo, sphereMat, glowGeo, glowMat, diskGeo, diskMat]);
```
**Problem:** Same inline array pattern. BlackHole is mounted/unmounted during star system navigation — six GPU resources disposed/re-created incorrectly.

**Fix:** Replace with six individual `useDispose()` calls.

---

## High Priority

### H-1. WebGL context event listeners never removed — SolarSystem.tsx
**File:** `src/components/SolarSystem.tsx:206-219`
```tsx
const handleCreated = useCallback((state: RootState) => {
  const canvas = state.gl.domElement;
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onRestored);
  // No cleanup — listeners leak
}, []);
```
**Problem:** `onCreated` is called once when Canvas mounts. The listeners are added but never removed. If Canvas remounts (HMR, error boundary recovery), duplicate listeners accumulate.

**Impact:** Minor in production (Canvas rarely remounts), but during development with HMR, listener count grows. Each listener holds a closure over `useAppStore.getState`.

**Fix:** Store refs and clean up in a `useEffect` that depends on the renderer, or use an inner component with `useThree` + `useEffect`.

---

### H-2. Module-level `starTexture` never disposed — Starfield.tsx
**File:** `src/components/Starfield.tsx:15`
```tsx
const starTexture = new THREE.TextureLoader().load('/textures/starParticle.png');
```
**Problem:** This texture is loaded at module import time and never disposed. It persists in GPU memory for the entire application lifetime, even if `Starfield` is unmounted.

**Impact:** ~16KB GPU memory permanently held. Low individual impact, but sets a bad pattern.

**Fix:** Load inside `useMemo` and dispose in cleanup, or accept as intentional singleton (document the decision).

---

### H-3. Module-level `starLUT` and `_defaultNoiseTex` never disposed
**Files:**
- `src/lib/starLUT.ts:69` — `export const starLUT = createStarLUT();` (256x256 RGBA = 256KB GPU)
- `src/components/StarDetail.tsx:50` — `const _defaultNoiseTex = generateNoiseTexture3D(4);` (64 bytes GPU)

**Problem:** Both are module-level singletons created at import time, never disposed. `starLUT` is shared between Sun.tsx and StarDetail.tsx, so disposing it on either unmount would break the other.

**Impact:** 256KB permanently in VRAM. Acceptable as a deliberate optimization — the LUT is shared and always needed. Document as intentional.

---

### H-4. WarpParticles geometry/material at module level — never disposed
**File:** `src/components/WarpParticles.tsx:92-113`
```tsx
const _geo = new LineSegmentsGeometry();
const _mat = new LineMaterial({ ... });
```
**Problem:** Geometry and material are created at module level, never disposed. The `LineSegments2` object created in `useMemo` wraps these but has no cleanup.

**Impact:** ~100KB GPU memory permanently held (2300 line segments x 6 verts x 4 bytes x 2 buffers). Not a growing leak, but never reclaimed.

**Fix:** Move creation inside the component with `useMemo` and add `useEffect` cleanup. Or accept as intentional singleton.

---

### H-5. ConstellationDetail inline JSX geometries — no disposal
**File:** `src/components/ConstellationDetail.tsx:252-276`
```tsx
{data.stars.map((star, i) => (
  <group key={i} position={[star.x, star.y, 0]}>
    <sprite ...>  {/* spriteMaterial created inline */}
    <mesh>
      <circleGeometry args={[spriteSize * 0.08, 12]} />  {/* N geometries */}
      <meshBasicMaterial .../>  {/* N materials */}
    </mesh>
  </group>
))}
```
**Problem:** Each constellation star creates inline `<circleGeometry>` and `<meshBasicMaterial>`. R3F auto-disposes these on unmount, BUT only the JSX-managed ones. The `<spriteMaterial>` referencing `starTexture` is inline JSX with a shared texture — R3F will call `dispose()` on the spriteMaterial which disposes the shared `starTexture` map.

**Impact:** When leaving constellation detail, all N circle geometries + materials are disposed (correct), but the shared `starTexture` may be disposed prematurely if R3F's auto-dispose is aggressive. Medium risk.

**Fix:** Hoist the shared `spriteMaterial` into a `useMemo` with explicit lifecycle control.

---

## Medium Priority

### M-1. `new THREE.Vector3/Matrix4` in Zustand actions — swapToStarSystem
**File:** `src/stores/useAppStore.ts:157-225`
```tsx
const lookDir = new THREE.Vector3(0, 0, -1);
const lookMat = new THREE.Matrix4().lookAt(...);
const nearPos = new THREE.Vector3();
```
**Problem:** `swapToStarSystem` and `swapToConstellation` create new `Vector3` and `Matrix4` objects on every call. These are not in `useFrame` (they're in store actions), so GC pressure is lower, but they could use module-level scratch objects.

**Impact:** ~5 allocations per scene swap. Low frequency (user-initiated), minimal GC pressure.

**Fix:** Use module-level scratch vectors (pattern already established with `_scratchVec3` at line 64).

---

### M-2. StarInteraction loads texture in `useMemo` without TextureManager
**File:** `src/components/StarInteraction.tsx:117`
```tsx
const spriteMat = useMemo(() => {
  const tex = new THREE.TextureLoader().load('/textures/hoveredCircle.png');
  return new THREE.SpriteMaterial({ map: tex, ... });
}, []);
```
**Problem:** Bypasses `TextureManager` LRU cache. If `StarInteraction` unmounts and remounts, the texture is loaded again (not cached). The cleanup at line 129-133 correctly disposes both material and texture.

**Impact:** Duplicate loads on remount. Since `StarInteraction` is always mounted in `SpaceBackdrop`, practical impact is minimal.

**Fix:** Use `useManagedTexture` for consistency, or accept since always-mounted.

---

### M-3. SunBeacon creates CanvasTexture in `useMemo` — manual lifecycle
**File:** `src/components/SunBeacon.tsx:31-55`
Creates a `CanvasTexture` inside `useMemo` with proper disposal at line 57-62. Correct pattern, but the Canvas element itself (`document.createElement('canvas')`) remains in memory until GC collects it (not immediately freed).

**Impact:** 128x128 canvas = ~64KB JS heap. Collected by GC eventually.

**Fix:** No action needed — pattern is correct. The DOM canvas will be GC'd.

---

### M-4. AsteroidBelt `generateBeltParticles` creates 1300 `new THREE.Vector3` + `new THREE.Euler`
**File:** `src/components/AsteroidBelt.tsx:48-50`
```tsx
position: new THREE.Vector3(...),
rotation: new THREE.Euler(...),
```
**Problem:** 800 + 500 = 1300 Vector3 and 1300 Euler objects created at module level. These are used once (to set instance matrices in `useEffect`) and then held in memory forever via `asteroidParticles` / `kuiperParticles` arrays.

**Impact:** ~1300 * 2 * 48 bytes = ~124KB JS heap permanently. Not GPU memory, but bloats JS heap.

**Fix:** Store as plain `[x, y, z]` tuples instead of THREE objects. The `useEffect` that reads them already copies into scratch objects.

---

### M-5. Satellites component: `SPACECRAFT.find()` in useFrame hot loop
**File:** `src/components/Satellites.tsx:655`
```tsx
const data = SPACECRAFT.find((s) => s.nameBg === nameBg);
```
**Problem:** Linear scan of 50+ spacecraft array every frame for each visible spacecraft. Not a memory issue per se, but creates string comparison garbage.

**Impact:** Low — only runs for mounted spacecraft (proximity-gated). ~5-10 iterations per visible craft per frame.

**Fix:** Pre-build a `Map<string, SpacecraftData>` lookup.

---

### M-6. SpacecraftSprites atlas texture loaded via `useLoader` — no explicit disposal
**File:** `src/components/SpacecraftSprites.tsx:31`
```tsx
const atlas = useLoader(THREE.TextureLoader, '/textures/spacecraft/spacecraft-atlas.png');
```
**Problem:** `useLoader` caches internally (R3F/drei). The ShaderMaterial and PlaneGeometry created in `useMemo` (line 33-86) have no `useEffect` cleanup.

**Impact:** ShaderMaterial + PlaneGeometry leak on unmount. Since `SpacecraftSprites` is always mounted in galaxy view, practical impact is minimal.

**Fix:** Add `useEffect` cleanup for `geo` and `mat`.

---

### M-7. StarDetail `new THREE.Vector3/Matrix4` in `useEffect` (camera setup)
**File:** `src/components/StarDetail.tsx:376-386`
```tsx
const lookDir = new THREE.Vector3(...);
const lookMat = new THREE.Matrix4().lookAt(new THREE.Vector3(), lookDir, new THREE.Vector3(0, 1, 0));
```
**Problem:** 4 allocations per system mount. Low frequency but could use module-level scratch.

**Impact:** Negligible — runs once per star system visit.

---

## Low Priority

### L-1. `starColor()` creates `new THREE.Color` on every call
**File:** `src/components/StarDetail.tsx:186`
Returns a new `THREE.Color` object. Called from `useMemo` so this is fine — only runs when star changes.

### L-2. ConstellationDetail `extractConstellationData` allocates heavily
**File:** `src/components/ConstellationDetail.tsx:98-202`
Creates many temporary `THREE.Vector3`, `THREE.Color`, arrays. All inside `useMemo` — runs once per constellation, correctly scoped.

### L-3. Octree holds references to all 119K StarPosition objects
**File:** `src/core/starPositions.ts:114`
The octree and `stars` array both reference the same objects — no duplication. Correct.

### L-4. `useEngagementStore` creates new `Map`/`Set` on every state update
**File:** `src/stores/useEngagementStore.ts:148-151`
Zustand immutability pattern requires new Map/Set copies. Correct but creates GC pressure under rapid engagement tracking.

---

## Fragile Components

### FRAGILE: Planet.tsx — useDisposeAll fix
Replacing `useDisposeAll` (C-1) with individual `useDispose` calls changes when materials are disposed relative to texture loading. The `planetMat` depends on `planetTexture` — when texture loads, `useMemo` creates a new material, and the OLD material must be disposed. With individual `useDispose(planetMat)`, the effect dependency is `[planetMat]`, so the OLD material is disposed when `planetMat` changes. This is **correct** behavior. However, test that ring materials (which depend on `ringTexture`) don't get disposed before the texture loads.

### FRAGILE: WarpParticles.tsx — module-level GPU resources
The `_geo` and `_mat` are shared state between module scope and the React component. Moving them inside the component risks breaking the interleaved buffer access pattern (lines 97-102 extract internal buffers at import time). Fix carefully.

### FRAGILE: StarDetail.tsx — template material cloning
`_starTemplate.clone()` at lines 573, 677 creates new ShaderMaterial instances that share the compiled WebGL program. Disposing the clone is safe (only releases the JS-side material, not the shared program). But if the template itself is ever disposed, all clones break.

### FRAGILE: SunLensFlare.tsx — imperative scene.add
This component adds a mesh directly to the scene (bypassing R3F JSX) per CLAUDE.md instructions. The cleanup correctly does `scene.remove(mesh)` + `geo.dispose()` + `mat.dispose()`. Do NOT convert to JSX — it would re-enable R3F event capture on the fullscreen quad.

---

## Texture Management Review

### TextureManager (src/lib/TextureManager.ts)
- **LRU eviction:** Correct. Evicts only zero-refcount entries when cache exceeds MAX_TEXTURES (40).
- **Release bug:** `release()` only disposes when `refCount <= 0 AND cache.size > MAX_TEXTURES`. This means textures with `refCount=0` stay in cache indefinitely if total count is below 40. This is **correct behavior** — it's a cache, not eager disposal.
- **Thread safety:** N/A (single-threaded JS).
- **disposeAll:** Properly disposes all textures AND the KTX2Loader. Called nowhere in the codebase — should be called on application unmount for completeness.
- **Race condition:** `useManagedTexture` sets `cancelled = true` in cleanup but the `textureManager.release(path)` still runs. If the texture hasn't loaded yet, `release` finds no entry (load is async). When the texture eventually loads, `addToCache` runs but the component is gone — refCount stays at 1 forever. **This is a minor leak for fast unmount/remount cycles.**

### Bypass cases (textures loaded outside TextureManager):
1. `Starfield.tsx:15` — `new THREE.TextureLoader().load(...)` — bypasses cache
2. `StarInteraction.tsx:117` — `new THREE.TextureLoader().load(...)` — bypasses cache
3. `SpacecraftSprites.tsx:31` — `useLoader(THREE.TextureLoader, ...)` — uses R3F's cache, not TextureManager
4. `SunBeacon.tsx:47` — `new THREE.CanvasTexture(canvas)` — procedural, correct
5. `ConstellationDetail.tsx:223` — `new THREE.CanvasTexture(canvas)` — procedural, correct

**Recommendation:** Ensure all file-based texture loads go through `useManagedTexture` for consistent LRU management. Procedural textures (CanvasTexture, DataTexture) are fine outside the manager.

---

## GLB Model Loading Review

### drei `useGLTF` usage:
1. **AsteroidBelt.tsx** — `useGLTF('/models/asteroid.glb')` + `useGLTF('/models/asteroid2.glb')` — extracts `geometry` from `scene.traverse()`, does NOT clone the scene. Uses `instancedMesh` with the geometry directly. **Correct** — geometry is shared, not duplicated.
2. **Oumuamua.tsx** — `useGLTF('/models/oumuamua.glb')` + `<Clone object={scene}>` — drei's `Clone` creates a shallow clone (shares geometry/material, clones Object3D hierarchy). **Correct.**
3. **Satellites.tsx / SpacecraftModel** — `useGLTF(data.model)` + `<Clone object={scene}>` — same pattern. **Correct.**
4. **SpacecraftDetail.tsx** — `useGLTF(data?.model ?? '')` + `<Clone object={gltf.scene}>` — **Correct.**

### `scene.clone()` check:
No instances of `scene.clone()` found. All GLB usage goes through drei's `<Clone>` which is the approved pattern.

### GLB disposal:
drei's `useGLTF` caches models internally. When a component unmounts, the GLB stays in drei's cache (not re-downloaded on remount). There is no `useGLTF.clear()` call anywhere — this is intentional for fast re-navigation.

### Preloading:
```tsx
useGLTF.preload('/models/asteroid.glb');   // AsteroidBelt.tsx:318
useGLTF.preload('/models/asteroid2.glb');  // AsteroidBelt.tsx:319
useGLTF.setDecoderPath('/draco/');         // Oumuamua.tsx:83, Satellites.tsx:11
```
Preloading asteroids is correct (always visible). Spacecraft are loaded on-demand via proximity gate — correct.

---

## Summary of Fixes by Priority

| # | Severity | File | Issue | Effort |
|---|----------|------|-------|--------|
| C-1 | CRITICAL | Planet.tsx:342 | `useDisposeAll` inline array | 5 min |
| C-2 | CRITICAL | Sun.tsx:40 | `useDisposeAll` inline array | 2 min |
| C-3 | CRITICAL | BlackHole.tsx:102 | `useDisposeAll` inline array | 2 min |
| H-1 | HIGH | SolarSystem.tsx:217 | WebGL context listeners not removed | 15 min |
| H-2 | HIGH | Starfield.tsx:15 | Module-level texture never disposed | 10 min |
| H-3 | HIGH | starLUT.ts / StarDetail.tsx | Module-level textures never disposed | Document |
| H-4 | HIGH | WarpParticles.tsx:92 | Module-level geo/mat never disposed | 20 min |
| H-5 | HIGH | ConstellationDetail.tsx:252 | Inline JSX creates N geo/mat | 15 min |
| M-1 | MEDIUM | useAppStore.ts:157 | Allocations in store actions | 10 min |
| M-2 | MEDIUM | StarInteraction.tsx:117 | Bypasses TextureManager | 5 min |
| M-4 | MEDIUM | AsteroidBelt.tsx:48 | 1300 Vector3/Euler objects | 20 min |
| M-5 | MEDIUM | Satellites.tsx:655 | Array.find in useFrame | 5 min |
| M-6 | MEDIUM | SpacecraftSprites.tsx:33 | No dispose for geo/mat | 5 min |

**Estimated total fix time:** ~2 hours for all critical + high items.
