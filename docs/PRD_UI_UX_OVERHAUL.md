# PRD: UI/UX Overhaul -- Starship Bridge HUD

**Status:** Draft
**Author:** Product Design
**Date:** 2026-03-21
**Version:** 1.0

---

## Executive Summary

The explorer has no ship. We built a galaxy with 120,000 stars, 4,500 exoplanet systems, 88 constellations, 8 planets with moons, NASA missions, and real orbital data -- but we forgot to give the user a cockpit. Right now the experience is: glass panels floating over a black canvas, a dev-only navigation button hidden in the corner, zero guidance on what to do first, and a disconnect between what you click in the UI and what happens in 3D space.

This PRD defines the complete HUD overhaul. The guiding metaphor is a **starship bridge** -- not a web dashboard, not a mobile app, not a Wikipedia reader. Every interaction should feel like the user is operating instruments aboard a vessel traveling through real space.

Reference points: Elite Dangerous' cockpit HUD (information density, scanner arcs, system maps), Mass Effect's galaxy map (click-to-fly, progressive zoom, data overlays), No Man's Sky's discovery log (wonder, naming, personal catalogue), Star Citizen's mobiglas (wrist-mounted holographic interface).

---

## Table of Contents

1. [Navigation System](#1-navigation-system)
2. [Preview Sphere (Holographic Scan)](#2-preview-sphere-holographic-scan)
3. [Atlas Panel Fixes](#3-atlas-panel-fixes)
4. [Codex Panel Enhancement](#4-codex-panel-enhancement)
5. [Info Overlay Redesign](#5-info-overlay-redesign)
6. [3D / UI Synchronization](#6-3d--ui-synchronization)
7. [Global Search](#7-global-search)
8. [Zoom-Dependent HUD](#8-zoom-dependent-hud)
9. [Panel Behavior](#9-panel-behavior)
10. [Empty State & Onboarding](#10-empty-state--onboarding)

---

## 1. Navigation System

### Problem

The fly-to functionality lives inside `POIPanel.tsx` -- a dev-only panel toggled by a plain button in the bottom-right corner. A regular user has **no discoverable way to navigate**. Clicking objects in the Atlas panel opens detail overlays but never moves the camera. After 10 animated flights, the user's wife got annoyed. There is no teleport option.

### User Stories

- *"As an explorer, I want to fly to Jupiter by clicking its name in the Atlas, so I don't have to manually scroll through space."*
- *"As a returning user, I want to teleport instantly to a planet I've visited before, so I don't watch the same flight animation 50 times."*
- *"As a curious visitor, I want to click a star in 3D and have a clear 'Go There' action, so I can explore what I see."*

### Interaction Flow

**A. Navigation from Atlas (left panel)**

Every item in every category gets a **navigation action strip** at the right edge of its row. This strip is invisible until hover, then reveals two icons:

1. **Eye icon** (holographic scan preview) -- opens the Preview Sphere (see section 2). Single click.
2. **Arrow icon** (navigate) -- flies the camera to the object. Single click.

When the arrow is clicked, a **navigation mode selector** appears inline (300ms slide-down, not a modal):

```
 ┌─────────────────────────────────────────┐
 │  НАВИГАЦИЯ КЪМ ЮПИТЕР                  │
 │                                          │
 │  [>>>  ПОЛЕТ  >>>]    [>> ТЕЛЕПОРТ >>]  │
 │                                          │
 │  ~12 сек               мигновено         │
 └─────────────────────────────────────────┘
```

- **ПОЛЕТ** (Flight): Animated camera flight via `flyToTarget()`. Shows estimated time based on distance. Warp particle trail, screen-edge speed lines, subtle chromatic aberration during transit.
- **ТЕЛЕПОРТ** (Teleport): Instant scene cut. Brief flash effect (100ms white→0% opacity over 400ms). Camera appears at the destination already positioned. No flight animation. Uses `swapToStarSystem()` / direct `worldOffset` set.

User preference is remembered in `localStorage` under key `nav-mode` with values `'flight'` | `'teleport'` | `'ask'`. Default is `'ask'` (always show the selector). After choosing 5 times in a row the same mode, a subtle toast suggests: "Искаш ли винаги да [летиш/телепортираш]? Настройки >" -- links to a setting.

**B. Navigation from 3D space (clicking objects)**

When the user clicks a planet, star, or spacecraft in 3D:

1. The object gets a selection ring (see section 6).
2. A **proximity card** appears (see section 5) if the object is nearby (within 200 Three.js units).
3. If the object is far away (>200 units), the **Preview Sphere** opens instead (see section 2).

**C. Quick-nav keyboard shortcuts**

| Key | Action |
|-----|--------|
| `1`-`8` | Jump to planet by order (Mercury-Neptune) |
| `0` | Jump to Sun |
| `H` | Jump to home (solar system origin) |
| `F` | Open focused search (same as `/`) |
| `/` | Open global search overlay |
| `Esc` | Cancel current flight / close overlay / deselect |
| `Backspace` | Navigate back (breadcrumb pop) |

### Visual Description

The navigation mode selector uses the existing glass style but adds a **pulse glow** on the selected mode button. The ПОЛЕТ button has animated dashes flowing left-to-right (using `AnimatedDashedLine` component as border). The ТЕЛЕПОРТ button has a brief glitch/static effect on hover -- 2 frames of horizontal displacement, like a transporter lock.

Estimated flight time appears in `hud-label` style (10px, uppercase, 0.04em tracking). For short distances (<5 sec) it says "~3 сек". For long distances (>20 sec) it says "~25 сек" and the teleport option glows slightly brighter to suggest it.

### Technical Notes

- Navigation strip actions call `flyToTarget()` (flight) or a new `teleportToTarget()` function (teleport).
- `teleportToTarget()` sets `worldOffset` directly, applies camera quaternion, and fires a 400ms CSS flash on the canvas wrapper div.
- The flight time estimate uses `worldOffset.distanceTo(targetPosition) / avgFlightSpeed` where `avgFlightSpeed` is derived from the existing flight curve in `CameraController.tsx`.
- Keyboard shortcuts register in `App.tsx` via `useEffect` with `keydown` listener. They check `document.activeElement` to avoid firing inside search inputs.
- User preference stored via `localStorage.getItem('nav-mode')`.
- Components involved: `MainHUD.tsx` (navigation strip), new `NavigationSelector.tsx` (mode picker), `CameraController.tsx` (flight execution), `useAppStore.ts` (flyTarget, new teleportTarget).

### Open Questions

- Should we allow canceling a flight mid-transit? Currently Esc works but the visual feedback is unclear. Proposal: show a "ПРЕКЪСВАНЕ НА ПОЛЕТ" bar at top during flight that counts down, clickable to cancel.
- Should teleport have a configurable transition style? (flash, fade-to-black, glitch). Start with flash, iterate later.
- Do we need a "flight log" that remembers recent destinations? If yes, it belongs in a future "Captain's Log" panel, not in this PRD.

---

## 2. Preview Sphere (Holographic Scan)

### Problem

When far from an object (e.g., viewing the outer solar system and clicking Mars), the user sees nothing useful. The planet is a speck of light. No visual payoff for the click action. The user must commit to a full flight just to see what Mars looks like.

### User Stories

- *"As an explorer, I want to see a holographic preview of a planet before flying there, so I can decide if it's worth the trip."*
- *"As a teacher, I want to show students what Saturn looks like without navigating away from the current lesson view."*

### Interaction Flow

1. User clicks a distant object in 3D, or clicks the **eye icon** on an Atlas item.
2. The camera does NOT move.
3. A **holographic projection sphere** materializes in front of the camera (screen-center, offset slightly down-left so it doesn't block the Atlas panel).
4. The sphere shows a slowly rotating 3D model of the object:
   - Planets: actual planet mesh with textures, rings, atmosphere glow.
   - Stars: procedural star material with correct color temperature.
   - Moons: textured sphere at correct relative scale to parent.
   - Spacecraft: GLB model.
   - Constellations: flat projection of the star pattern with connecting lines.
5. Next to the sphere, a **scan data card** appears with key stats.
6. Below the sphere: two buttons -- **"ЛЕТИ ТАМ"** and **"ЗАТВОРИ"**.
7. The panel is **locked** -- other click actions are suppressed while the preview is open. The user must explicitly close it or navigate. This prevents accidental dismissal.

### Visual Description

**The sphere itself:**

- Rendered in a `<RenderTexture>` or a secondary `<Hud>` scene (drei component) so it floats in screen space independent of world camera.
- Surrounded by a **holographic rim** -- a thin teal circle (`#3edae0`) with 30% opacity, slowly rotating counter-clockwise. Uses `<Outlines>` drei component for the edge glow.
- Faint **scan lines** sweep vertically across the sphere surface (horizontal bands of increased brightness, moving top-to-bottom, 3-second cycle). Shader uniform or post-process.
- Spawn animation: sphere scales from 0 to 1 over 500ms with a springy overshoot (scale peaks at 1.08, settles to 1.0). Simultaneously, the holographic rim expands from center outward with a 200ms delay.
- Background: a subtle hexagonal grid pattern fades in behind the sphere (CSS background-image, very low opacity 0.03, teal tint). This grounds the sphere visually.

**The scan data card:**

Positioned to the right of the sphere (or below on narrow screens). Uses existing `glass-inner` style. Content depends on object type:

For planets:
```
  ┌─ СКАНИРАНЕ ────────────────────────┐
  │                                      │
  │  ТИП          Газов гигант          │
  │  ДИАМЕТЪР     139,820 км            │
  │  РАЗСТОЯНИЕ   778.5 млн. км         │
  │  СПЪТНИЦИ     95                    │
  │  ТЕМПЕРАТУРА  -110°C                │
  │                                      │
  │  ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─   │
  │                                      │
  │  Юпитер е най-голямата планета      │
  │  в Слънчевата система...            │
  │                                      │
  └──────────────────────────────────────┘
```

For stars:
```
  ┌─ СКАНИРАНЕ ────────────────────────┐
  │                                      │
  │  СПЕКТРАЛЕН КЛАС    G2V             │
  │  МАСА               1.0 M☉         │
  │  РАЗСТОЯНИЕ         4.37 св.г.     │
  │  ЕКЗОПЛАНЕТИ        3               │
  │                                      │
  └──────────────────────────────────────┘
```

The "СКАНИРАНЕ" header text uses `hud-subtitle` style with the category neon color. A `ScanningLine` component runs down the left edge of the card during the first 2 seconds (initial scan effect), then stops.

**The action buttons:**

```
  [  >>>  ЛЕТИ ТАМ  >>>  ]     [ ЗАТВОРИ ]
```

- "ЛЕТИ НА ТАМ" is the primary action. Uses category neon color as border+text. Background is 8% opacity fill of the category color. Animated dashes flow through the border left-to-right. On hover: glow intensifies, box-shadow expands (0 0 20px category-color at 0.3 alpha).
- "ЗАТВОРИ" is secondary. White text at 35% opacity, 1px border at 8% white. On hover: text brightens to 70%, X appears to the left of text.

**Lock behavior:**

While the preview is open:
- Clicking anywhere in 3D space does nothing (pointer events on canvas are suppressed).
- The Atlas panel remains scrollable but clicking items triggers preview swap (replaces current preview with new object), not navigation.
- Esc key closes the preview.
- The preview has a subtle **tether line** -- a dashed line (using `ConnectorLine` component) from the preview sphere to the approximate screen position of the actual object in 3D. This line pulses gently.

### Technical Notes

- The preview sphere uses drei's `<Hud>` component for screen-space rendering, or a `<RenderTexture>` rendered into a `<Billboard>` mesh placed relative to the camera.
- Planet preview reuses the existing `Planet.tsx` component but rendered at a fixed size into the Hud scene. No LOD changes needed -- it renders at close-up quality always.
- The lock state is a new `previewLock: boolean` in `useAppStore`. When true, `CameraController` ignores pointer events, and `StarInteraction` / planet click handlers are suppressed.
- A new `PreviewSphere.tsx` component manages the Hud scene, data card, and action buttons.
- The tether line needs screen-space projection of the target's world position -- use `vector.project(camera)` to get NDC, then convert to CSS pixels.
- Components involved: new `PreviewSphere.tsx` (R3F + HTML overlay), `useAppStore.ts` (`previewTarget`, `previewLock`), `CameraController.tsx` (lock check).

### Open Questions

- Should the preview sphere cast light on itself, or use a fixed directional light? Fixed light is simpler and consistent.
- For constellations, do we project the star pattern onto a flat disc or onto a sphere? Flat disc matches the constellation detail view and is more readable.
- Should previewing an object also auto-select it in the Atlas (scrolling to it)? Yes, but only if the Atlas panel is open.

---

## 3. Atlas Panel Fixes

### Problem

The four category buttons ("Слънчева система", "Съзвездия", "Дълбок космос", "Мисии") look like tabs but behave as toggles. Clicking an active category deselects it, leaving the user staring at an empty panel with "Избери категория или потърси обект". The list items have no clear indication of what actions are available on click vs hover. The ConnectorLine animation component exists but is unused.

### User Stories

- *"As a new user, I want to immediately understand what the four buttons do when I look at them."*
- *"As an explorer, I want to know at a glance which items I can navigate to, which I can only read about, and which have 3D models."*

### Interaction Flow

**A. Category buttons redesign**

The four buttons remain visually similar but gain clarity:

1. **Always one active.** Default on first load: "Слънчева система". Clicking an active category does NOT deselect it -- it stays active. Only clicking a different category switches. This eliminates the empty state.
2. **Subtle count badge.** Each button shows the item count as a dim number in the top-right corner (e.g., "8" for solar system planets, "88" for constellations). Uses `hud-label` style at 70% of normal size.
3. **Active indicator.** The active category button gets a thin (2px) bottom border in the category neon color, in addition to the existing glow. This is consistent with the `hud-tab-active` pattern already in `glass.css`.
4. **Keyboard.** Left/right arrow keys cycle categories when the Atlas panel has focus.

**B. List item interaction model**

Every item in every category list has three interaction zones:

| Zone | Trigger | Action |
|------|---------|--------|
| **Left 80%** (label area) | Click | Open item overlay within Atlas (existing `ItemOverlay` behavior) |
| **Right icon strip** | Hover reveals | Two icons: Eye (preview) and Arrow (navigate) |
| **Entire row** | Hover | Subtle background highlight + `ConnectorLine` animates from the item to the right panel (if Codex is open) |

The **ConnectorLine** activates on hover when both the Atlas panel and Codex panel are visible. It draws a horizontal dashed line from the hovered item's right edge across the screen to the Codex panel's left edge. The line uses the active category neon color at 20% opacity. When the user clicks the item (opening its overlay or navigating), the ConnectorLine solidifies briefly (opacity jumps to 60% for 300ms) then fades.

**C. Fly-to badge placement**

Items that have a navigable 3D position show a small **fly-to badge** (existing `.fly-to-badge` class in `glass.css`) inline after the item name:

- Planets: always navigable (have fixed orbital positions).
- Stars: navigable if they have position data in `BRIGHT_STARS` or `starPositions.ts`.
- Constellations: navigable to the center of the constellation pattern.
- Missions/Spacecraft: navigable if they have a world position (`getSpacecraftWorldPosition`).
- Deep space objects: navigable if they have RA/Dec data in `nebulae.ts`.

Items without navigation capability (e.g., abstract concepts like "Метеорен поток") show no fly-to badge and the arrow icon in the action strip is replaced with a disabled state (30% opacity, no pointer events).

**D. Selected state persistence**

When an item is selected (clicked to open overlay), it gets the `tree-item-selected` class: category-color left border, 8% background fill, text in category color. This state persists until the user navigates away or selects a different item.

### Visual Description

Refined category button layout (tighter, with count):
```
  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐
  │ Слънчева │ │          │ │ Дълбок   │ │          │
  │ система  │ │ Съзвездия│ │ космос   │ │  Мисии   │
  │       13 │ │       88 │ │       15 │ │       28 │
  ├──────────┤ └──────────┘ └──────────┘ └──────────┘
  │ ══ teal ═│  (inactive)   (inactive)   (inactive)
  └──────────┘
```

List item with action strip revealed on hover:
```
  ┌──────────────────────────────────────────────┐
  │  ● Юпитер           139,820 км    95 🌑 👁 → │
  │    ~~~~ ConnectorLine extends right ~~~~~~~~ │
  └──────────────────────────────────────────────┘
```

### Technical Notes

- Remove the toggle-off behavior from `handleCategory` in `MainHUD.tsx`. Change from `prev === id ? null : id` to just `id`.
- Set `useState<Category>('solar-system')` as default instead of `null`.
- ConnectorLine positioning: render a portal to the document body, use `getBoundingClientRect()` on the hovered item and the Codex panel to calculate endpoints.
- Item count comes from: `PLANETS.length` + dwarf/asteroid/comet counts (solar-system), `Object.keys(CONSTELLATION_NAMES_BG).length` (constellations), nebulae data length (deep-space), `MISSIONS.length` (missions).
- Components involved: `MainHUD.tsx`, `HudAnimations.tsx` (ConnectorLine), `ItemOverlay.tsx`, `glass.css` (`.fly-to-badge`).

### Open Questions

- Should we add a 5th category for "Звезди" (Stars)? Currently bright stars are accessible only through the dev POI panel. Proposal: yes, add it after the initial 4 are polished.
- Should the count badge update dynamically with search results? (e.g., searching "Марс" shows "1" on the solar system button). Visually busy -- start without it, test later.

---

## 4. Codex Panel Enhancement

### Problem

The Codex (right panel, `DetailPanel.tsx` + `StellarCodex.tsx`) is text-only. Reading about Jupiter with zero images is lifeless. The `nasaService.ts` already fetches NASA images and thumbnails, but only the thumbnail URL is stored and never rendered. The three tabs (НАУКА, МИТОЛОГИЯ, НАБЛЮДЕНИЕ) work but feel like a Wikipedia article, not a starship database entry.

### User Stories

- *"As an explorer, I want to see NASA photos of Jupiter while reading about it, so the data feels real."*
- *"As a teacher, I want a visual reference to show students alongside the text facts."*
- *"As a casual user, I want the Codex to feel like scanning a planet in No Man's Sky -- data appearing, images loading, a sense of discovery."*

### Interaction Flow

**A. Codex header with thumbnail**

The header section (currently just "STELLAR CODEX" + object name) gains a **visual identity block**:

```
  ┌───────────────────────────────────────────────┐
  │  STELLAR CODEX                          [X]   │
  ├───────────────────────────────────────────────┤
  │                                               │
  │  ┌─────────┐                                  │
  │  │         │  ЮПИТЕР                          │
  │  │  NASA   │  Газов гигант                    │
  │  │  image  │  5-та планета от Слънцето        │
  │  │         │                                  │
  │  └─────────┘                                  │
  │                                               │
  │  [НАУКА]  [МИТОЛОГИЯ]  [НАБЛЮДЕНИЕ]  [ГАЛЕРИЯ]│
  └───────────────────────────────────────────────┘
```

- The thumbnail (from `data.thumbnail` -- already loaded via `fetchNasaImages`) renders as a 80x80px image with `object-fit: cover`, 4px border-radius, subtle teal border (1px, 15% opacity).
- If no thumbnail is available yet (loading), show a pulsing placeholder: dark rectangle with a scanning line animation sweeping top-to-bottom.
- The subtitle shows the object type in `hud-label` style. For planets, this is the planet type (e.g., "Газов гигант"). For stars, the spectral class. For constellations, the Latin name.

**B. New ГАЛЕРИЯ (Gallery) tab**

A fourth tab is added: **ГАЛЕРИЯ**. This tab calls `fetchNasaImages(label, 12)` to load up to 12 images from the NASA Image Library.

Layout: a responsive grid of image thumbnails, 3 columns, square aspect ratio:

```
  ┌────┐ ┌────┐ ┌────┐
  │    │ │    │ │    │
  │ 01 │ │ 02 │ │ 03 │
  │    │ │    │ │    │
  └────┘ └────┘ └────┘
  ┌────┐ ┌────┐ ┌────┐
  │    │ │    │ │    │
  │ 04 │ │ 05 │ │ 06 │
  │    │ │    │ │    │
  └────┘ └────┘ └────┘
```

Clicking a thumbnail opens a **lightbox overlay** (full-screen, over all panels):
- Large image centered.
- Dark overlay (90% black).
- Caption below image: title from NASA metadata + date.
- Left/right arrow buttons to cycle through images.
- Esc or click outside to close.
- The lightbox is a portal rendered at the top of the DOM tree, above all panels.

Images load lazily (IntersectionObserver). While loading, each cell shows a pulsing dark rectangle with a thin border.
Images should fit the boxes perfectly

**C. Science tab visual upgrade**

The existing `PlanetStats` grid (3x2 grid of stat cells) is good but needs visual differentiation:

- Each stat cell's label gets a faint icon prefix (not emoji -- use CSS shapes or SVG inline):
  - Diameter: small circle outline
  - Distance: horizontal line with dots at each end
  - Day length: rotating arrow (static SVG)
  - Year length: ellipse (orbit shape)
  - Moons: small filled circle
  - Temperature: vertical bar (thermometer shape)

- Values that are extreme or notable get a subtle color accent:
  - Hottest temperature: amber tint
  - Most moons: teal tint
  - Largest diameter: green tint
  - This is cosmetic only -- hardcode thresholds per stat type.

**D. Mythology tab enrichment**

The cultural mythology section already works well. Add a **visual divider** between different cultures using `AnimatedDashedLine` in the culture's thematic color (amber for most). Each culture entry gets a faint glyph or symbol in the top-right corner (decorative, from a small set of SVG glyphs: Greek column, Egyptian eye, Chinese dragon, Norse rune, etc.).
If a section has no information we need a fallback like hide the button aka if no text is available for that section don't show it.

**E. Scan arrival effect**

When the Codex opens for a new object, data doesn't just appear -- it **scans in**:

1. Header appears first (200ms).
2. Tab bar slides in from right (300ms).
3. Content area: each section fades in top-to-bottom with 100ms stagger between sections.
4. Stats grid: cells appear one-by-one, left-to-right, top-to-bottom, 60ms stagger.
5. A `ScanningLine` sweeps down the entire panel once during this sequence.

This effect plays only once per object selection. Switching tabs within the same object uses a simple crossfade (existing `hud-animate-in` CSS).

### Visual Description

The Codex panel visual hierarchy from top to bottom:
1. Header bar (title + close) -- dark, fixed
2. Identity block (thumbnail + name + type) -- breathing room, visual anchor
3. Tab bar -- familiar, accessible
4. Content area -- scrollable, dense but structured
5. Bottom fade gradient (CSS mask-image: linear-gradient to transparent) -- prevents harsh scroll cutoff

### Technical Notes

- The thumbnail is already fetched in `StellarCodex.tsx` line 120-125 (`fetchNasaImages(label, 1)`) -- just not rendered. Add an `<img>` tag in the header.
- For the gallery tab, call `fetchNasaImages(label, 12)` when the tab is first selected. Cache results in component state.
- `fetchNasaImages` returns `Array<{ title: string; thumbnailUrl: string; dateCreated: string; description: string; mediaType: string }>`. The `thumbnailUrl` is a JPG URL. For the lightbox, replace `~thumb` with `~medium` or `~orig` in the URL path to get higher resolution.
- The lightbox is a new `ImageLightbox.tsx` component. Render via React portal to `document.body`.
- Stagger animations use framer-motion's `staggerChildren` and `delayChildren` variants, or manual CSS `animation-delay`.
- Components involved: `StellarCodex.tsx` (thumbnail, gallery tab, scan effect), `DetailPanel.tsx` (header redesign), new `ImageLightbox.tsx`, `nasaService.ts` (already exists).

### Open Questions

- Should we show Wikipedia images in addition to NASA? Wikipedia `thumbnail` is already fetched by `enrichFromWiki()`. It could appear as a fallback when NASA has no images. Risk: Wikipedia thumbnails can be low quality or irrelevant. Start with NASA only.
- Should the gallery show videos? NASA API returns `mediaType: 'video'` for some results. Defer to a future iteration.
- For exoplanets with no real images, should we show the procedural rendering as a "simulated" image? Yes -- capture a snapshot of the procedural planet shader and display it with a "СИМУЛАЦИЯ" badge overlay.

---

## 5. Info Overlay Redesign

### Problem

`InfoPanel.tsx` is a basic right-side panel with Tailwind utility classes, no glassmorphism, no sci-fi feel. It opens when clicking a planet in 3D and completely overlaps the Codex panel position. There's no coordination between InfoPanel and DetailPanel/Codex. The visual design (rounded corners, yellow stars, generic grid) contradicts the established HUD language.

### User Stories

- *"As an explorer, I want clicking a planet in 3D to show me a quick data card that feels like a sensor readout, not a web popup."*
- *"As a user, I want a clear path from the quick card to the full Codex entry, without having to find it in the Atlas."*

### Interaction Flow

1. User clicks a 3D object (planet, moon, spacecraft, sun, star in galaxy view).
2. A **sensor readout card** appears. Position depends on context:
   - If the clicked object is in the left 60% of the screen: card appears to the right of the object, anchored to its screen position.
   - If the object is in the right 40%: card appears to the left.
   - The card has a **tether line** -- a thin dashed line from the card's anchor point to the center of the clicked object's screen projection.
3. The card shows essential data (type-dependent, see below).
4. The card has two actions:
   - **"КОДЕКС"** -- opens the full Codex panel with this object selected. The sensor card dismisses.
   - **"ЗАТВОРИ"** (X button) -- dismisses the card.
5. The card auto-dismisses if the user clicks empty space in 3D or starts scrolling (flying).

**Card content by type:**

Planet:
```
  ┌─── ЮПИТЕР ──────────────────────┐
  │  Газов гигант · 5-та планета     │
  │                                   │
  │  ДИАМЕТЪР     139,820 км         │
  │  СПЪТНИЦИ     95                 │
  │  ТЕМПЕРАТУРА  -110°C             │
  │                                   │
  │  "Най-голямата планета            │
  │   в Слънчевата система."          │
  │                                   │
  │        [ КОДЕКС → ]         [X]  │
  └───────────────────────────────────┘
```

Star (in galaxy view):
```
  ┌─── АЛТАИР ──────────────────────┐
  │  A7V · 16.7 св.г.               │
  │                                   │
  │  ЗВЕЗДНА ВЕЛИЧИНА   0.77        │
  │  ТЕМПЕРАТУРА        7,670 K     │
  │                                   │
  │        [ КОДЕКС → ]         [X]  │
  └───────────────────────────────────┘
```

### Visual Description

The sensor readout card uses the existing `glass` + `glass-glow` CSS classes as the base, plus:

- A **header bar** at the top with the object name in the relevant category neon color (teal for solar system, amber for constellations, etc.).
- A thin (1px) border in the category color at 15% opacity.
- The top-left corner has a small notch cut (CSS clip-path) -- 8px diagonal cut giving a sci-fi "data pad" look.
- The tether line uses `ConnectorLine` from `HudAnimations.tsx`. Animated dashes flow from the card toward the object.
- Entry animation: card scales from 0.9 to 1.0, opacity 0 to 1, over 250ms. The tether line draws from card to object over 400ms (delayed 100ms after card appears).
- Exit animation: card fades to 0 and scales to 0.95 over 200ms. Tether line retracts.

The card is positioned in CSS absolute/fixed space, with coordinates derived from `object.position.project(camera)` converted to screen pixels. A collision check prevents the card from going off-screen (clamped to viewport with 16px margin).

### Technical Notes

- Replace `InfoPanel.tsx` entirely with a new `SensorReadout.tsx` component.
- `SensorReadout.tsx` reads `selectedPlanet` from `useAppStore`, but also registers as a handler for star/spacecraft clicks (new store field: `selectedObject3D: { type, data, screenPosition }`).
- Screen position calculation: in a `useFrame` callback, project the selected object's world position to NDC, convert to CSS coordinates, update a ref. The HTML overlay reads this ref.
- The tether line connects the card's anchor corner (nearest to the object) to the object's projected screen position. Rendered as an SVG path in a full-viewport SVG overlay.
- The "КОДЕКС" button calls `usePanelStore.getState().selectObject({ label, type, rgb })` which opens the Codex, then calls `useAppStore.getState().selectPlanet(null)` to dismiss the sensor card.
- Components involved: new `SensorReadout.tsx` (replaces `InfoPanel.tsx`), `useAppStore.ts` (new `selectedObject3D` field), `usePanelStore.ts` (`selectObject`).

### Open Questions

- Should the sensor readout show a tiny inline preview of the object (like a 40x40px rendered thumbnail)? Nice to have but complex -- defer unless simple.
- Should the tether line account for object occlusion (behind another planet)? No -- if the object is clicked, it's visible. If the user rotates away, the card auto-dismisses anyway.

---

## 6. 3D / UI Synchronization

### Problem

Clicking Jupiter in the Atlas does not highlight Jupiter in 3D. Clicking Jupiter in 3D does not mark it in the Atlas. These are two isolated systems that don't communicate. The user gets confused: "Did my click do anything?"

### User Stories

- *"As an explorer, I want clicking a planet name in the Atlas to subtly highlight that planet in 3D, so I can find it visually."*
- *"As an explorer, I want clicking a planet in 3D to auto-select it in the Atlas and scroll to it, so the UI reflects what I'm looking at."*

### Interaction Flow

**A. Atlas click --> 3D highlight**

1. User hovers over "Юпитер" in the Atlas list.
2. In 3D, Jupiter gets a **selection ring**: a thin teal circle (matching category color) around the planet at 1.3x the planet's visible radius. The ring pulses gently (opacity oscillates 0.3-0.6 over 2 seconds). Implemented as a `<Ring>` mesh (drei component) or a custom `THREE.RingGeometry` parented to the planet.
3. User clicks "Юпитер" in Atlas (opening the overlay).
4. The selection ring solidifies (opacity 0.8, no pulse) and stays until a different object is selected or the overlay is closed.
5. For stars and constellations: the selected star gets increased brightness (point size multiplied by 1.5) and a faint radial glow (billboard sprite). Constellation lines get increased opacity (from 0.3 to 0.8).

**B. 3D click --> Atlas sync**

1. User clicks Jupiter in 3D.
2. The sensor readout card appears (section 5).
3. If the Atlas panel is open:
   - The Atlas auto-scrolls to the relevant category (switches to "Слънчева система" if not already active).
   - The item row for Jupiter gets the `tree-item-selected` treatment.
   - Scroll animation: smooth scroll over 300ms to bring the item into view.
4. If the Atlas is minimized:
   - No auto-open (don't surprise the user with panel changes).
   - The minimized sidebar's corresponding category icon gets a brief glow pulse (2 pulses over 1 second) to indicate something happened.

**C. Cross-highlight persistence**

The selection state (`highlightedObject3D`) lives in a new store field in `useAppStore`:

```typescript
highlightedObject3D: {
  type: 'planet' | 'star' | 'constellation' | 'spacecraft';
  id: string;  // planet name, HR number, constellation abbr, etc.
} | null;
```

Both Atlas hover/click and 3D click write to this field. The Planet component reads it to apply the selection ring. The Starfield shader reads it to boost the highlighted star. The Atlas list reads it to apply the selected style.

### Visual Description

The selection ring for planets:
- Geometry: `THREE.RingGeometry(innerRadius, outerRadius, 64)` where `innerRadius = planetRadius * 1.25` and `outerRadius = planetRadius * 1.35`.
- Material: `MeshBasicMaterial` with the category color, transparent, blending: `AdditiveBlending`.
- The ring tilts 15 degrees relative to the camera (not face-on, not edge-on -- slightly angled for depth).
- A `useFrame` callback gently rotates the ring around its normal axis (0.2 rad/sec).

For stars, the highlight is a brightness boost plus a small `<Sparkles>` drei component (4-6 sparkles, category color, 0.5 opacity, radius 2x star size).

### Technical Notes

- `highlightedObject3D` is set by: Atlas item hover (`onMouseEnter`), Atlas item click, 3D object click handler, and cleared by: hover leave, click elsewhere, Esc.
- The Planet component checks `highlightedObject3D.id === planet.name` in `useFrame` (via `useAppStore.getState()`) and conditionally shows/hides the selection ring mesh.
- For star highlighting, the Starfield shader already has per-star colors and sizes. Add a uniform `u_highlightedHR: int` and in the vertex shader, if `a_hr == u_highlightedHR`, multiply `gl_PointSize` by 1.5 and add glow.
- Atlas scroll: use `element.scrollIntoView({ behavior: 'smooth', block: 'center' })` when the highlighted object changes from a 3D click.
- Components involved: `Planet.tsx` (selection ring), `Starfield.tsx` (highlight uniform), `MainHUD.tsx` (selected state, auto-scroll), `useAppStore.ts` (`highlightedObject3D`).

### Open Questions

- Should the selection ring be visible from any distance, or only when close enough to see the planet as a disc? Proposal: always visible, but scale the ring relative to screen size (minimum 8px apparent diameter). This uses the same scaling logic as planet label visibility.
- Should hovering in the Atlas also trigger camera-pointing (look-at)? No -- too aggressive. The highlight should be enough for the user to visually locate the object. Navigation (fly-to) is a separate deliberate action.

---

## 7. Global Search

### Problem

Search is only available inside the Atlas panel's search box. When the Atlas is minimized to the sidebar, there's no way to search. Users coming to the app for the first time have no obvious way to find specific objects.

### User Stories

- *"As an explorer, I want to press `/` and immediately search for anything -- planets, stars, missions -- without opening panels first."*
- *"As a teacher, I want to quickly find 'Кеплер-442' by typing its name, see results from all categories, and navigate there."*
- *"As a teacher and a user I need to know what some shortened texts mean like "св.г" and the others so we give the exact wording"*


### Interaction Flow

1. User presses `/` or `F` anywhere (when no input is focused).
2. A **command palette** appears at top-center of the screen:

```
  ┌───────────────────────────────────────────────┐
  │  ⌕  Търси навсякъде...                  [Esc]│
  ├───────────────────────────────────────────────┤
  │                                               │
  │  СЛЪНЧЕВА СИСТЕМА                             │
  │    ● Юпитер              Газов гигант    [→]  │
  │    ● Йо                  Спътник на Юпитер    │
  │                                               │
  │  СЪЗВЕЗДИЯ                                    │
  │    ⟡ Лира                  88/88         [→]  │
  │                                               │
  │  ЗВЕЗДИ                                       │
  │    ✦ Вега                  0.03 mag      [→]  │
  │                                               │
  │  МИСИИ                                        │
  │    △ Juno                  Юпитер        [→]  │
  │                                               │
  └───────────────────────────────────────────────┘
```

3. Results appear as the user types (debounced 150ms). Grouped by category with category headers in category neon color.
4. Each result row has:
   - Category icon (from `CATEGORIES` array)
   - Object name (Bulgarian, with English in parentheses if different)
   - Brief detail (type, distance, parent body)
   - Navigation arrow [->] if the object has a 3D position
5. Keyboard navigation:
   - Up/Down arrows to move between results
   - Enter to select (opens Codex for the focused result)
   - Shift+Enter to navigate (fly-to the focused result)
   - Esc to close
6. Clicking a result opens the Codex panel with that object selected.
7. Clicking the [->] arrow navigates to the object (triggers the navigation mode selector from section 1 if mode is 'ask').

### Visual Description

The command palette is a single panel, not a dropdown from an input. It hovers at top-center, 560px wide, max 400px tall. Uses `glass` + `glass-glow` CSS classes. The input field at top uses `hud-search` class. A subtle `ScanningLine` runs down the left border while results are loading.

Category headers inside the results use `hud-subtitle` style with 60% opacity of the category neon color. Between categories, an `AnimatedDashedLine` separator.

The focused result (keyboard highlight) gets a 1px left border in teal and a 4% white background. The row also shows a faint pulse on the [->] arrow.

Entry animation: palette drops from `translateY(-20px)` to `0` with opacity 0->1 over 250ms. Results stagger in 40ms each.

### Technical Notes

- The command palette is a new `CommandPalette.tsx` component.
- Search data sources:
  - `PLANETS` array (8 planets, Bulgarian names)
  - `BRIGHT_STARS` array (named stars)
  - `CONSTELLATION_NAMES_BG` (88 constellations)
  - `MISSIONS` array (28 missions)
  - `getCosmicObjectsByCategory()` for asteroids, comets, moons, etc.
  - Exoplanet systems: `getAllSystemsCached()` for the 4553+ systems (search by name)
- All data is in-memory (already loaded or lazily loaded). No network call needed for search results themselves.
- Search algorithm: simple `includes()` on Bulgarian and English names. Case-insensitive. No fuzzy matching in v1 (too complex, diminishing returns for 5000 items).
- The palette registers a global `keydown` listener in `App.tsx`. When `/` is pressed, `isCommandPaletteOpen` state goes true.
- Results are computed with `useMemo` per search term, with sources prioritized: planets first, then named stars, constellations, missions, exoplanets last (most results).
- Max results shown: 20 (across all categories combined). Each category limited to 5 results max to prevent one category from dominating.
- Components involved: new `CommandPalette.tsx`, `App.tsx` (keyboard listener, state), `useAppStore.ts` or local state (palette open/close).

### Open Questions

- Should the command palette also search Wikipedia content? Not in v1 -- adds latency and complexity. The palette searches only indexed data.
- Should recent searches be shown when the palette opens with empty input? Nice feature -- show last 5 objects the user navigated to. Store in `localStorage` under `recent-nav`.
- Should search results show a thumbnail? Only if already cached (from previous Codex views). Don't fetch thumbnails for search results.

---

## 8. Zoom-Dependent HUD

### Problem

The HUD shows the same controls regardless of whether the user is viewing the entire galaxy, orbiting Earth, or zoomed into a single crater. The control density is wrong at every level: too many controls at galaxy scale (overwhelming), too few at planet scale (no surface detail controls).

### User Stories

- *"As an explorer at galaxy scale, I want to see constellation labels and star names, and toggle them easily."*
- *"As an explorer orbiting Saturn, I want to see ring composition data and moon labels, not galaxy navigation."*
- *"As a user, I want the HUD to adapt to my context without me having to manually open/close panels."*

### Interaction Flow

Define three zoom levels based on `activeScene` and camera distance from solar system origin:

| Level | Condition | Name |
|-------|-----------|------|
| **GALAXY** | `activeScene.type === 'galaxy'` AND camera distance > 500 | Галактически изглед |
| **SYSTEM** | `activeScene.type === 'galaxy'` AND camera distance <= 500 | Планетарен изглед |
| **DETAIL** | `activeScene.type === 'star-detail'` or `'constellation-detail'` | Детайлен изглед |

**A. GALAXY level HUD**

Visible:
- Solar Compass (top center) -- full size
- Atlas panel (left) -- all categories available
- Constellation labels + toggle (moved from dev buttons to a small toolbar)
- Star names on bright stars
- "Обратно в Слънчевата система" quick-return button (bottom-left)

Hidden:
- Planet info overlays
- Surface detail controls
- Scale indicator (meaningless at galaxy scale)

Additional:
- A **galactic coordinate readout** in the bottom-center shows the camera's approximate position in Right Ascension / Declination / Distance (in parsecs). Small, dim, informational. Uses `hud-label` style.

**B. SYSTEM level HUD**

Visible:
- Solar Compass (top center) -- compact mode (smaller)
- Atlas panel (left) -- defaults to "Слънчева система" category
- Planet name labels floating near each planet (drei `<Html>` or `<Billboard>`)
- Orbit ring toggle
- Scale reference: "Neptune orbit = 30 AU" indicator

Hidden:
- Constellation toggle (constellations are invisible at this zoom anyway)
- Star name labels

Additional:
- When orbiting a planet (camera target is set): **planet contextual bar** appears at the bottom-center:
  ```
  ◄ Предишна │ ЮПИТЕР │ Следваща ►    [Луни] [Пръстени] [Орбити]
  ```
  Previous/Next cycle through planets in order. Toggle buttons show/hide specific features.

**C. DETAIL level HUD**

When in a star system detail view or constellation detail view:

Visible:
- Back button (already exists, style upgrade: use category color, glass style)
- Codex panel (auto-opens for the viewed system)
- Breadcrumb path (in Atlas header)

Hidden:
- Atlas list content (replaced by the detail view's own navigation)
- Constellation toggles
- Galactic coordinates

Additional:
- For star system detail: a small **system diagram** in bottom-center showing planet orbits as concentric ellipses with dots. Clicking a planet dot navigates within the system.

### Visual Description

Transitions between zoom levels are smooth (300ms crossfade). HUD elements don't pop in/out -- they fade. The transition uses CSS `opacity` and `transform: scale()` with a cubic-bezier ease.

The galactic coordinate readout:
```
  RA 18h 36m · Dec +38.78° · 7.68 pc
  They should be shown for simplier format so a user with no knowledge undrestands it
```
Rendered in monospace font (`hud-label` but `font-family: 'JetBrains Mono', monospace`). Digits update smoothly (no flickering -- use a rolling number component or `requestAnimationFrame` throttled to 10fps).

The planet contextual bar uses the full-width glass style, very thin (40px height), flush with the bottom of the viewport. Blends with the bottom edge.

### Technical Notes

- Zoom level is derived in a new `useZoomLevel()` hook that reads `activeScene` and camera distance.
- Camera distance is calculated in `useFrame` (not from Zustand -- avoids re-renders). Store in a module-level variable that the hook reads via `useSyncExternalStore`.
- HUD elements use the zoom level to conditionally render via ternary or `&&`.
- The planet contextual bar maintains an index into the `PLANETS` array. Previous/Next increment/decrement and call `flyToTarget` with the new planet's position.
- The galactic coordinate readout converts `worldOffset` to RA/Dec using the inverse of the HYG coordinate transform in `starPositions.ts`.
- Components involved: new `useZoomLevel.ts` hook, `App.tsx` (conditional renders), new `PlanetContextBar.tsx`, new `GalacticCoordinates.tsx`, `SolarCompass.tsx` (compact mode variant).

### Open Questions

- Should the zoom level transition be triggered by exact distance thresholds, or by camera velocity (approaching vs departing)? Distance is simpler and more predictable. Add hysteresis (different thresholds for transitioning up vs down) to prevent flickering at boundaries.
- Should the SYSTEM level show asteroid belt / Kuiper belt toggle buttons? Defer -- not enough users care about this to justify the UI clutter.
- How does the zoom level interact with VR mode (if ever implemented)? Out of scope for this PRD.

---

## 9. Panel Behavior

### Problem

Panels open and close independently with no awareness of user context. The Atlas stays open during constellation detail view (where it's irrelevant). The Codex doesn't auto-open when relevant. There's no coordination during scene swaps (warp transitions). Panels can overlap and compete for space.

### User Stories

- *"As an explorer, I want panels to be smart about when they appear -- showing me what I need, hiding what I don't."*
- *"As a user mid-flight, I want the HUD to minimize so I can enjoy the warp effect, then restore when I arrive."*

### Interaction Flow

**A. Panel auto-behavior during navigation**

| Event | Atlas (left) | Codex (right) | Sensor Card |
|-------|-------------|---------------|-------------|
| Flight starts | Minimize (slide out over 400ms) | Minimize | Dismiss |
| Flight ends | Restore previous state | Restore | -- |
| Teleport | No change (instant transition) | No change | -- |
| Object clicked in 3D | No change | Auto-open with object data | Auto-open |
| Object selected in Atlas | No change | Auto-open with object data | -- |
| Constellation detail view entered | Minimize (irrelevant content) | Auto-open (constellation info) | -- |
| Star detail view entered | Minimize | Auto-open (star system info) | -- |
| Return to galaxy | Restore | Close (if auto-opened) | -- |

The key principle: **panels that were manually opened by the user restore to their manual state. Panels that were auto-opened close when the context changes.**

To track this, add a `manuallyOpened: boolean` flag per panel in `usePanelStore`. When the user clicks to open, set it true. When auto-behavior opens a panel, set it false. On context change, only close panels where `manuallyOpened === false`.

**B. Panel transitions during scene swap**

During the warp transition (the existing CSS scale+blur+fade on the canvas wrapper):

1. **Phase 1 (0-300ms):** HUD elements (all panels, compass, coordinates) fade to 50% opacity and scale to 97%. This creates a "loose instruments" effect, like the cockpit is vibrating.
2. **Phase 2 (300-700ms):** Panels slide out (left panel left, right panel right). Compass stays.
3. **Phase 3 (700-1000ms):** New scene is visible. Panels slide back in with new content. Compass stabilizes.

The CSS for this: a class `hud-warping` applied to the panel container during `sceneFading === true`. The class triggers the fade+scale+slide animations.

**C. Panel overlap resolution**

Current behavior uses `zStack` in `usePanelStore` for z-index. Extend this:

- Panels on the same side (both left, or both right) NEVER overlap -- the new one replaces the old (existing `exclusive` flag in `PANEL_CONFIG`).
- The sensor readout card (floating, not docked) avoids overlapping open panels by checking panel dimensions and adjusting its position.
- The command palette (top-center) always renders above everything (z-index 100).

**D. Panel resize and responsive behavior**

- Panels use `30vw` width (current behavior), clamped between 340px and 560px (current behavior).
- Below 1200px viewport width: only one panel visible at a time. Opening a panel auto-minimizes the other side.
- This is already partially implemented in `usePanelStore.open()` with the `SMALL_SCREEN_WIDTH` check. Extend to be more aggressive (1200px instead of 1400px).

### Visual Description

Panel slide-out animation during flight: the panel doesn't just disappear -- it accelerates leftward (ease-in), as if the ship's acceleration is pushing it. The panel's content blurs slightly during the slide (1px blur, subtle). Return slide-in is ease-out (decelerating, as if arriving).

The `hud-warping` class:
```css
.hud-warping {
  transition: opacity 300ms, transform 300ms;
  opacity: 0.5;
  transform: scale(0.97);
  filter: blur(0.5px);
}
```

### Technical Notes

- Add `panelAutoState: Record<PanelId, PanelState>` to `usePanelStore` to save the "before auto-change" state.
- Add `manuallyOpened: Partial<Record<PanelId, boolean>>` to track user-initiated opens.
- The warp animation hooks into the existing `sceneFading` boolean from `useAppStore`. Add a new `isFlying` boolean (true during `cameraState === 'flying'`) to trigger panel minimization during flights.
- Panel slide animations are CSS-only (existing `hud-slide-left`, `hud-slide-right` classes, extended with `hud-slide-out-left`, `hud-slide-out-right`).
- Components involved: `usePanelStore.ts` (auto-state tracking), `App.tsx` (warp class application), `MainHUD.tsx` (slide animation classes), `DetailPanel.tsx` (same).

### Open Questions

- Should we save panel layout to `localStorage` so the user's arrangement persists across sessions? Yes -- serialize `panels` and `manuallyOpened` state.
- Should there be a "reset layout" button? Yes, in a future settings panel. Not in this iteration.
- Should panels be draggable/dockable like Elite Dangerous modules? Out of scope -- the fixed left/right layout is sufficient for v1.

---

## 10. Empty State & Onboarding

### Problem

On first load, the user sees a dark canvas with stars, an Atlas panel on the left with "Избери категория или потърси обект", some dev toggle buttons at the top, and nothing else. There is no indication of what this application is, what they can do, or where to start. The "Don't Make Me Think" principle is violated at every level.

### User Stories

- *"As a first-time visitor, I want to immediately understand what this is and what I can do."*
- *"As a returning user, I want to pick up where I left off or start exploring something new."*
- *"As a teacher showing this to a class, I want a 'wow' moment in the first 5 seconds."*

### Interaction Flow

**A. First-ever load (no `localStorage` data)**

1. **Background:** The camera is positioned at a dramatic angle -- looking at the solar system from slightly above and to the side, with the Sun prominent, Earth visible, Saturn's rings catching light. The camera slowly drifts (auto-orbit at 0.1 rad/sec around the solar system center, radius ~80 units). Star field is visible in the background.

2. **Welcome overlay** (center screen, full viewport, semi-transparent background):

```
  ┌──────────────────────────────────────────────────┐
  │                                                    │
  │            ✦  STELLAR ATLAS  ✦                    │
  │                                                    │
  │     Интерактивен изследовател                      │
  │     на Млечния път                                 │
  │                                                    │
  │  ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─   │
  │                                                    │
  │  119,600 звезди · 88 съзвездия · 8 планети       │
  │  4,553 екзопланетни системи · NASA данни          │
  │                                                    │
  │                                                    │
  │           [ ЗАПОЧНИ ИЗСЛЕДВАНЕТО ]                 │
  │                                                    │
  │                                                    │
  │  Навигация: скрол = полет · влачене = завъртане   │
  │  Натисни / за търсене навсякъде                   │
  │                                                    │
  └──────────────────────────────────────────────────┘
```

3. The overlay uses `glass` styling but with larger text and more spacing. The title "STELLAR ATLAS" uses 24px, letter-spacing 0.2em, with a subtle teal glow (`text-shadow: 0 0 40px #3edae0`). The statistics line uses `hud-label` style. The dashed line is an `AnimatedDashedLine`. The button uses the primary action style from the fly-to badge but larger (16px text, padding 16px 40px).

4. Clicking "ЗАПОЧНИ ИЗСЛЕДВАНЕТО":
   - Overlay fades out (400ms).
   - Camera auto-orbit stops.
   - Atlas panel slides in from left (already open, but was hidden behind overlay).
   - Category "Слънчева система" is auto-selected.
   - A **guidance pulse** appears on the first item (Слънце): a brief glow ring animation (2 pulses over 2 seconds) to say "start here".
   - `localStorage.setItem('onboarded', 'true')`.

**B. Returning user (onboarded, with or without recent session)**

No overlay. The app loads directly into the default view:
- Camera at the last saved position (if `localStorage` has saved camera state) or at the default solar system view.
- Atlas open with "Слънчева система" selected.
- If the user had an object selected in the Codex in their last session, a subtle notification appears at the bottom-center: "Последно: Юпитер" with a click action to restore the Codex.

**C. No selection state (Atlas open, nothing selected)**

When no object is selected and no category is active (should be impossible after the fix in section 3, but as a defensive fallback):

Replace the current bland "Избери категория или потърси обект" with a **discovery prompt**:

```
  ┌─────────────────────────────────────┐
  │                                      │
  │  ✦  Какво искаш да изследваш?      │
  │                                      │
  │  [☉ Планети и Слънце]              │
  │  [⟡ Съзвездия на нощното небе]     │
  │  [✦ Мъглявини и далечни обекти]    │
  │  [△ Космически мисии на НАСА]      │
  │                                      │
  │  или натисни / за търсене           │
  │                                      │
  └─────────────────────────────────────┘
```

Each option is a clickable card that activates the corresponding category. Clicking "Планети и Слънце" activates the solar-system category with a brief highlight animation.

**D. Contextual hints**

During the first session (onboarded but `sessionCount < 3`), show contextual hints at strategic moments:

| Moment | Hint | Position |
|--------|------|----------|
| First planet hover | "Кликни за детайли, двоен клик за навигация" | Tooltip near cursor |
| First Atlas item click | "Натисни → за да полетиш към обекта" | Inline, below item |
| First flight arrival | "Скролни за приближаване · ESC за отмяна" | Bottom-center toast |
| First star click | "Кликни КОДЕКС за пълна информация" | Inside sensor card |

Hints use a **glass toast** style: thin strip (40px height), 200px-300px wide, positioned contextually. Auto-dismiss after 5 seconds. No close button needed (they're brief). Animated in with `hud-animate-in` and out with fade-to-0.

Track shown hints in `localStorage` under `hints-shown: string[]` to never repeat.

### Visual Description

The welcome overlay has a **starfield particle effect** behind the text -- small white dots drifting slowly upward (CSS animation, not 3D). This is a CSS-only effect (20 elements with randomized animation-delay and animation-duration, position: absolute, small white circles). It adds movement and wonder without being distracting.

The "ЗАПОЧНИ ИЗСЛЕДВАНЕТО" button has a **scanning border effect**: the border is drawn as a dashed line that flows clockwise around the button perimeter. On hover, the flow speed doubles and the button gains a teal glow.

The contextual hints use a distinctive style: teal-tinted glass (rgba(62, 218, 224, 0.08) background), 1px teal border at 20% opacity, `hud-body` text at 80% opacity. A small teal triangle pointer (CSS arrow) points toward the relevant UI element.

### Technical Notes

- The welcome overlay is a new `WelcomeOverlay.tsx` component. Rendered in `App.tsx`, conditionally shown based on `localStorage.getItem('onboarded')`.
- The auto-orbit camera effect during welcome: set `useAppStore.flyTarget` to null and apply a manual `worldOffset` rotation in a `requestAnimationFrame` loop (not `useFrame` since the overlay is outside the Canvas). Alternatively, set a `demoMode: boolean` in the store that `CameraController` reads to enable slow auto-orbit.
- Camera state persistence: serialize `worldOffset` and `cameraQuat` to `localStorage` on `beforeunload`. Restore on mount if present. Be careful: if the serialized position is inside a planet or in an invalid state, fall back to default.
- Session count: `localStorage.getItem('sessionCount')`, increment on each app load.
- Contextual hints: a `HintManager` class or hook that tracks which hints have been shown and provides a queue. Hints render as portals to `document.body`.
- Components involved: new `WelcomeOverlay.tsx`, new `ContextualHint.tsx`, `App.tsx` (conditional rendering, keyboard listeners), `CameraController.tsx` (demo mode), `useAppStore.ts` (no changes needed).

### Open Questions

- Should the welcome overlay offer language selection? The app is Bulgarian-only for now. If we add English, this is the place. Defer.
- Should there be a "tour" mode that automatically visits 4-5 highlights (Sun, Jupiter, Orion, a star system, a spacecraft)? Great for demos but complex to build. Mark as "v2 feature".
- Should the welcome overlay show differently on mobile (if the app ever supports it)? Defer. Desktop-only for now, but note that touch controls will need their own onboarding.
- Should we offer a "тъмна тема" vs "по-тъмна тема" toggle? The app is always dark by nature. No.

---

## Appendix A: Component Inventory

Summary of new, modified, and deleted components.

### New Components

| Component | Location | Purpose |
|-----------|----------|---------|
| `NavigationSelector.tsx` | `src/components/ui/` | Flight vs teleport mode picker (inline in Atlas) |
| `PreviewSphere.tsx` | `src/components/` | Holographic 3D preview with scan data card |
| `SensorReadout.tsx` | `src/components/ui/` | Quick data card when clicking 3D objects |
| `CommandPalette.tsx` | `src/components/ui/` | Global search overlay (`/` key) |
| `ImageLightbox.tsx` | `src/components/ui/` | Full-screen NASA image viewer |
| `WelcomeOverlay.tsx` | `src/components/ui/` | First-visit onboarding screen |
| `ContextualHint.tsx` | `src/components/ui/` | Contextual tooltips for new users |
| `PlanetContextBar.tsx` | `src/components/ui/` | Previous/Next planet bar at bottom |
| `GalacticCoordinates.tsx` | `src/components/ui/` | RA/Dec/Distance readout at bottom |
| `useZoomLevel.ts` | `src/hooks/` | Zoom level detection hook |

### Modified Components

| Component | Changes |
|-----------|---------|
| `MainHUD.tsx` | Remove toggle-off behavior, add navigation action strip to items, ConnectorLine on hover, default category, item count badges |
| `DetailPanel.tsx` | Add thumbnail in header, identity block, scan-in animation |
| `StellarCodex.tsx` | Add ГАЛЕРИЯ tab, render thumbnail, stagger animations |
| `App.tsx` | Add keyboard listeners, conditional HUD rendering, WelcomeOverlay, CommandPalette |
| `Planet.tsx` | Add selection ring mesh, read `highlightedObject3D` |
| `Starfield.tsx` | Add `u_highlightedHR` uniform for star highlighting |
| `CameraController.tsx` | Add teleport function, demo mode, flight cancel bar |
| `useAppStore.ts` | Add `highlightedObject3D`, `previewTarget`, `previewLock`, `isFlying`, `demoMode` |
| `usePanelStore.ts` | Add `manuallyOpened`, `panelAutoState`, auto-behavior logic |
| `glass.css` | Add `.hud-warping`, `.sensor-readout`, `.command-palette`, `.welcome-overlay` classes |

### Do not Delete those Components they are fallback for the dev if he has to do something he will remove them when needed!

| Component | Replacement |
|-----------|-------------|
| `InfoPanel.tsx` | `SensorReadout.tsx` |
| `POIPanel.tsx` | Navigation integrated into Atlas + CommandPalette |

---

## Appendix B: State Architecture

### New store fields (useAppStore)

```typescript
// 3D highlight from Atlas hover/click or 3D click
highlightedObject3D: {
  type: 'planet' | 'star' | 'constellation' | 'spacecraft';
  id: string;
} | null;

// Preview sphere target
previewTarget: {
  type: 'planet' | 'star' | 'moon' | 'constellation' | 'spacecraft';
  id: string;
  data: unknown;  // PlanetData, star record, etc.
} | null;

// Lock pointer events during preview
previewLock: boolean;

// Camera is in flight (for HUD minimization)
isFlying: boolean;

// Welcome screen auto-orbit
demoMode: boolean;
```

### New store fields (usePanelStore)

```typescript
// Track which panels were opened by user vs auto-opened
manuallyOpened: Partial<Record<PanelId, boolean>>;

// Save panel state before auto-change (for restore)
panelAutoState: Record<PanelId, PanelState>;
```

### localStorage keys

| Key | Type | Purpose |
|-----|------|---------|
| `onboarded` | `'true'` | First-visit flag |
| `sessionCount` | `string(number)` | Number of app loads |
| `nav-mode` | `'flight' \| 'teleport' \| 'ask'` | Navigation preference |
| `hints-shown` | `string (JSON array)` | List of shown hint IDs |
| `recent-nav` | `string (JSON array)` | Last 5 navigated-to objects |
| `camera-state` | `string (JSON)` | Serialized worldOffset + cameraQuat |
| `panel-layout` | `string (JSON)` | Serialized panel open/minimized state |

---

## Appendix C: Priority Order

Implementation order based on user impact and dependency chain:

| Phase | Features | Effort | Impact |
|-------|----------|--------|--------|
| **1** | Atlas fixes (section 3), InfoPanel replacement (section 5), Global search (section 7) | Medium | High -- ✅ DONE |
| **2** | Navigation system (section 1), 3D/UI sync (section 6) | High | High -- ✅ DONE (solar system only — extend nav to constellations, deep space, missions, stars) |
| **3** | Codex enhancement (section 4), Zoom-dependent HUD (section 8) | Medium | Medium -- polish and context-awareness |
| **4** | Preview sphere (section 2), Panel behavior (section 9) | High | Medium -- delight features, operational polish |
| **5** | Onboarding (section 10) | Low | Medium -- important but depends on all other features being done |

---

## Appendix D: Non-Goals

Things explicitly NOT in scope for this PRD:

- Mobile/touch support (desktop-only for now)
- VR/XR mode
- User accounts or profiles
- Multiplayer or shared sessions
- Audio/sound effects (separate PRD)
- Procedural planet surface detail (separate PRD -- EARTH_DETAIL_ARCHITECTURE.md)
- Performance optimization (separate PRD -- AUDIT_PERFORMANCE.md)
- Accessibility (a11y) compliance -- important but requires a dedicated effort
- Internationalization beyond Bulgarian (i18n framework)
- Analytics or telemetry (privacy-first)
