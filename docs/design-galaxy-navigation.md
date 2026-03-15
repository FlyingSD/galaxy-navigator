# Galaxy View & Star Navigation — Visual Design Guide

> Scope: Galaxy-scale starfield, constellation overlays, star interaction, warp transitions, and navigation wayfinding. Does NOT cover planetary surfaces, country borders, or solar system internals.

> Reference apps: Stellarium Web, SpaceEngine, Universe Sandbox, Sky Guide (iOS), Google Sky, ESA Sky

---

## 1. Starfield Visual Quality

### 1.1 The Problem with "Random Noise"

86,000 points of equal visual weight look like static. The human eye needs **luminosity hierarchy** — a few anchor stars, a middle tier of recognizable stars, and a vast dust of faint points — to perceive depth and pattern.

### 1.2 Luminosity Classes (shader-driven)

The current shader (`star.vert.glsl`) already computes apparent magnitude from camera distance. The key improvements are in the **fragment shader** and **color pipeline**.

| Apparent Mag (from camera)   | Visual Role      | gl_PointSize | Fragment Treatment                                    |
| ---------------------------- | ---------------- | ------------ | ----------------------------------------------------- |
| < -1.0 (Sirius, Canopus)     | Anchor stars     | 40-65 px     | White-hot core + 4-spike diffraction + wide glow halo |
| -1.0 to 1.5 (Vega, Rigel)    | Navigation stars | 15-40 px     | Visible color + core + soft glow + 4-spike at top end |
| 1.5 to 3.5 (Polaris, Castor) | Pattern stars    | 5-15 px      | Tinted core + subtle glow, no spikes                  |
| 3.5 to 5.5                   | Fill stars       | 2-5 px       | Soft dot, faint color tint                            |
| > 5.5                        | Dust             | 0.8-2 px     | Sub-pixel dot, near-white                             |

**Current state is good** — the shader already has this tiering. Main gaps are color saturation at the faint end and twinkling.

### 1.3 Star Color Temperature

The current pipeline (B-V -> Ballesteros temperature -> CIE specrend) is physically accurate. Improvements:

**Increase saturation for bright stars, desaturate faint stars.** The current shader applies `mix(vec3(lum), finalColor, 1.7)` globally. Instead:

```glsl
// Saturation scales with brightness — faint stars look near-white,
// bright stars show vivid blue/orange/red
float satBoost = mix(0.8, 1.8, smoothstep(3.0, 15.0, vSize));
finalColor = mix(vec3(lum), finalColor, satBoost);
```

This matches real perception: naked-eye observers see color only in the brightest stars (Betelgeuse orange, Rigel blue-white, Antares red). Dim stars appear as neutral points.

**Color reference by spectral type:**

| Spectral Type    | B-V Range      | Target RGB (approximate) | Example Stars         |
| ---------------- | -------------- | ------------------------ | --------------------- |
| O (hot blue)     | -0.33 to -0.30 | `rgb(155, 176, 255)`     | Naos, Mintaka         |
| B (blue-white)   | -0.30 to -0.02 | `rgb(170, 191, 255)`     | Rigel, Spica          |
| A (white)        | -0.02 to 0.30  | `rgb(202, 215, 255)`     | Sirius, Vega          |
| F (yellow-white) | 0.30 to 0.58   | `rgb(248, 247, 255)`     | Procyon, Canopus      |
| G (yellow)       | 0.58 to 0.81   | `rgb(255, 244, 232)`     | Sun, Alpha Centauri A |
| K (orange)       | 0.81 to 1.40   | `rgb(255, 210, 161)`     | Arcturus, Aldebaran   |
| M (red)          | > 1.40         | `rgb(255, 187, 123)`     | Betelgeuse, Antares   |

### 1.4 Twinkling / Scintillation

Real scintillation is atmospheric — it should NOT apply in space. However, a very subtle luminosity variation adds life to the starfield without breaking immersion.

**Recommendation: shader-based gentle shimmer for small stars only.**

```glsl
// In fragment shader: subtle brightness variation for background stars
// Only affects stars below interactive threshold (faint fill/dust)
float isSmall = 1.0 - smoothstep(3.0, 8.0, vSize);
// Hash from gl_PointCoord and a time uniform — each star gets unique phase
float shimmer = 1.0 + sin(u_time * 1.5 + vStarHash * 6.283) * 0.08 * isSmall;
finalColor *= shimmer;
```

Key constraints:

- Shimmer amplitude: 5-10% max (not a disco)
- Only on stars below ~5 px (bright named stars should NOT twinkle — they are your anchors)
- Use a per-star hash (position-based) so each star has a unique phase
- Frequency: 1-2 Hz, sine wave — avoid sharp flicker
- Pass `u_time` uniform (already available via `clock.elapsedTime` in R3F)
- Pass a per-vertex hash attribute (compute once from position at geometry build time)

### 1.5 Depth Perception in 3D Starfield

The current design has stars at real 3D positions with distance-based apparent magnitude. This naturally creates parallax during flight. Additional depth cues:

1. **Fog-like distance fade.** Stars beyond ~150,000 units should fade to 0 opacity. This prevents the "wall of stars" effect at the boundary and creates a natural horizon.

```glsl
// In vertex shader, after computing rawSize:
float distFade = 1.0 - smoothstep(100000.0, 180000.0, dist);
rawSize *= distFade;
```

2. **Milky Way band.** The commented-out `<MilkyWayBackground />` should be restored as a very faint (opacity 0.08-0.12) equirectangular EXR/HDR texture on a large sphere. This provides the galaxy's structure as visual context. The starfield Points sit in front of it. Use a real NASA/ESA all-sky image (Gaia DR3 star density map or Mellinger optical survey).

3. **Subtle depth-of-field hint.** Stars farther than ~50,000 units can have their point size floored at 0.5 px, creating a uniform "dust" layer. Stars within 5,000 units get the full magnitude-to-size formula. This creates a visual near/far distinction.

### 1.6 Performance Notes

- All shimmer/color changes are in the existing shader — zero extra draw calls
- The `u_time` uniform is a single float, negligible cost
- Per-star hash is a vertex attribute, computed once at geometry build time
- Milky Way background is one fullscreen quad — minimal overhead if kept as a static texture (no animation)

---

## 2. Constellation Visualization

### 2.1 Line Style

The current implementation uses `LineBasicMaterial` with `color: 0x5588cc, opacity: 0.45`. This is functional but can be elevated.

**Color:** Shift from pure blue to a desaturated blue-grey: `rgb(100, 130, 170)` base, `opacity: 0.25-0.35`. Constellations should be subtle guides, not neon overlays. They fade into the background until you look for them — like star chart lines on a transparent overlay.

**Width:** `LineBasicMaterial` on WebGL has a hard limit of 1px on most GPUs (the `lineWidth` property is ignored). For thicker lines, two approaches:

1. **Instanced quads (recommended for quality).** Render each segment as a camera-facing quad with rounded endcaps. Width: 1.5-2.0 px screen-space. Slight glow at the edges via alpha falloff. This is what Stellarium Web uses.

2. **MeshLine / Line2 (drei).** drei's `<Line>` component uses `THREE.Line2` with `LineMaterial`, which supports width in pixels. Cost: ~2x more vertices than LineSegments but enables proper anti-aliased wide lines.

```tsx
// Using drei Line2 for variable-width constellation lines
import { Line } from '@react-three/drei';
// ...
<Line
  points={segmentPoints}
  color="rgb(100, 130, 170)"
  lineWidth={1.5}
  transparent
  opacity={0.3}
  depthTest={false}
/>;
```

**Animation:** Lines should fade in smoothly when `showConstellations` is toggled — animate opacity from 0 to target over 600ms. No harsh pop-in.

### 2.2 Constellation Areas (Subtle Shading)

Do NOT fill constellation areas with solid color — it clutters the view. Instead:

**Option A: No area shading (recommended).** Lines + labels are sufficient. This is what Stellarium Web does — clean and professional.

**Option B: Extremely subtle boundary tint.** If area shading is desired, render a transparent mesh for each constellation's convex hull on the sky sphere. Color: same blue as lines, opacity: 0.02-0.04. Only visible when directly looking at it. Appears as a barely perceptible "zone" — disappears the moment you stop looking for it.

This is low priority and high implementation cost (requires computing convex hulls for 25 constellations from HR star positions). Skip for now.

### 2.3 Label Placement and Style

Current: Billboard `<Text>` at constellation center, `color="#6688bb"`, `fillOpacity={0.4}`.

**Improvements:**

1. **Typography.** Use a clean sans-serif font. The default drei Text uses Troika (MSDF), which looks sharp. Consider loading a specific font file (Inter, Noto Sans) for consistent rendering.

2. **Case and sizing.** Constellation names in UPPERCASE or Title Case (cultural preference — "ORION" vs "Orion"). For Bulgarian: "ОРИОН" reads well uppercase. Font size should scale with the angular size of the constellation — Orion (large) gets a bigger label than Lyra (small).

3. **Opacity by distance to camera ray.** Labels directly in front of the camera should be brighter (opacity 0.5-0.6); labels at the periphery of the view should fade (opacity 0.15-0.2). This prevents the "label soup" problem where 25 labels compete for attention.

```glsl
// Or computed per-frame in JS:
const dotProduct = labelDirection.dot(cameraForward); // -1 to 1
const labelOpacity = THREE.MathUtils.lerp(0.12, 0.55, Math.max(0, dotProduct));
```

4. **Hover state.** When cursor is near a constellation label (within ~50px screen space), the label brightens to opacity 0.8 and the corresponding constellation lines brighten to opacity 0.6. This creates a "spotlight" effect that helps users discover which lines belong to which name.

5. **Connected lines highlight.** On constellation label hover, animate the lines for that constellation from their base opacity to 0.6 over 200ms, and fade back over 400ms on mouse-out. Other constellation lines dim slightly (opacity drops from 0.3 to 0.15) during highlight. This requires per-constellation line identification, which is already available in the segment data (keyed by abbreviation).

### 2.4 Cultural / Artistic Touches

For a polished feel, consider (Phase 6 / Polish):

- **Constellation art overlay.** Classic astronomical atlas illustrations (Urania's Mirror style) as transparent textures on sky-sphere patches. Opacity: 0.06-0.10. Toggle via UI. This is what Stellarium does with its "Constellation Art" layer.
- **Mythology snippets.** The project already has `stellarium-mythology.json`. Show a 1-2 sentence myth blurb when a constellation is focused (before entering detail view). Display in the existing UI panel style.

---

## 3. Star Interaction Design

### 3.1 Hover — The Targeting Reticle

The current implementation is solid: `StarInteraction.tsx` uses octree ray query (every 3rd frame), `StarTooltip.tsx` shows a spinning reticle that "locks on" then reveals info.

**Refinements:**

1. **Glow ring color should match star color.** The current reticle is always `rgba(140, 210, 255, 0.9)` (blue). Instead, tint the reticle to match the star's spectral color. A red giant gets a warm orange reticle; a hot blue star gets a cool blue reticle. The base color is already available from the B-V index.

2. **Size proportional to star brightness.** The reticle for Sirius should be noticeably larger than for a mag 4 star. Current code already scales the highlight sprite by distance — additionally scale by apparent magnitude. Bright stars = larger targeting circle = feels more important.

3. **Cursor change.** Already done (`pointer`). Consider a custom CSS cursor for extra polish: a subtle crosshair or a small dot cursor. Not critical.

4. **Haptic timing.** The current 1-second reticle focus animation is slightly long for frequent browsing. Consider:
   - Quick lock: 400ms for the reticle focus animation
   - Info reveal: starts at 300ms, fully visible at 500ms
   - This makes rapid scanning feel responsive while still having the cinematic targeting feel

### 3.2 Tooltip Content

Current tooltip shows: name, apparent magnitude, distance in light-years, constellation.

**Recommended tooltip layout:**

```
+--------------------------------------+
| Sirius                        m-1.5  |
| 8.6 sv.g. * Golyamo kuche           |
| A1V * 2.02 R_sun * 9940 K           |
| [planet icon] Klikni za izsledvane   |
+--------------------------------------+
```

**Fields:**

| Field                                       | Source                                                | Priority              |
| ------------------------------------------- | ----------------------------------------------------- | --------------------- |
| Name (Bulgarian if available, else catalog) | `star.name` / HR / HD                                 | Always show           |
| Apparent magnitude                          | `star.mag`                                            | Always show           |
| Distance (light-years)                      | `starDistanceLy()`                                    | Always show           |
| Constellation membership                    | `star.constellation`                                  | Show if available     |
| Spectral type (full)                        | `temperatureToSpectralFull()`                         | Show in expanded info |
| Radius (solar radii)                        | `estimateRadius()`                                    | Show in expanded info |
| Temperature (K)                             | `bvToTemperature()`                                   | Show in expanded info |
| "Has planets" badge                         | Check `HR_TO_SYSTEM` / `hdToSystem` / `hasExoplanets` | Always show if true   |

**"Has planets" badge:** A small colored dot or icon next to the star name. Color: emerald green (`#34d399`). Text: "ima ekzoplaneti" in the hint line. This is already partially implemented in the tooltip.

### 3.3 Click-to-Fly

Current: `flyToTarget()` sets a store target, `CameraController` picks it up and animates worldOffset.

**Feel improvements** are covered in Section 4 (Exoplanet System Entry). The click itself should have:

1. **Immediate visual feedback.** On click: reticle expands briefly (120ms scale-up to 1.3x, then settles), a subtle radial pulse emanates from the star. This signals "command accepted" before the warp begins.

2. **Sound design (future).** A soft "lock" confirmation tone on click. A building warp hum during flight. An arrival chime. (Requires audio implementation — mark as Phase 6.)

---

## 4. Exoplanet System Entry

### 4.1 Visual Cues: "This Star Has Planets"

Stars with known exoplanets need to be visually distinct at galaxy scale WITHOUT cluttering the starfield.

**Approach 1: Subtle ring indicator (recommended).**

Add a second Points pass (or sprite overlay) for the ~6000 exoplanet host stars. Each gets a tiny ring/halo:

- Ring color: `rgb(52, 211, 153)` (emerald) at opacity 0.15-0.25
- Ring size: 1.5x the star's point size
- Only visible when the star's apparent magnitude is bright enough to interact with (> 5 px point size)
- Do NOT show rings on mag 8+ stars — they are invisible anyway

```glsl
// In a separate exoplanet-indicator shader pass:
// Donut shape: transparent center, colored ring
float ring = smoothstep(0.25, 0.35, dist) * (1.0 - smoothstep(0.42, 0.50, dist));
gl_FragColor = vec4(0.2, 0.83, 0.6, ring * 0.2 * u_opacity);
```

Cost: one additional Points draw call with ~6000 vertices. The geometry can share position buffer with the main starfield (use a BufferAttribute flag for "hasExoplanets").

**Approach 2: Color shift.** Shift the star's color slightly toward green/teal if it has planets. Subtle and cheap but may conflict with accurate spectral colors. Not recommended as primary — accurate star color matters.

**Approach 3: On-hover only.** Show the "has planets" indicator only in the tooltip. Cheapest but provides no at-a-glance discovery. Use this as the minimum fallback.

**Recommendation:** Implement Approach 1 (ring indicator) behind a toggle (`showExoplanetIndicators` in store, default: true). This lets users scan the sky for explorable systems.

### 4.2 The Warp Flight

The transition from galaxy view to star system detail is the app's signature moment. Current implementation: CSS scale+blur+fade on canvas wrapper. This can be made more cinematic.

**Three-phase flight:**

#### Phase 1: Alignment (0.4-0.6s)

- Camera rotates to face the target star
- Stars in the forward cone brighten slightly (anticipation)
- UI elements fade out (POI panel, tooltip)
- The target star's reticle pulses and locks

#### Phase 2: Warp (1.5-2.5s, distance-dependent)

- Camera accelerates along worldOffset toward the star
- **Star streaking:** Stars in the periphery stretch into lines radiating from the center of the screen. This is the classic "warp speed" effect.
  - Implementation: In the vertex shader, detect stars whose screen-space angle from camera forward is > 15 degrees. Stretch their point into a line in the direction of camera motion. Length proportional to `flightState.intensity` (already tracked in `floatingOrigin.ts`).

```glsl
// Warp streak in vertex shader:
uniform float u_warpIntensity; // 0.0 = normal, 1.0 = full warp
uniform vec3 u_warpDirection;  // camera forward in world space

// Offset position along warp direction for streak effect
vec3 streakOffset = u_warpDirection * u_warpIntensity * 0.3;
vec4 mvPosition = modelViewMatrix * vec4(position + streakOffset, 1.0);

// Stretch point size in warp direction (anisotropic)
// This requires switching from gl_PointSize to a quad mesh for proper stretching
// Simpler alternative: just increase gl_PointSize during warp
float warpSizeBoost = 1.0 + u_warpIntensity * 3.0;
gl_PointSize = rawSize * warpSizeBoost;
```

- **Simpler alternative (CSS-based, current approach):** Apply a radial blur filter to the canvas. Center the blur on the target star's screen position. Increase blur radius as speed increases. This is cheaper and still effective.

- **Tunnel effect:** A subtle blue-shifted vignette at the screen edges during warp. Color: `rgba(80, 140, 255, 0.1)` building to `rgba(80, 140, 255, 0.25)` at peak speed. CSS radial gradient overlay, animated.

- **Speed lines (2D overlay).** As an alternative to 3D star stretching: render 40-60 thin white lines in a CSS/SVG overlay, radiating from the screen center. Opacity and length scale with warp intensity. Cheap, effective, easy to implement. Fades in at warp start, fades out on arrival.

#### Phase 3: Arrival (0.5-0.8s)

- Camera decelerates
- Warp effects fade out
- The star system fades in (scene swap: `swapToStarSystem`)
- Stars resume normal rendering
- A brief "flash" or bloom at the moment of arrival (CSS: white overlay at opacity 0.15, fades over 400ms)
- The star system's primary star is centered and glowing
- UI elements fade back in (system name, back button)

### 4.3 What You See on Arrival

After the warp, the scene swaps to `StarDetail`. The galaxy starfield continues rendering in the background (`SpaceBackdrop`) with viewpoint-shifted positions. The user should see:

1. The host star, centered and prominently glowing, with its spectral color clearly visible
2. Planets orbiting (if any) — the `StarDetail` scene handles this
3. The galaxy starfield behind, shifted to the new viewpoint (constellations slightly deformed for nearby systems, preserved for distant ones)
4. A label: system name, distance from Sun, planet count
5. A "back" button or gesture to return to galaxy view

---

## 5. Navigation Wayfinding

### 5.1 The "Lost in Space" Problem

3D space has no up/down, no landmarks, no edges. Users who fly away from the Sun and rotate lose all sense of position. Every 3D space app must solve this.

### 5.2 Sun Beacon (already implemented)

`SunBeacon.tsx` shows a pulsing yellow-gold sprite at the origin when the camera is > 250 units away. This is the most important wayfinding element.

**Enhancements:**

1. **Distance label.** Show the distance from the camera to the Sun below the beacon label. Update every 0.5s (not every frame). Format: "12,450 sv.g." for far distances, "8.6 sv.g." for near.

2. **Direction indicator when off-screen.** When the Sun is behind the camera (not visible), show a small arrow at the screen edge pointing toward it. Color: gold, semi-transparent. This is critical — users should always know which way "home" is.

```tsx
// Edge indicator: project Sun position to NDC, if outside [-1,1] range,
// clamp to screen edge and show directional arrow
const sunNDC = sunWorldPos.clone().project(camera);
if (Math.abs(sunNDC.x) > 1 || Math.abs(sunNDC.y) > 1 || sunNDC.z > 1) {
  // Clamp to screen edge, show arrow SVG pointing toward Sun
  const angle = Math.atan2(sunNDC.y, sunNDC.x);
  // Render arrow at edge, rotated by `angle`
}
```

3. **Brightness scales with distance.** Already implemented via screen-constant sizing. The beacon should never be invisible from any reachable distance.

### 5.3 Breadcrumb Trail

When flying between stars, show a faint dotted line from the Sun to the current position. This gives the user a "path home" and spatial context.

- Render as a `THREE.Line` or dashed line from origin to `worldOffset`
- Color: `rgba(255, 220, 100, 0.08)` — barely visible, just a hint
- Dashed: `LineDashedMaterial` with `dashSize: 50, gapSize: 30`
- Only show when distance > 500 units
- Fades in/out smoothly

**Cost:** One line with 2 vertices. Negligible.

### 5.4 Compass / Galactic Coordinates HUD

A small HUD element in the corner showing orientation:

```
+---------------------------+
|  [N]                      |   ← Galactic North Pole indicator
|   |                       |
|  [E]--+--[W]             |   ← Galactic longitude
|   |                       |
|  [S]                      |
+---------------------------+
|  Distance: 142 sv.g.      |
|  Galactic: l=245 b=+12    |
+---------------------------+
```

Implementation: An HTML overlay div (not 3D). Updates every 10 frames. Shows:

- Distance from Sun (light-years)
- Galactic coordinates (longitude/latitude) derived from `worldOffset`
- A small compass rose showing galactic north/south

This is lower priority than the Sun beacon and edge arrow but adds professionalism.

### 5.5 "Home" Button

A prominent UI button that immediately triggers `flyToTarget({ position: [0, 5, 20], label: "Sluntse" })`. Always visible in the UI chrome. Already partially implemented via `SunBeacon` click and `POIPanel` Sun entry.

**Recommended:** Add a small, always-visible icon button in the top-left or bottom-left corner. Icon: a simple sun/home symbol. On hover: "Back to Solar System" tooltip.

### 5.6 Zoom Level Indicator

A vertical bar or text indicator showing the current scale:

```
GALAXY      ||||||||....  ← you are here
STAR AREA   ............
SOLAR SYS   ............
SURFACE     ............
```

Or simply text: "Galaxy View - 12,450 sv.g. from Sun"

This helps users understand WHERE they are in the zoom hierarchy and whether they can zoom further.

### 5.7 POI Panel Improvements (already implemented)

The `POIPanel.tsx` is already a strong navigation tool with tabs for constellations, stars, systems, and planets. Enhancements:

1. **"Nearby" context.** When far from the Sun, add a "Nearby Stars" filter that shows the 10 closest stars to the current camera position (not just close to the Sun). Uses octree query from `worldOffset`.

2. **Recently visited.** Track the last 5 visited systems in the store. Show as a "Recent" section at the top of the panel.

3. **Bookmark system.** Let users mark favorite stars/systems. Persisted to localStorage.

---

## 6. Scale Transitions

### 6.1 The Scale Problem

The app spans 6 orders of magnitude: galaxy at 200,000 units down to planet surface at 2 units. The challenge is making each transition feel continuous, not like a "level load."

### 6.2 Dynamic Near/Far Planes

Already specified in CLAUDE.md:

```
Galaxy:       near=10,    far=200000
Solar System: near=0.1,   far=1000
Surface:      near=0.001, far=100
```

**Transition:** Lerp `near` and `far` during flight animations based on distance to target. Use exponential interpolation (linear interpolation of log values) to prevent precision issues.

```ts
// In useFrame during flight:
const t = flightProgress; // 0 to 1
const logNear = THREE.MathUtils.lerp(Math.log(startNear), Math.log(endNear), t);
const logFar = THREE.MathUtils.lerp(Math.log(startFar), Math.log(endFar), t);
camera.near = Math.exp(logNear);
camera.far = Math.exp(logFar);
camera.updateProjectionMatrix();
```

### 6.3 Visual Cues During Zoom-In

As the user flies toward a star system:

1. **Stars spread apart.** Natural consequence of 3D positions + parallax. Nearby stars shift dramatically; distant stars are stable. This is already working.

2. **Labels appear/disappear.** Star labels that were too close together at galaxy scale spread out and become readable. Labels for far-away stars fade as they leave the frustum.

3. **Target star grows.** The target star's point size increases naturally via the magnitude/distance formula. When the point exceeds ~50 px, the scene swap to StarDetail triggers, replacing the point with a rendered 3D star.

4. **Constellation lines fade.** As the user moves far from the Sun, constellation lines become less relevant (they are Earth-centric patterns). Fade opacity proportional to `1 - (distance / 50000)`. At > 50,000 units from origin, constellations are invisible.

5. **Background Milky Way texture shifts.** If the Milky Way background is a sphere centered on the camera, it always looks correct. The key insight: the Milky Way band should remain as a contextual reference at all zoom levels. It only disappears when entering a star system detail view (replaced by the viewpoint-shifted starfield).

### 6.4 Zoom-Out: Returning to Galaxy

When exiting a star system (back to galaxy view):

1. **Reverse warp.** Brief pull-back effect (0.5s), star streaks radiate inward, then the galaxy view resumes at the saved camera position.

2. **Constellation lines and labels fade back in** as the camera position returns to the saved galaxy position (already handled by `restoreGalaxyCamera`).

3. **The star just visited should glow briefly** (2-3s) with a subtle pulse, marking "you were here." This helps re-orient after the transition.

### 6.5 Continuous Zoom (scroll wheel)

Current implementation: scroll = fly forward/backward (adaptive speed). This is the primary exploration mode.

**Speed curve:** Logarithmic. Moving 10x further from the Sun should require roughly the same scroll effort as the previous 10x. This prevents "I scrolled for 30 seconds and barely moved" at galaxy scale, and "I overshot and crashed into the star" at close range.

```ts
// Adaptive speed: faster when far from everything, slower when near a star
const distToNearest = octree.queryNearest(worldOffset, 1)[0]?.distance ?? Infinity;
const baseSpeed = Math.max(10, distToNearest * 0.1);
const scrollSpeed = baseSpeed * scrollDelta;
```

---

## 7. Visual Hierarchy at Galaxy Scale

### 7.1 Layer Stack (back to front)

The rendering order determines what stands out. Correct layering:

```
Layer 0 (farthest):  Black void / CSS background
Layer 1:             Milky Way EXR panorama (opacity 0.08-0.12)
Layer 2:             Dust-tier stars (mag > 5.5, size < 2px)
Layer 3:             Fill stars (mag 3.5-5.5, size 2-5px)
Layer 4:             Pattern stars (mag 1.5-3.5, size 5-15px)
Layer 5:             Constellation lines (opacity 0.25-0.35)
Layer 6:             Navigation stars (mag < 1.5, size 15-65px, with diffraction)
Layer 7:             Exoplanet ring indicators
Layer 8:             Star labels (Billboard text)
Layer 9:             Constellation labels
Layer 10:            Sun beacon
Layer 11:            Hover reticle + tooltip
Layer 12:            UI overlays (POI panel, HUD, buttons)
```

The current code uses `renderOrder` for some of these but relies on `depthTest: false` for most. This is correct for an additive-blended star scene.

### 7.2 What Stands Out (Importance Ranking)

When the user first sees the galaxy view, their eye should be drawn to:

1. **The Milky Way band** — provides spatial structure and "wow" factor
2. **Bright anchor stars** — Sirius, Canopus, Vega — with visible diffraction spikes and color
3. **Constellation patterns** — subtle blue lines connecting the dots, with labels
4. **The Sun beacon** — gold marker at the origin, always findable
5. **Exoplanet indicators** — subtle green rings on explorable stars
6. **Faint background stars** — the "depth" layer, thousands of tiny dots

### 7.3 Contrast Management

The number one mistake in 3D star renderers is insufficient contrast. Everything ends up the same brightness and the scene looks flat.

**Rules:**

- Sirius should be **30x** visually brighter than a mag 4 star (already handled by the exponential size formula)
- Constellation lines should be dimmer than any interactive star (max opacity 0.35)
- Labels should be dimmer than the stars they name (max opacity 0.55)
- The Milky Way background should be dimmer than any individual star point
- The sky background should be pure black `rgb(0, 0, 0)` — not dark blue, not dark grey. Pure black. This maximizes dynamic range for star rendering.

### 7.4 Additive Blending Notes

All star/constellation rendering uses `THREE.AdditiveBlending` with `depthTest: false`. This is correct — additive blending creates natural "glow" where bright objects overlap, and the depthTest bypass prevents Z-fighting in the starfield.

**Caveat:** Additive blending means white stars on a white background = blown out. Always keep the background pure black. Never add a sky gradient or ambient light to the galaxy scene.

---

## 8. Implementation Priority

Ordered by visual impact per effort:

| Priority | Feature                                                    | Effort | Files Affected                                           |
| -------- | ---------------------------------------------------------- | ------ | -------------------------------------------------------- |
| 1        | Restore Milky Way background (EXR panorama, low opacity)   | Small  | `MilkyWayBackground.tsx`, `SpaceBackdrop.tsx`            |
| 2        | Constellation line hover highlight (brighten on mouseover) | Medium | `ConstellationLines.tsx`, `ConstellationLabels.tsx`      |
| 3        | Star color saturation scaling (bright=vivid, dim=neutral)  | Small  | `star.frag.glsl`                                         |
| 4        | Sun beacon off-screen edge arrow                           | Medium | `SunBeacon.tsx` or new `SunEdgeIndicator.tsx`            |
| 5        | Exoplanet ring indicators on host stars                    | Medium | New shader pass in `Starfield.tsx` or separate component |
| 6        | Tooltip timing adjustment (400ms lock, 300ms info reveal)  | Small  | `StarTooltip.tsx`                                        |
| 7        | Gentle shimmer for faint stars                             | Small  | `star.vert.glsl`, `star.frag.glsl`, `Starfield.tsx`      |
| 8        | Warp star streaking effect (during flight)                 | Large  | `star.vert.glsl` + `CameraController.tsx`                |
| 9        | Distance-based constellation line fade                     | Small  | `ConstellationLines.tsx`                                 |
| 10       | Compass/coordinates HUD                                    | Medium | New `GalaxyHUD.tsx`                                      |
| 11       | Label opacity by view angle                                | Small  | `ConstellationLabels.tsx`, `StarLabels.tsx`              |
| 12       | Breadcrumb trail to Sun                                    | Small  | New component, one `THREE.Line`                          |
| 13       | Speed lines overlay during warp                            | Medium | CSS/SVG overlay                                          |
| 14       | Dynamic near/far plane lerp                                | Small  | `CameraController.tsx`                                   |
| 15       | Recently visited systems in POI panel                      | Small  | `useAppStore.ts`, `POIPanel.tsx`                         |

---

## 9. Color Palette Reference

Consistent colors across the galaxy view:

| Element                     | Color                 | Opacity   | Notes                               |
| --------------------------- | --------------------- | --------- | ----------------------------------- |
| Sky background              | `#000000`             | 1.0       | Pure black, always                  |
| Milky Way texture           | warm white            | 0.08-0.12 | ESA/Gaia panorama                   |
| Constellation lines         | `rgb(100, 130, 170)`  | 0.25-0.35 | Desaturated blue-grey               |
| Constellation lines (hover) | `rgb(120, 160, 210)`  | 0.55-0.65 | Brighter on hover                   |
| Constellation labels        | `rgb(100, 130, 170)`  | 0.30-0.55 | Matches lines, varies by view angle |
| Star labels                 | `rgb(180, 200, 220)`  | 0.50-0.65 | Neutral cool white                  |
| Sun beacon                  | `rgb(255, 220, 60)`   | 0.85      | Warm gold                           |
| Sun beacon label            | `rgb(255, 215, 0)`    | 0.85      | Gold                                |
| Exoplanet indicator         | `rgb(52, 211, 153)`   | 0.15-0.25 | Emerald green ring                  |
| Hover reticle               | Matches star color    | 0.7-0.9   | Tinted by spectral type             |
| Tooltip background          | `rgba(0, 0, 0, 0.80)` | —         | With `backdrop-blur`                |
| Tooltip text                | `rgb(255, 255, 255)`  | 0.90      | Primary info                        |
| Tooltip secondary           | `rgb(255, 255, 255)`  | 0.30-0.40 | Distance, magnitude                 |
| "Has planets" badge         | `rgb(52, 211, 153)`   | 0.70      | In tooltip                          |
| Warp vignette               | `rgb(80, 140, 255)`   | 0.10-0.25 | Blue shift at edges                 |
| Breadcrumb trail            | `rgb(255, 220, 100)`  | 0.08      | Dashed line to Sun                  |

---

## 10. Shader Modification Summary

### star.vert.glsl — Additions

```glsl
// New uniforms
uniform float u_time;

// New attributes
attribute float starHash; // pre-computed per-star hash for shimmer phase

// New varyings
varying float vStarHash;

// In main():
vStarHash = starHash;
```

### star.frag.glsl — Modifications

```glsl
// New uniform
uniform float u_time;

// New varying
varying float vStarHash;

// Replace fixed saturation boost with brightness-scaled:
float lum = dot(finalColor, vec3(0.299, 0.587, 0.114));
float satBoost = mix(0.8, 1.8, smoothstep(3.0, 15.0, vSize));
finalColor = mix(vec3(lum), finalColor, satBoost);

// Add shimmer for faint stars:
float isSmall = 1.0 - smoothstep(3.0, 8.0, vSize);
float shimmer = 1.0 + sin(u_time * 1.5 + vStarHash * 6.283) * 0.08 * isSmall;
finalColor *= shimmer;
```

### New: exoplanet-indicator shader (separate Points pass)

A minimal shader that renders a donut/ring shape for exoplanet host stars only. Shares position data with the main starfield. Additive blending, emerald green, very low opacity.

---

## 11. Accessibility Notes

- Star colors should not be the ONLY way to distinguish types — size and label text provide redundant information
- Tooltip text should be at least 11px for readability
- The Sun beacon and edge arrow should work for colorblind users (gold on black has sufficient contrast for all types)
- Constellation lines at 0.25 opacity may be too faint for some displays — consider a "brightness" slider in settings
- Keyboard navigation: Tab through constellation labels, Enter to fly-to. Escape to cancel flight.

---

## 12. Performance Budget

| Component                    | Draw Calls          | Vertices    | GPU Cost                         |
| ---------------------------- | ------------------- | ----------- | -------------------------------- |
| Starfield Points             | 1                   | 86,000      | Low (single draw, simple shader) |
| Exoplanet indicators         | 1                   | ~6,000      | Very low                         |
| Constellation lines          | 1                   | ~600        | Negligible                       |
| Milky Way background         | 1 (fullscreen quad) | 4           | Low (one texture sample)         |
| Star labels (Billboard Text) | ~21                 | ~21 quads   | Low (MSDF text)                  |
| Constellation labels         | ~25                 | ~25 quads   | Low                              |
| Sun beacon                   | 1                   | 1 sprite    | Negligible                       |
| Hover sprite                 | 1                   | 1 sprite    | Negligible                       |
| **Total**                    | **~52**             | **~92,700** | **Well within budget**           |

All shimmer, color, and interaction changes are shader-uniform or attribute-driven — zero additional draw calls.

Target: 60 FPS on integrated GPU (Intel UHD 620+) at `dpr={1}`, `antialias: false`.
