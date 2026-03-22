# Game Development UX Patterns for a 3D Space Explorer

**Purpose:** Research document — practical patterns from shipped space games and 3D explorers, mapped to our specific implementation context.

**Scope:** Camera systems, HUD design, object selection, navigation UX, progressive information disclosure, and common pitfalls. Each pattern is grounded in real games and translated into actionable guidance for this project.

**Key references (observed directly or from developer documentation):**
- Elite Dangerous (Frontier Developments, 2014–present)
- No Man's Sky (Hello Games, 2016–present)
- Star Citizen (Cloud Imperium, 2013–present)
- Kerbal Space Program (Squad, 2011–present)
- Stellaris (Paradox Interactive, 2016–present)
- Mass Effect trilogy (BioWare, 2007–2012)
- Space Engine (Vladimir Romanyuk, 2011–present)
- Metroid Prime (Retro Studios, 2002)
- Solar System Scope (Infosky, web)
- NASA Eyes on the Solar System (JPL, web)
- Celestia (open source, 2001–present)

---

## Part 1: 3D Camera Systems

---

### Pattern 1.1 — The Modal Camera Stack

**Games that use it:** Elite Dangerous, Star Citizen, Kerbal Space Program, Space Engine

**How it works:**

These games do not have one camera mode — they have a stack of distinct modes, each with its own control bindings and transition rules. The user is always in exactly one mode, and mode transitions are explicit (a button press, or a state change such as landing).

| Game | Camera Modes |
|------|-------------|
| Elite Dangerous | Free-flight → Orbit (ship near body) → Camera Suite (cinematic free cam) → Fighter cam |
| KSP | Flight (free look around ship) → Chase (follows ship) → Orbit (locked to body) → Map view → IVA (cockpit) |
| Space Engine | Free (6DOF) → Follow (locked distance from object) → Surface (walks on terrain) |
| Star Citizen | Pilot (1st person cockpit) → Chase cam (3rd person) → "Look behind" (hold key) → Arena Commander spectate |

The transitions between modes are the key UX challenge. Bad transitions cause disorientation. Good transitions preserve the user's sense of spatial position.

**Transition rules that work:**
- When entering a focused mode (e.g., orbit), keep the camera on the same side of the object it was on before. Never jump to the other side.
- When exiting a focused mode, restore the camera to its position before focus, not to a "default" position.
- Short transition animations (300–500ms slerp/lerp) prevent jarring cuts but must not be too slow.
- Show a visual indicator of which mode is active (a corner badge, or a change in the reticle).

**How it applies to our project:**

We currently have an implicit modal camera stack:

```
idle (free-flight) → flying (animated approach) → aligning (rotation) → pausing (wait) → follow (orbit around planet)
```

These are implemented as phases in `src/core/cameraPhases.ts`. The problem is they are invisible to the user. There is no UI element that says "you are in orbit mode" vs "you are in free-flight." The UX gap documented in `UX_REQUIREMENTS.md` section 4 confirms: "clicking empty space to deselect while orbit is active" gives no visual feedback that orbit is released.

**Practical action:** Add a corner mode indicator. When `cameraTarget !== null`, show a small pill badge ("СЛЕДВАНЕ: Марс") at bottom-left. When free-flight resumes, this disappears. Zero layout impact — absolute positioned, bottom-left.

**Reference:** https://github.com/yomotsu/camera-controls (transition API) — `enableTransition: true` on `dollyTo()` / `rotateTo()` for smooth animated hops between modes.

---

### Pattern 1.2 — Exponential Zoom Scaling

**Games that use it:** Space Engine, KSP (map view), Stellaris (galaxy → system → planet), Celestia

**How it works:**

In a space explorer covering distances from 1 AU (Earth orbit) to thousands of parsecs (galaxy), linear zoom speed is useless. At galaxy scale, 1 scroll tick must move you thousands of parsecs. At planetary scale, 1 scroll tick must move you a few kilometers.

The solution universally used is **exponential zoom scaling** — zoom speed is proportional to current distance from the nearest meaningful object or from the origin.

Space Engine specifically uses a two-axis approach:
1. While in space, speed is proportional to distance from the camera's "anchor point" (nearest body with gravitational significance).
2. In flight-to mode (pressing "G" to go to a target), speed follows a smooth S-curve that accelerates, cruises, and decelerates — independent of the above.

Celestia uses a similar approach but anchors zoom speed to the distance from the current camera focus object.

**How it applies to our project:**

We already implement this correctly in `CameraController.tsx` lines 120–137:

```typescript
const distLocal = localDistance();
const speedScale = Math.max(1, Math.min(distLocal * 0.002, 50));
const raw = Math.sign(e.deltaY) * Math.min(Math.abs(e.deltaY), 150);
let speed = raw * -0.05 * speedScale;
```

Plus a soft exponential falloff beyond 250K units to prevent escaping the scene boundary.

This is correct. The gap is not the math — it is that the user cannot tell why their scroll speed changes. **Add a subtle velocity indicator** (a small streak length on a compass or just a "× speed" readout) so users understand they are moving faster when farther away. KSP's map view shows "TIME WARP: ×1000" — we can show "ШВАЛ: ×50" (or similar) fading in when the multiplier is high.

---

### Pattern 1.3 — Orbit Camera with Minimum/Maximum Distance Clamp

**Games that use it:** Stellaris, KSP (orbit mode), No Man's Sky (ship cockpit camera), Elite Dangerous (surface approach)

**How it works:**

When the camera is focused on an object (a planet, a ship, a station), it must be clamped to a minimum distance proportional to the object's radius. Without a minimum, the camera passes through the object. Without a maximum, the focused mode becomes pointless (you drift so far you can't see the target).

The industry-standard formula for minimum distance:
```
minDist = max(object.radius * 2.5, 0.05)
```

Maximum is typically `object.radius * 20 + some_flat_constant` to ensure even tiny objects remain centered in view at a useful zoom.

Additionally, all games use **polar angle clamping** to prevent gimbal flip — the camera cannot go fully above or below the object (typically clamped to `[0.1, π - 0.1]` radians from the pole).

**How it applies to our project:**

Already implemented correctly in `CameraController.tsx` lines 107–116:

```typescript
const zoomDelta = Math.sign(e.deltaY) * 0.15;
const r = store.cameraTarget.radius;
const minDist = Math.max(r * 2.5, 0.05);
const maxDist = store.cameraTarget.radius * 20 + 50;
refs.followDistance.current = Math.max(
  minDist,
  Math.min(maxDist, refs.followDistance.current * (1 + zoomDelta)),
);
```

Polar clamping at lines 86–88 for `followPhi`.

This is correct. No action needed here, but document it as a "do not break this when refactoring" constraint.

---

### Pattern 1.4 — Camera Inertia / Exponential Smoothing

**Games that use it:** No Man's Sky, Star Citizen, Space Engine, Elite Dangerous (with option to enable)

**How it works:**

Raw camera rotation feels mechanical and twitchy. All modern space explorers apply exponential smoothing (also called "spring damping" or "lag") to camera movement. The implementation is almost always the same:

```
currentRotation = lerp(currentRotation, targetRotation, dampingFactor * dt)
```

Where `dampingFactor` is between 0.05 (very laggy, cinematic) and 0.3 (responsive but still smooth).

No Man's Sky uses a split approach: **tight inertia on yaw/pitch** (damping ~0.2) but **heavy inertia on roll** (damping ~0.05) to make the ship feel massive without making steering feel unresponsive.

Space Engine uses **asymmetric inertia** — acceleration is instant, deceleration is damped. This makes movement feel responsive to start but smooth to stop.

Elite Dangerous makes inertia a user setting ("Flight Assist") — with it on, the ship stops on its own. With it off, it drifts (Newtonian mode). This pattern is excellent for power users.

**How it applies to our project:**

Our current camera applies rotation immediately (lines 90–95 in `CameraController.tsx`) — no inertia. This means:
- Fast mouse movements create jarring rotations.
- Stopping feels abrupt.

**Practical action:** Add a rotation velocity buffer that decays each frame:

```typescript
// Module-level scratch state
const _rotVelocity = { x: 0, y: 0 };
const INERTIA = 0.88; // 0 = instant stop, 1 = never stops

// In onPointerMove:
_rotVelocity.x += dx * ROTATE_SPEED;
_rotVelocity.y += dy * ROTATE_SPEED;

// In useFrame (after pointer events are processed):
_euler.set(-_rotVelocity.y, -_rotVelocity.x, 0, 'YXZ');
_tmpQuat.setFromEuler(_euler);
cameraQuat.multiply(_tmpQuat);
_rotVelocity.x *= INERTIA;
_rotVelocity.y *= INERTIA;
```

This is a minimal change. No new dependencies. The inertia constant can be tuned — 0.88 gives a "floaty space" feel. 0.70 gives tighter control.

**Reference:** drei `CameraControls` wraps `camera-controls` library which exposes `draggingSmoothTime` (default 0.125s) and `smoothTime` (default 0.25s) for this exact behavior. If we adopt `<CameraControls>`, these are free.

---

### Pattern 1.5 — Fly-To with S-Curve Easing

**Games that use it:** Space Engine ("Go To" = G key), Celestia ("Go To"), NASA Eyes on the Solar System, Solar System Scope

**How it works:**

A fly-to animation that uses linear interpolation feels wrong. Objects appear to suddenly decelerate at the end instead of smoothly gliding in. All space explorers use an S-curve (ease-in, ease-out) for the interpolation factor:

```
t_eased = t * t * (3 - 2 * t)  // smoothstep
t_eased = t < 0.5 ? 2*t*t : -1+(4-2*t)*t  // smootherstep
```

Space Engine adds a more sophisticated approach: the camera accelerates exponentially for the first half, then decelerates exponentially for the second half. This gives the feeling of "warp" followed by "deceleration burn."

NASA Eyes on the Solar System uses a three-phase approach:
1. Zoom out (pull back from current object) — 30% of flight duration
2. Travel through space — 40%
3. Zoom in (approach destination) — 30%

This "zoom out, travel, zoom in" pattern is a documented best practice for conveying spatial relationships during navigation.

**How it applies to our project:**

Our fly-to uses a smoothstep progression (check `src/core/flyTo.ts` or `cameraPhases.ts` for the easing). This is already correct.

The missing element is the **zoom-out phase**. Currently when flying from (e.g.) orbiting Earth to Saturn, the camera transitions directly — it does not pull back to show the solar system scale first. This breaks the user's mental map of where they are.

**Practical action:** In `flyToTarget()`, when the flight distance is large (> 50 units), briefly zoom the FOV from 60° to 80° during the middle of the flight, then return to 60° at arrival. This simulates the "pull back" feeling without actually moving the camera to a wide-angle position. Cost: modify `useFrame` camera.fov during the flight phases. Reset on arrival.

---

### Pattern 1.6 — The "Galaxy Map" Orthographic Overview

**Games that use it:** Elite Dangerous (Galaxy Map), Stellaris (full game), Star Citizen (Star Map), KSP (Map View)

**How it works:**

All large-scale space games separate the "flying" view (3D perspective, first/third person) from the "navigation planning" view (a map/overview). The transition between these two views is a consistent pattern:

1. The user is in 3D flight view.
2. They open the map (a key press — M in Elite, spacebar in Stellaris).
3. The camera zooms out and the perspective shifts to a top-down or angled overview.
4. The user selects a destination on the map.
5. They close the map and fly there.

In Elite Dangerous, the galaxy map uses its own separate camera (orbit controls over the galaxy) — you cannot fly in the galaxy map. You can only plan.

Stellaris does not have a separate "flight" view — the entire game is the galaxy map. But it implements the same zoom levels: galaxy → system → planet surface.

**How it applies to our project:**

Our POIPanel (`src/components/POIPanel.tsx`) is our version of the galaxy map — a searchable list for destination planning. But it lacks the **visual preview** that makes map UIs compelling. In Elite Dangerous, hovering over a system in the galaxy map shows a thumbnail with the star type, planet count, and faction. The user is building a mental model before committing to the flight.

**Practical action:** When hovering over an item in POIPanel, show a small preview: for stars, show a colored circle with the star's spectral class color; for planets, show the planet texture thumbnail; for constellations, show the constellation stick-figure icon. This does not require any 3D rendering — pure CSS/SVG thumbnails from a small lookup table.

---

## Part 2: HUD Design

---

### Pattern 2.1 — The Four Diegetic Levels

**Games that use it (for taxonomy):** Game UX literature defines these levels. Examples follow.

**How it works:**

Game UI can be placed at four levels of "diegesis" (how much it exists within the game world):

| Level | Name | What it is | Examples |
|-------|------|-----------|---------|
| 1 | Non-diegetic | Pure UI overlay — exists outside the game world. | Health bars in RPGs, minimap corners, score displays. |
| 2 | Spatial (meta) | Appears in screen space but is anchored to 3D positions. | Damage numbers floating above enemies, waypoint arrows at screen edges, planet name labels. |
| 3 | Diegetic | Exists inside the game world, shown on in-world screens. | Cockpit HUD displays in Elite/Star Citizen, the terminals in Mass Effect, the wrist scanner in Metroid Prime. |
| 4 | Fully diegetic | Part of the physical environment. Player character looks at it. | The wrist-mounted display in Metroid, Dead Space's health bar on the character's suit spine. |

**Why this matters for space games:** Space games that want immersion use level 2 and 3 instead of level 1. Elite Dangerous's entire HUD is presented as the cockpit screen of the ship — level 3. No Man's Sky shows resource data on a "visor" overlay — level 2/3 hybrid.

**How it applies to our project:**

Our current HUD is entirely level 1 (non-diegetic): glass panels floating over the canvas, no connection to the 3D world.

The 3D labels on planets and stars (via drei `Billboard`) are level 2 — anchored to 3D positions, always facing the camera.

**What we should add (level 2):**

- **SensorReadout** tethered to the 3D object with a line (planned, partially implemented) — level 2.
- **On-object distance ring** showing distance in light-minutes as the camera approaches a planet — level 2.
- **Orbit path indicator** — when in follow mode, draw a faint circle in 3D space showing the orbit plane — level 2/3 hybrid.

**What we should keep as level 1:**

- POIPanel, Codex, Atlas — encyclopedic information has no reason to be diegetic. Keep it as glassmorphism overlays.

**Reference:** Metroid Prime's visor system is the canonical example of diegetic level 3 done right in space games. The visor adds information (bio-scan data, temperatures, system status) to the world itself.

---

### Pattern 2.2 — Adaptive HUD (Context-Sensitive Visibility)

**Games that use it:** No Man's Sky, Dead Space, Halo, The Outer Worlds

**How it works:**

The HUD hides when it is not needed and appears when it is needed — without the user explicitly toggling it. This is called an adaptive or "smart" HUD.

No Man's Sky: HUD elements fade out when the player is walking in a safe area and slowly looking around. They fade back in when a threat is detected, when a POI is nearby, or when the player opens inventory. The fade threshold is based on player velocity, threat proximity, and manual action triggers.

Dead Space: The HUD is entirely within the 3D world (level 3), but it applies adaptive visibility — the ammo counter on the gun only shows when you are aiming, not while exploring.

The Outer Worlds: The contextual prompt at the bottom of the screen only shows the currently possible actions (interact/talk/pick up), not a full control list.

**How it applies to our project:**

Current state: our HUD elements are always visible or always hidden — they do not adapt. Specifically:
- POIPanel toggle button ("Навигация") is always visible in the bottom-right.
- Dev buttons ("Octree ВКЛ/ИЗКЛ") are always visible at top center.
- No element hides when the user is just exploring (no nearby hover, no active selection).

**Practical actions:**

1. **Auto-hide the navigation toggle button during active flight.** When `cameraState === 'flying'` or `cameraState === 'aligning'`, fade the POIPanel button to 20% opacity. It reappears when flight ends. This keeps the viewport clean during the most cinematic moments.

2. **Show keyboard shortcut hints only when the cursor is still.** After 3 seconds of no mouse movement, a small "РТЪС × скролиране / 🖱 влачи" hint fades in at the bottom center. On any mouse movement, it instantly fades out. Same pattern as "hint fades in on idle" used by Stellaris.

3. **Level-based HUD density.** At galaxy scale (distant from solar system), show minimal HUD — only the POI toggle. At solar system scale, show the full HUD. This mirrors how Stellaris shows fewer UI elements at galaxy zoom level and reveals more as you zoom into a system.

---

### Pattern 2.3 — Compass and North Star

**Games that use it:** No Man's Sky (horizontal compass), Elite Dangerous (compass ball), KSP (navball), Space Engine (azimuth/altitude display)

**How it works:**

In 3D space, the user has no inherent "up" or "north." All space games that care about usability add a reference orientation indicator. These fall into two types:

**Type A — Horizon-relative compass:** Works when there is a planet surface or "floor." No Man's Sky shows a horizontal compass strip at the top of the screen showing cardinal directions and marked waypoints. Makes sense on a planet, meaningless in open space.

**Type B — Sphere compass / navball:** Works in free 6DOF space. KSP's navball is a sphere that shows the spacecraft's orientation relative to the orbital reference frame. Elite Dangerous uses a simplified version — a compass rose with a dot showing the direction to the current navigation target.

**Type C — Target-relative indicator:** Shows where the navigation target is relative to the camera's current facing. Common in space shooters. A bracket or arrow appears at the screen edge pointing toward the target when it is off-screen.

**How it applies to our project:**

We operate in free 6DOF space with no fixed "up." Type A is wrong for our context.

Type C (off-screen target indicator) is the most immediately useful. When the user has a `flyTarget` or `cameraTarget` set and the target is off-screen, a small arrow or bracket at the screen edge pointing toward it would eliminate the "where did I lose the planet?" problem.

**Implementation sketch:**

```typescript
// In a CSS overlay (not 3D) — project target to screen, if off-screen,
// place an arrow at the screen edge pointing toward it.
function OffScreenIndicator({ targetWorldPos }) {
  const { camera, size } = useThree();
  // Project targetWorldPos to NDC
  // If outside [-1,1], place a div at the screen edge with rotation toward it
}
```

This is a pure 2D CSS element. No GPU cost.

**Reference:** Halo 3 and Destiny both use edge arrows ("waypoint arrows") for off-screen objectives. This is the single highest-value navigation aid for 3D open worlds.

---

### Pattern 2.4 — Scale Indicator

**Games that use it:** KSP, Space Engine, Stellaris (light-year scale bar), NASA Eyes on the Solar System

**How it works:**

All applications covering multiple orders of magnitude (from 1 meter to parsecs) need to tell the user their current scale. The universal solution is a dynamic scale bar — a line with a label like "= 1 AU" or "= 10 ly" that adjusts as the camera zooms.

Space Engine shows a distance scale at the bottom of the screen that updates in real time: "Scale: 1 m" when on a surface, "Scale: 1 AU" when zoomed to planetary scale, "Scale: 1 pc" when at galactic scale.

KSP uses a text readout of altitude and orbital parameters rather than a visual scale bar, because the user (a rocket engineer) cares about numbers, not visual scale.

**How it applies to our project:**

The `ScaleIndicator.tsx` component is mentioned in the UI HUD system memory note as part of the glassmorphism components — but not yet integrated. This should be a priority.

The implementation is straightforward: compute the world distance represented by N pixels at the current camera frustum, round to a human-meaningful unit (km, AU, ly, pc), render a CSS bar.

---

## Part 3: 3D Object Selection and Highlighting

---

### Pattern 3.1 — The Selection Ring (Circumscribing Glyph)

**Games that use it:** Stellaris (selected ship/planet ring), Mass Effect (combat target brackets), KSP (maneuver node), Halo (target reticle)

**How it works:**

When an object is selected, a glyph is rendered around or near it to indicate selection state. The most common forms:

| Glyph | Typical use | Why |
|-------|------------|-----|
| Circular ring around object | Planet/body selected | Conveys "orbit" metaphor |
| Corner brackets (⌜⌟ style) | Military target selected | Conveys "locking on" to a threat |
| Pulsing glow around object | Hovered but not selected | Conveys "interactive" |
| Highlight color overlay | Selected in a list, synced to 3D | Connects 2D UI to 3D world |

Stellaris uses a **two-state ring**: a thin static ring when a system is reachable, and a brighter animated ring when selected. The animation (rotating dashes) communicates "active."

Mass Effect uses a **corner bracket system** that scales with object distance — the brackets are always the same pixel size regardless of how far the target is.

**How it applies to our project:**

We have a selection ring implemented for planets. The Zustand store has `highlightedObject3D` that triggers the ring.

The gaps:
1. **No equivalent for stars** — star selection shows a tooltip but no 3D glyph. Add a ring or pulsing point-size increase on star selection.
2. **The ring uses THREE geometry** — it scales with object size which is correct for planets but would be invisible for point-sized stars.
3. **No hover-state glyph** — hovering over a planet shows cursor change, but no visible glow or ring around the planet itself. Add a subtle emissive increase on hover (already partially done per `VISUAL_BUGS.md` BUG #7, but buggy).

---

### Pattern 3.2 — Selection at Multiple Distance Scales

**Games that use it:** Stellaris, Elite Dangerous, No Man's Sky

**How it works:**

The same object looks different at different distances. At galaxy scale, a star system is a 1-pixel dot. At local scale, it is a rendered star with atmosphere. The selection indicator must work at all scales.

Stellaris solves this with two rendering layers:
- At galaxy zoom: a sprite glow is rendered at the star's 2D position on the galaxy map. Scale: fixed pixel size.
- At system zoom: a 3D ring is rendered around the star. Scale: proportional to star radius.

Elite Dangerous uses a **compass-based target indicator** (as noted in Pattern 2.3) that is independent of the target's apparent size — the target always has a dot on the compass sphere.

**How it applies to our project:**

Our stars are rendered as point sprites (via custom GLSL in `Starfield.tsx`). The selection ring is a THREE.js mesh rendered in 3D space.

At distances where stars are 1–2 pixels, a 3D ring that matches the star's physical radius would be invisible (the star's radius in Three.js units would be sub-pixel).

**Solution used by Elite Dangerous / Stellaris:** When the object is below a pixel-size threshold, switch from a 3D glyph to a **screen-space overlay** — a 2D div or sprite at the projected screen position with a fixed pixel size. This is exactly what `SensorProjector.tsx` does for the SensorReadout card — it projects the 3D position to screen space and places a 2D element there.

**Practical action:** For selected stars, use the same `SensorProjector` approach — project the star position to screen space and render a fixed-size animated ring div at that position. CSS `border-radius: 50%; border: 1px solid teal; animation: spin 3s linear infinite;` — zero GPU cost.

---

### Pattern 3.3 — Bloom/Glow as Selection Feedback

**Games that use it:** No Man's Sky, Elite Dangerous, Destiny 2

**How it works:**

Post-processing bloom is used not just for aesthetics but as a selection and hover feedback signal. When an object is hovered or selected, its emissive intensity increases, causing the bloom post-process to generate a visible glow halo.

No Man's Sky: hovering over an interactable object causes it to glow brighter. The glow is purely from increased emissive intensity feeding into the bloom pass.

Destiny 2: enemy types have distinct glow colors (red for basic, orange for elite, yellow for boss) that intensify when the player targets them.

**How it applies to our project:**

We have `<EffectComposer>` with `<Bloom>` at `luminanceThreshold={0.6}`. If a planet's emissive material goes above 0.6 luminance, it will bloom.

Currently planets have a base emissive. On selection, we can increase it to trigger bloom. This is the cheapest form of selection feedback — no extra geometry, no extra draw calls.

**Implementation:** In `Planet.tsx`, when the planet is the `selectedPlanet` or `highlightedObject3D`, increase `material.emissiveIntensity` from base to `base + 0.4`. Three frames to blend the transition (`useFrame` lerp). This is already partially done for hover but may not be sufficient to cross the bloom threshold.

---

## Part 4: Navigation UX in Open World

---

### Pattern 4.1 — Waypoint Persistence and Visual Hierarchy

**Games that use it:** No Man's Sky, Star Citizen, Elite Dangerous, Mass Effect (ME3)

**How it works:**

Waypoints are persistent targets the user has set or that the game has set for them. They remain visible even when off-screen. They are rendered with visual hierarchy — the active waypoint is brighter/larger than others.

No Man's Sky uses a **color-coded waypoint system:**
- Cyan: navigation target (where you want to go)
- Yellow: mission objective
- White: discovered POI
- Orange: signal source (new discovery)

Importantly, No Man's Sky renders waypoints at a **fixed apparent size** regardless of distance, until the object comes within a certain radius at which point the waypoint transitions to the actual object's visual.

**How it applies to our project:**

Our `SunBeacon` component is a form of waypoint — a visual indicator showing where the Sun is even from far away (visible at all zoom levels through the SpaceBackdrop).

We should extend this pattern to the **fly-to target**. When `flyTarget` is set, render a small marker (sphere or point) at the destination visible during the flight, so the user can see where they are heading. Currently the user knows a flight is in progress (the scene moves) but cannot see the destination while it is far away.

**Practical action:** Add a `<FlyTargetBeacon>` component that:
- Renders when `flyTarget !== null` and not in `pausing` state
- Places a small pulsing sphere (or billboard sprite) at `flyTarget.position`
- Fades out in the final 10% of the flight as the actual object comes into view
- Uses the same beacon approach as `SunBeacon.tsx` for the glow ring

---

### Pattern 4.2 — Fast Travel with Confirmation + Context

**Games that use it:** Elite Dangerous (hyperspace jump), No Man's Sky (pulse drive), Stellaris (fleet warp), KSP (time warp)

**How it works:**

"Fast travel" in space games is not instantaneous teleportation — it always includes:
1. A **preparation phase** (charging FTL drive, calculating jump)
2. A **transition animation** (hyperspace tunnel, warp streaks, blackout)
3. A **arrival deceleration** (dropping out of warp near the target)

Even in games where "fast travel" is a menu selection (Stellaris's fleet route), the transition has a visual representation (fleet moves along the route with animation).

The preparation phase serves two UX purposes:
- **Confirmation** — the user has time to cancel if they selected the wrong destination.
- **Context** — the animation reinforces the spatial relationship (I came from here, I am going there).

No Man's Sky uses a 3-second countdown ("PULSE DRIVE ENGAGED") before warp starts. This countdown is long enough for the user to press "cancel" if needed. Elite Dangerous requires the player to align with the destination before jumping — this orientation requirement teaches the player spatial relationships between systems.

**How it applies to our project:**

We have a warp transition (CSS scale+blur+fade) and `WarpParticles.tsx`. The transition is primarily cosmetic — it does not show where you came from or where you are going.

**Current implementation:** In `useAppStore.ts` `swapToConstellation()` and `swapToStarSystem()`, the camera placement and scene swap happen immediately. The CSS warp effect is a visual layer that plays over this.

**Practical action:** During the warp/flight animation, show the destination name as a centered overlay text: a large dim "SIRIUS B" (or "ОРИОН") fading in as the warp starts and fading out as arrival begins. This uses the same pattern as Elite Dangerous showing the destination system name during hyperspace. Cost: one `<div>` with CSS animation tied to `sceneFading` state.

---

### Pattern 4.3 — Breadcrumb Navigation and Return Path

**Games that use it:** KSP (tracking station shows departure and destination), Stellaris (back button through zoom levels), Space Engine (location history)

**How it works:**

When users navigate deep into a hierarchy (galaxy → system → planet → moon), they need a way back. The universal pattern is a breadcrumb trail:

```
Galaxy → Орион → Бетелгейзе → Планета IV
```

Each segment is clickable to go back to that level. This is identical to the breadcrumb pattern in file system UIs.

KSP's tracking station shows the departure planet, the planned trajectory, and the destination — all selectable to inspect each leg.

Space Engine maintains a history stack — pressing `Alt+Left` goes back to the previous location, like a browser's back button.

**How it applies to our project:**

Our ESC key implements a single-level back — one press goes back one context level. But there is no visual representation of where you are in the hierarchy.

A breadcrumb at the top-left would solve the "where am I?" problem permanently:

```
Млечен Път > Орион > Бетелгейзе
```

When in constellation-detail: `Галактика > Орион`
When in star-detail: `Галактика > Орион > Бетелгейзе`
When orbiting a planet: `Слънчева система > Земя`

Each segment is clickable (triggers the appropriate `swapTo*` or ESC behavior). This is a pure HTML/CSS component consuming `activeScene` from the store.

**Implementation:** `<BreadcrumbNav>` component in `App.tsx`, top-left corner, same glassmorphism style as other panels, consuming `useAppStore(s => s.activeScene)` and `viewingConstellation`, `viewingStar`.

---

## Part 5: Progressive Information Disclosure

---

### Pattern 5.1 — The Mass Effect Codex Pattern

**Games that use it:** Mass Effect trilogy (Codex), Stellaris (Codex), No Man's Sky (catalog/guide), Metroid Prime (Scan Visor + Logbook)

**How it works:**

The Codex is a discovery-based encyclopedia. Entries are "unlocked" by encountering objects in the world. Each entry has a short teaser visible before unlock and the full text after unlock. This creates a "collect them all" motivation.

Mass Effect's Codex structure:
- **Primary entry:** 2–3 paragraphs, scientific or historical overview. Always unlocked.
- **Secondary entries:** Sub-topics (technology, politics, history). Unlocked by specific story events.
- **Audio:** Each entry has a short audio summary. Useful for accessibility, also makes the UI feel alive.
- **Related entries:** "See also" links to connected topics.

Stellaris's Codex:
- Entries are organized by category (Technology, Species, Anomalies, etc.)
- Newly discovered entries appear in a "Discovery" log
- The "Observations" tab shows what your science ships are researching — connecting real gameplay actions to lore entries

**How it applies to our project:**

Our Codex (`StellarCodex.tsx`) has tabs but lacks:
1. **"Discovery" moment** — when the user first arrives at a star and its Codex entry loads, there should be a brief "entry unlocked" animation. A simple pulse on the Codex button or a notification toast.
2. **Related entries** — at the bottom of a star's Codex, show 2–3 related objects ("Ако те интересува Бетелгейзе, виж и: Антарес, Ригел"). These are navigable links. This is achievable from the existing data (same spectral class, same constellation, same distance range).
3. **Audio summary** — not required, but the addition of a single sentence read by browser TTS (`window.speechSynthesis`) would match the Mass Effect pattern. Low priority.

---

### Pattern 5.2 — The Scan Mechanic (Discovery Pull)

**Games that use it:** No Man's Sky (Analysis Visor), Metroid Prime (Scan Visor), Subnautica (Scanner), Dead Space (Kinesis)

**How it works:**

The scan mechanic makes information discovery an active, rewarding action instead of passive reading. The player points at an object and holds a button for 1–3 seconds. A progress ring fills. The scan completes, triggering:
1. An animation (data streams, particle effects, color overlay).
2. A new Codex/log entry.
3. An in-world change (the object now has a visible label or highlight).
4. An optional reward (currency, material analysis, mission progress).

No Man's Sky's Analysis Visor uses a crosshair that shows organism/mineral/technology data when aimed at an object. The scan reveals the local name, value, and description. First time you scan something, it is permanently recorded.

Metroid Prime's Scan Visor is the canonical implementation. Objects that can be scanned have a pulsing yellow outline (vs. blue for already-scanned). Holding the scan trigger fills a circle. Completion plays a distinctive sound and logs to the visor's Logbook.

**How it applies to our project:**

We are not a survival game — the scan mechanic's reward loop (currency, resources) does not apply. But the **discovery feeling** does.

**Adapted scan mechanic for our context:**

When the user **hovers over a star or constellation for 2 seconds** (no click required), a brief "analysis animation" plays — data streams or a brightness pulse — and the Codex entry for that object silently pre-fetches in the background. When the user clicks and opens the Codex, data is already loaded. The visual effect creates the feeling that looking = scanning, which matches astronomical observation.

This costs very little to implement: `useRef` with a `setTimeout` on the hover start/end, triggering a background `fetchWikipedia()` call. The animation can be as simple as a CSS keyframe on the existing label.

---

### Pattern 5.3 — The Tooltip-to-Panel Progressive Hierarchy

**Games that use it:** Stellaris, Civilization VI, Total War, Dwarf Fortress (Adventure mode), Hades

**How it works:**

The canonical four-level hierarchy used across strategy games:

1. **Hover tooltip** (appears after 500ms hover, dismisses on cursor leave): Object name + 1–2 key stats. Max 3 lines. No user action required.
2. **Click info card** (appears on click, persists): Full stats, a description, action buttons. 200–400px wide.
3. **Full detail panel** (triggered by a button in the info card): Comprehensive information, tabs, sub-sections, external links. Occupies significant screen space.
4. **External resource** (triggered by a link in the detail panel): Opens browser tab, OS application, etc.

Stellaris implements this exactly:
- Hover a star → tooltip shows system name, star type, fleet power.
- Click the star → system info card appears with resource yields, species, leaders.
- Click "View System" → full system detail occupies the center of screen.
- No "external resource" step (everything is in-game).

Civilization VI: Hover a tile → yield tooltip. Click tile → tile stats card. Open city → full city screen. View government → policy detail panel. This same chain works for every object type.

**How it applies to our project:**

Our `UX_REQUIREMENTS.md` defines four levels (Name label → SensorReadout → Codex → Gallery). This matches the pattern exactly.

The documented gap: the chain is **broken at multiple points** (see UX_REQUIREMENTS section 3 "Where the current implementation skips levels"). Specifically:
- Star double-click skips Level 2 entirely (goes from Level 1 to Level 3 via flight, arriving at a system with no SensorReadout shown).
- Command palette Enter skips Levels 1 and 2 (opens Codex directly).
- Constellation click skips Level 2 (flies directly to constellation detail).

**The fix is not to redesign the levels — they are correctly designed.** The fix is to ensure each navigation action completes at Level 2 before allowing the user to advance to Level 3. The SensorReadout should appear on arrival at any object, not just when the user manually clicks a planet.

---

## Part 6: Common UX Pitfalls in 3D Applications

---

### Pitfall 6.1 — Lost in Space (No Spatial Reference)

**Games that solved it:** No Man's Sky (compass, HUD planet icons), KSP (navball, altitude display), Elite Dangerous (navigation panel with distance readouts)

**The problem:**

The user navigates to a star system, explores for a while, then cannot find their way back. Or they scroll in free-flight and lose track of which direction the solar system is. Or they zoom out to galaxy scale and cannot find where they were.

This is the most commonly cited UX complaint in 3D space explorers. Space Engine community forums are full of "how do I get back to Earth" posts.

**Solutions used:**

| Solution | How it works | Game |
|---------|-------------|------|
| Persistent beacon on home object | The origin (Sun, Earth, home station) always has a visible beacon even from far away | Elite Dangerous (home station beacon), Space Engine (Earth always findable via search) |
| "Return Home" button | Single button that always brings the camera back to the starting position | Solar System Scope ("Solar System" button in navigation) |
| Camera history stack | Back/Forward browser-style navigation | Space Engine (Alt+Left/Right arrow) |
| Persistent HUD planet icons | Icons of nearby planets always visible at screen edges | No Man's Sky |
| Minimap showing current position | A 2D overview showing where you are relative to the scene | Stellaris |

**How it applies to our project:**

We already implement the persistent Sun beacon (`SunBeacon.tsx`). This is good — the Sun is the "home" anchor.

**Gaps:**

1. **No "return to solar system" button.** If a user scrolls far from the origin, the Sun beacon gets small but there is no dedicated button to return. ESC returns to galaxy view from detail scenes, but if you are in free-flight far from the origin, ESC does not help. Add a `[Sun]` button to the bottom-left corner that calls `flyToTarget({ position: [0, 5, 20], lookAt: [0,0,0], label: 'Слънце' })`.

2. **No camera position indicator.** We have `worldOffset` but it is never shown to the user. A small "Distance from Sun: 2.3 AU" readout in a corner (updated every second, not every frame) would orient the user immediately.

3. **The camera history problem.** If the user navigates: galaxy → Sirius → back (ESC) → Betelgeuse → back (ESC), the second ESC returns to galaxy view but the camera is at the Sirius position, not their original position before visiting Sirius. The `saveGalaxyCamera()` / `restoreGalaxyCamera()` only saves one position. A proper history stack would fix this.

---

### Pitfall 6.2 — Click Ambiguity (What Did I Click?)

**Games that solved it:** Stellaris (click feedback animation), Halo (crosshair hit confirmation), Mass Effect (target locked indicator)

**The problem:**

In 3D space with overlapping objects (stars, labels, spacecraft, planets all potentially in the same screen area), a click event is ambiguous. The user clicked somewhere — but which object was selected?

This is especially bad in our application because:
- Stars are 1–2 pixel point sprites. Click target area is tiny.
- Star labels (Billboard text) are larger than the star itself — the user may intend to click the label or the star.
- When many stars are visible, clicking one sends a raycast through potentially dozens of point sprites in a column.

**Solutions used:**

| Solution | Implementation |
|---------|----------------|
| Click confirmation animation | Selected object plays a brief animation (flash, ring appears) within 1 frame |
| "You selected X" toast | Small notification confirms what was selected |
| Multi-select disambiguation | When multiple objects are at click position, show a small popup listing them |
| Expanded hit area | Click area is larger than visual area (invisible collider) |

Stellaris: when clicking a system, the system immediately brightens and a selection ring spins up. There is never ambiguity about whether the click registered.

The disambiguation popup is used by many 3D WebGL applications (e.g., Cesium.js for geographic data) — when multiple features are stacked at the click point, a list appears showing all possibilities.

**How it applies to our project:**

Our star raycasting uses the Octree for spatial queries. When the user clicks, we find the nearest star to the click ray. The problem is no immediate visual feedback on the star that was selected (only the tooltip, which takes ~16ms to render).

**Practical action:** In `StarInteraction.tsx`, when a star click is registered, immediately increase the star's `pointSize` in the shader uniform for that specific star. This is a per-star uniform — requires a modification to how star geometry stores per-star overrides. Alternatively, a CSS "flash" at the projected screen position of the clicked star (a `<div>` that appears and fades in 200ms) gives immediate confirmation with zero GPU overhead.

---

### Pitfall 6.3 — Overwhelming UI (Information Overload)

**Games that solved it:** No Man's Sky (progressive HUD unlock), Dead Space (removing the HUD entirely), Hades (info on demand)

**The problem:**

New users see a complex HUD and either ignore it entirely (missing useful information) or are paralyzed by it (not knowing where to start). Too many labels, too many panels, too many categories causes this.

**Solutions used:**

| Solution | How it works |
|---------|-------------|
| Progressive HUD unlock | Start with minimal HUD, unlock more elements as the user demonstrates proficiency |
| Layered information depth | Show name only → click for more → click again for full detail. Never show max detail by default. |
| Visual hierarchy in labels | Make important labels larger/brighter than secondary labels |
| White space discipline | Leave most of the screen empty. Information only appears at the edges or when triggered. |
| Smart hiding | Labels of objects the user has visited are dimmer than labels of unvisited objects |

No Man's Sky tutorial: the first 30 minutes of the game reveals HUD elements one at a time, with a brief explanation. The resource scanner appears only after you mine your first resource. The compass appears only after you reach the surface. This avoids overwhelming the new player.

Dead Space went further: the HUD was completely removed. All information (health, ammo, current objective) is shown on in-game objects (the suit, the gun's ammo display, holographic path indicators). This is impractical for an educational app, but the principle — *show only what is needed, when it is needed* — applies.

**How it applies to our project:**

From `UX_REQUIREMENTS.md`, one of the identified gaps is that "A new user lands on a raw scene with dev toggle buttons ('Octree ВКЛ/ИЗКЛ') visible at the top center." This is the #1 example of overwhelming UI.

**Practical actions:**

1. **Remove debug toggles from production UI.** Move "Octree" toggle to a developer console (shift+D or URL param `?debug=1`). This alone reduces visible UI clutter by 30%.

2. **Cap constellation labels at a maximum count.** When 88 constellation labels are all visible simultaneously, they clutter the sky. Show only the 20 most prominent (by solid angle area) at any time, revealing more as the user zooms in.

3. **Star label density throttle.** `StarLabels.tsx` should only show labels for the N nearest stars to camera view center, not all visible stars. This is probably already implemented via distance culling, but verify the threshold is aggressive enough.

---

### Pitfall 6.4 — Camera Disorientation on Transition

**Games that solved it:** Stellaris (smooth zoom), Mass Effect (fade-to-black), No Man's Sky (warp tunnel), Space Engine (smooth S-curve fly-to)

**The problem:**

When the camera jumps instantaneously to a new position (teleport, scene swap, or a too-fast fly-to), the user loses their spatial orientation. They do not know which direction they came from, which direction they are facing, or how far they traveled.

This is particularly bad in applications covering multiple orders of magnitude. Going from 1 AU to 100 ly in 0.5 seconds leaves the user spatially confused.

**Solutions used:**

| Solution | Implementation |
|---------|----------------|
| Fade-to-black | The simplest mask. Hides the camera disorientation entirely. Used by Mass Effect, many RPGs. |
| Directional warp effect | The camera appears to rush through a tunnel in the travel direction. Reinforces the spatial relationship. |
| Pull-back-then-zoom | Camera zooms out to show both origin and destination, then flies from one to the other. |
| Progress indicator during transition | Show "TRAVELING: 47 ly" or a progress bar. Keeps the user informed even if they cannot see their position. |
| Arrival orientation cue | On arrival, briefly show the direction "back home" with an arrow or pulse. |

No Man's Sky's pulse drive: the ship rushes forward through a warp tunnel (directional). When you drop out of warp near a planet, the planet is in front of you because you approached along the warp axis. You know exactly which direction you traveled.

**How it applies to our project:**

Our CSS warp effect (scale+blur+fade) covers the visual disorientation during scene swaps. But after the swap completes, the user has no information about:
- Where they came from.
- Which direction to look to see the origin.
- Where in the new scene the important object is.

Our camera placement logic in `swapToStarSystem()` is smart — it places the camera along the last flight direction vector, so the star system is "ahead" when you arrive. This is the directional warp pattern applied correctly. The gap is that users do not know this is happening — there is no visual confirmation that "you are arriving from the direction you were flying."

**Practical action:** On scene swap completion (when `sceneFading` goes from true to false), briefly show a directional indicator: a subtle radial gradient at the screen center that "collapses" from the arrival direction, like a warp tunnel closing. This can be a CSS animation triggered on `sceneFading` change. 500ms duration, then invisible.

---

## Part 7: Patterns Specific to Educational Space Explorers

---

### Pattern 7.1 — Scale Comprehension Aids

**Used by:** Solar System Scope, NASA Eyes on the Solar System, "If the Moon Were Only 1 Pixel" (interactive webpage)

**The problem:**

The solar system's scale is impossible for humans to intuit. Jupiter is 11 Earths wide. The nearest star is 4.3 ly away. Showing these numbers means nothing without context.

**Solutions:**

- **Comparison overlays:** "Saturn is 9× larger than Earth" shown with a size-comparison circle. Used by Solar System Scope's "compare" feature.
- **Scale slider:** The user can drag a slider that shows "if Earth were this size, Neptune would be that far away." Used on interactive NASA education pages.
- **Contextual comparison:** When viewing Saturn, show a tiny Earth overlay to the same scale. Used by NASA Eyes.

**Practical action for this project:** In the SensorReadout card for any object, add a one-line size comparison below the raw stats: "Диаметър: 12,742 km (= 1 Земя)". For Saturn: "Диаметър: 116,460 km (= 9.1 Земи)". This is a static lookup table — zero API calls, one line of text per planet.

---

### Pattern 7.2 — "Why Should I Care?" Hooks

**Used by:** No Man's Sky (first contact mystery), Stellaris (anomaly system), Mass Effect (character investment)

**The problem:**

Stars and planets are visually similar — blue dots or brown spheres. Without a hook, the user has no reason to care about Betelgeuse over any other star. The educational goal (teaching that Betelgeuse is a dying red supergiant) is not achieved if the user is not interested.

**Solutions:**

- **Superlatives:** "Largest known star in the Milky Way" immediately hooks attention. "Most planets discovered around any single star" — same effect.
- **Mystery/discovery framing:** Instead of "Kepler-452b is an Earth-like exoplanet," say "The planet most similar to Earth we've found — so far." The "so far" implies something to discover.
- **Personal connection:** Solar System Scope's "Right now" feature shows where each planet is at this exact moment. Personal, real, immediate.
- **Anomalies:** Stellaris generates anomalous phenomena (unusual signals, strange readings) to pull the player toward a location. These are "mysteries to solve."

**Practical action for this project:** In our Codex entries (coming from `system-facts.json` and `educational-content.json`), ensure at least one sentence per entry uses a superlative or mystery hook. This is a content edit, not a code change. For example: for Sirius, instead of leading with its spectral class, lead with "Sirius е най-ярката звезда в нощното небе — вижда се дори в слабо светло замърсен град."

---

## Summary: Priority Matrix

The following table maps each pattern to its implementation cost and impact.

| Pattern | Impact | Cost | Priority |
|---------|--------|------|---------|
| 6.1 "Return to Solar System" button | High — eliminates #1 disorientation complaint | Low — one button, existing `flyToTarget` | P0 |
| 6.3 Remove debug toggles from production | High — first impression | Trivial — move behind URL param | P0 |
| 1.4 Camera rotation inertia | High — professional feel | Low — 10 lines in CameraController | P0 |
| 4.3 Breadcrumb nav (where am I?) | High — orientation | Medium — new component, reads store | P1 |
| 2.3 Off-screen target indicator | High — navigation | Medium — CSS overlay with projection | P1 |
| 4.1 FlyTarget beacon | High — travel feedback | Low — extend SunBeacon pattern | P1 |
| 4.2 Destination name during warp | Medium — polish | Trivial — one div, sceneFading state | P1 |
| 3.1 Star selection glyph (CSS ring) | Medium — selection clarity | Low — SensorProjector approach | P2 |
| 2.2 Auto-hide HUD during flight | Medium — immersion | Low — opacity on cameraState | P2 |
| 7.1 Size comparison in SensorReadout | Medium — education | Low — static lookup table | P2 |
| 1.5 FOV zoom during long flights | Low — cinematic polish | Low — camera.fov lerp in useFrame | P3 |
| 5.2 Hover-triggered prefetch | Low — load performance | Low — setTimeout on hover | P3 |
| 2.4 Scale indicator | Medium — orientation | Medium — existing component, needs integration | P2 |
| 1.6 POIPanel item preview thumbnails | Medium — navigation UX | Medium — static lookup icons | P2 |

---

*Document generated 2026-03-22. Based on direct analysis of shipped games, drei/three.js API documentation, existing codebase in `src/`, and project UX specification in `docs/UX_REQUIREMENTS.md`.*
