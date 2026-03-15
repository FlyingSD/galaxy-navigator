# UX Flow & Transitions Design Guide

**Project:** Solar System Galaxy Explorer
**Stack:** React 19 + Three.js (R3F/drei) + Zustand + Tailwind CSS 4
**Language:** Bulgarian UI, English code
**Last updated:** 2026-03-15

---

## Table of Contents

1. [User Journey Map](#1-user-journey-map)
2. [Transition Design](#2-transition-design)
3. [UI Overlay Design](#3-ui-overlay-design)
4. [Information Panels](#4-information-panels)
5. [Feedback and Affordance](#5-feedback-and-affordance)
6. [Sound Design Concepts](#6-sound-design-concepts)
7. [Mobile/Touch Considerations](#7-mobiletouch-considerations)
8. [Performance-Aware UX](#8-performance-aware-ux)

---

## 1. User Journey Map

### First 30 Seconds: The "Wow" Moment

The user lands in the **Galaxy view** at the Sun's position (worldOffset near origin). The scene is already alive: 86,000 stars rendered as colored points, constellation lines faintly connecting them, bloom post-processing giving bright stars a soft glow. The Sun and 8 planets orbit nearby.

**Timeline of Discovery:**

```
0s    Page load. Black screen with stars fading in (Canvas mounts, Suspense resolves).
      The Sun is visible as a bright point with bloom. Planets orbit silently.

3s    User instinctively scrolls. The camera moves FORWARD into the starfield.
      Parallax between nearby and distant stars creates immediate depth perception.
      This is the first "wow" — the user realizes they're INSIDE the galaxy.

8s    Stars pass by. Constellation lines become visible, connecting star patterns.
      Star labels appear on bright stars (Sirius, Vega, Betelgeuse) as the user
      approaches them. The user sees Bulgarian names floating in space.

15s   User drags the mouse. Camera rotates freely — full 6DOF space flight.
      The Sun shrinks behind them. The SunBeacon (golden pulsing sprite) appears
      when distance > 250 units, always marking home.

25s   User hovers over a bright star. The StarTooltip reticle appears —
      a dashed circle that spins and focuses (1s animation), then shows:
      star name, magnitude, distance in light-years, "Click to explore".

30s   User clicks the star. Warp flight begins. THIS is the second "wow":
      camera aligns toward the star (0.6s), pauses dramatically (0.6s),
      then streaks of light rush past (warp tunnel from real HYG star colors).
      After 4-18 seconds, the star system materializes — a glowing star
      with procedural planets orbiting it.
```

### Onboarding Without Tutorials

Instead of a tutorial overlay, the app uses **progressive disclosure through environmental cues**:

| Cue                                     | What It Teaches                     | When                              |
| --------------------------------------- | ----------------------------------- | --------------------------------- |
| Stars already moving (planet orbits)    | "This is alive, not a static image" | 0s                                |
| Scroll hint text (bottom-left of title) | "Scroll to move, drag to rotate"    | 0s, fades after first interaction |
| Star labels appearing on approach       | "Things have names, they're real"   | 5-10s                             |
| StarTooltip reticle on hover            | "Stars are interactive targets"     | First hover                       |
| "Click to explore" hint in tooltip      | "Clicking does something"           | First hover                       |
| SunBeacon pulsing gold                  | "You can always find home"          | After scrolling away              |
| Breadcrumb updating                     | "I'm navigating a hierarchy"        | After first click                 |
| ESC hint in title subtitle              | "I can go back"                     | In every detail view              |

**Key principle:** The first interaction (scroll) should produce an immediate, satisfying result. No modal dialogs, no "Welcome to..." screens. The universe IS the tutorial.

### Discovery Funnel

```
Galaxy (default)
  |
  |-- Scroll around, see stars and constellations
  |-- Hover a star --> reticle + tooltip
  |-- Click a star --> Warp to Star Detail
  |     |
  |     |-- See star system with orbiting planets
  |     |-- Click a planet --> camera follows, info appears
  |     |-- Click SunBeacon or ESC --> return to Galaxy
  |     |-- Use POI panel --> warp to another star
  |
  |-- Click constellation label --> fly + enter Constellation Detail
  |     |
  |     |-- See 2D sky pattern with star names
  |     |-- Click SunBeacon or ESC --> return to Galaxy
  |
  |-- Click a solar system planet --> InfoPanel slides in
  |-- Use POI panel (bottom-right) --> navigate anywhere
```

---

## 2. Transition Design

Every transition in the app must feel **intentional and cinematic**. No instant teleports. The user should always understand: "I am traveling through space to get somewhere."

### 2.1 Galaxy --> Star Detail (Warp Flight)

This is the hero transition. It has 4 phases:

**Phase 1: Alignment (0.6s)**

- Camera smoothly slerps to face the target star
- Stars in the periphery drift as the view rotates
- Easing: S-curve (`sCurve` function, hermite smoothstep)
- The user sees the destination star centered in view
- No movement yet -- just rotation

**Phase 2: Pause (0.6s)**

- A dramatic beat. Camera holds perfectly still, facing the target
- Purpose: builds anticipation, like the "pull back" before a slingshot
- During this moment the UI could display the destination name (future enhancement)

**Phase 3: Warp Flight (4-18s based on distance)**

- worldOffset interpolates along a straight line (start --> end)
- S-curve easing: slow start, fast middle, slow arrival
- **Warp tunnel effect:** 2,300 line segments form a cylindrical tunnel
  - 1,500 lines sampled from real HYG star catalog (correct B-V colors)
  - 800 filler lines for density
  - Cylinder: radius 8-60 units, length 800 units (500 ahead, 300 behind)
  - Lines stretch proportional to speed (warp intensity)
  - Inner gap (radius < 8) creates a visible tunnel hole
- **Intensity curve (departure):** 0 --> 1 --> 0
  - 0-30%: ramp up (lines appear, stretch gradually)
  - 30-80%: full warp (maximum stretch, peak speed)
  - 80-100%: ramp down (lines shrink, stars resolve into points)
- At t=0.3: StarDetail component pre-mounted (invisible) for shader compilation
- At t=0.5: scene swaps to `star-detail` (star system now visible through decelerating warp)
- Camera orientation slerps throughout (user can drag to look around during flight)

**Phase 4: Arrival (approach deceleration)**

- After scene swap, a second flight segment runs
- **Intensity curve (arrival):** 1 --> 0 (decelerate from warp)
- Star system grows from a point of light to full visibility
- Camera settles at `maxOrbit * 1.4 + 10` units from center, slightly above (30% elevation)
- Warp lines fade completely, revealing the star system in its orbital context

```
Visual timeline:

[Align]  [Pause] [=====Warp Departure=====][==Swap==][===Arrival===]
  0.6s    0.6s   |  ramp  |   cruise   |  slow  |  decelerate  |  idle
                  0%      30%          80%      100% 100%        0%
                                        ^
                                   scene swap
```

### 2.2 Galaxy --> Constellation Detail

**Phase 1: Fly toward constellation center (same warp mechanics)**

- Target position: constellation center \* 0.55 (slightly inside the constellation sphere)
- lookAt: constellation center
- Flight uses the same alignment --> pause --> warp pipeline

**Phase 2: Scene swap at t=0.5**

- `swapToConstellation` resets worldOffset to (0, 0, 80) -- face-on view
- ConstellationDetail renders: 2D projected star pattern on z=0 plane
- Background: dark sphere (r=500) with 400 dim scattered points
- Stars appear as glowing sprites with color from B-V index, size from magnitude
- Constellation lines rendered as LineSegments (blue, 50% opacity)
- Star names appear beside bright stars

**Phase 3: CSS warp effect (sceneFading)**

- `scene-warp` CSS class applies scale + blur + fade on the canvas wrapper
- 700ms transition out, scene swap, 600ms transition in
- Creates a "flash to white then resolve" feeling

### 2.3 Star Detail --> Galaxy (Return Home)

**Current implementation:** Instant swap via `swapToGalaxy()`:

- Restores saved galaxy camera position/quaternion (from before departure)
- Clears all detail view state
- No transition animation

**Recommended enhancement (future):**

- Reverse warp: 2s deceleration sequence
- Star system shrinks to a point as camera pulls back
- Warp tunnel in reverse (approaching lines instead of receding)
- Galaxy backdrop resolves -- user sees familiar star patterns
- Camera arrives at saved position with a gentle ease-out

### 2.4 Star Detail --> Star Detail (Star Hopping)

This uses the **double-buffer system** (viewingStar + pendingStarSystem):

1. Flight initiates from current star toward new star's galaxy position
2. At t=0.3: new StarDetail pre-mounts in the inactive slot (shader compilation)
3. At t=0.5: `swapToStarSystem` activates the new star
4. Approach phase decelerates into the new system
5. Old StarDetail unmounts after swap

The user experiences this as: leave star A --> warp through galaxy --> arrive at star B. Continuous, no interruption.

### 2.5 Any View --> Sun (SunBeacon Click)

SunBeacon is visible from anywhere beyond 250 units. Click sequence:

1. If in star-detail or constellation-detail: `swapToGalaxy()` first (instant)
2. Then `flyToTarget({ position: [0, 5, 20] })` -- warp to Solar System
3. Camera arrives near the Sun at a comfortable viewing angle

### 2.6 Transition Timing Reference

| Transition                    | Duration     | Phases                        |
| ----------------------------- | ------------ | ----------------------------- |
| Click star --> Warp start     | 1.2s         | Align (0.6s) + Pause (0.6s)   |
| Short-range warp (<100 units) | 4-6s         | Flight with scene swap at 50% |
| Long-range warp (>10K units)  | 12-18s       | Full galaxy crossing          |
| Approach deceleration         | 2-4s         | Post-swap arrival             |
| Constellation entry           | 3-5s         | Fly + CSS warp + resolve      |
| Return to galaxy              | 0s (instant) | Restore saved camera          |
| Scene fade (CSS)              | 1.3s         | 700ms out + 600ms in          |

---

## 3. UI Overlay Design

All UI overlays are HTML elements positioned absolutely over the WebGL Canvas. They use Tailwind CSS with glass-morphism styling: `bg-black/80 backdrop-blur-xl border border-white/10`.

### 3.1 Layout Map

```
+------------------------------------------------------------------+
|  [Breadcrumb]                              [View Controls]       |
|  top-4 left-4                              top-4 right-4        |
|                                                                  |
|                                                                  |
|                                                                  |
|                                                                  |
|                        [Star Tooltip]                            |
|                     (follows cursor)                             |
|                                                                  |
|                                                                  |
|                                                                  |
|                                                                  |
|  [Flight Readout]                          [Navigation Panel]    |
|  bottom-6 left-6                           bottom-6 right-6     |
+------------------------------------------------------------------+
```

### 3.2 Top-Left: Breadcrumb & Title

**Current implementation** (App.tsx): Simple title with subtitle hint text.

**Recommended design:**

```
+----------------------------------------------+
| Breadcrumb (clickable segments)              |
|                                              |
| Млечен път  >  Орион  >  Бетелгейзе         |
|                                              |
| Subtitle hint (fades after first interaction)|
| Скролвай за движение . Дръпни за въртене    |
+----------------------------------------------+
```

**Implementation:**

```tsx
// Component: Breadcrumb.tsx
// Position: absolute top-4 left-4 z-10

<div className="absolute top-4 left-4 z-10">
  {/* Breadcrumb segments */}
  <nav className="flex items-center gap-1 text-sm">
    <button onClick={goToGalaxy} className="text-white/50 hover:text-white transition-colors">
      Млечен път
    </button>

    {constellation && (
      <>
        <span className="text-white/20">›</span>
        <button
          onClick={goToConstellation}
          className="text-white/50 hover:text-white transition-colors"
        >
          {constellationNameBg}
        </button>
      </>
    )}

    {star && (
      <>
        <span className="text-white/20">›</span>
        <span className="text-white font-medium">{starName}</span>
      </>
    )}
  </nav>

  {/* Subtitle — contextual hint */}
  <p className="text-[11px] text-white/30 mt-1 transition-opacity">{contextualHint}</p>
</div>
```

**Breadcrumb states:**

| View                          | Breadcrumb                          | Hint                                    |
| ----------------------------- | ----------------------------------- | --------------------------------------- |
| Galaxy (idle)                 | **Млечен път**                      | Скролвай за движение, дръпни за въртене |
| Galaxy (near constellation)   | Млечен път > **Орион**              | Скролвай за приближаване                |
| Constellation detail          | Млечен път > **Орион**              | Дръпни за въртене, ESC за връщане       |
| Star detail                   | Млечен път > Орион > **Бетелгейзе** | Скролвай за движение, кликни планета    |
| Star detail (planet selected) | Млечен път > Бетелгейзе > **b**     | ESC за отмяна                           |

### 3.3 Top-Right: View Controls

**Current implementation:** Centered toggle buttons for Constellations and Octree debug.

**Recommended design:**

```
+-----------------------------------+
|  [Constellation icon] Съзвездия  |
|  [Grid icon]          Решетка    |
|  [Label icon]         Надписи    |
|  [Bloom icon]         Сияние     |
+-----------------------------------+
```

**Implementation:**

```tsx
// Component: ViewControls.tsx
// Position: absolute top-4 right-4 z-10
// Only visible in Galaxy view (hidden in detail views)

<div className="absolute top-4 right-4 z-10 flex flex-col gap-1">
  <ToggleButton active={showConstellations} onClick={toggleConstellations} label="Съзвездия" />
  <ToggleButton active={showLabels} onClick={toggleLabels} label="Надписи" />
  {/* Debug toggles — only in development */}
  {import.meta.env.DEV && (
    <ToggleButton active={showOctree} onClick={toggleOctree} label="Octree" />
  )}
</div>
```

Each toggle: small pill button, `bg-white/5` when off, `bg-blue-500/20` when on. Icon left, label right. 11px text.

### 3.4 Bottom-Left: Context Actions & Flight Readout

**Current implementation:** "Back" button in detail views.

**Recommended design:**

```
Galaxy view:
+-----------------------------------+
|  Distance from Sun: 1,247 св.г.  |
|  Stars visible: 12,400            |
+-----------------------------------+

During warp:
+-----------------------------------+
|  ▸ Warp to Бетелгейзе            |
|    642 св.г. · ETA 8s             |
|  ■■■■■■■□□□ 65%                  |
+-----------------------------------+

Detail view:
+-----------------------------------+
|  ← Слънчева система              |
|  (or ← Към Млечния път)          |
+-----------------------------------+
```

**Implementation notes:**

- Distance readout reads from `worldOffset.length()` converted to light-years
- During warp: show destination label, distance, progress bar
- The back button is already implemented; enhance with distance readout
- Flight readout updates via `useFrame` writing to a ref-based DOM element (no React re-renders)

```tsx
// Component: FlightReadout.tsx
// Position: absolute bottom-6 left-6 z-10
// Uses ref-based DOM writes for 60fps updates (not state)

<div className="absolute bottom-6 left-6 z-10 text-xs text-white/40">
  {/* Distance from Sun — ref-updated each frame */}
  <div ref={distanceRef}>0 св.г. от Слънцето</div>

  {/* Warp progress — visible only during flight */}
  <div ref={warpRef} style={{ display: 'none' }}>
    <div className="text-white/60 mt-1">
      ▸ Warp to <span ref={warpDestRef} />
    </div>
    <div className="w-40 h-1 bg-white/10 rounded-full mt-1 overflow-hidden">
      <div ref={warpBarRef} className="h-full bg-blue-400/60 rounded-full" />
    </div>
  </div>

  {/* Back button — detail views only */}
  {showBackButton && (
    <button onClick={handleBack} className="mt-2 px-3 py-1.5 ...">
      ← {backLabel}
    </button>
  )}
</div>
```

### 3.5 Bottom-Right: Navigation Panel (POIPanel)

**Current implementation:** Fully implemented with tabs (Constellations, Stars, Systems, Planets), search, filter chips. Toggle button shows "Navigation" / "Close".

**Recommended enhancements:**

1. **Quick-access favorites:** Pin frequently visited stars/systems to a small icon bar above the toggle button
2. **Recent history:** "Last visited" section at the top of the panel (stored in Zustand)
3. **System count badge:** Show "(6,089)" next to Systems tab label
4. **Loading skeleton:** When Systems tab loads 6K+ entries, show pulsing placeholder rows

```
+-----------------------------------+
|  [Search: Търси...]              |
|  [Constellations] [Stars] [Sys]  |
|----------------------------------|
|  Recently visited:                |
|    Proxima Centauri  4.2 св.г.   |
|    TRAPPIST-1       39.6 св.г.   |
|----------------------------------|
|  [All] [Habitable] [3+] [Nearby]|
|  With exoplanets (42):           |
|    HD 219134  21.3 св.г.  5 pl.  |
|    ...                            |
+-----------------------------------+
```

### 3.6 Center: Crosshair / Focus Indicator

**Recommendation: No permanent crosshair.** The free-flight model does not need one because:

- The user is not aiming a weapon or cursor
- Stars have their own hover reticle (StarTooltip)
- A crosshair would add visual clutter to the beauty of the starfield

However, during **warp flight**, a subtle center indicator helps:

- A thin circle (2px, white/20) with cardinal tick marks
- Visible only during phases: aligning, pausing, flying
- Fades in at flight start, fades out on arrival
- Shows the heading direction during warp

---

## 4. Information Panels

### 4.1 Planet Info Panel (Solar System Planets)

**Current implementation** (InfoPanel.tsx): Right-side slide-in panel (w-96) with:

- Header: Bulgarian planet name + close button
- Type badge (e.g., "Газов гигант")
- 2x3 grid of stats (diameter, distance, day length, year length, moons, temperature)
- Fun facts list

**This is well-designed.** Enhancements:

```
+----------------------------------------------+
| [X]                                          |
|                                              |
|  ЮПИТЕР                                     |
|  Jupiter . Газов гигант                      |
|                                              |
|  [Size comparison visual]                    |
|  O = Earth    OOOOOOOOOOO = Jupiter          |
|  11.2x размера на Земята                    |
|                                              |
|  +----------+ +----------+ +----------+     |
|  | Диаметър | | Разст.   | | Темп.    |     |
|  | 142,984  | | 5.2 AU   | | -110 C   |     |
|  | km       | |          | |          |      |
|  +----------+ +----------+ +----------+     |
|                                              |
|  +----------+ +----------+ +----------+     |
|  | Ден      | | Година   | | Спътници |     |
|  | 9.9 ч.   | | 11.9 г.  | | 95       |     |
|  +----------+ +----------+ +----------+     |
|                                              |
|  СРАВНЕНИЕ СЪС ЗЕМЯТА                       |
|  Маса:        317.8x                         |
|  Гравитация:  2.53x                         |
|  Ден:         0.41x (по-кратък)             |
|                                              |
|  ИНТЕРЕСНИ ФАКТИ                             |
|  * Голямото червено петно е буря...          |
|  * Юпитер има 95 известни спътника...        |
+----------------------------------------------+
```

**New additions:**

- Size comparison visualization (proportional circles)
- "Comparison to Earth" section with multipliers
- All text in Bulgarian

### 4.2 Star System Info Panel (StarDetail View)

**Current implementation:** In-scene Billboard Text labels showing:

- System name (Bulgarian)
- Distance in light-years
- Planet count + habitable zone indicator
- NASA stellar data (age, luminosity, rotation)
- Description (curated systems only)

**Recommended: HTML overlay panel** instead of in-scene text. Rationale:

- Consistent styling with InfoPanel
- Scrollable for systems with many planets
- Can include links, interactive elements
- Better typography control

```
+----------------------------------------------+
| [<- Back]                           [X]      |
|                                              |
|  TRAPPIST-1                                  |
|  39.6 светлинни години . M8V . 0.09 M_sun   |
|                                              |
|  +---------+  +---------+  +---------+       |
|  | Звезден | | Възраст  | | Планети  |       |
|  | клас    | |          | |          |        |
|  | M8V     | | 7.6 млрд | | 7        |       |
|  | Чер.    | | години   | | 3 обит.  |       |
|  | джудже  | |          | |          |        |
|  +---------+  +---------+  +---------+       |
|                                              |
|  ПЛАНЕТИ                                     |
|                                              |
|  b . 1.02 R_E . 1.37d . Скалиста           |
|    Temp: 400K . В обитаема зона: Не         |
|                                              |
|  e . 0.92 R_E . 6.10d . Скалиста            |
|    Temp: 251K . В обитаема зона: ДА         |
|    [Click to follow orbit]                   |
|                                              |
|  f . 1.04 R_E . 9.21d . Скалиста            |
|    Temp: 219K . В обитаема зона: ДА         |
|                                              |
+----------------------------------------------+
```

**Data hierarchy:**

1. System name (largest, bold)
2. Key identifiers: distance, spectral type, mass
3. Stats grid: star class description, age, planet count
4. Planet list: sorted by orbital radius, habitable candidates highlighted
5. Each planet: radius (Earth units), period, type, temperature, habitability

### 4.3 Constellation Info Panel

**Not yet implemented.** Proposed design for ConstellationDetail view:

```
+----------------------------------------------+
|  ОРИОН                                       |
|  Orion . Ловецът                             |
|                                              |
|  Видимост: Ноември - Февруари               |
|  Деклинация: -8 до +23 градуса              |
|  Ярка звезда: Бетелгейзе (alpha Ori)        |
|                                              |
|  ЗВЕЗДИ                                      |
|  Бетелгейзе  m0.5  Червен свръхгигант       |
|  Ригел        m0.2  Син свръхгигант          |
|  Белатрикс    m1.6  Син гигант              |
|                                              |
|  ОБЕКТИ                                      |
|  M42 - Мъглявината Орион                     |
|  M43 - Де Мерен мъглявина                   |
|                                              |
|  МИТОЛОГИЯ                                   |
|  В гръцката митология Орион е...              |
+----------------------------------------------+
```

### 4.4 Typography Standards

| Element                   | Size   | Weight | Color       | Tailwind                                                         |
| ------------------------- | ------ | ------ | ----------- | ---------------------------------------------------------------- |
| Panel title               | 24px   | Bold   | white       | `text-2xl font-bold`                                             |
| Section header            | 10px   | Medium | white/40    | `text-[10px] font-medium text-white/40 uppercase tracking-wider` |
| Stat label                | 10px   | Normal | white/40    | `text-[10px] text-white/40 uppercase tracking-wider`             |
| Stat value                | 14px   | Medium | white       | `text-sm font-medium`                                            |
| Body text                 | 14px   | Normal | white/80    | `text-sm text-white/80`                                          |
| Hint/subtitle             | 11px   | Normal | white/30-40 | `text-[11px] text-white/40`                                      |
| Badge                     | 12px   | Normal | blue-300    | `text-xs text-blue-300`                                          |
| In-scene label (Three.js) | varies | -      | #aabbdd     | Billboard Text                                                   |

---

## 5. Feedback and Affordance

### 5.1 Hover States

**Stars (Galaxy view):**

- **Detection:** GPU raycasting against InstancedPoints via custom shader (`StarInteraction.tsx`)
- **Visual:** StarTooltip reticle -- dashed circle that spins and shrinks to focus (1s CSS animation `reticle-focus`)
- **Cursor:** `pointer` on hover, `default` on leave
- **Info delay:** Tooltip text fades in at 650ms (after reticle focuses)
- **Content:** Star name (Bulgarian), magnitude, distance, constellation, "Click to explore" hint, exoplanet indicator

**Planets (Solar System):**

- **Detection:** Three.js mesh raycasting (invisible sphere 3x planet radius for easy targeting)
- **Visual:** Cursor changes to `pointer`
- **Enhancement needed:** Subtle glow increase or outline on hover

**Exoplanets (StarDetail):**

- **Detection:** Same invisible hit-sphere pattern (3x visual size)
- **Visual:** Cursor `pointer`
- **Enhancement needed:** Name label brightens, orbit ring highlights

**Constellation labels (Galaxy view):**

- **Current:** Billboard Text labels with hover color change
- **Enhancement needed:** Scale up 1.1x on hover, show "Click to explore" subtitle

**SunBeacon:**

- **Hover:** `HOVER_BOOST = 1.4x` scale increase, cursor `pointer`
- **Always visible:** Pulsing gold sprite beyond 250 units from origin

### 5.2 Click Feedback

| Target                 | Click Result                        | Visual Feedback                    |
| ---------------------- | ----------------------------------- | ---------------------------------- |
| Star (Galaxy)          | Warp flight to star system          | Reticle locks, warp begins         |
| Planet (Solar System)  | InfoPanel slides in, camera follows | Panel animation `animate-slide-in` |
| Exoplanet (StarDetail) | Camera follows orbit                | Camera smoothly tracks planet      |
| Constellation label    | Fly to constellation, enter detail  | Warp flight + CSS warp transition  |
| SunBeacon              | Return to Sun position              | Warp flight (or swap + warp)       |
| POI Panel item         | Navigate to target                  | Warp flight or direct swap         |

### 5.3 Movement Feedback

**Scroll (free flight):**

- Adaptive speed: `speedScale = max(1, min(dist * 0.002, 50))` -- faster when far from origin
- Rubber-band effect beyond 250K units (exponential dampening)
- Hard limit at 400K units
- Stars pass by with parallax (near stars move faster than distant ones)
- **Enhancement needed:** Speed readout in bottom-left (e.g., "Скорост: 12.4 св.г./s")

**Warp flight:**

- WarpParticles tunnel: 2,300 streaking lines in a cylinder
- Lines are colored from real HYG star B-V values (blue, white, yellow, orange, red)
- Line length proportional to `flightState.intensity` (0 = dots, 1 = max stretch)
- Inner gap (radius < 8 units) creates a visible tunnel opening
- User can drag to look around during warp (passenger perspective)

**Drag (camera rotation):**

- Immediate response, no inertia
- Sensitivity: `ROTATE_SPEED = 0.003` radians per pixel
- Q/E keys for roll at `ROLL_SPEED = 1.5` rad/s
- Euler order: YXZ (yaw around world Y, pitch around local X)

### 5.4 Affordance Hierarchy

Objects should communicate their interactivity level:

```
Level 0: Not interactive
  - Background stars (dim, no hover response)
  - Orbit rings (visual guides only)
  - Constellation lines (connecting lines, not clickable)

Level 1: Informational hover
  - Bright stars with names (tooltip shows info)
  - Star labels (Bulgarian text floating in space)

Level 2: Navigational click
  - Stars with exoplanets (tooltip says "Click to explore, has exoplanets")
  - Constellation labels (lead to detail view)
  - SunBeacon (returns to Solar System)
  - POI Panel items (navigate anywhere)

Level 3: Interactive + data
  - Solar System planets (InfoPanel with full stats)
  - Exoplanets (camera follow + future data panel)
```

---

## 6. Sound Design Concepts

These are design intentions for future implementation. No sound is currently in the app.

### 6.1 Ambient Layers

| Layer                        | Description                                          | When Active                    | Volume |
| ---------------------------- | ---------------------------------------------------- | ------------------------------ | ------ |
| **Deep space drone**         | Low-frequency rumble, 80-120Hz, slowly evolving      | Always in Galaxy view          | 0.15   |
| **Solar wind**               | Higher-frequency hiss with harmonic overtones        | Near Solar System (<100 units) | 0.2    |
| **Star proximity**           | Warm harmonic tone, pitch varies by star temperature | In StarDetail                  | 0.2    |
| **Constellation atmosphere** | Soft choir/pad, reverb-heavy                         | In ConstellationDetail         | 0.15   |

**Crossfading:** Layers blend based on `worldOffset.length()` and `activeScene.type`. Use Web Audio API with gain nodes for smooth 2s crossfades.

### 6.2 Event Sounds

| Event                  | Sound                           | Duration           | Character               |
| ---------------------- | ------------------------------- | ------------------ | ----------------------- |
| Hover star             | Soft ping, high-frequency       | 0.2s               | Crystalline, like sonar |
| Click star             | Confirmation tone, rising       | 0.3s               | Decisive, clean         |
| Warp start (alignment) | Low rumble building             | 0.6s               | Engine charging         |
| Warp pause             | Sub-bass drop                   | 0.6s               | Tension hold            |
| Warp cruise            | Rushing wind + harmonic stretch | Duration of flight | Doppler-shifted whoosh  |
| Warp arrival           | Deceleration + resolution chord | 1s                 | Relief, arrival         |
| Panel open             | Soft mechanical slide           | 0.2s               | UI glass panel          |
| Panel close            | Reverse slide                   | 0.15s              | Quick, clean            |
| ESC / back             | Soft whoosh down                | 0.3s               | Gentle retreat          |
| Planet click           | Deep resonant tone              | 0.4s               | Planetary mass          |

### 6.3 Music Layers

| Zone                | Style                        | Reference                         |
| ------------------- | ---------------------------- | --------------------------------- |
| Galaxy (far)        | Ambient space, minimal       | Brian Eno "Apollo"                |
| Galaxy (near stars) | Warmer pads, subtle melody   | Vangelis "Blade Runner"           |
| Solar System        | Classical-inspired, familiar | Holst "The Planets" (very softly) |
| Star Detail         | Alien, unfamiliar harmonics  | Interstellar OST atmospheres      |
| Warp flight         | Rhythmic pulse, building     | Hans Zimmer crescendo             |

### 6.4 Implementation Strategy

```tsx
// Future: src/core/AudioManager.ts
// Uses Web Audio API, NOT <audio> elements
// - AudioContext created on first user interaction (browser policy)
// - GainNode per layer for smooth crossfading
// - Convolver node for reverb (different reverb per zone)
// - All sounds loaded as AudioBuffers (not streaming)
// - Volume master control in UI settings panel
// - Mute button in top-right controls
```

---

## 7. Mobile/Touch Considerations

### 7.1 Touch Gesture Mapping

| Gesture                  | Desktop Equivalent | Action                                        |
| ------------------------ | ------------------ | --------------------------------------------- |
| **One-finger drag**      | Mouse drag         | Rotate camera (yaw/pitch)                     |
| **Pinch in/out**         | Scroll wheel       | Fly forward/backward                          |
| **Two-finger drag**      | Not mapped         | Pan (future: translate perpendicular to view) |
| **Tap**                  | Click              | Select star/planet, open panels               |
| **Long press** (0.5s)    | Hover              | Show tooltip for star/planet                  |
| **Double tap**           | Double click       | Quick-fly to tapped star                      |
| **Swipe up from bottom** | -                  | Open POI panel                                |
| **Swipe down on panel**  | -                  | Close panel                                   |

### 7.2 Touch-Friendly Hit Targets

Current invisible hit spheres are 3x planet visual radius. For touch, increase to 5x minimum (Apple recommends 44px minimum touch targets).

```tsx
// Touch hit area: max(5x visual size, 44px screen-equivalent)
const touchRadius = Math.max(
  size * 5,
  44 / (window.innerHeight / camera.fov), // 44px in screen space
);
```

### 7.3 Mobile Layout Adjustments

```
Portrait (< 768px):
+----------------------------------+
| [Breadcrumb]          [Controls] |  <- Smaller text, icons only
|                                  |
|                                  |
|                                  |
|       (Full-width canvas)        |
|                                  |
|                                  |
|                                  |
| [Distance] [Nav button]         |  <- Bottom bar
+----------------------------------+
| [Info Panel - bottom sheet]      |  <- Slides up from bottom
| (full width, max-h-50vh)        |
+----------------------------------+
```

**Key changes for mobile:**

- POI Panel: bottom sheet instead of corner popup (full width, slides from bottom)
- InfoPanel: bottom sheet instead of right sidebar
- View controls: icon-only buttons (no labels), horizontal row
- Breadcrumb: truncate middle segments ("Млечен път > ... > Бетелгейзе")
- Star tooltip: position above finger (not below), larger text
- Touch ripple effect on interactive elements

### 7.4 Performance on Mobile

- Reduce `dpr` to 0.5 on mobile (already supported: `dpr={[0.5, 1]}`)
- Disable bloom post-processing on low-end devices
- Reduce warp particle count: 500 instead of 2,300
- Reduce star label render distance
- Use `navigator.deviceMemory` and `navigator.hardwareConcurrency` to auto-adjust

---

## 8. Performance-Aware UX

### 8.1 Loading States

**Initial page load:**

```
Frame 0:     Black screen (Canvas mounting)
Frame 1-10:  Suspense fallback (null = still black)
Frame 11+:   Scene visible, stars render
```

**Recommendation:** Add a branded loading screen OUTSIDE the Canvas:

```tsx
// In App.tsx, above the Canvas:
<div className={`loading-screen ${loaded ? 'fade-out' : ''}`}>
  <div className="text-center">
    <div className="text-2xl font-light tracking-widest text-white/80">МЛЕЧЕН ПЪТ</div>
    <div className="text-xs text-white/30 mt-2">Зареждане на 86,000 звезди...</div>
    <div className="w-48 h-0.5 bg-white/10 mt-4 mx-auto rounded-full overflow-hidden">
      <div className="h-full bg-blue-400/60 loading-bar" />
    </div>
  </div>
</div>
```

The loading screen fades out once `onCreated` fires on the Canvas. Use CSS `opacity` transition (0.8s) so the starfield is already rendering behind it.

### 8.2 Progressive Loading

| Asset                       | Load Trigger                     | Placeholder                      |
| --------------------------- | -------------------------------- | -------------------------------- |
| HYG star positions          | App mount (critical)             | None (immediate)                 |
| Constellation line data     | App mount (critical)             | None                             |
| Planet textures (64px)      | Always loaded                    | Solid color sphere               |
| Planet textures (256px)     | Camera within 100 units          | 64px version                     |
| Planet textures (1K)        | Camera within 10 units           | 256px version                    |
| Exoplanet data (6K systems) | POI Panel "Systems" tab opened   | "Loading 6,000+ systems..." text |
| Star system detail data     | Flight initiated (t=0.3)         | Glow sphere only                 |
| Educational content JSON    | Panel opened for specific object | Skeleton placeholder             |

### 8.3 Skeleton States for Data Panels

When a panel loads data asynchronously:

```tsx
// Skeleton stat card
function StatSkeleton() {
  return (
    <div className="bg-white/5 rounded-lg p-3 border border-white/5 animate-pulse">
      <div className="h-2 w-12 bg-white/10 rounded" />
      <div className="h-4 w-20 bg-white/10 rounded mt-2" />
    </div>
  );
}

// Skeleton list item
function ListItemSkeleton() {
  return (
    <div className="flex justify-between px-2 py-1.5 animate-pulse">
      <div className="h-3 w-32 bg-white/10 rounded" />
      <div className="h-3 w-16 bg-white/10 rounded" />
    </div>
  );
}
```

### 8.4 Degraded Experience Handling

| Condition          | Detection                     | UX Response                                                           |
| ------------------ | ----------------------------- | --------------------------------------------------------------------- |
| WebGL context lost | `webglcontextlost` event      | Show overlay: "WebGL контекстът е изгубен. Презаредете страницата."   |
| Low FPS (<20)      | `PerformanceMonitor` (drei)   | Auto-reduce: disable bloom, lower dpr to 0.5, reduce star label count |
| Slow network       | `navigator.connection`        | Skip large texture loads, use cached/static fallback data             |
| No WebGL 2         | `gl.getParameter(gl.VERSION)` | Show error page: "Нужен е модерен браузър с WebGL 2 поддръжка."       |

### 8.5 Texture Loading Feedback

When planet textures upgrade (64 --> 256 --> 1K):

- No visible loading indicator (texture swap should be seamless)
- Use `TextureManager` LRU cache (max 8 textures)
- Old texture remains visible until new one is fully loaded
- `texture.onLoad` callback triggers swap

### 8.6 Warp Flight Graceful Degradation

If the target StarDetail fails to compile shaders by t=0.5:

- Extend flight duration (keep warp tunnel going)
- Retry `compileAsync` every 500ms
- If still not ready by t=0.8: show the star system anyway (may have 1-frame stutter)
- Never leave the user in an infinite warp

---

## Appendix A: CSS Animations Reference

```css
/* Scene warp transition (Canvas wrapper) */
.scene-warp {
  transform: scale(1.15);
  filter: blur(8px) brightness(2);
  opacity: 0;
  transition:
    transform 0.7s ease-in,
    filter 0.7s ease-in,
    opacity 0.7s ease-in;
}
.scene-normal {
  transform: scale(1);
  filter: blur(0) brightness(1);
  opacity: 1;
  transition:
    transform 0.6s ease-out,
    filter 0.6s ease-out,
    opacity 0.6s ease-out;
}

/* Panel slide-in */
@keyframes slide-in {
  from {
    transform: translateX(100%);
    opacity: 0;
  }
  to {
    transform: translateX(0);
    opacity: 1;
  }
}
.animate-slide-in {
  animation: slide-in 0.3s ease-out;
}

/* Star reticle focus (targeting) */
@keyframes reticle-focus {
  from {
    transform: scale(2.5) rotate(0deg);
    opacity: 0;
  }
  to {
    transform: scale(1) rotate(180deg);
    opacity: 1;
  }
}
.reticle-focus {
  animation: reticle-focus 1s cubic-bezier(0.4, 0, 0.2, 1) forwards;
}

/* Reticle idle spin */
.reticle-idle svg {
  animation: reticle-spin 8s linear infinite;
}
@keyframes reticle-spin {
  to {
    transform: rotate(360deg);
  }
}

/* Tooltip info fade-in */
@keyframes tooltip-info-in {
  from {
    transform: translateX(-4px);
    opacity: 0;
  }
  to {
    transform: translateX(0);
    opacity: 1;
  }
}
.tooltip-info-in {
  animation: tooltip-info-in 0.35s ease-out forwards;
}

/* Skeleton pulse */
.animate-pulse {
  animation: pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite;
}
@keyframes pulse {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.5;
  }
}

/* Loading bar */
.loading-bar {
  animation: loading-progress 2s ease-in-out infinite;
}
@keyframes loading-progress {
  0% {
    width: 0%;
  }
  50% {
    width: 70%;
  }
  100% {
    width: 100%;
  }
}
```

---

## Appendix B: Zustand State Shape (UX-Relevant)

```typescript
interface AppState {
  // Current view
  activeScene:
    | { type: 'galaxy' }
    | { type: 'constellation-detail'; abbr: string }
    | { type: 'star-detail'; systemId: string; galaxyPosition: [n, n, n] };

  // Navigation state
  flyTarget: FlyTarget | null; // Active warp flight
  focusedConstellation: string | null; // Near a constellation (Galaxy view)
  viewingConstellation: string | null; // In constellation detail
  viewingStar: string | null; // In star detail (slot A)
  pendingStarSystem: string | null; // Pre-mounted star (slot B, double buffer)
  selectedPlanet: PlanetData | null; // Solar system planet selected

  // Visual toggles
  showConstellations: boolean;
  showOctree: boolean; // Debug only
  sceneFading: boolean; // CSS warp transition active

  // Error state
  webglLost: boolean;
}
```

---

## Appendix C: Reference Apps

These commercial and open-source apps inform the design decisions in this document:

| App                                     | What We Borrow                                                  | URL                         |
| --------------------------------------- | --------------------------------------------------------------- | --------------------------- |
| **Solar System Scope**                  | Cinematic transitions, planet info panels, zoom-to-explore      | solarsystemscope.com        |
| **Google Sky**                          | Star map navigation, constellation overlays                     | google.com/sky              |
| **Stellarium Web**                      | Constellation art, sky projection, star catalog                 | stellarium-web.org          |
| **SpaceEngine**                         | Free-flight 6DOF, warp travel between stars, procedural planets | spaceengine.org             |
| **Eyes on the Solar System (NASA/JPL)** | NASA data integration, educational panels                       | eyes.nasa.gov               |
| **100,000 Stars (Chrome Experiment)**   | WebGL star visualization, zoom levels, bloom                    | stars.chromeexperiments.com |
| **Celestia**                            | Open-source, real star catalogs, fly-to transitions             | celestiaproject.space       |

---

## Appendix D: Implementation Priority

Ranked by impact on user experience:

| Priority | Enhancement                               | Effort | Impact                                   |
| -------- | ----------------------------------------- | ------ | ---------------------------------------- |
| P0       | Branded loading screen                    | Small  | Eliminates black-screen first impression |
| P0       | Breadcrumb navigation (clickable)         | Medium | Users always know where they are         |
| P1       | Flight readout (distance + warp progress) | Medium | Users understand movement                |
| P1       | Star system HTML info panel               | Large  | Proper data presentation for 6K systems  |
| P1       | Return-to-galaxy warp animation           | Medium | Cinematic consistency                    |
| P2       | Mobile touch gestures                     | Large  | Mobile audience                          |
| P2       | Constellation info panel                  | Medium | Content for constellation view           |
| P2       | Recent history in POI panel               | Small  | Navigation efficiency                    |
| P3       | Sound design implementation               | Large  | Immersion layer                          |
| P3       | Skeleton loading states                   | Small  | Polish                                   |
| P3       | Performance auto-degradation              | Medium | Low-end device support                   |
