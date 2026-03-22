# ENGINE FLOWS -- UX Interaction Audit

Every user interaction traced through the code: what the user expects vs what actually happens.

Audited files:
- `src/stores/useAppStore.ts` -- global state and actions
- `src/stores/usePanelStore.ts` -- panel state management
- `src/components/CameraController.tsx` -- camera input, ESC, flight
- `src/core/cameraPhases.ts` -- flight state machine (align/pause/fly/follow)
- `src/core/flyTo.ts` -- flyToTarget helper
- `src/core/types.ts` -- FlyTarget, CanvasScene, CameraState
- `src/components/Planet.tsx` -- planet click, follow, selection ring
- `src/components/StarInteraction.tsx` -- star hover/click/double-click
- `src/components/SensorReadout.tsx` -- planet info card overlay
- `src/components/SensorProjector.tsx` -- 3D-to-screen projection
- `src/components/ConstellationLabels.tsx` -- constellation label click
- `src/components/ui/MainHUD.tsx` -- Atlas panel, planet hover, navigation
- `src/components/ui/NavigationSelector.tsx` -- flight/teleport picker
- `src/components/ui/PlanetContextBar.tsx` -- prev/next planet cycling
- `src/components/ui/CommandPalette.tsx` -- global search
- `src/components/ui/DetailPanel.tsx` -- Codex panel wrapper
- `src/components/ui/StellarCodex.tsx` -- codex data loading
- `src/components/POIPanel.tsx` -- bottom-right navigation panel
- `src/App.tsx` -- keyboard shortcuts, component layout
- `src/components/SolarSystem.tsx` -- Canvas scene structure

---

## FLOW 1: Click planet in 3D

```
FLOW: User clicks a planet mesh in the 3D viewport
EXPECTS: Camera flies to planet, info card appears, planet is highlighted
ACTUAL:
  1. Planet.tsx handleClick fires (after drag threshold check)
  2. stopPropagation prevents the click from reaching other objects
  3. store.selectPlanet(data) -- sets selectedPlanet in useAppStore
  4. store.setHighlightedObject({ type: 'planet', id: data.name }) -- selection ring
  5. store.setCameraTarget(worldPos, data.radius) -- starts camera follow
  6. followingRef.current = true -- marks this planet for continuous follow
  7. CameraController.handleFollow() detects cameraTarget on next frame:
     - Computes orbit distance (radius * 4 + 2)
     - Smoothly blends camera to orbit position via sCurve (1.5s blend)
  8. SensorProjector projects cameraTarget.position to screen coords
  9. SensorReadout renders the info card at projected position
 10. MainHUD auto-switches to 'solar-system' category
 11. SolarSystemContent scrolls to the clicked planet in the Atlas list
VERDICT: OK -- CORRECT
```

## FLOW 2: Click star in 3D

```
FLOW: User clicks a star point sprite in the galaxy view
EXPECTS: Star is selected, info tooltip appears
ACTUAL:
  1. StarInteraction.onPointerUp fires (checks drag threshold)
  2. If hoveredRef.current exists (octree found a star under cursor):
     a. starHoverState.selected = star (module-level mutable)
     b. selectedInfo state is set with name, magnitude, distance, connector
     c. An Html overlay renders at the star's 3D position with info + "POVECE" button
  3. If no star is hovered but one is already selected:
     a. Deselects the star (starHoverState.selected = null)
  4. Single click does NOT fly to the star -- only pins/unpins info
  5. Double-click (onDblClick) triggers flyToStar:
     a. Resolves systemId from HR_TO_SYSTEM or creates a solo system
     b. Calls flyToTarget with position offset -40 units from star
     c. Clears selectedInfo and hover state
  6. The "POVECE" button opens usePanelStore.selectObject -> DetailPanel/Codex
VERDICT: OK -- CORRECT, but the two-step interaction (click to pin, double-click to fly)
  is not discoverable. No tooltip explains double-click = fly.
ISSUE: Users may click a star expecting to fly to it. The info card shows a "POVECE"
  button but no "fly to" button. The double-click shortcut is hidden.
```

## FLOW 3: Click constellation label in 3D

```
FLOW: User clicks a constellation name label floating in the galaxy
EXPECTS: Camera flies to that constellation and shows its detail view
ACTUAL:
  1. ConstellationLabels.tsx handleClick fires (drag threshold check)
  2. Computes a fly position at 55% of the way to the sky sphere label
  3. Calls setFlyTarget with constellationAbbr set
  4. CameraController.handleFlightInit picks up the target:
     a. Computes alignment quaternion (camera turns toward target)
     b. Pre-mounts constellation detail (setViewingConstellation)
     c. Sets cameraState to 'aligning'
  5. Alignment phase: camera smoothly rotates (1.5s)
  6. Pause phase: waits for shader compilation (0.8s min)
  7. Flying phase: camera flies along sCurve path
  8. At swapFrac: swapToConstellation fires:
     - Sets activeScene to 'constellation-detail'
     - Camera repositioned to z=80 looking at z=-1
     - ConstellationDetail component renders
  9. App.tsx shows "Towards Milky Way" back button at bottom-left
VERDICT: OK -- CORRECT
```

## FLOW 4: Press ESC at each stage

```
FLOW: User presses Escape in various states
EXPECTS: Progressively undo/back out of current context

CASE 4A: ESC while camera is flying/aligning/pausing
ACTUAL:
  1. CameraController.onKeyDown detects ESC
  2. Checks cameraState first -- matches 'flying', 'aligning', or 'pausing'
  3. Sets cameraState to 'idle', clears flightState.intensity
  4. Calls store.setFlyTarget(null)
  5. Camera stops mid-flight at current position
  6. stopImmediatePropagation prevents other ESC handlers
VERDICT: OK -- CORRECT. Flight cancels instantly.

CASE 4B: ESC while orbiting a planet (selectedPlanet + cameraTarget set)
ACTUAL:
  1. CameraController.onKeyDown: flight states don't match
  2. Falls to: selectedPlanet || cameraTarget check -> true
  3. Calls store.selectPlanet(null) + store.clearCameraTarget()
  4. Planet.tsx followingRef detects cameraTarget is null -> stops following
  5. SensorReadout disappears (selectedPlanet is null)
  6. Camera is released to free-flight mode
VERDICT: OK -- CORRECT

CASE 4C: ESC while viewing a constellation detail
ACTUAL:
  1. First ESC: no flight, no selectedPlanet, no focusedConstellation
  2. Falls to: activeScene.type !== 'galaxy' check -> true
  3. Calls store.swapToGalaxy()
  4. Restores galaxy camera, clears viewingConstellation
  5. ConstellationDetail unmounts, galaxy view restores
VERDICT: OK -- CORRECT

CASE 4D: ESC while viewing a star system detail
ACTUAL: Same as 4C -- swapToGalaxy is called
VERDICT: OK -- CORRECT

CASE 4E: ESC while a star is selected (pinned) in galaxy view
ACTUAL:
  1. StarInteraction also has its own ESC handler on window
  2. CameraController ESC uses capture phase (true) -- fires FIRST
  3. CameraController finds no flight, no selectedPlanet, no cameraTarget,
     no focusedConstellation, activeScene is galaxy -> handled = false
  4. Event propagates to StarInteraction's handler
  5. StarInteraction clears starHoverState.selected and selectedInfo
VERDICT: PARTIAL -- Two ESC handlers on keydown, both on window.
  CameraController uses capture (fires first). Since nothing matches,
  it lets the event through. StarInteraction then handles it.
  This WORKS but is fragile -- if CameraController ever sets handled=true
  for another reason, StarInteraction's ESC won't fire.
ISSUE: The star ESC handler at StarInteraction.tsx line 387 does NOT call
  stopImmediatePropagation, so there's no isolation. If both handlers
  want to act on ESC in the same frame, the star handler could clear
  selection AFTER CameraController already did something else.
```

## FLOW 5: Click planet name in Atlas (MainHUD)

```
FLOW: User clicks "Jupiter" text in the left Atlas panel's planet list
EXPECTS: Planet gets selected, camera flies to it, info shows
ACTUAL:
  1. SolarSystemContent renders planet rows as buttons
  2. onClick={() => setOverlayPlanet(planet.name)} -- opens PlanetOverlay
  3. PlanetOverlay shows: satellite count, atmosphere type, missions, temperature
  4. It does NOT select the planet in 3D or fly to it
  5. The overlay has an onMore button that opens the Codex (DetailPanel)
  6. To actually navigate, user must click the separate "up-right arrow" icon
VERDICT: CONFUSING -- Clicking a planet name in Atlas opens an info overlay
  within the Atlas panel, NOT a 3D interaction. The navigation arrow is separate.
ISSUE: Planet name click = info overlay. Arrow click = NavigationSelector.
  Users may expect clicking the name itself to fly to the planet.
  The flow is: name click -> overlay -> "KODEKS" button -> DetailPanel.
  Or: arrow click -> NavigationSelector -> POLET/TELEPORT.
  Two parallel paths that do very different things.
```

## FLOW 6: Click arrow in Atlas -> NavigationSelector -> POLET (flight)

```
FLOW: User clicks the "up-right arrow" next to a planet name, then clicks POLET
EXPECTS: Camera flies to that planet with warp animation
ACTUAL:
  1. Arrow click calls handlePlanetNav(planet) -> sets navTarget state
  2. NavigationSelector renders below that planet row
  3. handleNavigate('flight') fires:
     a. If not in galaxy scene, swapToGalaxy() first
     b. Calls flyToTarget with planet position from planetPositions map
  4. NavigationTarget has planetName but NO systemId
  5. CameraController picks up flyTarget:
     - Aligns, pauses, flies (full warp animation)
     - No swapToStarSystem since systemId is undefined
     - Flight completes at the planet's position
  6. However: flyToTarget does NOT call selectPlanet or setCameraTarget
  7. After flight ends, camera is at the planet but NOT orbiting it
  8. The planet is NOT selected in the store
  9. No SensorReadout appears, no following starts
VERDICT: BROKEN -- Flight mode flies the camera TO the planet's vicinity
  but does not actually select or follow the planet. User arrives near
  Jupiter but the camera is in free-flight, not orbiting.
ISSUE: NavigationSelector.handleNavigate('flight') at line 85-92 calls
  flyToTarget but never calls selectPlanet/setCameraTarget. Compare with
  the 'teleport' path at lines 93-108 which correctly calls selectPlanet
  + setCameraTarget. The flight path is missing this post-arrival setup.
  Location: src/components/ui/NavigationSelector.tsx lines 84-92.
```

## FLOW 7: Click arrow in Atlas -> NavigationSelector -> TELEPORT

```
FLOW: User clicks the arrow, then clicks TELEPORT
EXPECTS: Camera instantly teleports to the planet and starts orbiting
ACTUAL:
  1. handleNavigate('teleport') fires:
     a. If not in galaxy scene, swapToGalaxy() first
     b. Calls store.teleportToTarget(position, lookAt)
     c. teleportToTarget sets worldOffset directly, orients camera
     d. Then finds the planet by name and calls selectPlanet + setCameraTarget
  2. Planet.tsx detects isSelected=true, followingRef starts, camera orbits
  3. SensorReadout renders with planet info
VERDICT: OK -- CORRECT. Teleport works properly.
```

## FLOW 8: Click prev/next in PlanetContextBar

```
FLOW: User clicks "< Mars" or "Saturn >" in the bottom planet navigation bar
EXPECTS: Camera smoothly transitions to adjacent planet
ACTUAL:
  1. PlanetContextBar.goToPlanet fires with wrapped index
  2. Calls store.selectPlanet(planet) -- updates selectedPlanet
  3. Calls store.setHighlightedObject for selection ring
  4. Gets position from planetPositions map
  5. Calls store.setCameraTarget(pos, radius)
  6. In Planet.tsx, the OLD planet detects isSelected=false, followingRef stays true
     but cameraTarget still points near old planet -> next frame
     the new planet's useFrame detects isSelected=true, sets followingRef=true
  7. CameraController.handleFollow: followInitialized.current is already true
     from following the previous planet, so it DOES NOT reinitialize orbit params.
     The orbit angles/distance carry over from the previous planet.
  8. Camera smoothly reorients to new planet target position
  9. SensorReadout updates to show new planet info
VERDICT: PARTIAL -- The transition works but orbit parameters (theta, phi,
  distance) carry over from the previous planet. If you were zoomed in very
  close to Mercury and click "Next" to Venus, the camera keeps the same
  relative orbit distance, which may be too close or too far for the new
  planet's radius.
ISSUE: handleFollow does not reinitialize followDistance when the cameraTarget
  changes to a different planet. The followInitialized flag stays true
  because cameraTarget never becomes null between the selectPlanet calls.
  Location: src/core/cameraPhases.ts handleFollow, lines 331-377.
  The old planet's useFrame may update cameraTarget.position for one frame
  before the new planet takes over, causing a brief position jump.
```

## FLOW 9: Press "/" -> CommandPalette -> type "Jupiter" -> Enter

```
FLOW: User presses "/" to open search, types a planet name, presses Enter
EXPECTS: Navigates to that planet (fly or show info)
ACTUAL:
  1. App.tsx keydown handler intercepts "/" (or "F"):
     - Calls paletteResetRef.current() to reset search state
     - Sets isCommandPaletteOpen = true
  2. CommandPalette renders with focus on input
  3. User types "Jupiter" -- results filter to matching items
  4. Enter key fires selectResult(results[focusIndex]):
     a. Calls usePanelStore.selectObject({ label, type, rgb })
     b. This opens the Codex panel (DetailPanel) with the object's info
     c. Closes the CommandPalette
  5. The camera does NOT move. No navigation happens.
  6. Only the Codex panel opens on the right side with wiki/data content
VERDICT: CONFUSING -- Enter opens the Codex (info panel), NOT navigation.
  The footer hint says "Enter = open" and "Shift+Enter = fly to".
  However, users who type and hit Enter likely expect to GO there.
ISSUE: The distinction between "open info" and "fly to" requires reading
  the footer hint. Enter = Codex is counterintuitive for a search that
  shows planets in space. Most users expect Enter = navigate.
```

## FLOW 10: Press "/" -> CommandPalette -> Shift+Enter

```
FLOW: User opens search, selects a result, presses Shift+Enter
EXPECTS: Camera flies to the selected object
ACTUAL:
  1. handleKeyDown detects Shift+Enter
  2. Calls navigateToResult(results[focusIndex])
  3. navigateToResult at line 246-251 does:
     - onClose() -- closes the palette
     - NOTHING ELSE. The function body is:
       const navigateToResult = useCallback((_item: SearchResult) => {
         onClose();
       }, [onClose]);
  4. There's a TODO comment above it (lines 242-245):
     "// TODO: Wire fly-to navigation once object position resolver is available."
VERDICT: BROKEN -- Shift+Enter is advertised in the footer as "fly to"
  but the handler is a stub. It just closes the palette.
ISSUE: src/components/ui/CommandPalette.tsx lines 246-251. The navigateToResult
  function is unimplemented. The footer at line 494 promises "Shift+Enter = fly to"
  but nothing happens. This is a shipped TODO.
```

## FLOW 11: Press keys 1-8

```
FLOW: User presses number keys 1 through 8
EXPECTS: Navigates to the corresponding planet (1=Mercury, 8=Neptune)
ACTUAL:
  1. App.tsx keydown handler detects digit 1-8
  2. If activeScene is not galaxy, calls swapToGalaxy() first
  3. Calls store.selectPlanet(PLANETS[digit - 1])
  4. This sets selectedPlanet but does NOT set cameraTarget
  5. Planet.tsx detects isSelected=true, sets followingRef=true
  6. On next useFrame, followingRef is true and the planet calls
     setCameraTarget with its position
  7. CameraController.handleFollow picks up the cameraTarget
  8. Camera transitions to orbit the selected planet
  9. SensorReadout renders
VERDICT: OK -- CORRECT. The camera arrives at the planet. The planet
  self-reports its cameraTarget via followingRef each frame.
  Note: There's a 1-frame delay before the cameraTarget is set
  (Planet.tsx useFrame must run once), but this is imperceptible.
```

## FLOW 12: Press 0 or H (Home/Sun)

```
FLOW: User presses 0 or H key
EXPECTS: Camera flies to the Sun
ACTUAL:
  1. App.tsx handler detects '0' or 'h' or 'H'
  2. If not in galaxy scene, swapToGalaxy()
  3. Calls selectPlanet(null) -- deselects any planet
  4. Calls flyToTarget({ position: (0, 5, 20), label: 'Sun' })
  5. CameraController picks up the fly target
  6. Camera aligns, pauses, then flies to (0, 5, 20)
  7. No lookAt specified, so camera looks toward -position (origin)
  8. Arrives near the Sun with no planet selected
VERDICT: OK -- CORRECT. Camera flies to a viewpoint near the Sun.
```

## FLOW 13: Press Backspace

```
FLOW: User presses Backspace
EXPECTS: Returns to galaxy view / previous view
ACTUAL:
  1. App.tsx handler detects 'Backspace'
  2. Calls useAppStore.getState().swapToGalaxy()
  3. restoreGalaxyCamera restores saved camera position/orientation
  4. Clears all detail state: viewingStar, viewingConstellation, etc.
  5. Returns to galaxy view
VERDICT: PARTIAL -- Works correctly when in a detail view. However:
  - If already in galaxy view, Backspace calls swapToGalaxy anyway
  - restoreGalaxyCamera consumes the save (one-shot), so pressing
    Backspace twice will restore to origin the second time
  - No visual feedback that "you're already at galaxy level"
ISSUE: No guard against pressing Backspace when already in galaxy view.
  The second press restores to (0, 30, 80) -- the initial camera position --
  if hasGalaxySave is false after the first restore consumed it.
```

## FLOW 14: Click "KODEKS ->" in SensorReadout

```
FLOW: User clicks the "KODEKS ->" button in the planet info card
EXPECTS: Opens detailed codex/encyclopedia panel for that planet
ACTUAL:
  1. SensorReadout.handleCodex fires:
     a. Creates a SelectedObject with planet's nameBg, type, rgb
     b. Calls usePanelStore.selectObject(obj)
     c. This sets selectedObject in PanelStore and opens codex panel
     d. Calls useAppStore.selectPlanet(null) -- deselects the planet!
  2. selectPlanet(null) clears selectedPlanet
  3. SensorReadout disappears (selectedPlanet is null)
  4. Planet.tsx: followingRef stays true but cameraTarget is still set
     from the follow loop. Planet detects no cameraTarget next frame -> stops.
  5. CameraController: followInitialized becomes false since cameraTarget
     was not explicitly cleared (only selectPlanet was cleared).
     Actually: clearCameraTarget is NOT called here, so cameraTarget persists!
  6. Camera keeps following the planet even though SensorReadout dismissed.
  7. DetailPanel renders on the right with StellarCodex content
VERDICT: PARTIAL -- The Codex opens correctly, but the planet is deselected
  while cameraTarget is NOT cleared. This creates a split state:
  - Camera is still following the planet (cameraTarget exists)
  - But selectedPlanet is null, so SensorReadout is gone
  - Planet.tsx followingRef: since isSelected is now false and cameraTarget
    still exists, the planet continues updating cameraTarget position.
    BUT the `isSelected` check at line 416 won't trigger followingRef
    to become true again if it was somehow reset.
  Result: Camera continues orbiting (good UX) but pressing ESC will
  clear cameraTarget, which is the only way to stop following.
ISSUE: selectPlanet(null) without clearCameraTarget creates inconsistent state.
  Location: src/components/SensorReadout.tsx line 170.
```

## FLOW 15: Scroll wheel while SensorReadout is open

```
FLOW: User scrolls the mouse wheel while a planet info card is visible
EXPECTS: Zoom in/out on the planet
ACTUAL:
  1. SensorReadout has an auto-dismiss on wheel:
     - After 500ms grace period, any wheel event calls dismiss()
     - dismiss() calls selectPlanet(null) after 200ms animation
  2. CameraController.onWheel also fires:
     - Since cameraTarget exists and followInitialized is true,
       it adjusts followDistance (zoom in/out on orbit)
  3. Race condition:
     a. Wheel fires -> SensorReadout schedules dismiss (200ms delay)
     b. During those 200ms, CameraController processes the zoom
     c. After 200ms, selectPlanet(null) fires, SensorReadout disappears
     d. cameraTarget is NOT cleared (same issue as Flow 14)
  4. Net result: The card dismisses, but camera keeps orbiting.
     The zoom adjustment from the scroll was applied.
VERDICT: CONFUSING -- User scrolls expecting to zoom on the planet,
  but the info card disappears. The camera does zoom (briefly) then
  the card vanishes. The planet-follow orbit continues though.
ISSUE: Auto-dismiss on scroll conflicts with orbit zoom. The 500ms
  grace period helps for initial camera movement, but any deliberate
  zoom also triggers dismiss. Location: SensorReadout.tsx lines 134-141.
  Users who want to zoom in on a planet while reading its card cannot.
```

## FLOW 16: Click empty space while SensorReadout is open

```
FLOW: User clicks on empty 3D space (not on a planet or UI)
EXPECTS: Deselects current planet, card disappears
ACTUAL:
  1. SensorReadout auto-dismiss on pointerdown fires:
     a. Checks if click is inside the card itself -> no
     b. Checks if click is on UI panel (.glass, data-ui-panel, .panel-container) -> no
     c. requestAnimationFrame -> checks if selectedPlanet is still the same
     d. If yes, calls dismiss() which selectPlanet(null) after 200ms
  2. The click also hits Planet.tsx handlePointerOut on the planet mesh
     (if the cursor moves off the planet)
  3. SensorReadout disappears, camera stays in follow orbit
  4. cameraTarget is NOT cleared
VERDICT: PARTIAL -- Card dismisses but camera keeps orbiting.
  User may be confused that they clicked "away" but camera is still
  locked onto the planet. ESC is needed to fully disengage.
ISSUE: Clicking empty space dismisses the info card but does not
  release the camera from orbit mode. No visual indicator shows
  that the camera is still in follow mode.
```

## FLOW 17: Click magnifying glass in collapsed sidebar

```
FLOW: User clicks the magnifying glass icon at the bottom of the minimized Atlas
EXPECTS: Opens a search/command palette
ACTUAL:
  1. MainHUD minimized state renders a vertical icon strip
  2. Bottom icon is magnifying glass with onClick={onOpenSearch}
  3. onOpenSearch is passed from App.tsx -> openCommandPalette()
  4. This calls paletteResetRef.current() (clears search state)
  5. Sets isCommandPaletteOpen = true
  6. CommandPalette renders centered at top of screen
VERDICT: OK -- CORRECT. Opens the command palette.
```

## FLOW 18: Hover planet in Atlas -> does 3D highlight?

```
FLOW: User hovers over a planet name in the left Atlas panel
EXPECTS: The planet in 3D gets a visual highlight (ring, glow, etc.)
ACTUAL:
  1. SolarSystemContent planet button has onMouseEnter:
     - Calls handlePlanetHover(planet.name)
     - This calls setHighlightedObject({ type: 'planet', id: planet.name })
  2. Planet.tsx useFrame checks highlightedObject3D every frame:
     - If type='planet' and id matches this planet's name
     - Sets isHighlightedRef = true
     - Shows selection ring (selRingRef.visible = true)
     - Animates rotation + opacity pulse
  3. On onMouseLeave:
     - handlePlanetHover(null) -> setHighlightedObject(null)
     - Selection ring hides
VERDICT: OK -- CORRECT. Hovering in Atlas highlights the planet in 3D
  with an animated teal selection ring.
```

## FLOW 19: Click planet in 3D -> does Atlas scroll to it?

```
FLOW: User clicks a planet in 3D, does the Atlas panel scroll to show it?
EXPECTS: Atlas scrolls to the clicked planet's entry
ACTUAL:
  1. Planet.tsx handleClick sets selectedPlanet in store
  2. MainHUD has useEffect watching selectedPlanet:
     - If selectedPlanet exists and atlas is open, switches to 'solar-system' category
  3. SolarSystemContent has useEffect watching selectedPlanet:
     - Finds the planet's row ref: planetRowRefs.current[selectedPlanet.name]
     - Calls el.scrollIntoView({ behavior: 'smooth', block: 'center' })
  4. The planet row scrolls into view in the Atlas panel
VERDICT: OK -- CORRECT. Atlas scrolls to the clicked planet.
  Note: only works if Atlas is 'open', not 'minimized'. If minimized,
  the category icon gets a pulse animation instead (pulseRef).
```

## FLOW 20: In star detail view, press key 3 (planet shortcut)

```
FLOW: User is viewing a star system detail and presses "3" to go to Earth
EXPECTS: Returns to solar system and selects Earth
ACTUAL:
  1. App.tsx keydown handler detects digit 3
  2. Checks store.activeScene.type !== 'galaxy' -> true (it's 'star-detail')
  3. Calls store.swapToGalaxy():
     - Restores galaxy camera
     - Clears viewingStar, viewingConstellation, etc.
     - Sets activeScene to 'galaxy'
  4. Then calls store.selectPlanet(PLANETS[2]) -- Earth
  5. Planet.tsx detects isSelected=true on next frame
  6. Camera transitions to orbit Earth
VERDICT: OK -- CORRECT. Returns to galaxy and selects the target planet.
  The galaxy camera restore + planet select happens synchronously,
  so the user sees a direct transition.
```

## FLOW 21: First-time user experience

```
FLOW: A brand new user opens the application for the first time
EXPECTS: Some form of guidance, tutorial, or visual hint on what to do
ACTUAL:
  1. Camera starts at worldOffset = (0, 30, 80), looking toward origin
  2. This positions the camera slightly above and behind the solar system
  3. The Sun and planets are visible, orbiting with labels
  4. The Atlas panel is open on the left (INITIAL_PANELS.atlas = 'open')
  5. The POI "Navigation" button is visible at bottom-right
  6. Galaxy/Constellation toggles are visible at top center (if GALAXY zoom)
  7. There is NO tutorial, onboarding, tooltip, or welcome message
  8. No keyboard shortcut legend is shown
  9. No "try clicking a planet" hint
 10. The only hint is the CommandPalette footer text (visible only when "/" is pressed)
 11. No first-run detection or localStorage flag
VERDICT: CONFUSING -- No guidance for new users. They see a solar system
  with labeled planets and a complex Atlas panel. The interaction model
  (click planet, double-click star, scroll to fly, drag to rotate) is
  entirely undiscoverable.
ISSUE: No onboarding flow, no keyboard shortcut overlay (e.g., "?" key),
  no tooltips on first interaction. Advanced users will explore, but
  casual users may not realize they can click planets, fly through space,
  or navigate constellations.
```

---

## CRITICAL CONNECTIONS

Store fields and which components they trigger:

| Store Field | Writer(s) | Reader(s) | Purpose |
|---|---|---|---|
| `selectedPlanet` | Planet.handleClick, selectPlanet(), SensorReadout.dismiss | Planet.tsx (isSelected), SensorReadout, SensorProjector, MainHUD, PlanetContextBar, App.tsx | Current planet selection |
| `cameraTarget` | Planet.handleClick, setCameraTarget, PlanetContextBar, NavigationSelector(teleport) | CameraController.handleFollow, SensorProjector, Planet.useFrame | Camera follow target |
| `flyTarget` | flyToTarget(), setFlyTarget() | CameraController.handleFlightInit | Flight animation target |
| `highlightedObject3D` | MainHUD hover, Planet.handleClick, PlanetContextBar | Planet.useFrame (selection ring) | 3D highlight ring |
| `activeScene` | swapToGalaxy/StarSystem/Constellation/Spacecraft | SceneContent, GalaxyContent, useZoomLevel, CameraController, many guards | Which scene is active |
| `viewingStar` | setViewingStar, cameraPhases pre-mount | SceneContent (StarDetail slot A), StarInteraction | Current star system |
| `pendingStarSystem` | setPendingStarSystem, cameraPhases pre-mount | SceneContent (StarDetail slot B) | Pre-mounted next star |
| `viewingConstellation` | setViewingConstellation, swapToConstellation | ConstellationViewGate, App.tsx back button, breadcrumb | Current constellation |
| `focusedConstellation` | setFocusedConstellation | App.tsx (toggle visibility), breadcrumb | Focused but not yet entered constellation |
| `sceneFading` | setSceneFading | App.tsx (CSS warp class), swapTo* functions | Warp transition animation |
| `viewingSpacecraft` | swapToSpacecraft | SpacecraftViewGate, breadcrumb | Current spacecraft detail |
| `usePanelStore.selectedObject` | selectObject() | DetailPanel, StellarCodex | Codex panel content |
| `usePanelStore.panels.atlas` | open/close/minimize | MainHUD rendering mode | Atlas panel visibility |
| `usePanelStore.panels.codex` | selectObject() auto-opens | DetailPanel visibility | Codex panel visibility |
| `starHoverState` (module-level) | StarInteraction | StarTooltip, StarInteraction | Star hover/select (no React re-renders) |
| `sensorScreenPos` (module-level) | SensorProjector | SensorReadout | 3D-to-screen projection |

---

## GOTCHAS

### 1. selectPlanet(null) does NOT clear cameraTarget

`selectPlanet(null)` only clears `selectedPlanet`. The comment in the store says:
"Don't clear cameraTarget here -- closing the info panel should NOT stop following the planet."
This means dismissing SensorReadout (via Codex button, scroll, or empty click) leaves
the camera in orbit mode. Only ESC clears cameraTarget (via CameraController keydown).

**Impact**: After pressing "KODEKS" the camera keeps orbiting but the user has no visual
indicator that orbit mode is active. Clicking elsewhere doesn't help.

### 2. CanvasScene type is incomplete

`CanvasScene` in `src/core/types.ts` only has 3 variants: `galaxy`, `star-detail`,
`constellation-detail`. But the store and components use `spacecraft-detail` with
`spacecraftId`. This works at runtime because TypeScript uses structural typing and the
store casts `as CanvasScene`, but it means `activeScene.spacecraftId` accesses are unsafe
-- they go through `as` casts or property access on `Record<string, unknown>`.

**Location**: `src/core/types.ts` line 15-18 vs `src/stores/useAppStore.ts` line 326.

### 3. FlyTarget type is incomplete

`FlyTarget` in `src/core/types.ts` does not include `spacecraftId`, but
`cameraPhases.ts` accesses `flyTarget.spacecraftId` at lines 238 and 305.
This implies the property is added at call sites but not typed.

### 4. Two ESC handler chains

CameraController registers ESC on `window` with `capture: true` (fires first).
StarInteraction registers ESC on `window` without capture (fires second).
SensorReadout does NOT have its own ESC handler -- it relies on CameraController
clearing selectedPlanet.

Order: CameraController ESC -> StarInteraction ESC.
If CameraController handles ESC (e.g., stops flight), StarInteraction never sees it.
If CameraController doesn't handle it, StarInteraction can clear star selection.

**Risk**: Adding a new ESC handler anywhere could break the chain.

### 5. Scroll dismiss + zoom conflict on SensorReadout

SensorReadout auto-dismisses on any wheel event after 500ms. But CameraController
also processes wheel for orbit zoom. Both fire on the same event. User intent is
ambiguous: are they zooming or dismissing?

**Location**: SensorReadout.tsx lines 134-141 vs CameraController.tsx lines 102-139.

### 6. PlanetContextBar orbit params carry over

When switching planets via prev/next, `handleFollow` does not reset `followDistance`,
`followTheta`, `followPhi` because `followInitialized` stays true (cameraTarget is
never null between planet switches). The orbit parameters from the previous planet
(including zoom level) persist to the next planet.

**Location**: `src/core/cameraPhases.ts` handleFollow lines 338-349.

### 7. Shift+Enter in CommandPalette is a no-op

The footer advertises "Shift+Enter = fly to" but the handler is a stub that only
closes the palette.

**Location**: `src/components/ui/CommandPalette.tsx` lines 246-251.

### 8. NavigationSelector flight mode doesn't select planet

The `flight` path in NavigationSelector calls `flyToTarget` but never calls
`selectPlanet` or `setCameraTarget`. The `teleport` path correctly does both.
After flying to a planet, the camera arrives but doesn't orbit it.

**Location**: `src/components/ui/NavigationSelector.tsx` lines 84-92 vs 93-108.

### 9. SensorReadout dismiss timing

SensorReadout uses a 200ms exit animation during which `selectPlanet(null)` is
delayed. If the user clicks another planet during these 200ms, the deferred
`selectPlanet(null)` could override the new selection.

**Location**: `src/components/SensorReadout.tsx` dismiss callback, lines 106-112.

### 10. Double Backspace resets camera

First Backspace: restores galaxy camera (consumes the save).
Second Backspace: `restoreGalaxyCamera` finds no save, falls through.
`swapToGalaxy` still runs, clearing all detail state but NOT restoring
any camera position (worldOffset stays wherever it was).

### 11. No spacecraftId on FlyTarget at type level

Spacecraft flight uses `flyTarget.spacecraftId` but this field isn't defined on
the `FlyTarget` interface. It only works because TypeScript is not catching the
access (likely via `as any` or object spread with extra fields).

### 12. Star click vs Planet click: different mental models

- Planet: single click = select + orbit + info card
- Star: single click = pin info tooltip. Double-click = fly to.
- Constellation label: single click = fly to + scene swap.

Three different click behaviors for three different object types. No visual indicator
distinguishes which model applies.

### 13. useZoomLevel drives UI visibility

`useZoomLevel` returns GALAXY/SYSTEM/DETAIL based on camera distance and activeScene.
This controls which UI elements are visible:
- GALAXY: constellation/octree toggles, galactic coordinates
- SYSTEM: PlanetContextBar (if planet selected), scale reference
- DETAIL: back buttons, constellation/star detail content

The hysteresis thresholds (500/600 units) mean there's a 100-unit band where the
zoom level doesn't change, preventing flicker at the boundary.
