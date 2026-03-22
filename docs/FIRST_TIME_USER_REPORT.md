# First-Time User Report

**Date:** 2026-03-22
**Tester persona:** Complete newcomer — never seen this app. Curious, zero context.
**Method:** Visual analysis from live screenshot + full source-code audit of all UI components.
**Screenshot:** `test-results/01-first-load.png`

---

## Screenshot 01 — First Load

### What do I see?

A dark space scene fills the screen. The solar system is visible from above — a glowing Sun at center, planets labeled in Bulgarian (Юпитер, Марс, Венера, Земя, Меркурий), asteroid belt rendered as golden particles, orbit rings. Star background with faint constellation lines.

On the **left side**: a semi-transparent glass panel titled "STELLAR ATLAS" (English!). It has:
- A breadcrumb: "МЛЕЧЕН ПЪТ" (in very small text)
- Four tab-like buttons: "Слънчева система" (highlighted in teal), "Съзвездия", "Дълбок космос", "Мисии"
- A search field: "Търси навсякъде..."
- A list of planet names: Меркурий, Венера, Земя, Марс, Юпитер, Сатурн, Уран, Нептун — each with a small `↗` icon and a diameter value
- Below planets: "ПЛАНЕТИ ДЖУДЖЕТА" section with "Плутон" visible
- At the very bottom: two action buttons

On the **top-left**: "STELLAR ATLAS" brand label (English), breadcrumb path "МЛЕЧЕН ПЪТ"
On the **top-center**: a small "Съзвездия ВКЛ" toggle and something that looks like coordinates
On the **bottom-right**: "Навигация" label — unclear what it does
On the **bottom-center** (faint): RA / DEC / РАЗСТ galactic coordinate readout

### Am I confused?

**Yes — significantly.** Specific issues:

1. **Language inconsistency on first impression**: The panel header says "STELLAR ATLAS" in English. The rest of the UI is in Bulgarian. A new Bulgarian user doesn't know if this is translated or not. An English speaker sees Bulgarian planet names and is equally lost.

2. **No welcome screen or onboarding**: I land directly in the solar system with no "what is this?" text, tutorial hint, or tooltip overlay. The only contextual hint is a tiny 9px grey line under the breadcrumb: "Скролвай за движение · Дръпни за въртене · Кликни на звезда" — but it's barely visible (35% opacity white on dark background, 9px monospace). A new user will not notice it.

3. **The `↗` icon is ambiguous**: Next to each planet there's a small `↗` symbol with no label. I don't know if this flies to the planet, opens info, or zooms the camera. It looks like a link icon. There's no tooltip unless you hover (mouseover state only — invisible to touch/first-glance).

4. **Two-click confusion on planet rows**: Clicking a planet name opens an "ItemOverlay" submenu with more info rows (Спътници, Атмосфера, Мисии, Сравнение). But clicking `↗` triggers a NavigationSelector (ПОЛЕТ vs ТЕЛЕПОРТ). These are two different interactions on the same row. A new user will click the planet name expecting to navigate to it, but instead gets a submenu.

5. **"ПОВЕЧЕ →" button in submenu**: After clicking a planet, the overlay shows a "ПОВЕЧЕ →" button that opens the Stellar Codex (right panel). The user flow is: row click → overlay → "ПОВЕЧЕ" → Codex panel. This is 3 clicks to see any meaningful information about a planet. Most users will give up or only discover part of the info.

6. **The 3D canvas is not obviously interactive on load**: The solar system looks like a static poster. There is no animation, no pulsing "click me" affordance, no cursor change hint visible at first glance. The orbit rings and asteroid belt are beautiful but don't communicate interactivity.

7. **"Навигация" text in the bottom-right**: Barely visible. Unclear what it does (it is the `LocationBreadcrumb` component or a hint label). Looks like a UI label fragment, not a button.

8. **Galactic coordinates at the bottom center**: RA / DEC / РАЗСТ values are visible in monospace. A new user has no idea what these mean or why they're there. No units explanation, no tooltip.

9. **Top-right toggles**: "Съзвездия ВКЛ" and another element are visible as small green/teal badges. These look like debugging toggles, not production controls — confirms the "developer mode" appearance rather than polished product.

10. **"STELLAR ATLAS" panel width**: At `30vw` with `min-width: 340px`, the panel takes up ~30% of screen width on every load. On a 1920px screen that is 576px. This obscures the left third of the 3D view. A new user may not know it can be minimized (there's a `☰` hamburger icon and a rotating close button, but these are subtle).

### What would I try next?

- Click one of the planet names in the list (most obvious action)
- Try scrolling over the 3D canvas to see if it zooms
- Click `↗` next to Марс because it's a familiar name and the arrow looks like "go there"
- Wonder what "Дълбок космос" means and click it

### Is there any guidance?

Minimal. The only proactive guidance is:
- A 9px hint line: "Скролвай за движение · Дръпни за въртене · Кликни на звезда" — visible only when the breadcrumb shows just "МЛЕЧЕН ПЪТ" (root level), and only in the LocationBreadcrumb component at top-left. Easily missed.
- No tooltips on `↗`, no hover hints on category tabs, no "start here" visual.

---

## Simulated Interaction Log (Source-Code Based)

Since click/navigate tools were unavailable, the following is reconstructed from source code + the visible screenshot.

### Step 2 — Click planet name "Юпитер" in the list

**Expected behavior (from source):** `setOverlayPlanet('Jupiter')` → AnimatePresence slides in `ItemOverlay` with title "Юпитер" and 4 rows: Спътници (95 🌑), Атмосфера, Мисии (Juno, Galileo, Voyager 1/2, Europa Clipper), Сравнение.

**First-time user experience:**
- I see a submenu slide in from the left — good animation.
- The `←  Юпитер` back button at the top is clear.
- 4 rows with truncated details — fine.
- "ПОВЕЧЕ →" button at the bottom — OK, I click it.
- **Problem**: Nothing tells me this will open a right-side panel. The STELLAR CODEX panel appears from the right simultaneously, which may feel jarring — two panels open at once, taking up 60% of screen width and leaving only 40% for the 3D scene. The scene becomes a thin strip.

### Step 3 — Click `↗` next to a planet

**Expected behavior:** `setNavTarget(planet.name)` → `NavigationSelector` slides in below the planet row with two buttons: ПОЛЕТ (with estimated time) and ТЕЛЕПОРТ (мигновено).

**First-time user experience:**
- Two buttons labeled ПОЛЕТ and ТЕЛЕПОРТ.
- ПОЛЕТ has "~X сек/мин" below it — useful.
- ТЕЛЕПОРТ has "мигновено" — useful.
- **Problem 1**: I don't know what "ПОЛЕТ" will look like — will there be a visible animation or will the planet just appear?
- **Problem 2**: If I stored a navigation preference (after 5 consecutive uses), the NavigationSelector no longer appears. The next click immediately flies/teleports with no confirmation. A new user would be baffled — "why does clicking `↗` on Saturn teleport me instantly while clicking `↗` on Jupiter showed a menu?"
- **Problem 3**: The cancel button ("ОТКАЗ") is styled in 9px barely-visible text below the two main buttons. Easy to miss if you want to back out.

### Step 4 — After teleporting to a planet

**Expected behavior:** Camera jumps to orbit around the planet. `PlanetContextBar` appears at the bottom center: `◄ Предишна │ ЮПИТЕР │ Следваща ►`. `SensorReadout` card appears top-right with stats.

**First-time user experience:**
- The planet fills more of the screen — visually rewarding.
- Bottom bar with ◄/► navigation to previous/next planet is a nice discovery.
- **Problem 1**: The `SensorReadout` card at top-right shows stats (ДИАМЕТЪР, СПЪТНИЦИ, ТЕМПЕРАТУРА) with a "fact" quote below. But the card appears alongside the still-open STELLAR ATLAS panel and possibly the STELLAR CODEX panel. Three glass panels could be visible simultaneously. This is visual overload.
- **Problem 2**: No obvious "go back to solar system overview" button. The user must either: (a) know to click the breadcrumb "МЛЕЧЕН ПЪТ", (b) press ESC (undocumented shortcut), or (c) scroll backwards until the planet shrinks.
- **Problem 3**: Hovering a planet in the Atlas list highlights it in 3D. But there's no visual feedback that this is happening from the list — no glow, no indicator in the panel itself.

### Step 5 — Press ESC

**Expected behavior:** Depends on state. From source (CameraController/AppStore), ESC likely deselects the planet or returns to a prior scene. The `LocationBreadcrumb` hint says "ESC для връщане" in constellation/star-detail views.

**First-time user experience:**
- **Problem**: ESC behavior is completely undocumented in the main solar-system view. The hint line only says ESC in constellation/star-detail contexts. In the main solar system view the hint is "Скролвай за движение · Дръпни за въртене · Кликни на звезда" — no ESC mention.
- A user pressing ESC in the solar system view with a planet selected doesn't know what will happen.

### Step 6 — Try keyboard shortcut `3` (Earth)

**Expected behavior:** Unknown from source. The source does not show a keyboard shortcut `3` for Earth. This shortcut may not exist. If it doesn't work, the user gets no feedback (silent failure).

**First-time user experience:**
- Nothing happens → confusion. The user now doubts whether any keyboard shortcuts work.
- **Problem**: No keyboard shortcut reference anywhere in the UI.

### Step 7 — Scroll to zoom

**Expected behavior:** Scrolling moves the camera forward/backward (free-flight). The solar system appears to grow or shrink depending on direction.

**First-time user experience:**
- Works as expected.
- **Good**: This is discoverable — scroll is universally understood as zoom.
- **Problem**: Scroll zooms into wherever the mouse points (free-flight, not pivot-zoom). If the user scrolls while the mouse is over the planet list, the scroll gets eaten by the list's `hud-scroll` overflow. They might believe scrolling "doesn't work" when they're hovering the panel.

### Step 8 — Click and drag on canvas

**Expected behavior:** Drag rotates the camera (pitch + yaw via inertia). `ROT_DAMPING = 0.85` gives ~0.5s coast after releasing.

**First-time user experience:**
- Works naturally — drag-to-rotate is discoverable.
- **Good**: The inertial rotation feels polished.
- **Problem**: There is no cursor change (no `grab` cursor) to signal draggability. The canvas cursor stays as default `auto`.

### Step 9 — Click directly on a planet in the 3D canvas

**Expected behavior:** `Planet.tsx` raycast → `selectPlanet()` → camera starts orbiting the planet, `SensorReadout` appears, Atlas panel scrolls to the planet row.

**First-time user experience:**
- **Good**: Clicking a planet in 3D does work and is the most natural interaction.
- **Problem**: Very small planet targets (Mercury, Venus, Earth are tiny dots at default zoom). The clickable area may be frustrating at solar-system scale.
- **Problem**: The SensorReadout appears at top-right but does not say its own name or explain what it is. A new user seeing "ДИАМЕТЪР: 142,984 км" doesn't know if this is a HUD element or a Wikipedia excerpt.

### Step 10 — Click "Съзвездия" tab in Atlas

**Expected behavior:** `setActiveCategory('constellations')` → list changes to 27 constellation entries grouped by zodiac / famous / other, each with optional sub-items.

**First-time user experience:**
- The planet list disappears and a constellation list appears.
- **Problem**: Each constellation row shows a Bulgarian name but no visual preview — no star pattern thumbnail, no recognizable icon. For a new user who doesn't know "Орион" is "Orion", there is no cross-reference.
- **Problem**: The `↗` fly-to icon is present on constellations too, but fly-to of a constellation triggers a warp transition to a different "scene" — fundamentally different behavior than flying to a planet. No label differentiates this.

---

## Summary: Critical UX Issues by Priority

### P0 — Blocks discovery

| # | Issue | Source | Impact |
|---|-------|--------|--------|
| 1 | No onboarding / welcome screen | No file has a tutorial or first-run overlay | User has zero guidance on what to do first |
| 2 | `↗` button has no tooltip or label | `MainHUD.tsx:389` — `className="fly-to-badge"` with no `title` attr | Core navigation action is invisible |
| 3 | Scroll blocked by panel | `hud-scroll` class on the list container | Zoom appears broken when mouse is over panel |
| 4 | Panel-name "STELLAR ATLAS" is English | `MainHUD.tsx:185` | Breaks language coherence; confusing for BG users |

### P1 — Causes confusion

| # | Issue | Source | Impact |
|---|-------|--------|--------|
| 5 | Two different interactions on one planet row | `MainHUD.tsx:377-399` | Click planet = submenu; click `↗` = navigation. Not communicated. |
| 6 | 3-click depth to reach Codex info | Planet row → overlay → ПОВЕЧЕ → Codex | Most users won't find the educational content |
| 7 | No "back to overview" button after orbit | `PlanetContextBar` has no "back to solar system" | User is trapped in orbit unless they know breadcrumb |
| 8 | NavigationSelector auto-fires after 5 uses | `NavigationSelector.tsx:122-134` | Behavior changes silently; confusing for new users who repeat actions |
| 9 | ESC not documented in main view | `LocationBreadcrumb.tsx:76` — hint absent for root state | Critical escape hatch is hidden |
| 10 | Two panels + sensor card = 60% screen overlap | `MainHUD` (left 30%) + `DetailPanel` (right 30%) + `SensorReadout` | The 3D scene becomes a narrow strip |

### P2 — Friction

| # | Issue | Source | Impact |
|---|-------|--------|--------|
| 11 | No cursor change on draggable canvas | `CameraController.tsx` — no cursor style set | Users must try dragging to discover it |
| 12 | Galactic coordinates (RA/DEC) unexplained | `GalacticCoordinates.tsx` — no tooltip | Looks like debugging data to laypeople |
| 13 | Small planet click targets in 3D | `Planet.tsx` sphere geometry | Mercury/Venus nearly unclickable at default zoom |
| 14 | Hint text is 9px, 35% opacity | `LocationBreadcrumb.tsx:170-175` | Nearly invisible; fails accessibility contrast |
| 15 | "ПОВЕЧЕ →" / "STELLAR CODEX" names are jargon | `ItemOverlay.tsx:75`, `DetailPanel.tsx:40` | New users don't know what "Codex" means in this context |

### P3 — Polish

| # | Issue | Source | Impact |
|---|-------|--------|--------|
| 16 | Dev toggles "Съзвездия ВКЛ/ИЗКЛ" visible | `DebugOverlay`-adjacent area | Looks unfinished to new users |
| 17 | "ACHIEVEMENT TOUR" button in StellarAtlas | `StellarAtlas.tsx:81` | English in an otherwise BG app; inconsistent |
| 18 | No keyboard shortcut reference | No `HelpPanel` or `?` button exists | Power features (WASD, ~, ESC) are invisible |
| 19 | SolarCompass arc meaning unclear | `SolarCompass.tsx` | Looks decorative; actual meaning (direction to Sun) not communicated |
| 20 | Breadcrumb "МЛЕЧЕН ПЪТ" is uppercase but barely styled | `LocationBreadcrumb.tsx:155-156` | Insufficient visual weight for a primary navigation element |

---

## Positive Observations (what works well)

1. **Visual quality is excellent** — the 3D solar system with Bloom, asteroid belt, and orbit rings is immediately impressive and sets a high-quality expectation.
2. **Scroll-to-fly works intuitively** — forward/backward flight on scroll is natural and discoverable.
3. **Inertial rotation feels polished** — drag-to-rotate with 0.85 damping gives a premium feel.
4. **Planet list with moon count** — `95 🌑` next to Jupiter is a nice data-dense touch that informs without overwhelming.
5. **Breadcrumb navigation** — "Млечен път › Орион › Бетелгейзе" is an excellent mental model once discovered.
6. **Category color coding** — teal for solar system, amber for constellations, red for deep space, green for missions is a clear visual system.
7. **Bidirectional sync** — clicking a planet in 3D scrolls the Atlas list to that planet. This is a sophisticated UX touch.
8. **AnimatePresence transitions** — the overlay slide-in animation is smooth and communicates the navigation hierarchy.
9. **NavigationSelector** — the ПОЛЕТ vs ТЕЛЕПОРТ choice with estimated flight time is genuinely delightful once discovered.
10. **PlanetContextBar ◄/►** — cycling through planets while orbiting is an excellent "discovery mode" feature.

---

## Recommended Quick Wins (lowest effort, highest impact)

1. **Add `title` attributes to all `↗` buttons** — 5-minute fix, eliminates confusion about the most-used control.
2. **Rename "STELLAR ATLAS" → "ЗВЕЗДЕН АТЛАС"** — pure string change, fixes language coherence.
3. **Enlarge hint text to 11px at 55% opacity** — doubles discoverability of the only proactive guidance.
4. **Add `cursor: grab` to canvas on pointer-down** — 2-line CSS change, communicates draggability.
5. **Add ESC hint to root-level breadcrumb hint text** — the string at `LocationBreadcrumb.tsx:76` already exists, just append `· ESC за затваряне на панел`.
6. **Add a "Back to solar system" button in PlanetContextBar** — a `← Слънчева система` link that calls `clearCameraTarget()` and deselects the planet.
7. **Move dev toggles off-screen behind `~` key** — they are already in DebugOverlay which toggles with Backquote; the constellation toggle should join them.
8. **Add `title="Навигирай към [планета]"` to planet `↗` badges** — free tooltip, zero refactoring.
