# Visual Bugs Report

Audit date: 2026-03-22
Branch: `earthcloseup`

---

## 1. StarInteraction / StarTooltip — Star Name Sticking

### BUG #1: Star hover name label sticks on screen during fly-to — ✅ FIXED (needs verification)

**FILE:** `src/components/StarInteraction.tsx:319-341`, `src/components/StarTooltip.tsx:20-31`

**CAUSE:**
When `flyToStar()` is called (line 319), it correctly clears `starHoverState.selected = null`,
`starHoverState.active = false`, and `starHoverState.star = null` (lines 337-341).
However, it does NOT clear `starHoverState.hovered`. The tooltip in `StarTooltip.tsx` (line 20)
reads `starHoverState.hovered` and displays the label whenever `hovered` is non-null.

The hover detection in `useFrame` (line 412) only runs when `mouseRef.current.moved` is true
(line 418). During a fly-to animation, the user's mouse is stationary, so `moved` stays `false`
and the hover-detection frame never runs. The stale `starHoverState.hovered` value persists with
its last screen coordinates, causing the name label to freeze at its last position.

Additionally, the flight guard at line 421 (`if (flightState.intensity > 0)`) only clears
`hoveredRef.current` and `starHoverState.active/star`, but does NOT clear `starHoverState.hovered`.
Since `StarTooltip.tsx` reads `.hovered` (not `.active` or `.star`), the tooltip keeps showing.

**FIX:**
In `flyToStar()` (around line 337), add: `starHoverState.hovered = null;`
In the flight guard block (around line 424), add: `starHoverState.hovered = null;`

**SEVERITY:** CRITICAL

---

### BUG #2: starHoverState.hoveredScreenX/Y not cleared, ghost coordinates persist — ✅ FIXED (needs verification)

**FILE:** `src/components/StarInteraction.tsx:557-561`, `src/components/StarTooltip.tsx:30`

**CAUSE:**
When the hovered star is cleared (bestStar becomes null), the code at line 543-545 sets
`starHoverState.active = false` and `starHoverState.star = null`, but the screen coordinate
fields `hoveredScreenX` and `hoveredScreenY` retain their last values. If `starHoverState.hovered`
ever becomes non-null again without new coordinates being computed (e.g., during a race
between flight clearing and the next useFrame), the tooltip can flash briefly at stale
coordinates.

**FIX:**
Zero out `hoveredScreenX`/`hoveredScreenY` when clearing hover state.

**SEVERITY:** LOW

---

### BUG #3: Selected star info card (drei Html) survives scene swap

**FILE:** `src/components/StarInteraction.tsx:264,584-637`

**CAUSE:**
`selectedInfo` is React state (`useState`, line 264). When the user selects a star (click),
a `<Html>` component renders at the star's 3D `position` (line 586). If the user then
triggers a scene swap (e.g., `swapToConstellation`), `StarInteraction` is NOT unmounted
(it lives inside `SpaceBackdrop` which renders in galaxy mode). The `selectedInfo` state
and `starHoverState.selected` are never cleared by scene swap logic.

The `swapToConstellation` action (useAppStore.ts:217-224) sets `selectedPlanet: null` and
`cameraTarget: null` but does not touch `starHoverState`. The `<Html>` card continues
rendering at the 3D position of the star, which may now be off-screen or at a nonsensical
position relative to the new camera.

However, SpaceBackdrop is conditionally hidden during constellation-detail and spacecraft-detail
views (SolarSystem.tsx:167), so the Html element is unmounted for those views. The bug only
manifests when flying to a star system while a star info card is open -- the card persists
during the flight animation until the scene actually swaps.

**FIX:**
Clear `starHoverState.selected` and call `setSelectedInfo(null)` when `flightState.active`
becomes true (either in the flight guard block or via an effect watching flight state).

**SEVERITY:** MEDIUM

---

## 2. SensorReadout / SensorProjector

### BUG #4: SensorReadout tether line SVG covers entire viewport, blocks clicks

**FILE:** `src/components/SensorReadout.tsx:63-79`

**CAUSE:**
The `TetherLine` SVG uses `position: fixed; inset: 0; width: 100%; height: 100%` (line 67)
with `pointerEvents: 'none'`. This is correct for click-through but creates a full-viewport
SVG element. On some browsers/compositors, this large invisible SVG can interfere with
backdrop-filter performance on overlapping glass panels. Not a functional bug, but a
performance and potential interaction issue.

**FIX:**
Size the SVG to just the bounding box of the tether line with appropriate margins,
rather than using the full viewport.

**SEVERITY:** LOW

---

### BUG #5: SensorReadout position snaps to (0,0) on first frame

**FILE:** `src/components/SensorReadout.tsx:88,119`

**CAUSE:**
`screenPos` state initializes to `{ x: 0, y: 0 }` (line 88). The sync interval (line 117)
only updates when `sensorScreenPos.valid` is true. On the first render frame after selecting
a planet, the card renders at `left: 0, top: 0` for one interval tick (~33ms) before
`SensorProjector` has a chance to compute the valid screen position. This causes a visible
flash of the card at the top-left corner.

**FIX:**
Either delay the first render until `sensorScreenPos.valid` is true, or initialize
`screenPos` from `sensorScreenPos` synchronously in the first effect run.

**SEVERITY:** MEDIUM

---

### BUG #6: SensorReadout dismiss timeout leaves orphaned state

**FILE:** `src/components/SensorReadout.tsx:106-112`

**CAUSE:**
The `dismiss` callback sets `exiting = true`, then after 200ms calls `selectPlanet(null)`.
If the user rapidly selects a new planet during those 200ms, the pending timeout fires
and clears the new selection. The `useEffect` at line 129-131 resets `exiting` on new
selection, but the timeout from the previous dismiss is not cancelled.

**FIX:**
Store the timeout ID in a ref and clear it when `selectedPlanet` changes or when
`dismiss` is called again.

**SEVERITY:** HIGH

---

## 3. Planet Hover State

### BUG #7: Planet emissive glow stuck after hover if material changes

**FILE:** `src/components/Planet.tsx:529-549`

**CAUSE:**
`handlePointerOver` modifies `e.object.material.emissive` directly (line 535).
`handlePointerOut` resets it via `e.object.material.emissive.set('#000')` (line 546).
However, the `planetMat` is recreated by `useMemo` when `planetTexture` loads (line 264-292).
If the user hovers a planet BEFORE its texture loads (fallback material), and the texture
loads while hovering (replacing the material), the onPointerOut handler will reset the
NEW material's emissive (which was never set to `#334`), but the OLD material object
retains the modified emissive. The old material is disposed, so this is harmless in terms
of visual persistence.

The real risk: if the user moves the mouse OUT of the planet exactly when `useMemo`
replaces the material, R3F may fire `onPointerOut` with the old mesh/material, or fail
to fire it at all if the mesh remounts. Since `Planet` is wrapped in `memo`, full remounts
are unlikely, but `meshRef.current.material` replacement without R3F awareness could cause
a missed out event.

**FIX:**
Reset emissive in `useFrame` based on `hoveredRef.current` instead of relying on
event handler pairing.

**SEVERITY:** LOW

---

### BUG #8: highlightedObject3D never cleared on scene swap — ✅ FIXED (needs verification)

**FILE:** `src/stores/useAppStore.ts:217-224,334-348`, `src/components/Planet.tsx:479-509`

**CAUSE:**
`swapToConstellation`, `swapToStarSystem`, `swapToSpacecraft`, and `swapToGalaxy` all
clear `selectedPlanet` and `cameraTarget`, but none of them clear `highlightedObject3D`.
If a user hovers a planet in the Atlas (MainHUD.tsx:326 sets `highlightedObject3D`),
then immediately triggers a scene swap, the selection ring on that planet continues to
render in `useFrame` (Planet.tsx:480-509) even though the planet may be invisible.

Since the planet group's visibility is managed separately by `GalaxyContent.useFrame`
(SolarSystem.tsx:67-72), this is mostly a wasted-computation issue, but the highlight
state is stale and could cause a flash if the user returns to galaxy view.

**FIX:**
Add `highlightedObject3D: null` to the `set()` calls in all `swapTo*` actions.

**SEVERITY:** MEDIUM

---

## 4. Z-Index Stacking Issues

### BUG #9: SensorReadout (z:60) renders above CommandPalette overlay (z:100) visually correct, but tether SVG (z:59) can appear behind MainHUD (z:30)

**FILE:** `src/components/SensorReadout.tsx:67,209`, `src/components/ui/MainHUD.tsx:166,182`, `src/components/ui/CommandPalette.tsx:302`

**CAUSE:**
Z-index map across the codebase:
- GalacticCoordinates: z-index 5
- POIPanel: z-10 (Tailwind class)
- PlanetContextBar: z-index 15
- ScaleIndicator: z-index 15
- Panel system (.panel-container): z-index 20
- DetailPanel: z-index 25
- MainHUD (minimized): z-index 30
- MainHUD (expanded): z-index 30
- LocationBreadcrumb: z-index 40
- StarTooltip: z-50 (Tailwind class)
- StarInteraction Html: zIndexRange [50, 0]
- SensorReadout tether: z-index 59
- SensorReadout card: z-index 60
- CommandPalette: z-index 100
- ImageLightbox: z-index 9999

The tether SVG at z:59 covers the full viewport. If the MainHUD panel (z:30) has
`pointerEvents: auto`, clicks pass through the tether (pointerEvents: none), so this
is not a click-blocking issue. However, the visual stacking can be confusing when both
are visible: the tether line visually crosses over the MainHUD content.

**FIX:**
Consider rendering the tether line at the same z-index as the card (z:60) or clipping
it to avoid the MainHUD area.

**SEVERITY:** LOW

---

### BUG #10: POIPanel (z-10) renders behind MainHUD (z-30) when both are open

**FILE:** `src/components/POIPanel.tsx:266`, `src/components/ui/MainHUD.tsx:166`

**CAUSE:**
POIPanel uses `className="absolute bottom-6 right-6 z-10"`. Its dropdown panel at line 277
is `absolute bottom-12 right-0` relative to the z-10 parent. If the MainHUD is expanded
(z-30, width 30vw), on viewports where 30vw extends to the right side, the MainHUD overlaps
the POIPanel button area.

In practice, MainHUD is left-aligned and POIPanel is right-aligned, so overlap only occurs
on very narrow viewports (<600px) where 30vw + POIPanel width exceeds viewport. But the
POIPanel dropdown (`w-80` = 320px) could clip against the right edge on smaller screens
(no `max-h` overflow handling for horizontal overflow).

**FIX:**
Add `max-width: calc(100vw - 48px)` or similar to the POIPanel dropdown to prevent
horizontal overflow.

**SEVERITY:** LOW

---

## 5. Cursor State Issues

### BUG #11: Multiple components fight over document.body.style.cursor — ⚠️ PARTIALLY FIXED (needs verification)

**FILE:** Multiple files (see cursor grep results)

**CAUSE:**
At least 8 different components directly set `document.body.style.cursor`:
- StarInteraction.tsx (pointer/default)
- StarLabels.tsx (pointer/default)
- ConstellationLabels.tsx (pointer/default)
- Planet.tsx (pointer/default) x2 (planet + moon)
- AsteroidBelt.tsx (pointer/default)
- SunBeacon.tsx (pointer/auto -- note: uses 'auto' not 'default')
- StarDetail.tsx (pointer/default)
- Oumuamua.tsx (pointer/default)

Each sets cursor independently with no coordination. If two hoverable objects overlap
(e.g., a star label near a constellation label), both fire `onPointerOver` but only one
fires `onPointerOut`, leaving the cursor stuck as 'pointer'. This is especially problematic
with `SunBeacon.tsx` which uses `cursor = 'auto'` (line 136) instead of `'default'`,
creating inconsistency.

More critically: when a 3D object unmounts while hovered (e.g., planet hidden by
`GalaxyContent` visibility toggle at SolarSystem.tsx:70-71), the `onPointerOut` event
never fires, and the cursor stays as 'pointer' permanently until another hover event
resets it.

**FIX:**
Centralize cursor management: use a single priority-based cursor state (e.g., in a
module-level ref) where each component registers/unregisters its desired cursor. The
highest-priority active cursor wins.

**SEVERITY:** HIGH

---

### BUG #12: SunBeacon uses 'auto' while everything else uses 'default'

**FILE:** `src/components/SunBeacon.tsx:136`

**CAUSE:**
`handlePointerOut` sets `document.body.style.cursor = 'auto'` instead of `'default'`.
On most browsers `auto` and `default` behave identically, but `auto` inherits from
parent CSS while `default` forces the arrow cursor. If any parent has a custom cursor
style, `auto` will not reset to the expected arrow.

**FIX:**
Change to `'default'` for consistency.

**SEVERITY:** LOW

---

## 6. Panel Dismiss / Cleanup

### BUG #13: CommandPalette AnimatePresence exit animation never plays

**FILE:** `src/components/ui/CommandPalette.tsx:296,305-311`

**CAUSE:**
When `isOpen` is false, the component returns `null` at line 296 (`if (!isOpen) return null`).
The `AnimatePresence` wrapper at line 305 wraps the inner `motion.div`, but it is itself
inside the `isOpen` guard. When `isOpen` becomes false, the entire component (including
`AnimatePresence`) is removed from the DOM, so `AnimatePresence` never gets a chance to
play the `exit` animation (`opacity: 0, y: -20` at line 310).

**FIX:**
Move the `isOpen` check to conditionally render the `motion.div` children INSIDE
`AnimatePresence`, not outside it. The `AnimatePresence` must remain mounted to detect
child unmounting.

**SEVERITY:** MEDIUM

---

### BUG #14: MainHUD search input retains value across category switches

**FILE:** `src/components/ui/MainHUD.tsx:95-96,100`

**CAUSE:**
`search` state (line 95) is shared across all categories. `handleCategory` (line 100) only
resets `selectedItemLabel`, not `search`. So if a user types "Юпитер" in the solar system
category, switches to constellations, the search filter still applies "Юпитер" and shows
no results. This is arguably intentional cross-category search, but it is surprising UX
because the search input is visually inside each category's content area.

**FIX:**
Either clear search on category change, or move the search input above the category
tabs to signal that it is global.

**SEVERITY:** LOW

---

## 7. CSS Transition / Animation Issues

### BUG #15: DetailPanel slide animation replays on every content update

**FILE:** `src/components/ui/DetailPanel.tsx:18`

**CAUSE:**
DetailPanel has `className="hud-slide-right"` (line 18), which applies the CSS animation
`hud-slide-right 0.35s ease-out both` (glass.css:107). This animation uses `animation-fill-mode: both`,
meaning it plays once and stays. However, if `codexState` toggles from 'hidden' to 'open'
rapidly (user clicks different objects), the component unmounts and remounts, replaying
the slide animation each time. This causes a jarring horizontal slide for every object
selection, even when the panel is already visible.

**FIX:**
Only apply the slide animation on initial mount (first time panel appears). On subsequent
object changes, cross-fade the content instead.

**SEVERITY:** MEDIUM

---

### BUG #16: sensor-exit animation has pointer-events:none but card ref is still accessible

**FILE:** `src/components/ui/glass.css:130`, `src/components/SensorReadout.tsx:191`

**CAUSE:**
The `.sensor-exit` class sets `pointer-events: none` (glass.css:130), which correctly
prevents interaction during the exit animation. However, the `cardRef` (line 90) is still
mounted and accessible. The auto-dismiss handler at line 147-160 checks
`cardRef.current?.contains(target)` to prevent dismissing on self-click. During the exit
animation, the card is visually fading but `cardRef.current` still exists, so rapid clicks
during the 200ms exit window could interact with the fading card. The CSS `pointer-events:none`
on the parent prevents this in practice, but it is a fragile assumption.

**FIX:**
Guard dismiss handlers with the `exiting` state flag.

**SEVERITY:** LOW

---

## 8. Responsive / Viewport Issues

### BUG #17: GalacticCoordinates overlaps PlanetContextBar at bottom center

**FILE:** `src/components/ui/GalacticCoordinates.tsx:95-98`, `src/components/ui/PlanetContextBar.tsx:49-53`

**CAUSE:**
Both are `position: fixed; bottom` and `left: 50%; transform: translateX(-50%)`.
GalacticCoordinates renders at `bottom: 16` when `zoomLevel === 'GALAXY'`.
PlanetContextBar renders at `bottom: 0` when `zoomLevel === 'SYSTEM' && selectedPlanet`.

In App.tsx, `GalacticCoordinates` only renders when `isGalaxy` (line 206), and
`PlanetContextBar` only renders when `isSystem && selectedPlanet` (line 209).
These conditions are mutually exclusive (`zoomLevel` can only be one value), so
they should never overlap.

However, during the transition between zoom levels (which happens gradually based on
camera distance), there is a brief moment where the zoom level flips but the component
hasn't unmounted yet (300ms CSS transition on `zoom-hud-element`). During this window,
both could be visible simultaneously -- though GalacticCoordinates uses the CSS transition
class while PlanetContextBar does not, so they would both render at bottom-center.

**FIX:**
Add the `zoom-hud-element` transition class to PlanetContextBar for consistent
enter/exit behavior.

**SEVERITY:** LOW

---

### BUG #18: MainHUD panel extends beyond viewport on narrow screens

**FILE:** `src/components/ui/MainHUD.tsx:182`

**CAUSE:**
MainHUD uses `width: '30vw', minWidth: 340, maxWidth: 560`. On viewports narrower
than 1133px (340/0.3), the panel takes `minWidth: 340px`. On viewports narrower than
~700px, this 340px panel leaves very little space for the canvas and the right-side
DetailPanel (also `minWidth: 340`). Both panels can overlap or push content off-screen.

The `usePanelStore.open()` handler has a small-screen guard (`SMALL_SCREEN_WIDTH = 1400`)
that auto-minimizes other panels on narrow viewports, but it only minimizes panels in
the same position. Since MainHUD (left) and DetailPanel (right) are in different positions,
they can both be `'open'` simultaneously on screens under 700px.

**FIX:**
On viewports under 700px, treat left+right as exclusive (only one open at a time).

**SEVERITY:** MEDIUM

---

## 9. Three.js Object Lifecycle

### BUG #19: StarLabels drei Text onPointerOver/Out never cleans up cursor on unmount — ✅ FIXED (needs verification)

**FILE:** `src/components/StarLabels.tsx:43-48`

**CAUSE:**
`StarLabels` renders multiple `<Text>` components with `onPointerOver` setting cursor
to 'pointer' and `onPointerOut` setting it to 'default'. If `StarLabels` unmounts while
the cursor is hovering over a star label (e.g., SpaceBackdrop is conditionally hidden
at SolarSystem.tsx:167 during constellation/spacecraft detail), `onPointerOut` never fires.
The cursor stays as 'pointer'.

This is a specific instance of the general cursor management problem (BUG #11), but
especially likely here because `SpaceBackdrop` unmounts entirely during scene swaps.

**FIX:**
Add a cleanup effect that resets cursor on unmount, or use the centralized cursor
system proposed in BUG #11.

**SEVERITY:** HIGH

---

### BUG #20: ConstellationLabels cursor stuck after flying to constellation — ✅ FIXED (needs verification)

**FILE:** `src/components/ConstellationLabels.tsx:54-59`

**CAUSE:**
Same pattern as BUG #19. ConstellationLabels live inside SpaceBackdrop, which unmounts
during constellation-detail view. If the user clicks a constellation label to fly to it,
the label sets cursor to 'pointer' on hover, then SpaceBackdrop unmounts (hiding
ConstellationLabels), and `onPointerOut` never fires.

**FIX:**
Same as BUG #19.

**SEVERITY:** HIGH

---

## Summary

| # | Component | Severity | Type |
|---|-----------|----------|------|
| 1 | StarInteraction/StarTooltip | CRITICAL | Stuck label during fly-to |
| 2 | StarInteraction | LOW | Ghost screen coordinates |
| 3 | StarInteraction | MEDIUM | Info card survives scene swap |
| 4 | SensorReadout | LOW | Full-viewport SVG performance |
| 5 | SensorReadout | MEDIUM | Position flash at (0,0) |
| 6 | SensorReadout | HIGH | Dismiss timeout race condition |
| 7 | Planet | LOW | Emissive glow on material swap |
| 8 | useAppStore | MEDIUM | highlightedObject3D not cleared |
| 9 | Z-index stacking | LOW | Tether line crosses MainHUD |
| 10 | POIPanel | LOW | Horizontal overflow on small screens |
| 11 | Cursor management | HIGH | Multiple components fight over cursor |
| 12 | SunBeacon | LOW | Uses 'auto' instead of 'default' |
| 13 | CommandPalette | MEDIUM | Exit animation never plays |
| 14 | MainHUD | LOW | Search persists across categories |
| 15 | DetailPanel | MEDIUM | Slide animation replays |
| 16 | SensorReadout | LOW | Exit animation click race |
| 17 | GalacticCoordinates | LOW | Overlap during zoom transition |
| 18 | MainHUD/DetailPanel | MEDIUM | Both open on narrow screens |
| 19 | StarLabels | HIGH | Cursor stuck on unmount |
| 20 | ConstellationLabels | HIGH | Cursor stuck on unmount |
