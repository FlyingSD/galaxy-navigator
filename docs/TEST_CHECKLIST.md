# Manual Test Checklist — 3D Space Explorer

**Purpose:** Step-by-step verification script for a human tester. Run after any code change before merging.

**Branch tested:** _______________
**Tester name:** _______________
**Date:** _______________
**Build URL:** http://localhost:5173

---

## How to Use

1. Start the dev server: `npm run dev`
2. Open http://localhost:5173 in a fresh browser tab (no cached state)
3. Open the browser console with **F12 → Console tab** — keep it visible throughout
4. Work through each test case in order
5. Mark each item **PASS**, **FAIL**, or **SKIP** (with a reason for SKIP)
6. For every FAIL, write what you saw vs. what was expected in the Notes column
7. Known bugs from `docs/VISUAL_BUGS.md` are marked **[KNOWN BUG #N]** — still record whether they reproduce

**Pass criteria:** All items marked PASS or SKIP (with valid reason). Zero unexpected console errors.

---

## Quick Reference: Keyboard Shortcuts

| Key | Action |
|-----|--------|
| `1`–`8` | Jump to planet (1 = Mercury, 8 = Neptune) |
| `0` or `H` | Fly to Sun |
| `Backspace` | Return to galaxy view |
| `/` or `F` | Open CommandPalette (global search) |
| `Esc` | Cancel flight / deselect / close overlay |

---

## Test Cases

---

### T1: First Load

**Setup:** Open http://localhost:5173 for the first time (or in a fresh Incognito window).

| # | Step | Expected | Result | Notes |
|---|------|----------|--------|-------|
| 1.1 | Wait for the page to finish loading | No loading spinner stuck indefinitely. Scene appears within 5 seconds. | | |
| 1.2 | Look at the 3D canvas | Stars are visible. The Sun is visible near center. Planet orbits and labels are visible. Constellation lines are visible (if the "Съзвездия ВКЛ" toggle is on). | | |
| 1.3 | Look at the left side | The **Atlas (MainHUD)** panel is open and shows category buttons at the top. | | |
| 1.4 | Look at the top center | The **SolarCompass** widget is visible. | | |
| 1.5 | Look at the top center (below SolarCompass) | The **"Съзвездия"** and **"Octree"** toggle buttons are visible. | | |
| 1.6 | Check the browser console (F12) | No red errors. Warnings are acceptable. | | |
| 1.7 | Check the browser console | No "Cannot read properties of null/undefined" runtime crashes. | | |

---

### T2: Planet Click in 3D

**Setup:** You are in the default galaxy/solar system view. Locate Jupiter in the scene (largest planet with visible bands, approximately to the right of the Sun).

| # | Step | Expected | Result | Notes |
|---|------|----------|--------|-------|
| 2.1 | Click on Jupiter's 3D mesh | The camera begins smoothly moving toward Jupiter. | | |
| 2.2 | Wait for camera to settle | Camera settles into an orbit around Jupiter. Jupiter is large in the view. | | |
| 2.3 | Look for the info card | A **SensorReadout card** appears near Jupiter's screen position. It is NOT at the top-left corner of the screen. **[KNOWN BUG #5: may flash at top-left for ~33ms on first frame]** | | |
| 2.4 | Read the info card content | Card shows: planet name (Юпитер), type (Газов гигант), diameter, number of moons, temperature. | | |
| 2.5 | Look for the tether line | A thin line connects the info card to Jupiter's position in 3D space. | | |
| 2.6 | Look at Jupiter's surface | A teal selection ring (glowing circle) is visible around Jupiter. | | |
| 2.7 | Look at the Atlas panel (left) | The Atlas has scrolled to show Jupiter in the Solar System list. | | |
| 2.8 | Look at the info card for a "КОДЕКС" button | A button labeled "КОДЕКС →" (or similar) is visible on the card. | | |
| 2.9 | Click the "КОДЕКС →" button | The info card closes. The **Codex (DetailPanel)** opens on the right side with Jupiter's data. | | |
| 2.10 | Verify camera after Codex opens | Camera is still orbiting Jupiter (even though the info card closed). **[KNOWN behavior — see ENGINE_FLOWS GOTCHA #1]** | | |

---

### T3: Planet Selection via Atlas Panel

**Setup:** Atlas panel is open on the left. Close the Codex panel first if it is open (press Esc or click X on it).

| # | Step | Expected | Result | Notes |
|---|------|----------|--------|-------|
| 3.1 | Click the "Слънчева система" category button in Atlas | The Solar System planet list appears. | | |
| 3.2 | Hover your mouse over "Юпитер" in the list | A highlight appears on the row. In the 3D scene, the selection ring appears around Jupiter. **[FLOW 18]** | | |
| 3.3 | Move mouse away from "Юпитер" | The selection ring on Jupiter disappears. | | |
| 3.4 | Click on "Юпитер" in the list | An item overlay panel opens **inside** the Atlas panel showing Jupiter's details (satellites, atmosphere, temperature). The camera does NOT immediately move. **[FLOW 5]** | | |
| 3.5 | Look for a navigation arrow/icon in the overlay | A "↗" or arrow icon is visible on the item row or overlay. | | |
| 3.6 | Click the arrow/navigation icon | A **NavigationSelector** appears inline with two options: **ПОЛЕТ** and **ТЕЛЕПОРТ**. | | |
| 3.7 | Click **ТЕЛЕПОРТ** | Camera instantly jumps to Jupiter's vicinity. Jupiter fills the view. Camera begins orbiting. SensorReadout card appears. **[FLOW 7]** | | |
| 3.8 | Verify the bottom bar | A **PlanetContextBar** appears at the bottom center showing "← [previous planet] | ЮПИТЕР | [next planet] →". | | |

---

### T4: PlanetContextBar Navigation

**Setup:** Camera is orbiting a planet (e.g., Jupiter). The PlanetContextBar is visible at the bottom.

| # | Step | Expected | Result | Notes |
|---|------|----------|--------|-------|
| 4.1 | Note which planets are shown in the bar (left and right of current) | You should see "← Марс" on the left and "Сатурн →" on the right (if on Jupiter). | | |
| 4.2 | Click the left planet button (e.g., "← Марс") | Camera transitions to orbit Mars. The bar updates to reflect Mars as the center. **[FLOW 8]** | | |
| 4.3 | Check that the SensorReadout card updated | The info card now shows Mars data (name, type, diameter, etc.). | | |
| 4.4 | Note: orbit distance may carry over from the previous planet | **[KNOWN BUG — ENGINE_FLOWS GOTCHA #6]** — camera orbit parameters (zoom, angle) persist from the previous planet. Record if this is visually disorienting. | | |
| 4.5 | Click the right planet button to go back to Jupiter | Camera transitions to Jupiter. Bar updates to show Jupiter as center. | | |

---

### T5: Keyboard Shortcuts — Planet Navigation

**Setup:** Start from a neutral state (no planet selected). Press Esc first to clear any selection.

| # | Step | Expected | Result | Notes |
|---|------|----------|--------|-------|
| 5.1 | Press key `1` | Camera flies to Mercury (first planet). SensorReadout appears for Mercury. **[FLOW 11]** | | |
| 5.2 | Press key `5` | Camera flies to Jupiter (fifth planet). SensorReadout appears for Jupiter. | | |
| 5.3 | Press key `8` | Camera flies to Neptune (eighth planet). SensorReadout appears for Neptune. | | |
| 5.4 | Press key `3` | Camera flies to Earth (third planet). SensorReadout appears for Earth. | | |
| 5.5 | Press key `0` | Camera flies to a viewpoint near the Sun. No planet is selected. SensorReadout disappears. **[FLOW 12]** | | |
| 5.6 | Press key `5` again to go to Jupiter | Camera flies to Jupiter. | | |
| 5.7 | Press key `H` | Same as pressing `0` — camera flies toward the Sun. | | |
| 5.8 | Press `Backspace` | Returns to the galaxy view. Camera position is restored. All planet selections are cleared. **[FLOW 13]** | | |
| 5.9 | Press `Backspace` a second time while already in galaxy view | No crash. The camera may reset to a default position but should not throw an error in console. **[KNOWN behavior — ENGINE_FLOWS GOTCHA #10: second Backspace resets to origin]** | | |

---

### T6: CommandPalette (Global Search)

**Setup:** No overlays open. You are in the main view.

| # | Step | Expected | Result | Notes |
|---|------|----------|--------|-------|
| 6.1 | Press the `/` key | The **CommandPalette** opens as an overlay at the top center of the screen. The search input is focused. | | |
| 6.2 | Observe that the palette appears | The palette appears. **[KNOWN BUG #13: the exit animation may not play when closing — it just disappears instantly]** | | |
| 6.3 | Type "Юпитер" | Search results appear, grouped by category. Jupiter (or Юпитер) appears in the results. | | |
| 6.4 | Press the `↓` arrow key | The selection moves down through results. | | |
| 6.5 | Press `↑` arrow key | The selection moves back up. | | |
| 6.6 | Press `Enter` on a selected result | The CommandPalette closes. The **Codex (DetailPanel)** opens on the right with that object's data. The camera does NOT move. **[FLOW 9 — this is expected behavior, not a bug]** | | |
| 6.7 | Press `/` again to reopen | The palette reopens. The previous search text is cleared (reset to empty). **[FLOW — palette resets on open]** | | |
| 6.8 | Type something, then press `Esc` | The palette closes. No search text is retained. | | |
| 6.9 | Press `/` and then click outside the palette | The palette closes. | | |
| 6.10 | Press `F` key (capital or lowercase) | The CommandPalette opens (same as pressing `/`). | | |
| 6.11 | Select a result and press `Shift+Enter` | **[KNOWN BUG — ENGINE_FLOWS GOTCHA #7]** The palette closes but nothing else happens. The footer says "Shift+Enter = fly to" but this is not implemented. Record what you see. | | |
| 6.12 | Click the magnifying glass icon in the Atlas's minimized icon strip (if visible) | The CommandPalette opens. **[FLOW 17]** | | |

---

### T7: ESC Key Behavior

Test ESC in each context. Work through them in order — each sub-test starts from a clean state.

| # | Step | Expected | Result | Notes |
|---|------|----------|--------|-------|
| 7.1 | **While flying:** Press `5` to start flying to Jupiter, then immediately press `Esc` | The flight animation stops. Camera stays at current position mid-flight. No crash. **[FLOW 4A]** | | |
| 7.2 | **While orbiting:** Press `5` to select Jupiter and wait for orbit to settle. Then press `Esc` | Planet deselects. SensorReadout card disappears. Camera is released to free-flight (you can scroll and drag freely). **[FLOW 4B]** | | |
| 7.3 | **While Codex is open:** Open Codex (click a planet, then click "КОДЕКС →"). Then press `Esc` | Codex panel closes OR the planet is deselected. Document which happens — either is acceptable, but something should change. | | |
| 7.4 | **While CommandPalette is open:** Press `/`, then press `Esc` | CommandPalette closes. | | |
| 7.5 | **While a star is selected (info pinned):** Click a star (see T8 below for how). Then press `Esc` | The star info tooltip/card disappears. **[FLOW 4E — this works but via two separate ESC handlers]** | | |
| 7.6 | **Nothing selected, in galaxy view:** Press `Esc` | Nothing happens. No crash. No console error. | | |
| 7.7 | **While in constellation detail view:** Enter a constellation (see T9). Press `Esc` | Returns to the galaxy view. The "← Към Млечния път" button disappears. **[FLOW 4C]** | | |

---

### T8: Star Interaction

**Setup:** You are in the galaxy/solar system view with stars visible. Scroll away from the solar system so background stars are large enough to click.

| # | Step | Expected | Result | Notes |
|---|------|----------|--------|-------|
| 8.1 | Move your mouse slowly across the star field | A star name label appears near the cursor when hovering over a bright star. The cursor changes to a pointer (hand icon). | | |
| 8.2 | Move the mouse away from the star | The label disappears. The cursor returns to default (arrow). | | |
| 8.3 | Click once on a bright star | A pinned info card appears showing: star name, magnitude, distance. A "ПОВЕЧЕ" (or similar) button is visible. The camera does NOT fly anywhere on single click. **[FLOW 2]** | | |
| 8.4 | Double-click the same star | The camera begins flying toward the star. The pinned info card disappears. **[FLOW 2, step 5]** | | |
| 8.5 | While flying to the star — check the star name label | **[KNOWN BUG #1 — CRITICAL]** The star name label may remain stuck on screen at its last screen position during the flight. Record whether this reproduces. Expected fix: label should disappear immediately when flight starts. | | |
| 8.6 | Arrive at the star system | A **star detail view** opens (different scene). A back button appears at the bottom left ("← Слънчева система"). | | |
| 8.7 | Click "← Слънчева система" | Returns to the galaxy/solar system view. **[FLOW 4D]** | | |
| 8.8 | Click a star, wait for info card, then click somewhere in empty 3D space | The info card disappears. | | |

---

### T9: Constellation Navigation

**Setup:** You are in the galaxy view. Ensure "Съзвездия ВКЛ" toggle is on (top center of screen).

| # | Step | Expected | Result | Notes |
|---|------|----------|--------|-------|
| 9.1 | Look for constellation name labels in the 3D scene | Labels like "Орион", "Голяма мечка", etc. are floating in the star field. | | |
| 9.2 | Hover over a constellation label | Cursor changes to pointer. The label may brighten slightly. | | |
| 9.3 | Click a constellation label (e.g., "Орион") | Camera begins flying toward the constellation. A scene transition (warp effect) plays. **[FLOW 3]** | | |
| 9.4 | After transition completes | The **constellation detail view** opens. You see a flat 2D projection of the constellation's stars and connecting lines. | | |
| 9.5 | Look for the back button | A button "← Към Млечния път" appears at the bottom left. | | |
| 9.6 | Click "← Към Млечния път" | Returns to the galaxy view. Constellation detail view unmounts. | | |
| 9.7 | Check cursor after returning | **[KNOWN BUG #20 — HIGH]** If cursor was 'pointer' when the label was clicked, it may be stuck as pointer arrow after return. Record whether this reproduces. Expected: cursor resets to default. | | |
| 9.8 | Click a constellation label, then immediately press Esc before the scene swap completes | The flight cancels and camera stops at its current position. No constellation detail opens. **[FLOW 4A]** | | |

---

### T10: Codex Panel Content

**Setup:** Select a planet (click Jupiter in 3D or press `5`). Then click "КОДЕКС →" in the SensorReadout card.

| # | Step | Expected | Result | Notes |
|---|------|----------|--------|-------|
| 10.1 | Codex opens on the right side | The **Codex (DetailPanel)** slides in from the right. Panel title is "STELLAR CODEX" or similar. Jupiter's name is displayed. | | |
| 10.2 | Check for planet thumbnail in header | A small thumbnail image (NASA photo) OR a loading placeholder is visible in the header area. | | |
| 10.3 | Read the planet type subtitle | "Газов гигант" or the correct type is shown below the name. | | |
| 10.4 | Look at the tab bar | Tabs are visible: **НАУКА**, **МИТОЛОГИЯ**, **НАБЛЮДЕНИЕ**. A **ГАЛЕРИЯ** tab may also be present. | | |
| 10.5 | Click the **НАУКА** tab | Science data is shown: diameter, distance from Sun, orbital period, moons count, temperature. Values are in Bulgarian units and phrasing. | | |
| 10.6 | Click the **МИТОЛОГИЯ** tab | Mythology/cultural information is shown. If no data is available, the tab should not be shown OR should display a clear "no data" message. **[PRD requirement: hide tab if no content]** | | |
| 10.7 | Click the **НАБЛЮДЕНИЕ** tab | Observation information is shown (when/how to observe the planet). | | |
| 10.8 | If **ГАЛЕРИЯ** tab exists, click it | A grid of NASA images appears. Images load (may take 1–3 seconds on first view). | | |
| 10.9 | Click one of the gallery images | A **lightbox** opens: the image fills the screen with a dark overlay behind it. Caption is visible. | | |
| 10.10 | Press `Esc` or click outside the lightbox | The lightbox closes. The Codex panel is still open. | | |
| 10.11 | Click the X button on the Codex panel | The Codex closes. The DetailPanel slides out. | | |
| 10.12 | Now select a different planet (press `3` for Earth). Then open Codex again. | The Codex opens showing Earth's data. **[KNOWN BUG #15 — MEDIUM: the slide-in animation may replay, causing a brief jank]** | | |

---

### T11: Zoom-Dependent HUD

Test that the correct UI elements appear at each zoom level.

| # | Step | Expected | Result | Notes |
|---|------|----------|--------|-------|
| 11.1 | **Galaxy level:** Press `Backspace` to return to galaxy view. Scroll away from the solar system until planets are tiny dots. | At the bottom center: **GalacticCoordinates** panel appears (showing RA/Dec or galactic coordinates). Constellation and Octree toggles are visible at top center. | | |
| 11.2 | Galaxy level: Check the right side | **PlanetContextBar is NOT visible** (it only shows when a planet is selected at SYSTEM zoom). | | |
| 11.3 | **System level:** Press `5` to select Jupiter. Wait for camera to orbit. | **PlanetContextBar** appears at the bottom center with prev/next planet navigation. GalacticCoordinates is NOT visible. Constellation/Octree toggles are NOT visible. | | |
| 11.4 | System level: No planet selected — check bottom right | If no planet is selected at SYSTEM zoom, a small text "Орбита на Нептун = 30 AU" appears at bottom right. | | |
| 11.5 | **Detail level (constellation or star detail):** Enter a constellation (click a constellation label). | Back button "← Към Млечния път" appears at bottom left. SolarCompass is NOT visible (hidden in DETAIL level). Constellation/Octree toggles NOT visible. | | |
| 11.6 | Return to galaxy view. Check SolarCompass. | SolarCompass widget is visible again at top center (full size, not compact). | | |
| 11.7 | Navigate to a planet. Check SolarCompass. | SolarCompass is in **compact mode** (smaller) at SYSTEM zoom level. | | |

---

### T12: SensorReadout Dismiss Behavior

**Setup:** Click Jupiter in 3D. Wait for the SensorReadout card to appear and camera to orbit.

| # | Step | Expected | Result | Notes |
|---|------|----------|--------|-------|
| 12.1 | Click on empty black space in the 3D canvas (not on any object) | The SensorReadout card disappears (after a ~200ms exit animation). The camera continues orbiting Jupiter. **[FLOW 16 — known behavior: camera keeps orbiting even without the card]** | | |
| 12.2 | Click Jupiter again to re-select it and get the card back | Card reappears. | | |
| 12.3 | Scroll the mouse wheel (zoom in/out) | **[KNOWN behavior — FLOW 15]** After a ~500ms grace period, the card auto-dismisses. The zoom action still registers (camera gets slightly closer or further). Record: does the card vanish on any scroll? | | |
| 12.4 | Click Jupiter to get card back. Then click somewhere in the **Atlas panel** (left) | The card should NOT dismiss. Clicking inside UI panels is excluded from the dismiss logic. | | |
| 12.5 | Click Jupiter to get card back. Then click the **PlanetContextBar** (bottom) | The card should NOT dismiss. The PlanetContextBar is a UI panel element. | | |
| 12.6 | Rapidly click Jupiter, then immediately click another planet (Mars) | **[KNOWN BUG #6 — HIGH: race condition]** The first planet's dismiss timer (200ms) may fire and clear the second planet's selection. Record whether the second planet's card appears correctly. | | |
| 12.7 | Press Esc while card is visible | Card disappears. Camera orbit stops (cameraTarget cleared). | | |

---

### T13: Atlas Panel — NavigationSelector (Flight Mode)

**Setup:** Atlas panel is open. Solar System category is active.

> **Note:** Flight mode via the Atlas arrow is a known broken flow. The camera flies TO the planet but does NOT start orbiting it after arrival. This is documented in ENGINE_FLOWS.md FLOW 6 and GOTCHA #8. Test to confirm and record current behavior.

| # | Step | Expected (ideal) | Actual (known) | Result | Notes |
|---|------|----------|--------|--------|-------|
| 13.1 | Click the "↗" arrow icon next to "Марс" in the Atlas list | NavigationSelector appears with ПОЛЕТ and ТЕЛЕПОРТ buttons. | | | |
| 13.2 | Click **ПОЛЕТ** | Camera flies toward Mars with the warp animation. | Camera flies to Mars vicinity. | | |
| 13.3 | After camera stops moving | Camera should orbit Mars and SensorReadout should appear. | **[KNOWN BUG — FLOW 6]** Camera arrives near Mars but does NOT orbit it. Mars is NOT selected. No SensorReadout appears. Record what actually happens. | | |
| 13.4 | Click the "↗" arrow next to "Марс" again and click **ТЕЛЕПОРТ** instead | Camera teleports to Mars. Camera immediately orbits Mars. SensorReadout appears. | | | |

---

### T14: Star Detail View — Planet Shortcut

**Setup:** Navigate to a star system detail view (double-click a star in the galaxy, then wait for star detail to open).

| # | Step | Expected | Result | Notes |
|---|------|----------|--------|-------|
| 14.1 | Once in star detail view, press key `3` | App returns to the solar system view (swaps scene). Camera transitions to orbit Earth (3rd planet). SensorReadout appears for Earth. **[FLOW 20]** | | |
| 14.2 | From any non-galaxy scene (constellation detail, star detail), press key `5` | App returns to solar system and selects Jupiter. | | |

---

### T15: Visual Quality Checks

**Setup:** Move through several views and interactions while watching for visual glitches.

| # | Step | Expected | Result | Notes |
|---|------|----------|--------|-------|
| 15.1 | In galaxy view: hover over several stars in sequence | No star name labels stick or pile up on screen. Only one label at a time. | | |
| 15.2 | Double-click a star to fly to it | **[KNOWN BUG #1 — CRITICAL]** Star name label should clear immediately. If it sticks for the full duration of the flight, this bug is still present. | | |
| 15.3 | While orbiting Jupiter, look at the tether line from SensorReadout | The tether line connects the card to Jupiter. The tether SVG covers the full viewport but should be `pointer-events: none` (you can still click through it). **[KNOWN BUG #4 — LOW]** | | |
| 15.4 | Open MainHUD and Codex at the same time | The tether line may visually cross over the MainHUD panel. This is cosmetic. **[KNOWN BUG #9 — LOW]** | | |
| 15.5 | Look at the cursor in various states | When hovering interactive objects: cursor is pointer (hand). When hovering empty space: cursor is default (arrow). No cursor stuck as pointer when nothing is hovered. **[KNOWN BUG #11 — HIGH]** | | |
| 15.6 | Click a constellation label to fly to constellation detail, then return | **[KNOWN BUG #20 — HIGH]** Check if cursor is stuck as pointer after returning. | | |
| 15.7 | With MainHUD open, hover a planet in the Atlas list | A **3D selection ring** (teal glow) appears on that planet in the 3D scene. **[FLOW 18]** | | |
| 15.8 | Open both MainHUD and Codex panels simultaneously on a wide screen | Panels should not overlap (MainHUD is left-aligned, Codex is right-aligned). **[KNOWN BUG #18 — MEDIUM: may overlap on screens narrower than ~700px]** | | |
| 15.9 | Search "Юпитер" in Atlas, switch to "Съзвездия" category | **[KNOWN BUG #14 — LOW]** The search text "Юпитер" may persist in the search box and filter constellation results. Record whether the search clears on category switch. | | |
| 15.10 | Open CommandPalette, type something, close it, open it again | The search input is empty on reopen (reset). | | |
| 15.11 | Select a planet, open Codex, select a different planet from 3D | The Codex panel updates to show the new planet's data. **[KNOWN BUG #15 — MEDIUM: slide animation may replay]** | | |
| 15.12 | Open planet info (SensorReadout), then click "КОДЕКС →" | The camera continues orbiting the planet even after the SensorReadout card dismisses. **[KNOWN behavior — GOTCHA #1 in ENGINE_FLOWS]** ESC should stop orbiting. | | |

---

### T16: Edge Cases and Stress Tests

| # | Step | Expected | Result | Notes |
|---|------|----------|--------|-------|
| 16.1 | Rapidly click 5 different planets in quick succession (1, 2, 3, 4, 5 on keyboard) | No crash. The last pressed planet is selected. No multiple SensorReadout cards stacked on screen. **[KNOWN BUG #6 — HIGH: dismiss race condition may clear the last selection]** | | |
| 16.2 | Open CommandPalette, type "Юпитер", press Enter (opens Codex), then open CommandPalette again | Palette opens with empty search field. Previous search is not retained. | | |
| 16.3 | Navigate to a planet using ТЕЛЕПОРТ. While orbiting, open Codex. Then press key `3` (Earth shortcut). | Galaxy swaps to galaxy view, then Earth is selected. Codex updates to show Earth's data. **[FLOW 20]** | | |
| 16.4 | Press Backspace from galaxy view, then immediately press Backspace again | No crash. Camera may jump to a default position. No console error. **[KNOWN behavior — GOTCHA #10]** | | |
| 16.5 | Hover over a star label, then immediately trigger a scene swap (click a constellation label) | **[KNOWN BUG #19 — HIGH]** The SpaceBackdrop unmounts. Check if cursor is stuck as pointer. | | |
| 16.6 | Select a planet. Open Codex. Close Codex. Open Codex again for the same planet. | Codex reopens correctly. Data is the same. No duplicate API calls logged in console. | | |
| 16.7 | On a screen narrower than 1000px: open both MainHUD and Codex | Both panels open. They may overlap on very narrow screens. **[KNOWN BUG #18]** Record the viewport width and whether they overlap. | | |
| 16.8 | Highlight a planet in Atlas (hover), then immediately trigger a scene swap (press `Backspace`) | After returning to galaxy, the selection ring on the planet is cleared. **[KNOWN BUG #8 — MEDIUM: highlightedObject3D may not be cleared on scene swap]** | | |

---

### T17: Console and Performance

**Setup:** Open the browser DevTools console (F12) and the Performance tab.

| # | Step | Expected | Result | Notes |
|---|------|----------|--------|-------|
| 17.1 | Load the page. Check the console after 5 seconds of idle. | Zero red errors. Acceptable: yellow warnings about textures or WebGL context. | | |
| 17.2 | Navigate to several planets using keyboard shortcuts (`1` through `8`). Check console. | No new errors appear during navigation. | | |
| 17.3 | Open and close the CommandPalette 5 times rapidly. Check console. | No errors. No "cannot update a component while rendering a different component" React warnings. | | |
| 17.4 | In DevTools → Performance tab: record 5 seconds of scrolling through the solar system | Framerate should stay near 60fps. No single frame should take longer than 50ms (drops into red territory in the flame chart). | | |
| 17.5 | In DevTools → Memory tab: take a heap snapshot before and after opening/closing the Codex 3 times | Memory should not grow significantly between snapshots (no obvious leak in texture or DOM). | | |
| 17.6 | Check the console for any "Can't perform a React state update on an unmounted component" warnings | None should appear. These indicate memory leaks in async callbacks. | | |

---

## Test Summary

After completing all test cases, fill in this summary:

| Section | Total Items | PASS | FAIL | SKIP |
|---------|------------|------|------|------|
| T1: First Load | 7 | | | |
| T2: Planet Click in 3D | 10 | | | |
| T3: Atlas Panel — Planet Selection | 8 | | | |
| T4: PlanetContextBar | 5 | | | |
| T5: Keyboard Shortcuts | 9 | | | |
| T6: CommandPalette | 12 | | | |
| T7: ESC Key Behavior | 7 | | | |
| T8: Star Interaction | 8 | | | |
| T9: Constellation Navigation | 8 | | | |
| T10: Codex Panel Content | 12 | | | |
| T11: Zoom-Dependent HUD | 7 | | | |
| T12: SensorReadout Dismiss | 7 | | | |
| T13: Atlas — Flight Mode | 4 | | | |
| T14: Star Detail — Planet Shortcut | 2 | | | |
| T15: Visual Quality | 12 | | | |
| T16: Edge Cases | 8 | | | |
| T17: Console and Performance | 6 | | | |
| **TOTAL** | **132** | | | |

**Blockers (any FAIL that prevents normal use):**
-
-

**New issues found (not in VISUAL_BUGS.md):**
-
-

**Tester sign-off:** _______________
**Date completed:** _______________

---

## Appendix: Known Bug Index

Bugs already documented in `docs/VISUAL_BUGS.md`. Expected to reproduce unless fixed.

| Bug # | Severity | Description | Reproduces? |
|-------|----------|-------------|-------------|
| #1 | CRITICAL | Star name label sticks on screen during fly-to animation | |
| #2 | LOW | Ghost screen coordinates persist after hover clears | |
| #3 | MEDIUM | Selected star info card survives scene swap | |
| #4 | LOW | Tether SVG covers entire viewport (performance concern) | |
| #5 | MEDIUM | SensorReadout flashes at (0,0) on first frame | |
| #6 | HIGH | SensorReadout dismiss timer can clear new planet selection | |
| #7 | LOW | Planet emissive glow may stick if material swaps while hovering | |
| #8 | MEDIUM | `highlightedObject3D` not cleared on scene swap | |
| #9 | LOW | Tether line visually crosses MainHUD panel | |
| #10 | LOW | POIPanel dropdown may overflow viewport on narrow screens | |
| #11 | HIGH | Multiple components fight over `document.body.style.cursor` | |
| #12 | LOW | SunBeacon uses `cursor = 'auto'` instead of `'default'` | |
| #13 | MEDIUM | CommandPalette exit animation never plays | |
| #14 | LOW | MainHUD search persists across category switches | |
| #15 | MEDIUM | DetailPanel slide animation replays on every content update | |
| #16 | LOW | Exit animation click race on SensorReadout | |
| #17 | LOW | GalacticCoordinates and PlanetContextBar may briefly overlap during zoom transition | |
| #18 | MEDIUM | MainHUD and DetailPanel both open may overlap on narrow screens | |
| #19 | HIGH | StarLabels cursor stuck as pointer when SpaceBackdrop unmounts | |
| #20 | HIGH | ConstellationLabels cursor stuck after clicking to fly to constellation | |
