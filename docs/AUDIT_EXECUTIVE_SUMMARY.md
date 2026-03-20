# Executive Audit Summary — Solar System Explorer

**Date:** 2026-03-20
**Team:** stability-audit (4 specialists)
**Scope:** All `src/` except Earth detail prototype
**Goal:** Stability improvements only — no visual/functional changes

---

## Cross-Validated Findings (multiple agents independently flagged)

Issues confirmed by 2+ agents carry highest confidence.

| #      | Issue                                                           | Agents              | Severity     | Effort  |
| ------ | --------------------------------------------------------------- | ------------------- | ------------ | ------- |
| **1**  | `useDisposeAll` inline array — Planet.tsx:342                   | ALL 4               | **CRITICAL** | 5 min   |
| **2**  | `useDisposeAll` inline array — Sun.tsx:40                       | memory, arch        | **CRITICAL** | 2 min   |
| **3**  | `useDisposeAll` inline array — BlackHole.tsx:102                | memory, arch        | **CRITICAL** | 2 min   |
| **4**  | ConstellationLines per-frame geometry rebuild (~700 segments)   | perf, memory        | **CRITICAL** | 30 min  |
| **5**  | hyg_stars.json 8.3MB synchronous parse at import                | perf                | **CRITICAL** | 2-4 hrs |
| **6**  | SceneContent 8 Zustand selectors → full 3D tree re-render       | perf, arch          | **HIGH**     | 1 hr    |
| **7**  | App.tsx selects Zustand functions → root DOM re-render          | perf                | **HIGH**     | 15 min  |
| **8**  | CameraController god component (635 lines, 7+ responsibilities) | arch, quality, perf | **HIGH**     | 4-6 hrs |
| **9**  | Competing ESC handlers (CameraController vs StarInteraction)    | arch                | **HIGH**     | 30 min  |
| **10** | setCameraTarget called 60x/sec during planet follow             | perf                | **HIGH**     | 15 min  |
| **11** | SPACECRAFT.find() linear search in useFrame                     | ALL 4               | **HIGH**     | 5 min   |
| **12** | bvToTemperature duplicated 4x with subtle differences           | quality             | **HIGH**     | 15 min  |
| **13** | Fly-to-star pattern copy-pasted 3x                              | quality             | **HIGH**     | 15 min  |
| **14** | WebGL context listeners never removed                           | memory              | **HIGH**     | 15 min  |
| **15** | No PerformanceMonitor / AdaptiveDpr                             | perf                | **HIGH**     | 5 min   |

---

## Top 10 Critical Issues — Recommended Fix Order

### 1. `useDisposeAll` with inline array (CRITICAL × 3 files)

**Files:** `Planet.tsx:342`, `Sun.tsx:40`, `BlackHole.tsx:102`
**What:** Inline `[...]` array creates new ref every render → useEffect cleanup fires → **GPU resources disposed and re-uploaded every frame**.
**Impact:** 8 planets × 6 resources = 48 GPU dispose/upload cycles per render. Potential VRAM exhaustion under rapid selection toggling.
**Fix:** Replace with individual `useDispose()` calls (pattern already correct in MoonMesh).
**Effort:** 10 minutes total.
**Risk:** LOW — MoonMesh already uses the correct pattern.

### 2. ConstellationLines per-frame geometry rebuild (CRITICAL)

**File:** `ConstellationLines.tsx:68-102`
**What:** ~700 line segment endpoints recomputed in JS every frame + GPU buffer upload, even when camera hasn't moved.
**Impact:** ~2-4ms/frame wasted. On mid-range hardware, this alone can push past 16.6ms budget.
**Fix (quick):** Dirty flag — only recompute when `worldOffset` changed. Fix (complete): move projection to vertex shader.
**Effort:** 30 min (dirty flag) or 3-5 hrs (shader).
**Risk:** MEDIUM — must match Starfield coordinate system exactly.
**FRAGILE** ⚠️

### 3. SceneContent broad Zustand selectors (HIGH → CRITICAL impact)

**File:** `SolarSystem.tsx:101-109`
**What:** 8 individual selectors on the root of the entire 3D scene tree. ANY store change re-renders everything.
**Impact:** Full scene cascade during flight, planet selection, scene swap.
**Fix:** Split into focused sub-components or use single shallow selector.
**Effort:** 1-2 hours.
**Risk:** MEDIUM — visibility conditions coupled to double-buffer slots.
**FRAGILE** ⚠️

### 4. App.tsx Zustand function selectors (HIGH)

**File:** `App.tsx:45-53`
**What:** Selecting `toggleOctree`, `toggleConstellations` (functions) re-renders App on every store update.
**Impact:** Root DOM re-render cascade (InfoPanel, POIPanel, StarTooltip, DebugOverlay).
**Fix:** Use `getState()` in callbacks or `useShallow`.
**Effort:** 15 minutes.
**Risk:** LOW.

### 5. setCameraTarget every-frame store notification (HIGH)

**File:** `Planet.tsx:373-383`, `useAppStore.ts:91-96`
**What:** `setCameraTarget()` called 60x/sec during planet follow. Each call: `Vector3.clone()` + `Zustand set()` → notifies all subscribers.
**Impact:** 60 allocations + 60 store notifications per second during follow.
**Fix:** Epsilon check or move to module-level mutable state.
**Effort:** 15 minutes.
**Risk:** LOW.

### 6. Competing ESC handlers (HIGH)

**Files:** `CameraController.tsx:199-246`, `StarInteraction.tsx:203-208`
**What:** Both register `window.keydown` for ESC. Registration order depends on mount order. StarInteraction may clear star selection when CameraController should handle ESC.
**Impact:** ESC behavior is unpredictable.
**Fix:** Single ESC handler in CameraController with star deselection as final priority.
**Effort:** 30 minutes.
**Risk:** MEDIUM — ESC priority chain must be tested thoroughly.

### 7. SPACECRAFT.find() in useFrame (HIGH)

**File:** `Satellites.tsx:655`
**What:** Linear search through 50+ entries per visible spacecraft per frame.
**Fix:** Pre-build `Map<string, SpacecraftData>`.
**Effort:** 5 minutes.
**Risk:** LOW.

### 8. bvToTemperature duplicated 4x (HIGH)

**Files:** `Starfield.tsx:10`, `ConstellationDetail.tsx:8`, `StarDetail.tsx:170`, `WarpParticles.tsx:11`
**What:** Identical formula in 4 files, but canonical version in `stellarPhysics.ts` adds clamping. Different behavior for extreme B-V values.
**Fix:** All imports from `stellarPhysics.ts`.
**Effort:** 15 minutes.
**Risk:** LOW.

### 9. WebGL context listeners leak (HIGH)

**File:** `SolarSystem.tsx:206-219`
**What:** `webglcontextlost`/`webglcontextrestored` listeners added but never removed. Duplicates on HMR remount.
**Fix:** Use `useEffect` with proper cleanup.
**Effort:** 15 minutes.
**Risk:** LOW.

### 10. No PerformanceMonitor / AdaptiveDpr (HIGH opportunity)

**File:** `SolarSystem.tsx` Canvas
**What:** Canvas has `dpr={[0.5, 1]}` but it's static. No auto-adjustment for weak GPUs.
**Fix:** Add `<PerformanceMonitor>` + `<AdaptiveDpr>` (5 lines).
**Effort:** 5 minutes.
**Risk:** LOW.

---

## Fragile Components — Handle With Care

| Component                             | Why Fragile                                                                                                                                  | Risk Level    |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| **CameraController.tsx**              | 635-line god component, 5-phase flight state machine, ~15 mutable refs with complex interdependencies. Any change risks breaking navigation. | **VERY HIGH** |
| **SceneContent** (SolarSystem.tsx)    | Double-buffer star detail slots, visibility conditions coupled to activeScene state. Wrong memoization hides content.                        | **HIGH**      |
| **swapToStarSystem** (useAppStore.ts) | 45-line action writing both store fields AND module-level state. Camera positioning, slot management, warp arrival.                          | **HIGH**      |
| **ConstellationLines.tsx**            | Per-frame projection must match Starfield coordinate system exactly. Dirty flag must not skip needed updates.                                | **HIGH**      |
| **StarInteraction.tsx**               | Octree + angular threshold + size filter tuned empirically. Shader constants must match `star.vert.glsl`.                                    | **MEDIUM**    |
| **Planet.tsx** (post-fix)             | Fixing useDisposeAll may expose issues masked by constant re-creation. Test thoroughly after fix.                                            | **MEDIUM**    |
| **floatingOrigin.ts**                 | Mutable state written by both CameraController.useFrame and store actions. Safe only because JS is single-threaded.                          | **MEDIUM**    |

---

## Dead Code to Remove

| File                               | What                                                              | Confidence         |
| ---------------------------------- | ----------------------------------------------------------------- | ------------------ |
| `src/lib/starColors.ts`            | `bvToRgb()` — entire file unused, codebase uses specrend pipeline | Verify with `knip` |
| `src/core/worldGroupRef.ts`        | `setWorldGroupRef/getWorldGroupRef` — never called                | HIGH               |
| `src/stores/useEngagementStore.ts` | 330 lines, never imported by any component                        | HIGH               |
| `src/components/NebulaEffect.tsx`  | Import commented out in SolarSystem.tsx                           | HIGH               |
| `src/core/scaleConstants.ts`       | Most exports unused by main components                            | Verify with `knip` |
| `StarLabels.handleClick`           | No-op handler bound to every label                                | HIGH               |
| `galaxyUniforms.u_cameraPosition`  | Declared but never written                                        | HIGH               |

---

## Duplicate Code to Consolidate

| Pattern                       | Files                                                       | Shared Utility Location                 |
| ----------------------------- | ----------------------------------------------------------- | --------------------------------------- |
| `bvToTemperature()`           | 4 files                                                     | `src/lib/stellarPhysics.ts` (canonical) |
| Fly-to-star offset            | StarInteraction, POIPanel ×2                                | `src/core/flyTo.ts`                     |
| Glow texture (128×128 canvas) | ConstellationDetail, StarDetail                             | `src/lib/createGlowTexture.ts`          |
| Kepler equation solver        | Planet.tsx, Oumuamua.tsx                                    | `src/core/kepler.ts`                    |
| Parent body orbit position    | Satellites.tsx, SpacecraftSprites.tsx                       | Export from Satellites or `core/`       |
| Bulgarian constellation names | ConstellationDetail, constellationNames.ts                  | Import from `constellationNames.ts`     |
| HR-to-position Map            | ConstellationLines, ConstellationDetail, constellationNames | Export from `starPositions.ts`          |
| Cursor management             | 8+ files                                                    | `src/lib/setCursor.ts` (low priority)   |

---

## Underutilized Stack

| Library/Feature             | Status            | Recommendation                                              |
| --------------------------- | ----------------- | ----------------------------------------------------------- |
| `three-mesh-bvh`            | Installed, unused | Integrate for planet/moon raycast acceleration              |
| drei `<PerformanceMonitor>` | Not used          | Add for auto-DPR scaling                                    |
| drei `<AdaptiveDpr>`        | Not used          | Add alongside PerformanceMonitor                            |
| drei `<Instances>`          | Not used          | Use for ConstellationDetail star sprites                    |
| `three-shadertoy-material`  | Installed, unused | Low priority — evaluate or remove                           |
| `React.lazy()`              | Not used          | Lazy-load StarDetail, ConstellationDetail, SpacecraftDetail |
| Selective Bloom             | Not used          | Evaluate vs full-scene Bloom cost                           |

---

## Phased Fix Plan

### Phase 1 — Immediate (< 1 day, zero risk) ✅ DONE

- [x] Fix `useDisposeAll` inline array in Planet.tsx, Sun.tsx, BlackHole.tsx → `useDispose()` per resource
- [ ] Pre-build `SPACECRAFT` Map in Satellites.tsx (uncommitted code — do when integrating)
- [x] Add epsilon check to `setCameraTarget`
- [x] Fix App.tsx Zustand function selectors
- [x] Add `<PerformanceMonitor>` + `<AdaptiveDpr>`
- [x] Deduplicate `bvToTemperature` → all import from `stellarPhysics.ts`
- [ ] Extract fly-to-star helper to `core/flyTo.ts` (deferred — low impact)
- [x] Remove StarLabels no-op click handler
- [x] Fix WebGL context listener cleanup

### Phase 2 — Low risk (1-2 days) — PARTIAL

- [x] Add dirty flag to ConstellationLines (skip when camera hasn't moved)
- [x] Import `CONSTELLATION_NAMES_BG` instead of redeclaring (App.tsx, ConstellationDetail, starViewpoint)
- [x] Import `BRIGHT_NAMES_BG` instead of redeclaring (starViewpoint)
- [ ] Export `hrToPosition` from `starPositions.ts` — TODO LATER
- [ ] Move `SPACECRAFT` data array to `src/data/spacecraft.ts` (uncommitted code)
- [x] Delete confirmed dead code (starColors.ts, NebulaEffect.tsx) — worldGroupRef.ts kept for Earth
- [ ] Extract shared `createGlowTexture` — TODO LATER
- [ ] Extract shared Kepler solver to `core/kepler.ts` — TODO LATER (both work fine)
- [ ] Standardize dispose patterns across all components — TODO LATER
- [ ] Use module-level scratch vectors in useAppStore swap functions — SKIPPED (minimal impact)

### Phase 3 — Medium risk (2-3 days, needs testing) ✅ DONE

- [x] Split SceneContent into focused sub-components (ConstellationLinesGate, ConstellationViewGate, SpacecraftViewGate)
- [x] Wrap Planet in `React.memo`
- [x] Fix ESC priority — CameraController uses capture phase, always runs first. Flight cancel blocks star deselect.
- [ ] Move `cameraTarget` to module-level mutable state — SKIPPED (all readers use getState(), no re-render impact)
- [x] Lazy-load detail view components with `React.lazy()` + per-component Suspense
- [ ] Lazy-initialize constellation lookup maps — TODO LATER

### PRODUCTION TODO

- [ ] Replace second ESC (exit to galaxy) with a dedicated Home button in UI. ESC should only cancel current action, not navigate back. Current behavior kept for dev convenience.

### Phase 4 — Structural (4-6 days, needs thorough testing) — MOSTLY DONE

- [ ] Split CameraController into focused hooks — TODO (FRAGILE, needs dedicated session)
- [x] Move ConstellationLines projection to vertex shader (GPU-parallel, zero JS per frame)
- [x] Convert hyg_stars.json to pre-computed binary (3.6MB vs 7.9MB, async fetch, zero runtime processing)
- [ ] Extract StarDetail sub-components into separate files — TODO LATER
- [x] Add scene swap state machine validation (block swap during active flight)
- [x] Add error boundaries inside Canvas around detail views (SceneErrorBoundary)
- [ ] Web Worker octree build — TODO LATER (octree insert is ~200ms sync)

---

## Metrics

| Metric                                 | Current          | After Phase 1  | After Phase 4  |
| -------------------------------------- | ---------------- | -------------- | -------------- |
| CRITICAL issues                        | 6                | 0              | 0              |
| HIGH issues                            | 15               | 5              | 0              |
| GPU resources disposed/frame (planets) | 48               | 0              | 0              |
| ConstellationLines JS/frame            | ~2-4ms           | ~0.1ms (dirty) | ~0ms (shader)  |
| Zustand re-renders/scene-swap          | ~7× SceneContent | ~2×            | ~1×            |
| Initial load blocking time             | ~500ms+          | ~500ms+        | ~50ms (worker) |
| Dead code lines                        | ~500+            | ~100           | ~0             |
| Duplicate code instances               | 8 groups         | 2 groups       | 0              |

---

## Individual Reports

- [AUDIT_MEMORY_GPU.md](AUDIT_MEMORY_GPU.md) — 344 lines, 3 CRITICAL + 5 HIGH
- [AUDIT_ARCHITECTURE.md](AUDIT_ARCHITECTURE.md) — 456 lines, 3 CRITICAL + 4 HIGH
- [AUDIT_CODE_QUALITY.md](AUDIT_CODE_QUALITY.md) — 441 lines, 3 CRITICAL + 8 HIGH
- [AUDIT_PERFORMANCE.md](AUDIT_PERFORMANCE.md) — 512 lines, 3 CRITICAL + 8 HIGH

**Total findings:** 12 CRITICAL, 25 HIGH, 30+ MEDIUM, 15+ LOW
**After deduplication:** 6 CRITICAL, 15 HIGH (many cross-referenced)
**Estimated total fix time:** ~10-15 working days across all 4 phases
