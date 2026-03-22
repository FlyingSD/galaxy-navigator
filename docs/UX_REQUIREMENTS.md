# UX Requirements -- Stellar Atlas 3D Explorer

**Status:** Living document
**Last updated:** 2026-03-22
**Purpose:** What a user should be able to DO and how it should FEEL. Not feature specs (see `docs/PRD_UI_UX_OVERHAUL.md`), not implementation details -- this is the contract between design intent and engineering output.

**Rule:** Before implementing any user-facing change, check this document. If the change contradicts a requirement here, update this document first with rationale.

---

## 1. First 30 Seconds

### What the user should experience

A brand new user opens the application. Within 30 seconds, they should:

1. **Understand what this is** -- an explorable 3D space environment, not a static visualization or a data dashboard.
2. **Feel invited to interact** -- one obvious action should present itself without reading any instructions.
3. **Not feel overwhelmed** -- no wall of panels, no unexplained buttons, no developer terminology.

### Required behaviors

| Second | What the user sees | What communicates it |
|--------|--------------------|----------------------|
| 0-3 | A slowly rotating view of the solar system. Sun is prominent, planets are visible with name labels. Stars fill the background. | Camera is in a slow auto-drift, not static. Motion says "this is alive." |
| 3-8 | A welcome overlay fades in: title, one-line description, one button ("ЗАПОЧНИ ИЗСЛЕДВАНЕТО"). | The overlay is translucent -- the 3D scene is visible behind it. The user sees depth, not a splash screen wall. |
| 8-15 | The user reads the overlay. Key stats are visible (119,600 stars, 88 constellations, 8 planets). A single hint line says "scroll to fly, drag to rotate." | Stats create wonder. The hint is one line, not a manual. |
| 15-30 | The user clicks the button. The overlay dissolves. The Atlas panel slides in on the left. One planet row glows briefly to say "start here." | The glow pulse is a suggestion, not a mandate. The user can ignore it. |

### Current state and gaps

- **GAP: No welcome overlay exists.** Flow 21 in `docs/ENGINE_FLOWS.md` confirms: "There is NO tutorial, onboarding, tooltip, or welcome message." The user lands on a raw scene with dev toggle buttons ("Octree ВКЛ/ИЗКЛ") visible at the top center.
- **GAP: No auto-drift camera.** The camera starts at a fixed position `(0, 30, 80)` and does not move until the user interacts. A static scene does not communicate "explorable."
- **GAP: Atlas panel opens immediately with "Избери категория" empty state.** A new user sees a complex panel with four category buttons and no content. This violates "no confusion."
- **PARTIAL: Planet labels exist in 3D** (`StarLabels.tsx`, `Planet.tsx` with `Billboard` labels), so the scene is not entirely unlabeled. This is the one thing that currently communicates "there are named things here."

### Anti-patterns to avoid

- Do not show a multi-step tutorial wizard. One screen, one button, done.
- Do not auto-play a guided tour on first load. The user decides when to move.
- Do not show keyboard shortcuts on the welcome screen beyond the essential two (scroll, drag). The `/` search hint is allowed because it is one line.
- Do not hide the 3D scene behind the welcome overlay. The overlay must be translucent.

---

## 2. Navigation Mental Model

### The one model the user must learn

The entire application should follow a single navigation mental model:

> **"I see something. I click it. I go there. I press ESC to come back."**

Every deviation from this model is a UX debt.

### Four navigation questions and their answers

#### Q1: How do I move?

**Answer the user should discover within 60 seconds:**

| Input | Result | Feedback |
|-------|--------|----------|
| Scroll wheel | Fly forward (scroll down) or backward (scroll up) along the camera's look direction | Stars streak past. Speed scales with distance from nearest object. |
| Click + drag | Rotate the camera's look direction (yaw/pitch) | Scene rotates smoothly. No inertia -- stops when the user stops dragging. |
| WASD keys | Strafe (W=forward, S=backward, A=left, D=right) | Same directional flight as scroll but continuous while held. |
| Q/E keys | Roll the camera left/right | Horizon tilts. Useful for orientation but not required. |

**Current state:** Scroll and drag work correctly in `CameraController.tsx`. WASD and Q/E work. The issue is discoverability -- nothing tells the user these inputs exist. The welcome overlay hint ("scroll to fly, drag to rotate") partially addresses this.

#### Q2: How do I go somewhere specific?

**Answer the user should discover within 2 minutes:**

| Method | Steps | What happens |
|--------|-------|-------------|
| Click a 3D object (planet, star label, constellation label) | 1 click | Camera flies to it. Info card appears. |
| Click a name in the Atlas panel | 1 click on the name, then pick ПОЛЕТ or ТЕЛЕПОРТ | Camera flies or teleports to the object. |
| Press `/` and type a name | Type, press Enter or click result | Camera flies to the object OR Codex opens (see consistency issue below). |
| Press 1-8 | One keypress | Camera goes to the corresponding planet. |
| Press 0 or H | One keypress | Camera goes to the Sun. |

**Current breaks in the mental model:**

| Break | Location | Problem | Expected fix |
|-------|----------|---------|--------------|
| **Star click does not fly.** Single click pins an info tooltip. Only double-click flies. | `StarInteraction.tsx` | The user clicks a star expecting to go there (same as planet click), but nothing happens visually. The double-click shortcut is undiscoverable. Flow 2 in `ENGINE_FLOWS.md`. | Single click should select + show info. A visible "ЛЕТИ ТАМ" button in the info tooltip should fly. Double-click can remain as a power-user shortcut. |
| **Atlas planet name click does not navigate.** It opens an info overlay inside the panel. | `MainHUD.tsx` SolarSystemContent | The user clicks "Jupiter" expecting to go to Jupiter. Instead, a sub-panel opens inside the Atlas. The actual navigate action is a separate tiny arrow icon. Flow 5 in `ENGINE_FLOWS.md`. | Clicking the planet name should fly to it. Or: the info overlay should include a prominent "ЛЕТИ ТАМ" button as the primary action, not buried as an icon. |
| **Command palette Enter opens Codex, not navigation.** | `CommandPalette.tsx` | The user searches for "Jupiter", presses Enter, and the Codex panel opens on the right. The camera does not move. This breaks the "search = go there" expectation from Google Maps, Spotlight, etc. Flow 9 in `ENGINE_FLOWS.md`. | Enter should navigate (fly-to). Shift+Enter or a separate "info" action should open the Codex without moving. |
| **Shift+Enter in command palette is a no-op.** | `CommandPalette.tsx` lines 246-251 | The footer advertises "Shift+Enter = fly to" but `navigateToResult` is a stub that only closes the palette. Flow 10 in `ENGINE_FLOWS.md`. | Implement the handler. Connect it to `flyToTarget()`. |
| **Flight mode from NavigationSelector does not select planet on arrival.** | `NavigationSelector.tsx` lines 84-92 | After flying to Jupiter via the Atlas arrow, the camera arrives near Jupiter but does not orbit it. No SensorReadout appears. The user is left in free-flight near a planet they intended to visit. Flow 6 in `ENGINE_FLOWS.md`. | After flight completes, call `selectPlanet()` and `setCameraTarget()` to enter orbit mode, same as the teleport path does. |

#### Q3: How do I go back?

**Answer the user should discover within 3 minutes:**

| Input | From state | Result |
|-------|-----------|--------|
| ESC | Flying mid-transit | Flight cancels. Camera stops where it is. |
| ESC | Orbiting a planet | Camera releases from orbit. Free-flight resumes. |
| ESC | Viewing constellation/star detail | Returns to galaxy view. |
| ESC | Star info tooltip pinned | Tooltip dismisses. |
| Backspace | Any detail view | Returns to galaxy/solar system view. |
| "Back" button | Constellation or star detail view | Returns to galaxy view. |

**Current breaks:**

| Break | Location | Problem |
|-------|----------|---------|
| **Double Backspace resets camera to origin.** | `App.tsx` line 92-95 | First Backspace restores galaxy camera correctly. Second Backspace has no saved position to restore, so the camera jumps to `(0, 30, 80)`. The user loses their position. Flow 13. | Add a guard: if already in galaxy view with no saved camera state, Backspace should be a no-op. |
| **ESC after opening Codex from SensorReadout is confusing.** | `SensorReadout.tsx` line 170 | Clicking "КОДЕКС" deselects the planet (`selectPlanet(null)`) but does NOT clear `cameraTarget`. The camera keeps orbiting but the SensorReadout disappears. ESC is then needed to stop orbiting, but the user does not know orbiting is still active. Flow 14. | Either: (a) clear `cameraTarget` when opening Codex, or (b) keep `selectedPlanet` set while Codex is open so the user sees the orbit is active. |
| **Two independent ESC handler chains.** | `CameraController.tsx` (capture phase) + `StarInteraction.tsx` (bubble phase) | CameraController handles ESC first. If it acts on ESC (e.g., stops flight), StarInteraction never sees the event. This ordering is fragile. Flow 4E. | Centralize ESC handling in a single priority-based handler. |

#### Q4: How do I find things?

**Answer the user should discover within 5 minutes:**

| Method | Trigger | Scope |
|--------|---------|-------|
| Atlas browse | Click category buttons in the left panel | All objects in that category |
| Atlas search | Type in the Atlas search box | Within the active category |
| Global search | Press `/` or `F` | All objects across all categories |
| Visual scanning | Fly around, read labels in 3D | Whatever is visible at current zoom |

**Current state:** All four methods exist and mostly work. The Atlas browse and global search are functional. The main gap is that Atlas search persists across category switches (BUG #14 in `VISUAL_BUGS.md`), confusing users who switch categories and see "no results" from a previous search term.

---

## 3. Information Progressive Disclosure

### The four levels

Information about any object should be revealed in four progressive levels. The user should never skip a level involuntarily.

#### Level 1: Name label in 3D

**What:** A text label floating near the object in 3D space.
**When:** Always visible for nearby objects (within a distance threshold based on object type).
**Content:** Object name in Bulgarian. Nothing else.
**Implementation:** `Billboard` labels on planets (`Planet.tsx`), `Text` labels on stars (`StarLabels.tsx`), `Text` labels on constellations (`ConstellationLabels.tsx`).

**Requirement:** Labels must be readable at all camera angles. Labels must not overlap each other (use occlusion culling or spacing logic). Labels must fade in/out based on distance, not pop.

**Current state:** Labels exist and mostly work. No anti-overlap logic exists -- labels can stack on top of each other when many objects are close together.

#### Level 2: Quick stats card (SensorReadout)

**What:** A compact card that appears when the user clicks an object.
**When:** On single click of a 3D object, or on clicking an Atlas item's preview action.
**Content:** Object name, type, 3-5 key stats, one-sentence description, "КОДЕКС" button.
**Position:** Tethered to the object's screen position. Left or right side depending on object's screen position.
**Dismiss:** Click elsewhere, scroll, or press ESC.

**Requirements:**
- Must appear within 100ms of click (no loading delay for the card itself -- stats come from local data).
- Must not block the 3D viewport entirely. Card width max 300px.
- Must have a visible tether line connecting card to object.
- Must include a clear "КОДЕКС" action to advance to Level 3.
- Must include a close button (X).

**Current state:** `SensorReadout.tsx` exists and implements this level. Known issues:
- Position flashes to `(0, 0)` on first frame before projection is computed (BUG #5 in `VISUAL_BUGS.md`).
- Dismiss timeout race condition: rapid planet selection during the 200ms exit animation can clear the new selection (BUG #6).
- Auto-dismiss on scroll wheel conflicts with orbit zoom (Flow 15 in `ENGINE_FLOWS.md`). User cannot zoom while reading the card.

#### Level 3: Full encyclopedia (Codex / StellarCodex)

**What:** A full-width right panel with tabs (НАУКА, МИТОЛОГИЯ, НАБЛЮДЕНИЕ, ГАЛЕРИЯ).
**When:** On clicking "КОДЕКС" in the SensorReadout card, or on selecting an object from the command palette (Enter), or on clicking an Atlas item's detail action.
**Content:** Full Wikipedia-sourced text, NASA data, stat grids, mythology sections, observation tips.
**Position:** Right side of screen, docked.
**Dismiss:** Close button (X), or ESC, or selecting a different object replaces content.

**Requirements:**
- Data may load asynchronously (Wikipedia, NASA images). Show loading skeletons while fetching.
- Tabs should only appear if they have content. Empty tabs must be hidden (e.g., hide МИТОЛОГИЯ if no mythology data exists for this object).
- The Codex should not re-trigger its slide-in animation when switching objects while already open. Content should crossfade instead (BUG #15 in `VISUAL_BUGS.md`).
- Gallery tab images must be lazy-loaded and show loading placeholders.

**Current state:** `DetailPanel.tsx` + `StellarCodex.tsx` implement this level. Issues:
- No thumbnail in the header (NASA images are fetched but not rendered in the header area).
- Slide animation replays on every object selection, even when the panel is already visible.
- No tab hiding for empty content -- empty tabs show blank sections.

#### Level 4: Gallery and external links

**What:** NASA image gallery (inside Codex ГАЛЕРИЯ tab), external links (Wikipedia article link).
**When:** User explicitly navigates to the ГАЛЕРИЯ tab or clicks an external link.
**Content:** Grid of NASA images with lightbox, links to Wikipedia, NASA mission pages.

**Requirements:**
- Images must load lazily. Never block the Codex from rendering while images load.
- Lightbox must render above all other UI (z-index 9999).
- External links must open in a new tab (`target="_blank"`).
- If no images are available, show a message: "Няма налични изображения" -- do not show an empty grid.

**Current state:** `ImageLightbox.tsx` exists. Gallery tab exists in `StellarCodex.tsx`. The lightbox works. No "no images" fallback message exists.

### Where the current implementation skips levels

| Scenario | Expected | Actual | Violation |
|----------|----------|--------|-----------|
| Command palette Enter | Level 2 (SensorReadout) or navigation | Level 3 (Codex opens directly) | Skips Level 2 entirely. User goes from "I searched for something" to a full encyclopedia panel without seeing the object in 3D first. |
| Atlas planet name click | Level 1 (highlight in 3D) + Level 2 (SensorReadout) | Internal overlay inside Atlas panel | Skips 3D interaction entirely. The user reads about Jupiter without seeing Jupiter highlighted in the scene. |
| Star double-click fly | Level 1 (label) -> fly -> Level 2 (info) | Flies without showing any info on arrival | Skips Level 2. User arrives at a star system with no data card visible. |

---

## 4. Feedback Requirements

### Principle

Every user action must produce visible feedback within 100ms. If the result of an action takes longer than 100ms to complete, immediate acknowledgment must still appear within 100ms, followed by a progress indicator.

### Action-by-action feedback matrix

#### Pointer actions

| Action | Required feedback (< 100ms) | Required feedback (> 100ms) | Current state |
|--------|-----------------------------|-----------------------------|---------------|
| Click a planet in 3D | Selection ring appears on planet. Cursor changes to indicate selection. | SensorReadout card slides in (250ms animation). Camera begins orbit transition (1.5s blend). | **OK.** Selection ring and orbit work. SensorReadout renders. |
| Click a star in 3D | Star brightens (point size increase). Info tooltip pins at star position. | -- | **PARTIAL.** Tooltip appears but star does not visually brighten on click (only hover changes cursor). No selection ring equivalent for stars. |
| Click a constellation label | Label text brightens. | Camera begins flight (warp animation). Scene transitions to constellation detail. | **OK.** Flight animation provides clear feedback. |
| Click empty space | Any selected object deselects. Selection ring disappears. | -- | **PARTIAL.** SensorReadout dismisses but camera stays in orbit mode with no visual indicator (Flow 16). |
| Hover a planet in 3D | Cursor changes to pointer. Planet emissive glow increases slightly. | -- | **PARTIAL.** Cursor and emissive work, but emissive can get stuck if material swaps during hover (BUG #7). |
| Hover an Atlas item | Row highlights. Corresponding 3D object gets selection ring. | -- | **OK.** Atlas hover triggers `setHighlightedObject` which shows selection ring in 3D (Flow 18). |
| Scroll wheel | Immediate camera movement (forward/backward). | -- | **OK** in free-flight. **CONFUSING** when SensorReadout is open -- scroll both zooms AND dismisses the card (Flow 15). |

#### Keyboard actions

| Action | Required feedback (< 100ms) | Current state |
|--------|-----------------------------|----|
| Press 1-8 | Camera begins transition to the corresponding planet. Atlas scrolls to that planet. | **OK.** Works correctly (Flow 11). |
| Press ESC | Current action cancels. Visual confirmation: flight stops, card dismisses, or detail view closes. | **PARTIAL.** Works for flight cancel and detail exit. Does not visually confirm orbit release -- the camera just stops following, which looks like nothing happened. |
| Press `/` | Command palette appears at top center. | **OK.** Palette renders immediately. |
| Press Backspace | Scene transitions back to galaxy view. | **PARTIAL.** Works once. Second press resets camera position unexpectedly (Flow 13). |

#### Navigation actions

| Action | Required feedback | Duration feedback | Arrival feedback | Current state |
|--------|-------------------|-------------------|------------------|---------------|
| Flight (ПОЛЕТ) | Camera begins moving. Stars streak. Warp visual. | Estimated time display. Distance countdown or progress bar. Destination name visible. | Camera settles into orbit. SensorReadout appears. Atlas scrolls to the arrived object. | **BROKEN (flight path).** Flight works visually but does not select the planet on arrival. No orbit, no SensorReadout, no Atlas scroll. Flow 6. Teleport path works correctly. |
| Teleport (ТЕЛЕПОРТ) | Brief flash effect (100ms). Scene cuts to destination. | None needed (instant). | Same as flight arrival: orbit + SensorReadout + Atlas scroll. | **OK.** Teleport correctly selects the planet and enters orbit. Flow 7. |

#### Loading states

| Situation | Required feedback | Current state |
|-----------|-------------------|---------------|
| Wikipedia data loading for Codex | Skeleton animation in the content area. "ЗАРЕЖДАНЕ..." text with pulsing opacity. | **PARTIAL.** `StellarCodex.tsx` shows a loading state but it is a simple text message, not a skeleton. |
| NASA images loading for Gallery | Each image cell shows a pulsing dark rectangle. | **OK.** Loading placeholders exist. |
| Planet texture loading | Planet renders with a fallback color sphere, then texture fades in. | **OK.** `useTexture.ts` handles LOD with fallback. |
| GLB model loading (spacecraft) | A simple placeholder (wireframe or bounding box). | **NOT IMPLEMENTED.** Spacecraft models show nothing until loaded. |
| Exoplanet data loading | Atlas shows "ЗАРЕЖДАНЕ..." in the search results area. | **PARTIAL.** Lazy loading exists but no per-result loading indicator. |

### Where current implementation gives NO feedback

| Scenario | What happens | Required feedback |
|----------|-------------|-------------------|
| User clicks empty space to deselect while orbit is active | SensorReadout dismisses. Camera keeps orbiting silently. | Visual indicator that orbit mode is still active (e.g., faint orbit path ring in 3D, or a small "СЛЕДВАНЕ" badge in the corner). Or: clicking empty space should also release orbit. |
| Flight completes via NavigationSelector ПОЛЕТ path | Camera arrives near planet, free-flight resumes. No card, no orbit, no indication that "you arrived." | On flight completion, auto-select the planet, enter orbit, show SensorReadout. |
| User presses Shift+Enter in command palette | Palette closes. Nothing else happens. | Fly to the selected object (implement the stub at `CommandPalette.tsx` line 246). |
| `highlightedObject3D` persists through scene swap | Selection ring renders on a planet that may be invisible. | Clear `highlightedObject3D` in all `swapTo*` actions (BUG #8). |
| Cursor gets stuck as "pointer" after component unmount | Cursor shows hand icon over empty space. | Centralized cursor management system (BUG #11, #19, #20). |

---

## 5. Consistency Rules

### Rule 1: Same click = same result everywhere

**Requirement:** A single click on an interactive object (planet, star, constellation label, spacecraft, moon) must always do the same two things:
1. Select the object (visual highlight).
2. Show information about the object (SensorReadout card or equivalent).

**Current violations:**

| Object type | Click behavior | Violation |
|-------------|---------------|-----------|
| Planet in 3D | Single click = select + orbit + SensorReadout | Correct. This is the reference behavior. |
| Star in 3D | Single click = pin info tooltip. Double-click = fly. | Inconsistent. User expects single click to behave like planet click. |
| Constellation label | Single click = fly to constellation detail view | Inconsistent. User expects single click to show info, not to fly away. |
| Planet name in Atlas | Single click = open overlay inside Atlas panel | Inconsistent. User expects clicking a planet name to do something in 3D. |
| Search result in command palette | Enter = open Codex panel | Inconsistent. User expects Enter to navigate. |

**Target consistency:** Single click everywhere = select + show info (Level 2). Navigate/fly actions are always explicit (a button, double-click shortcut, or keyboard shortcut).

### Rule 2: Same visual style = same meaning everywhere

**Requirement:** Visual elements must have consistent semantic meaning:

| Visual | Meaning | Must never be used for |
|--------|---------|----------------------|
| Teal glow border (`#3edae0`) | Interactive / solar system category | Decorative borders on non-interactive elements |
| Amber glow (`#e8a840`) | Star / constellation category | Warning or error states |
| Selection ring (animated teal circle around 3D object) | "This object is currently selected" | "This object is hoverable" or decorative emphasis |
| Glass panel (`backdrop-filter: blur`) | Container for information or controls | Background decoration |
| Pulsing opacity (0.3 to 0.6 cycle) | "Attention: something is happening here" | Idle animation with no semantic purpose |
| Dashed animated line (flowing dashes) | Connection between related elements, or active process | Decorative separator |

**Current violations:**
- `SunBeacon.tsx` uses cursor `'auto'` while all other components use `'default'` for the resting cursor state (BUG #12).
- The Octree toggle button at top center uses developer-facing language ("Octree ВКЛ/ИЗКЛ") that does not match the user-facing design language of the rest of the HUD.

### Rule 3: Same animation = same semantic everywhere

**Requirement:**

| Animation | Semantic | Duration |
|-----------|----------|----------|
| Slide in from left | Panel appearing on left side of screen | 350ms ease-out |
| Slide in from right | Panel appearing on right side of screen | 350ms ease-out |
| Fade in (opacity 0 to 1) | Element becoming available | 200-300ms |
| Scale 0.9 to 1.0 + fade in | Card or overlay appearing | 250ms |
| Warp effect (CSS scale + blur + fade) | Scene transition (constellation/star detail) | 700ms |
| Spring scale (0 to 1.08 to 1.0) | Holographic element materializing | 500ms |

**Current violations:**
- `DetailPanel.tsx` replays its slide-in animation on every object selection, even when already visible (BUG #15). The animation should only play on initial mount. Subsequent object changes should crossfade content.
- `CommandPalette.tsx` exit animation never plays because `AnimatePresence` is inside the `isOpen` guard, not outside it (BUG #13).

---

## 6. Error States

### For every failure mode, define what the user sees

#### API failures

| Failure | What the user sees | What must NOT happen |
|---------|--------------------|--------------------|
| Wikipedia fetch fails | Codex НАУКА tab shows: "Данните не са налични в момента. Опитайте по-късно." in dim text. Other tabs remain functional. | Must not show a blank panel. Must not show a JavaScript error. Must not crash. |
| NASA image fetch fails | Gallery tab shows: "Изображенията не са налични." No broken image icons. | Must not show broken `<img>` tags. Must not block the rest of the Codex. |
| NASA exoplanet data fails to load | Atlas search shows local data only (planets, stars, constellations). No exoplanet results appear. | Must not show "undefined" or empty categories. Must not delay Atlas load waiting for exoplanet data. |

**Current state:** Error handling exists in `nasaService.ts` and `wikiSmartFetch` but error states are not always surfaced as user-facing messages. Some fetch failures result in empty panels with no explanation.

#### Resource failures

| Failure | What the user sees | What must NOT happen |
|---------|--------------------|--------------------|
| Planet texture fails to load | Planet renders with a procedural fallback color (based on planet type). No checkerboard pattern. | Must not show the Three.js default magenta/black checkerboard. Must not leave the planet invisible. |
| GLB model (spacecraft) fails to load | The item is listed in the Atlas but marked as "Моделът не е наличен." No 3D preview is possible. | Must not crash the Canvas. Must not leave an invisible object that blocks raycasting. |
| Skybox/Milky Way texture fails | Scene renders with a dark background. Stars are still visible (they are geometry, not texture). | Must not show a white or gray background. |

**Current state:** `useTexture.ts` has LRU cache with fallback. `TextureManager.ts` handles load failures silently. No user-visible fallback messages exist for model load failures.

#### Data gaps

| Situation | What the user sees |
|-----------|-------------------|
| Object has no Wikipedia article | Codex НАУКА tab shows available local data (stats, type, basic facts). A note says: "Подробна информация не е налична." |
| Object has no mythology data | МИТОЛОГИЯ tab is hidden entirely. Tab bar shows only available tabs. |
| Object has no observation data | НАБЛЮДЕНИЕ tab is hidden. |
| Object has no NASA images | ГАЛЕРИЯ tab shows: "Няма налични изображения от НАСА." |
| Object exists in Atlas but has no 3D representation | Atlas row shows the name but the navigate arrow is disabled (30% opacity, no pointer events). Tooltip on hover: "Обектът няма 3D позиция." |

#### WebGL failures

| Failure | What the user sees |
|---------|-------------------|
| WebGL context lost (GPU crash, driver reset) | A full-screen overlay: "Графичният контекст е изгубен. Опитайте да презаредите страницата." with a reload button. The overlay renders in plain HTML/CSS, not WebGL. |
| WebGL not supported | A static page: "Тази програма изисква WebGL 2.0. Вашият браузър не го поддържа." with links to supported browsers. |

**Current state:** `WebGLErrorBoundary.tsx` exists in `App.tsx` (line 128) and wraps the Canvas. It catches render errors but may not handle context loss gracefully. Verify that it shows a user-friendly message, not a stack trace.

---

## 7. Performance Perception

### Principle

The user must never perceive the application as frozen, stuck, or unresponsive. Real performance (frame rate, load time) matters, but perceived performance (visual feedback, progressive loading) matters more for UX.

### Hard timing requirements

| Metric | Target | What it means |
|--------|--------|--------------|
| Click-to-visual-feedback | < 100ms | After any click, something visible must change within 100ms. This includes hover highlights, selection rings, card appearances, cursor changes. |
| Flight animation frame rate | 60fps sustained | During camera flights, the frame rate must not drop below 60fps. Texture loading, data fetching, and panel rendering must not block the render loop. |
| Panel slide animation | 60fps, 350ms duration | Panel open/close animations must be smooth. No jank from layout recalculation. Use `transform` and `opacity` only (GPU-composited properties). |
| Search result appearance | < 150ms from keystroke | After the user types a character in the command palette or Atlas search, results must appear within 150ms. All search data is in-memory, so this is achievable without debounce on the computation itself (debounce the input, not the search). |
| Codex content load | Skeleton within 100ms, content within 2s | When the Codex opens, a skeleton/loading state must appear within 100ms. Wikipedia and NASA data can load in the background, replacing the skeleton when ready. Maximum acceptable load time: 2 seconds for text, 5 seconds for images. |
| Texture swap (LOD change) | No visible flash | When a planet texture changes from 256px to 1K as the camera approaches, the transition must not flash white or show a frame of the old resolution. Crossfade or immediate swap when the new texture is ready. |

### What must never happen

| Situation | Consequence if violated |
|-----------|----------------------|
| UI freezes for > 500ms during any operation | The user perceives the app as broken. They try clicking again, potentially triggering duplicate actions. |
| Frame rate drops below 30fps during normal interaction | The user perceives the 3D scene as laggy. Camera movement feels unresponsive. They lose confidence in the app. |
| A panel opens with blank white/gray content for > 200ms | The user perceives a flash or glitch. This is especially jarring in a dark-themed application. |
| Data loads with no progress indicator for > 1s | The user does not know if their action worked. They may repeat it, causing duplicate fetches or navigation. |

### Current state and known perception issues

- **SensorReadout position flash:** BUG #5 in `VISUAL_BUGS.md`. The card renders at `(0, 0)` for one interval tick (~33ms) before the correct position is computed. This creates a visible flash at the top-left corner. Fix: delay first render until `sensorScreenPos.valid` is true.
- **DetailPanel slide replay:** BUG #15. The slide-in animation replays on every object selection, causing a jarring horizontal movement even when the panel is already visible. Fix: only animate on initial mount, crossfade content thereafter.
- **No loading skeleton in StellarCodex:** When Wikipedia data is fetching, the Codex shows a text message ("ЗАРЕЖДАНЕ...") but no skeleton that matches the layout of the eventual content. Fix: add a skeleton that mimics the stat grid, text blocks, and tab structure.
- **Spacecraft model load:** No placeholder is shown while GLB models load. The 3D space where the model will appear is empty. Fix: show a wireframe bounding box or a simple sphere placeholder during load.

---

## Appendix A: Current File Responsibilities

Reference for agents: which files implement which UX layer.

| UX Layer | File(s) | What it does |
|----------|---------|-------------|
| First impression | No file yet (WelcomeOverlay.tsx planned) | -- |
| Camera input | `src/components/CameraController.tsx`, `src/core/cameraPhases.ts`, `src/core/floatingOrigin.ts` | Scroll, drag, WASD, flight, orbit |
| Planet interaction | `src/components/Planet.tsx` | Click, hover, selection ring, follow |
| Star interaction | `src/components/StarInteraction.tsx`, `src/components/StarTooltip.tsx` | Hover, click, double-click fly, info tooltip |
| Constellation interaction | `src/components/ConstellationLabels.tsx` | Label click -> fly to constellation detail |
| SensorReadout (Level 2) | `src/components/SensorReadout.tsx`, `src/components/SensorProjector.tsx` | Position-tracked info card on planet click |
| Codex (Level 3) | `src/components/ui/DetailPanel.tsx`, `src/components/ui/StellarCodex.tsx` | Right panel with tabs, Wikipedia/NASA data |
| Atlas browse | `src/components/ui/MainHUD.tsx` | Left panel with categories, search, item list |
| Global search | `src/components/ui/CommandPalette.tsx` | `/` key search overlay |
| Navigation | `src/components/ui/NavigationSelector.tsx`, `src/core/flyTo.ts` | Flight/teleport mode picker |
| Zoom-dependent HUD | `src/hooks/useZoomLevel.ts`, `src/App.tsx` | Conditional rendering by zoom level |
| Keyboard shortcuts | `src/App.tsx` (keydown handler) | 1-8, 0, H, /, Backspace |
| ESC handling | `src/components/CameraController.tsx` (capture), `src/components/StarInteraction.tsx` (bubble) | Multi-stage ESC chain |
| State | `src/stores/useAppStore.ts`, `src/stores/usePanelStore.ts` | Zustand stores for selection, panels, flight |
| Error boundary | `src/components/WebGLErrorBoundary.tsx` | Canvas crash recovery |

## Appendix B: Consistency Audit Checklist

Use this checklist when implementing or reviewing any user-facing change:

- [ ] Does single-click behavior match the planet-click reference? (select + show info)
- [ ] Does ESC undo exactly one level of context?
- [ ] Does the change provide feedback within 100ms?
- [ ] Does the change use the correct category neon color?
- [ ] Does the change use `'default'` (not `'auto'`) for cursor reset?
- [ ] Does the change clean up cursor state on unmount?
- [ ] Does the change clear `highlightedObject3D` on scene swap?
- [ ] Does the change handle the loading state with a skeleton or placeholder?
- [ ] Does the change handle the error state with a user-facing message?
- [ ] Does the change avoid replaying animations on content updates (only on mount)?
- [ ] Does the change work when the Atlas panel is minimized?
- [ ] Does the change work on viewports narrower than 1200px?
- [ ] Does the change dispose GPU resources on unmount? (`texture.dispose()`, `geometry.dispose()`)
- [ ] Does the change avoid `new THREE.*()` inside `useFrame`?

## Appendix C: Glossary

Terms used in this document and across the codebase:

| Term | Meaning |
|------|---------|
| SensorReadout | The quick info card (Level 2) that appears tethered to a 3D object on click |
| Codex | The full encyclopedia panel (Level 3) on the right side, containing tabs |
| Atlas | The browse/navigation panel on the left side, containing category lists |
| Selection ring | An animated teal ring around a 3D object indicating it is selected |
| Flight / ПОЛЕТ | Animated camera transition from current position to destination |
| Teleport / ТЕЛЕПОРТ | Instant camera repositioning to destination |
| WorldOffset | The floating-origin offset that moves the entire world relative to the camera |
| Preview Sphere | Planned holographic 3D preview of a distant object (not yet implemented) |
| Category neon color | The specific color associated with each Atlas category (teal, amber, red, green) |
| Glass | The glassmorphism CSS style used for all panels (`backdrop-filter: blur`, semi-transparent background) |
