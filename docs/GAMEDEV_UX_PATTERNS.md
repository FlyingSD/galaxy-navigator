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

---

## Appendix: Game Dev UX Philosophy

Parts 1-7 above catalog **what** patterns to use. This appendix explains **how game developers think** -- the underlying methodology and philosophy that lets them know what users expect before users even articulate it. Agents working on this project should internalize these mental models, not just copy patterns.

### Sources

Research below draws on:
- Steve Swink, *Game Feel: A Game Designer's Guide to Virtual Sensation* (2008) ([Gamasutra article](https://www.gamedeveloper.com/design/principles-of-virtual-sensation))
- Martin Jonasson & Petri Purho, "Juice It or Lose It" (GDC Europe 2012) ([GDC Vault](https://www.gdcvault.com/play/1016487/juice-it-or-lose))
- Folmer Kelly, "Don't Juice It or Lose It" (GDC 2014) ([GDC Vault](https://gdcvault.com/play/1020861/Don-t-Juice-It-or))
- Koichi Hayashida / Nintendo, Kishotenketsu level design methodology ([Medium article](https://openedsource.medium.com/kish%C5%8Dtenketsu-hakoniwa-dd5a568da169))
- Valve "Cabal" playtesting process ([Gamasutra](https://www.gamedeveloper.com/design/the-cabal-valve-s-design-process-for-creating-i-half-life-i-), [Portal Wiki](https://theportalwiki.com/wiki/Portal_developer_commentary), [GMTK](https://gmtk.substack.com/p/valves-secret-weapon))
- Heather Desurvire & Charlotte Wiberg, PLAY Heuristics ([Springer](https://link.springer.com/chapter/10.1007/978-3-642-02774-1_60))
- Ryan, Rigby & Przybylski, PENS / Self-Determination Theory ([SDT.org](https://selfdeterminationtheory.org/player-experience-of-needs-satisfaction-pens/))
- Jakob Nielsen, 10 Usability Heuristics applied to video games ([NN/g](https://www.nngroup.com/articles/usability-heuristics-applied-video-games/))
- Heatmap and eye-tracking in game UX ([Gamasutra](https://www.gamedeveloper.com/design/-read-player-s-mind-through-eyes-how-eye-tracking-works-in-game-user-research), [Helika](https://www.helika.io/heatmap-analysis-for-player-behavior-ultimate-guide/))
- FDG 2025, "Where am I?" spatial orientation in 3D games ([ACM](https://dl.acm.org/doi/10.1145/3723498.3723826))
- Mick Gordon / GDC, "Programming Responsiveness" ([Cowboy Programming](https://cowboyprogramming.com/2008/05/27/programming-responsiveness/))
- PC Gamer, "Why I love Stellaris' slick interface" ([PC Gamer](https://www.pcgamer.com/why-i-love-stellaris-slick-interface/))
- Machinations.io, "Feedback Loops" ([article](https://machinations.io/articles/game-systems-feedback-loops-and-how-they-help-craft-player-experiences))
- Wayline.io, "Input Buffering: The Key to Responsive Game Feel" ([article](https://www.wayline.io/blog/input-buffering-responsive-game-feel))

---

### A.1 — Game Feel: The Science of "This Feels Right"

**What is it?**

Steve Swink defines "game feel" as *artificial kinesthesia* -- the pleasure of extending precise control over something outside your body. It is the gut-level, subconscious sense that an interaction is satisfying. It operates below conscious analysis: the user cannot explain *why* something feels good, but they immediately notice when it feels wrong.

Swink identifies seven principles that create this sensation:

1. **Predictable results.** The same input always produces the same output. Players build an internal model of cause-and-effect; breaking it feels like a betrayal.
2. **Novelty.** The same input can produce *varied* results within a consistent framework. If every click does the exact same thing, the world feels dead.
3. **Good feedback.** The system tells you what happened, immediately, through multiple sensory channels.
4. **Low skill floor, high skill ceiling.** "Minutes to pick up, a lifetime to master."
5. **Context.** Mechanics are grounded in spatial rules that make intuitive sense.
6. **Impact and satisfying resolution.** Weight, collision, consequence. Actions feel like they *land*.
7. **Appealing reaction.** Objects respond in visually pleasing ways regardless of what the player did.

He also borrows the ADSR (Attack-Decay-Sustain-Release) model from sound synthesis: every interaction has an onset (how fast it starts), a peak (maximum intensity), a sustain (holding state), and a release (how it fades). The *shape* of this envelope is what separates "snappy" from "floaty" from "sluggish."

**Why does it matter?**

Because users will describe your app as "janky" or "smooth" without being able to articulate why. Game feel is the difference between an app that people close after 30 seconds and one they explore for an hour. It is tested at the subconscious level within 100ms of the first interaction.

**How does it apply to our space explorer?**

Our "verbs" (the things the user does) are: scroll to fly, click to select, drag to rotate, double-click to travel. Each verb has an ADSR envelope:

- **Scroll to fly:** Attack = how fast the camera starts moving after scroll. Currently, this depends on frame rate and `scrollAccumulator` in `CameraController.tsx`. If the attack is instant (linear), it feels mechanical. If it has a short ramp (50-100ms ease-in), it feels physical.
- **Click to select a star:** Attack = how fast the visual confirmation appears after click. In `StarInteraction.tsx`, the hovered star sprite changes, but there is no "click landed" flash. Adding a 1-frame scale-up on the star sprite would give the click an instant attack.
- **Fly-to animation:** The S-curve easing in `src/core/cameraPhases.ts` (using `lerpVectors` and `slerpQuaternions`) creates a smooth attack and release. This is already good game feel -- the acceleration at the start and deceleration at the end match how a physical camera dolly would move.

**Concrete example from our codebase:**

In `src/core/cameraPhases.ts`, the flight phase interpolates camera position with:
```
_flightCurrent.lerpVectors(_flightStart, _flightEnd, eased);
cameraQuat.slerpQuaternions(_lookStart, _lookEnd, eased);
```
The `eased` value comes from an S-curve function. This is a textbook ADSR envelope applied to camera movement -- smooth attack, sustained travel, soft release. Without the S-curve (using linear interpolation), the camera would start and stop abruptly, and users would describe the movement as "jerky" without knowing why.

---

### A.2 — "Juice": Making Interactions Feel Alive

**What is it?**

"Juice" is the term coined by Martin Jonasson and Petri Purho at GDC Europe 2012 for the layer of *excessive positive feedback* that makes actions feel significant. Their demo showed a boring Breakout clone transformed into something that *felt* amazing purely through feedback polish, with zero changes to game mechanics.

The techniques fall into categories:

- **Tweening (easing):** Never move anything linearly. Everything eases in, eases out, or bounces. A panel that slides in with `ease-out` feels like it has weight; a linear slide feels robotic.
- **Scaling / Squash-and-stretch:** When something is hit or clicked, it briefly squashes (compresses) then stretches (expands). This comes from Disney's 12 Principles of Animation and communicates force and energy.
- **Particles:** An action that spawns particles feels more impactful than one that does not. Even a few dots spreading from a click point communicates "something happened here."
- **Screen shake:** Brief camera displacement (2-5 pixels for 100-200ms) communicates impact. Used sparingly, it makes events feel powerful; overused, it causes nausea.
- **Color flash:** A brief white or bright flash on the affected object (1-3 frames) creates an optical "pop."
- **Sound:** An audio cue synchronized to the visual feedback closes the sensory loop. Even a subtle click sound on selection makes the app feel more responsive.

**The counterpoint:** Folmer Kelly's GDC 2014 talk "Don't Juice It or Lose It" warns that excessive juice can *reduce* immersion. In a contemplative experience (which a space explorer is), constant screen shake and particle bursts would feel like a mobile game, not a planetarium. The right amount of juice for our app is significantly less than for a breakout clone.

**Why does it matter?**

Because identical functionality with and without juice *feels* completely different. A button that does something with no visual feedback feels broken. The same button with a 50ms scale bounce and a subtle color shift feels alive. Juice is the difference between "this works" and "this is delightful."

**How does it apply to our space explorer?**

Our app is contemplative, not action-oriented. The right juice is subtle and spatial:

- **Star hover:** When `StarInteraction.tsx` detects a hovered star, it renders a sprite at that position. Adding a brief scale-up tween (100ms ease-out from 0.5x to 1.0x) to the sprite appearance would make hovering feel like "discovering" the star, not just "pointing at" it.
- **Planet selection:** When a planet is selected and the camera begins orbiting, the planet itself could do a subtle 5% scale pulse (100ms up, 300ms ease back to 1.0x). This communicates "you selected this" without being distracting.
- **Panel opening:** The `POIPanel.tsx` and `InfoPanel.tsx` panels appear/disappear. Adding a CSS `transform: scale(0.95) -> scale(1.0)` with `ease-out` over 150ms on mount would make panels feel like they "pop into existence" rather than just appearing.
- **Warp arrival:** When `sceneFading` transitions to false (arriving at a destination), a brief CSS radial gradient pulse at screen center (200ms, 10% opacity white, fading to 0%) would communicate "you have arrived" like a flash of light at the end of a tunnel.

**Concrete example from our codebase:**

In `src/App.css`, the warp effect uses:
```css
transition: transform 0.7s cubic-bezier(0.4, 0, 0.2, 1), filter 0.7s, opacity 0.6s;
```
This cubic-bezier curve is itself "juice" -- it is not linear, it has personality. The curve says "accelerate quickly, then ease into the destination." The fact that `transform`, `filter`, and `opacity` all animate simultaneously with the *same* timing function creates visual coherence. If each property used a different duration, it would feel disjointed.

---

### A.3 — Teaching Without Tutorials: Kishotenketsu and Invisible Design

**What is it?**

Kishotenketsu is a four-act narrative structure from Chinese poetry and Japanese manga, applied to game level design by Nintendo's Koichi Hayashida (lead designer on Super Mario Galaxy 2, Super Mario 3D World). The four stages:

1. **Ki (Introduction):** Present the new mechanic in a safe, zero-risk environment. The player encounters it and naturally experiments. No enemies, no time pressure.
2. **Sho (Development):** Add a small complication. The player uses the mechanic in a slightly more challenging context, building confidence.
3. **Ten (Twist):** Subvert the expectation. Combine the mechanic with something unexpected, or present a scenario where the obvious approach fails.
4. **Ketsu (Resolution):** The final test. The player demonstrates mastery by applying the mechanic in a complex scenario that combines everything learned.

Valve's approach (documented in their Portal developer commentary and the "Cabal" process papers) is similar but empirically driven: they build a level, watch a playtester try it, and if the playtester gets stuck, they simplify. They split one complex puzzle into two simpler puzzles. They add an "impossible to miss" first encounter where the mechanic triggers automatically, so the player sees the effect before they need to produce it.

The shared principle: **the first encounter with a mechanic should be impossible to fail.** The player must succeed the first time, building confidence and understanding before difficulty increases.

**Why does it matter?**

Because traditional tutorials (text boxes, button prompts, forced sequences) are universally despised. Playtesting consistently shows that players skip tutorial text, close popup hints, and button-mash through instructions. They learn by *doing*, not by reading. If your app requires reading to be understood, it has failed at teaching.

The gold standard: Portal playtesting found that after 14 hand-crafted puzzles, playtesters said "that was a great tutorial, when does the real game start?" -- they had already been *playing the game* for an hour without realizing they were being taught.

**How does it apply to our space explorer?**

Our "first verb" is *scroll*. What happens when a new user opens the app and scrolls?

Currently: the camera moves forward in free-flight. The user sees stars approaching. This is good -- it is immediately comprehensible. But there is no Kishotenketsu structure around it:

- **Ki:** The user scrolls and the camera moves. They understand: scroll = movement. (This works already.)
- **Sho:** The user sees a bright object (a planet? a star?) and scrolls toward it. A label appears when they get close enough. They learn: approach = discover. (This works partially -- `StarLabels` and planet labels do appear at distance thresholds.)
- **Ten:** The user clicks an object. Something unexpected happens -- a panel opens, data streams in, the camera begins orbiting. The mechanic *changes*: now it is not just movement, it is *inspection*. (Our click-to-inspect flow does this.)
- **Ketsu:** The user navigates to a constellation, opens the Codex, reads about a star, then flies to it. They have combined movement + selection + information + navigation. (This chain exists but is fragile -- the UX breaks documented in Parts 1-7.)

The gap is in the **Ki** phase: there is no "impossible to fail" first encounter. A new user might scroll, see nothing interesting nearby, and close the app. One solution from game design: place a compelling, bright, labeled object directly in the user's initial view. Do not require scrolling to find the first point of interest. In Mario, the first Goomba walks *toward* you -- you cannot miss it.

**Concrete example from our codebase:**

The initial camera position is defined in `SolarSystem.tsx`:
```tsx
camera={{ position: [0, 0, 0], fov: 60, near: 0.01, far: 500000 }}
```
The camera starts at the origin, inside the solar system, with the Sun at [0,0,0]. The user's first view already contains the Sun, planets, and star labels. This is a reasonable Ki -- there are objects to discover immediately. The improvement would be ensuring the most visually striking object (Saturn with rings, or Jupiter) is visible in the initial FOV without requiring rotation, creating an immediate "I want to go there" impulse.

---

### A.4 — Anticipating User Behavior: How Studios Know What Players Will Do

**What is it?**

Game studios do not guess what users want -- they *observe* what users do, then design around actual behavior. The core methodology is iterative playtesting:

**Valve's Cabal process:**
- Teams of 6-8 people own a section of the game.
- Every Friday, they bring in someone from outside the team to play through the section.
- The team watches silently (no hints, no guidance).
- They log every hesitation, wrong turn, confused expression, and frustrated quit.
- Monday, they review the 100+ "action items" from Friday and redesign.
- Over a full project, Valve runs 200+ playtest sessions.

**Observation tools:**
- **Heatmaps:** Track where players click, move, and die. Red zones = high activity; cold zones = ignored areas. If a button is in a cold zone, it is invisible to users regardless of how "obvious" it seems to the designer.
- **Eye tracking:** Records where players look, revealing whether visual cues are actually seen. Killzone 3 playtesting discovered that players scanned the screen but could not find exits in dense jungle levels -- the visual language of "path" was not clear enough against the foliage.
- **The 5-second test:** Show a user your interface for 5 seconds, then take it away. Ask "what was this about?" and "what could you do?" If they cannot answer, the app's purpose is not visually communicated.
- **Path of least resistance:** Users will always do the easiest thing first. If scrolling is easier than clicking, they will scroll. If a big button is easier to find than a small one, they will click the big one. Design with this assumption, not against it.
- **"Don't punish exploration":** Every click, scroll, and navigation action should lead somewhere useful or interesting. Dead ends frustrate users and train them to stop exploring. If clicking empty space does nothing and gives no feedback, users learn that clicking is risky and stop trying.

**Why does it matter?**

Because designers' mental models are not users' mental models. Every designer thinks their UI is obvious. Playtesting consistently proves it is not. The only way to know what users will do is to watch them do it.

**How does it apply to our space explorer?**

We do not have a formal playtesting pipeline, but we can apply the principles:

- **Path of least resistance:** Our users' easiest actions are scroll (move camera) and click (select object). These must be the most rewarding actions. Currently, clicking empty space (the most common click in a mostly-empty scene) produces no feedback -- the user learns that clicking is often "wasted." A solution: clicking empty space should do *something* -- deselect the current object with a brief visual confirmation, or show the nearest object's label, or trigger a subtle particle effect that says "nothing here, but your input was received."

- **Don't punish exploration:** If a user scrolls far from the solar system into deep space, they should find *something* -- distant star labels, a faint constellation outline, the Milky Way band. Currently, if they scroll far enough, they enter visual emptiness. The `SunBeacon` helps, but deep space should feel like "unexplored territory," not "you went too far."

- **Heatmap thinking:** Without actual heatmaps, think about where users will click. The brightest objects (Sun, bright stars, planets with rings) will receive the most clicks. Are those interactions polished? Is clicking Saturn as satisfying as clicking the Sun? If Saturn has less feedback, users will unconsciously avoid it.

**Concrete example from our codebase:**

In `StarInteraction.tsx`, the hover detection is throttled to every 3rd frame and disabled during flight:
```
// Disable hover during flight -- stars flicker chaotically at warp speed
```
This comment reveals playtesting-style thinking: someone observed that stars flicker during flight, identified it as confusing, and disabled hover to prevent it. This is the Valve Cabal approach applied locally -- observe a problem, fix the interaction, move on.

---

### A.5 — User Psychology in 3D Spaces

**What is it?**

Humans evolved to navigate 2D surfaces with gravity as a constant reference. 3D virtual spaces with no gravity, no ground, and no horizon break fundamental spatial assumptions. Game designers have identified several psychological patterns:

**Spatial disorientation -- the "lost in space" problem:**
Without a fixed reference frame (ground, horizon, gravity), users lose track of up/down/left/right within seconds. Every 3D space game solves this differently:
- **Fixed "up":** Most space games lock the camera's up-vector to a galactic plane, preventing roll. This is unrealistic (space has no up) but essential for orientation.
- **Landmarks:** Prominent, always-visible objects that serve as spatial anchors. The Sun in our solar system. Earth in an Earth-orbit sim. A nebula or galactic center in a galaxy view.
- **Breadcrumbs:** Visual traces of where the user has been, allowing them to retrace their path.
- **The "North Star" pattern:** One object in the scene is always visible, always in the same relative position, and serves as an orientation anchor. In our app, this is the `SunBeacon`.

**Scale perception:**
Humans estimate size by comparing objects to known references. In a space scene, there are no known references -- a sphere could be a marble or a gas giant. Games communicate scale through:
- **Comparative objects:** Show a familiar object (a spacecraft, a human figure, Earth) at the same scale. Solar System Scope does this with its "compare" overlay.
- **Texture density:** A surface with fine detail (craters, clouds) reads as "large" because the brain assumes textures have real-world-sized features. A smooth surface reads as "small" or "close."
- **Parallax:** Near objects move faster than far objects when the camera pans. This depth cue is automatic in 3D rendering but can be enhanced by ensuring objects at different depths are visible simultaneously.

**The camera as the user's body:**
In first-person and free-camera applications, the camera IS the user. Camera movement maps directly to the user's sense of self-motion. This is why:
- **Camera shake = physical impact.** Even a 2-pixel shake triggers the vestibular system's expectation of physical force.
- **Camera acceleration = bodily acceleration.** Smooth ease-in on camera movement prevents the jarring sensation of instantaneous velocity change.
- **FOV changes = speed perception.** Widening the FOV during fast movement creates peripheral motion blur that communicates speed. Narrowing it creates a "tunnel vision" effect that communicates focused attention.
- **Camera inertia = physical weight.** If the camera stops instantly when the user releases the drag, it feels weightless and cheap. If it decelerates over 200-400ms, it feels like it has mass.

**Why does it matter?**

Because 3D spatial UX failures cause *physical* discomfort, not just confusion. Sudden camera jumps can cause nausea. Loss of orientation causes anxiety. These are not metaphors -- they are physiological responses to conflicting spatial signals.

**How does it apply to our space explorer?**

Our app has several spatial orientation features already:
- `SunBeacon.tsx` provides a persistent landmark (the North Star pattern).
- The S-curve flight animation in `cameraPhases.ts` prevents jarring camera jumps (camera acceleration = bodily acceleration).
- Stars provide parallax depth cues at galaxy scale (near stars move faster).

The gaps relate to scale perception and camera-as-body:
- **Scale perception:** When the user approaches a planet, there is no familiar reference object visible at the same scale. The planet grows from a dot to filling the screen, but the user has no intuitive sense of *how big* it is. Showing a faint Earth-sized circle overlay during approach would communicate "this planet is 11x Earth."
- **Camera inertia:** When the user stops dragging to rotate, the rotation stops instantly. Adding 200ms of angular deceleration (storing angular velocity and applying it with decay in `useFrame`) would make the camera feel like it has physical mass.

**Concrete example from our codebase:**

The `SunBeacon` component is our implementation of the "North Star" orientation pattern. It renders a visible marker at the Sun's position that persists across all zoom levels, ensuring the user always has a spatial anchor. This is exactly what game designers mean by "landmarks prevent disorientation" -- without the beacon, users who scroll far from the origin would have no way to find their way back other than the ESC key.

---

### A.6 — Feedback Loops: Input, Response, Reward

**What is it?**

A feedback loop is the cycle: **Player acts -> System responds -> Player observes response -> Player adjusts behavior -> Player acts again.** The tighter this loop, the more engaging the experience. The longer any segment takes, the more disengaged the user becomes.

The loop has measurable timing thresholds:

| Delay | User perception |
|-------|----------------|
| < 50ms | Instantaneous. User feels direct control. |
| 50-100ms | Responsive. User feels the system is reacting to them. |
| 100-200ms | Noticeable delay. Acceptable for secondary feedback (tooltip, panel). |
| 200-300ms | Sluggish. User begins to doubt whether their input registered. |
| 300-500ms | Laggy. User may click again, causing double-actions. |
| > 500ms | Broken. User assumes nothing happened and tries a different action. |

The feedback loop is multi-channel:
1. **Visual feedback** (immediate, < 50ms): The object changes appearance -- highlight, glow, scale pulse.
2. **Audio feedback** (< 100ms): A click sound, a whoosh, a chime confirms the action.
3. **State change** (< 200ms): The app state updates -- selection changes, panel opens, camera begins moving.
4. **UI update** (< 300ms): Labels, tooltips, and panels reflect the new state.

Input buffering is a technique where the game remembers player input for a short grace period (100-200ms) and applies it when the system is ready. This prevents the frustrating scenario where a click during an animation is silently discarded because the system was "busy."

**Game design also distinguishes between two types of systemic feedback loops:**

- **Positive (reinforcing) feedback loop:** Success makes further success easier. In Mario Kart, gaining speed creates a lead. In our app: visiting a planet -> Codex entry unlocks -> the user sees more related objects to visit -> they visit more. This creates engagement snowball.
- **Negative (balancing) feedback loop:** Success makes further success harder, preventing runaway states. Mario Kart's item distribution (worse items for leaders, better items for those behind) is the canonical example. In our app: showing too many labels at once overwhelms the user, so distance-based label culling acts as a natural negative feedback loop.

**Why does it matter?**

Because every frame of delay between input and feedback is a frame where the user doubts the system. At 60fps, one frame is 16.7ms. A well-optimized game responds within 1-3 frames (17-50ms). A web application using React state updates may take 3-5 frames (50-83ms) for visual feedback. Anything beyond 6 frames (100ms) is perceptible lag.

**How does it apply to our space explorer?**

Our critical feedback loops:

1. **Hover -> star highlight:** This goes through `useFrame` in `StarInteraction.tsx`, which runs per-frame. The highlight sprite position updates immediately. This is fast (~16ms). Good.

2. **Click -> selection:** This triggers a Zustand store update (`set({ selectedPlanet })`) which causes a React re-render of the InfoPanel. React re-renders take 1-3 frames. The visual feedback (InfoPanel appearance) arrives at ~50-100ms. This is acceptable but could be improved by providing *immediate* visual feedback on the clicked object itself (a CSS flash at the click position) before React re-renders the panel.

3. **Double-click -> fly-to:** This triggers `flyToTarget()` which sets `flyTarget` in the store. The camera begins moving on the next `useFrame` call. Delay: 1 frame (~16ms) from double-click to camera movement start. This is excellent -- the S-curve motion provides immediate visual confirmation that something is happening.

4. **Panel button click -> content load:** If the Codex needs to fetch Wikipedia data, there is a network delay (500ms-3000ms). This breaks the < 300ms threshold. A loading skeleton or spinner must appear within 100ms of the click to bridge the gap.

**Concrete example from our codebase:**

The `starHoverState` in `src/core/starHoverState.ts` is a module-level mutable object (not a React state). This is a deliberate performance decision: updating a module-level ref is ~0ns, while updating Zustand state triggers a React reconciliation cycle. For hover (which happens every 3rd frame during mouse movement), module-level state keeps the feedback loop within the 16ms budget. This is game-dev thinking applied to React: bypass the framework for frame-critical operations.

---

### A.7 — Animation as Communication

**What is it?**

In game design, animation is not decoration -- it is information. Every movement communicates meaning. The 12 Principles of Animation (from Disney's *The Illusion of Life*) are directly applicable to UI:

1. **Anticipation:** Before a big action, show a small preparatory motion. A panel that is about to open could briefly "pull back" (scale to 0.98x) before expanding (scale to 1.0x). This tells the user "something is about to happen" before it happens.

2. **Follow-through:** After an action completes, elements continue moving slightly before settling. A panel that slides into position could overshoot by 2-3 pixels, then spring back. This communicates physical weight and creates satisfying resolution.

3. **Easing (Slow in / Slow out):** Nothing in the physical world starts or stops instantly. Every motion should use an easing curve. CSS `ease-out` for elements entering the screen (fast start, slow arrival = "arriving with purpose"). CSS `ease-in` for elements leaving (slow start, fast exit = "getting out of the way").

4. **Staging:** Direct the user's attention. When a panel opens, dim the background slightly. When a star is selected, increase its brightness while dimming surrounding stars. This is not just aesthetics -- it is *information architecture* expressed through visual hierarchy.

5. **Secondary action:** While the main animation plays, smaller supporting animations reinforce it. When the camera flies to a planet, the stars should streak (motion blur or elongation in the star shader), supporting the primary motion with environmental reaction.

**The core principle:** If an animation does not communicate information, remove it. Every animated element should answer one of:
- "What just happened?" (feedback)
- "What is about to happen?" (anticipation)
- "Where should I look?" (staging)
- "How does this relate to that?" (connection)

**Why does it matter?**

Because users read animation faster than they read text. A panel sliding in from the right says "I came from over there" in 200ms. A tooltip fading in says "I was here all along, now I am visible" in 150ms. A star pulsing says "look at me" in 100ms. These communications happen below conscious processing -- the user *understands* without *thinking*.

**How does it apply to our space explorer?**

Our app has several animation channels that could carry more information:

- **Warp transition:** The CSS scale+blur+fade in `App.css` currently says "something is changing." It could say *more*: directional blur (blur more on the edges than the center) would say "you are moving *forward*." Chromatic aberration increasing during warp and decreasing on arrival would say "space is being distorted by your speed."

- **Star brightness during approach:** As the camera approaches a star system (during fly-to in `cameraPhases.ts`), the target star could gradually increase in brightness in the star shader, while surrounding stars dim. This is **staging** -- directing attention to the destination.

- **Panel transitions:** Our panels (`InfoPanel.tsx`, `POIPanel.tsx`) currently appear and disappear. Adding directional entrance animations would communicate *where* the information came from. A panel triggered by clicking an object on the left side of the screen should slide in from the left. A panel triggered by a top-bar button should slide down from the top.

**Concrete example from our codebase:**

The follow/orbit camera blend in `cameraPhases.ts` uses:
```
worldOffset.lerpVectors(refs.followStartPos.current, _orbitTarget, b);
cameraQuat.slerpQuaternions(refs.followStartQuat.current, _blendQuat, b);
```
This simultaneous interpolation of position and rotation communicates "the camera is being drawn toward the planet" -- a gravitational pull metaphor. If position and rotation animated at different speeds (position arriving before rotation completes), it would feel like the camera "overshot and had to turn back," breaking the gravitational metaphor.

---

### A.8 — UX Heuristics: Systematic Evaluation Frameworks

**What is it?**

Game UX researchers have adapted Jakob Nielsen's 10 usability heuristics and developed game-specific frameworks to systematically evaluate interactive experiences:

**Nielsen's 10 heuristics, adapted for games/3D apps:**

1. **Visibility of system status.** The user always knows what is happening. In our app: is a flight in progress? Is data loading? Is the camera in orbit mode or free-flight? Every state must have a visible indicator.

2. **Match between system and real world.** Use concepts users already understand. "Orbit" is intuitive for a space app. "Camera phase: ALIGN_3" is not. Labels and terminology should use astronomical vocabulary, not programmer vocabulary.

3. **User control and freedom.** ESC always goes back. Every action is reversible. No navigation should be a one-way trip. Our `swapToConstellation()` must always have a clear "go back" path.

4. **Consistency and standards.** If clicking a star opens the Codex, clicking a planet should open the Codex the same way, at the same screen position, with the same animation. Different interactions for similar objects breaks mental models.

5. **Error prevention.** Do not let users navigate to empty space and get lost. Do not let them click during an animation and trigger a conflicting action. Input buffering and state-gating prevent these.

6. **Recognition rather than recall.** Show available actions visually. Do not require users to remember that "double-click flies to a star." Show a "fly to" button on the hover tooltip. The POIPanel serves this role -- it externalizes the available destinations.

7. **Flexibility and efficiency of use.** Keyboard shortcuts for power users (our ESC, scroll). Visual buttons for newcomers (the POIPanel). Both paths should reach the same destinations.

8. **Aesthetic and minimalist design.** Every visual element competes for attention. Remove debug UIs from production. Cap label density. Use visual hierarchy (bright = important, dim = secondary).

9. **Help users recognize, diagnose, and recover from errors.** If a fly-to fails (target not found, camera stuck), show a clear message and a "return home" action. Never leave the user in an ambiguous error state.

10. **Help and documentation.** Available on request, not forced. A "?" icon that opens a controls overlay is better than a mandatory tutorial. Our app should have a discoverable controls reference, not a forced onboarding.

**PLAY Heuristics (Desurvire & Wiberg, 2009):**

Built from analysis of 54 gamers rating high-rated vs low-rated games across 116 candidate heuristics. The refined PLAY set covers:
- Game story and challenge progression
- Skill development curves (matches our Kishotenketsu discussion)
- Strategy depth and meaningful choices
- Controller/input intuition

**PENS (Player Experience of Need Satisfaction):**

Based on Ryan, Rigby & Przybylski's application of Self-Determination Theory to games. Three core psychological needs predict engagement:

1. **Autonomy:** The user feels they are making *real choices*, not following a script. In our app: the user chooses where to fly, what to explore, what to read. The POIPanel suggests destinations but does not force them.

2. **Competence:** The user feels they are *getting better* at using the app. In our app: after 5 minutes, the user should be faster at finding objects, navigating between scales, and reading data than they were at minute 1. Progressive Codex unlocking (Pattern 5.1) serves this -- seeing entries unlock communicates mastery.

3. **Relatedness:** The user feels connected to something larger. In our app: the educational content connects celestial objects to human stories -- mythology, discovery history, space missions. This transforms "a dot in the sky" into "Betelgeuse, which Orion carries on his shoulder."

**Why does it matter?**

These frameworks transform "does this feel right?" (subjective) into "does this violate heuristic #3?" (systematic). They provide a shared vocabulary for discussing UX issues ("this is a visibility of system status problem") instead of vague complaints ("something feels off").

**How does it apply to our space explorer?**

A quick heuristic audit of our current state:

| Heuristic | Status | Gap |
|-----------|--------|-----|
| 1. System status | Partial | No indicator for camera mode (free-flight vs orbit vs flying) |
| 2. Real world match | Good | Astronomical vocabulary, orbital mechanics visuals |
| 3. User control | Partial | ESC works but no "go back one step" in all contexts |
| 4. Consistency | Gap | Stars vs planets have different interaction chains |
| 5. Error prevention | Gap | User can fly into empty space with no recovery |
| 6. Recognition > recall | Partial | POIPanel helps but hover tooltips lack action buttons |
| 7. Flexibility | Good | Keyboard + click + panel navigation |
| 8. Minimalist design | Gap | Debug toggles visible, label density unmanaged |
| 9. Error recovery | Gap | No "return home" button |
| 10. Help | Gap | No controls reference overlay |

**Concrete example from our codebase:**

The `POIPanel.tsx` search functionality addresses heuristic #6 (Recognition over Recall). Instead of requiring users to remember star names and type them, the panel presents a scrollable list of named objects. The search bar refines this list. This is recognition-based navigation: the user sees options and picks one, rather than recalling a name from memory. The improvement would be adding category icons (star, planet, constellation) next to each result to support faster visual scanning.

---

### A.9 — Information Density: Lessons from Stellaris, Elite Dangerous, and KSP

**What is it?**

These three games solve the same problem our app faces: how to present enormous amounts of data (thousands of objects, each with dozens of properties) without overwhelming the user.

**Stellaris -- Layered Abstraction:**

Stellaris manages a galaxy of thousands of star systems, each containing planets, stations, fleets, and populations. Its UI philosophy:

- **Progressive zoom = progressive detail.** At galaxy scale, each system is a colored dot. Click to zoom in reveals the system view with individual planets. Click a planet reveals the surface view with districts and buildings. Each zoom level shows *only* the information relevant to that scale.
- **Tooltips everywhere.** Every icon, number, and label has a hover tooltip. Holding the mouse longer reveals an *extended* tooltip with even more detail. This creates a three-tier information hierarchy: visible label -> tooltip -> extended tooltip.
- **Color as data.** System dots are color-coded by owner (empire colors). Resources use standardized icon colors (minerals = brown, energy = yellow, food = green). The galaxy map is readable *without reading text*, purely through color patterns.
- **Map modes.** Toggle buttons switch the entire galaxy view between "political," "economic," "military," and other modes. Each mode re-colors the same geometry to answer a different question. This avoids layering all information simultaneously.

**Elite Dangerous -- Diegetic UI (Information as Environment):**

Elite Dangerous places all information inside the game world itself:

- **Cockpit panels.** Ship data appears on holographic panels within the cockpit. Looking left shows the navigation panel. Looking right shows the ship systems panel. The UI is *spatially organized* -- direction maps to information category.
- **The compass sphere.** A small 3D sphere on the HUD shows the relative direction of the selected target. This single widget replaces minimap + compass + distance readout -- all in one glanceable element.
- **Sound as UI.** The ship's engine sound changes pitch with throttle. The frame shift drive has a distinct charge-up whine. The fuel scoop makes sipping sounds. Audio carries information that would otherwise require visual elements, keeping the screen clean.

**Kerbal Space Program -- Visualization over Numbers:**

KSP makes orbital mechanics intuitive through visualization rather than data tables:

- **Maneuver nodes.** Instead of typing delta-V values, the player drags handles on a visual orbit diagram. The orbit updates in real-time as they drag. This is direct manipulation -- the data *is* the interface.
- **The map view.** Orbits are rendered as colored ellipses. Encounters are shown as colored spheres at intersection points. The patched conics approximation is visualized, not described. A player who has never heard the term "Hohmann transfer" can intuit one by dragging a maneuver node and watching the orbit change.
- **Progressive tool unlocking.** In career/science mode, tools (maneuver nodes, patched conics) unlock as the player advances. This prevents information overload for beginners while giving experts full control.

**Why does it matter?**

Because our app faces exactly the same challenge: 119,600 stars, 8 planets, 5 dwarf planets, 22 moons, 88 constellations, 4553 exoplanet systems, and educational content for hundreds of objects. Showing all of this simultaneously would create visual chaos. The solution is not "show less" -- it is "show the right amount at the right time."

**How does it apply to our space explorer?**

We should adopt a hybrid approach:

- **From Stellaris:** Progressive zoom = progressive detail. At galaxy scale, show only star labels for the brightest stars (limiting `StarLabels` to the top 20-30 by apparent magnitude from the current camera position). At solar system scale, show planet names and orbital lines. At planet scale, show surface features and moon labels. Each zoom level has its own information layer.

- **From Elite Dangerous:** The `SunBeacon` is our compass -- it should be enhanced to also show distance to Sun (a single number next to the beacon icon), giving the user orientation + scale in one glanceable element.

- **From KSP:** Our orbit visualization (`OrbitRing` components) is the KSP map view equivalent. The improvement would be making orbits interactive -- hovering an orbit ring could highlight the planet and show its name, creating a direct manipulation link between the spatial visualization and the object it represents.

**Concrete example from our codebase:**

The `Starfield.tsx` component renders 119,600 stars as a single `THREE.Points` draw call with a custom shader. The star shader controls brightness, color, and size per star. This is the Stellaris approach at the rendering level: all 120K objects exist, but the shader's brightness calculation effectively implements "progressive disclosure" -- distant/faint stars are rendered as sub-pixel points (invisible), while nearby/bright stars are rendered with visible sizes. The information density is *physically managed by the shader*, not by React conditional rendering. This is the optimal approach for GPU-rendered data.

---

### A.10 — The Meta-Principle: Think Like a Playtester, Not a Developer

**What is it?**

All of the above -- game feel, juice, Kishotenketsu, feedback loops, heuristics -- converge on one meta-principle:

**The developer knows what the app does. The user does not. Every design decision must be evaluated from the perspective of someone who has never seen the app before and has no documentation.**

This means:

- **You cannot test your own work.** The developer's muscle memory, knowledge of keyboard shortcuts, and understanding of the codebase make them the worst possible tester. Every "obvious" interaction is obvious only because you built it.

- **Watch, don't ask.** Asking "was this easy to use?" produces unreliable data (social desirability bias). Watching someone use it and counting their hesitations produces reliable data.

- **If a user fails, the UI failed, not the user.** Blaming the user ("they should have read the tooltip") is the game design equivalent of blaming the player for not reading the manual. The solution is always to make the UI clearer, never to add more documentation.

- **First contact is sacred.** The user's first 10 seconds with the app determine whether they stay or leave. In those 10 seconds, they must understand: (1) what this is, (2) what they can do, and (3) that doing things is rewarding. Our app's first 10 seconds: the user sees a star field with a bright Sun and planets. They scroll and the camera moves. They see labels appear. Three pieces of information are communicated without text: "this is space," "you can move," "there are things to discover." This is good. The risk is if those first 10 seconds show an empty view, a loading screen, or debug UI.

- **Every interaction is a promise.** When you add a hover effect to a star, you are promising the user that clicking it will do something. If clicking does nothing (or does something confusing), you have broken the promise. Every visual affordance (glow, cursor change, label appearance) is a contract with the user.

**Why does it matter?**

Because the distance between "technically functional" and "intuitively usable" is where most applications fail. Our codebase is technically impressive -- 120K stars, real orbital mechanics, GLSL shaders, S-curve camera animations. But none of that matters if a user opens the app, sees a confusing interface, and closes the tab. Game developers understand this deeply because their revenue depends on retention, not features.

**How does it apply to our space explorer?**

Every agent working on this codebase should ask three questions before implementing a feature:

1. **"If I had never seen this app before, would I understand what just happened?"** -- If a panel opens, is it obvious why? If the camera moves, is it clear where it is going? If a label appears, does it explain itself?

2. **"What is the user's feedback loop for this action?"** -- What do they see within 50ms? Within 200ms? Within 1 second? Is there a gap where nothing visible happens?

3. **"What does the user do *next*?"** -- After selecting a planet, what is the obvious next action? If there is no obvious next action, the user is stuck. The UI should always suggest (not force) the next step.

**Concrete example from our codebase:**

The `useEngagementStore.ts` tracks what objects the user has viewed, for how long, and whether they read the info panel. This is our version of playtesting data -- it captures user behavior programmatically. The store's `getRecommendations()` method uses engagement history to suggest next destinations. This is the positive feedback loop in action: engagement -> recommendations -> more engagement. The sophistication of this approach (weighting `readInfo`, `panelsOpened`, and `duration`) mirrors how AAA studios analyze telemetry data to tune their UX.

---

*Appendix generated 2026-03-22. Research sources listed at the top of this appendix.*
