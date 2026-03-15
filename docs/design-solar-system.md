# Solar System View -- Visual Design Guide

This document specifies the visual design for the Solar System view (zoom levels 2-4). Every recommendation is scoped to Three.js / React Three Fiber with the project's existing Bloom post-processing pipeline (`@react-three/postprocessing`). All colors are given as hex; all sizes are in scene units unless stated otherwise.

---

## 1. First Impression -- What the User Sees on Load

### Camera Position & Angle

The opening shot should feel like arriving at the solar system from above and to the side -- not a flat top-down diagram.

| Parameter       | Value          | Rationale                                                                                                                       |
| --------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Camera position | `[60, 35, 80]` | Slightly above the ecliptic plane (~22 deg elevation), offset to the right. Puts Sun left-of-center with inner planets visible. |
| Camera target   | `[5, 0, 0]`    | Slightly offset from Sun center so the composition is not dead-center.                                                          |
| FOV             | `55`           | Narrower than 60 -- compresses depth, makes distant planets feel closer. Feels more cinematic.                                  |
| Near/Far        | `0.01 / 1000`  | Covers full solar system without Z-fighting.                                                                                    |

### What Is in Frame

At the default zoom, the camera should frame Mercury through Jupiter comfortably, with Saturn partially visible at the edge. This creates a natural invitation to scroll/zoom outward.

**Composition targets:**

- Sun dominates the left third of the screen -- large, glowing, unmissable.
- 3-4 inner planet orbits are fully visible as gentle arcs.
- Earth should be identifiable by its blue glow within 2 seconds of looking.
- Saturn's rings should peek in from the right edge -- a visual hook to explore further.

### Entry Animation

On first load, the camera should ease in from a slightly farther position over 2.5 seconds:

- Start position: `[90, 50, 120]` (farther, higher)
- End position: `[60, 35, 80]` (final resting)
- Easing: cubic-out (`t => 1 - Math.pow(1 - t, 3)`)
- During the ease, orbit rings fade in from `opacity: 0` to their resting opacity over the first 1.5 seconds.

This prevents the jarring "everything pops in at once" feeling of current state.

---

## 2. Planet Visual Hierarchy -- Standing Out from Background Stars

### The Core Problem

Background stars are rendered as `THREE.Points` with apparent-magnitude sizing. Planets must read as **fundamentally different objects** -- solid, three-dimensional, lit by the Sun. Three techniques stack to achieve this:

### Technique A: Atmosphere Glow (Fresnel Rim)

Every planet gets a Fresnel rim glow rendered as a slightly-oversized BackSide sphere with additive blending. This is the single most important visual differentiator.

**Shader uniforms per planet:**

| Planet  | `glowColor` | `intensity` | `power` | `scale` (relative to planet radius) |
| ------- | ----------- | ----------- | ------- | ----------------------------------- |
| Mercury | `#9999bb`   | `0.35`      | `5.0`   | `1.15`                              |
| Venus   | `#f0c060`   | `0.7`       | `3.5`   | `1.25`                              |
| Earth   | `#4499ff`   | `0.85`      | `3.0`   | `1.30`                              |
| Mars    | `#dd6633`   | `0.55`      | `4.0`   | `1.20`                              |
| Jupiter | `#ddaa55`   | `0.6`       | `3.5`   | `1.18`                              |
| Saturn  | `#eedd88`   | `0.5`       | `3.5`   | `1.15`                              |
| Uranus  | `#55ccdd`   | `0.65`      | `3.5`   | `1.25`                              |
| Neptune | `#3366cc`   | `0.7`       | `3.0`   | `1.28`                              |

The current atmosphere shader is correct in approach (BackSide, additive blending, Fresnel dot product). Adjustments needed:

- Increase atmosphere sphere scale from `1.0x` to the values above (currently atmosphere mesh uses `data.radius`, should use `data.radius * scale`).
- Output alpha should be `fresnel * intensity` not `fresnel * 0.6` -- per-planet control is essential.

### Technique B: Emissive Edge Highlight

On the dark side of each planet (away from Sun), add a subtle emissive rim to prevent the planet from disappearing into the black background. This simulates reflected light from space and keeps the planet's silhouette readable.

**Implementation:** In the planet `MeshStandardMaterial`:

```
emissive: <planet atmosphere color>
emissiveIntensity: 0.06  (current 0.08 is good, slightly reduce)
```

Additionally, add a second very faint point light at `[0, 0, -50]` with:

```
color: #1a1a2e
intensity: 3
distance: 200
decay: 2
```

This "fill light" prevents pure-black hemispheres on all planets simultaneously.

### Technique C: Billboard Sprite Halo (Distance Fallback)

When a planet is far enough that its mesh is smaller than ~12px on screen, replace/overlay it with a soft radial gradient sprite. This ensures planets remain visible and distinct at any zoom level.

**Sprite specification:**

- Texture: 64x64 radial gradient, white center fading to transparent at edges.
- Color: tinted to the planet's atmosphere color via `sprite.material.color`.
- Scale: `max(planetScreenPx, 12px)` equivalent in world units.
- Blending: `AdditiveBlending` at opacity `0.7`.
- Transition: cross-fade between mesh and sprite over the 8-16px screen-size range.

The current `MIN_SCREEN_PX = 8` scaling approach is a good start. Replace the uniform scale-up with a sprite overlay for a cleaner look.

### Planet Material Settings

| Planet  | `roughness` | `metalness` | Notes                                |
| ------- | ----------- | ----------- | ------------------------------------ |
| Mercury | `0.9`       | `0.15`      | Rocky, cratered, slightly reflective |
| Venus   | `0.6`       | `0.0`       | Cloudy, diffuse scattering           |
| Earth   | `0.5`       | `0.1`       | Ocean specular highlights            |
| Mars    | `0.85`      | `0.05`      | Dusty, matte                         |
| Jupiter | `0.7`       | `0.0`       | Gas, no specular                     |
| Saturn  | `0.7`       | `0.0`       | Gas, no specular                     |
| Uranus  | `0.4`       | `0.0`       | Ice, slightly glossy                 |
| Neptune | `0.4`       | `0.0`       | Ice, slightly glossy                 |

---

## 3. Orbit Ring Design

### Current Problem

Orbit rings are `LineBasicMaterial` with flat opacity `0.18` and 1px width. They look like debug wireframes.

### Target Design

Orbits should feel like **ghostly paths etched in space** -- visible enough to convey structure, subtle enough to not compete with planets.

### Line Style

Use `THREE.Line2` (from `three/examples/jsm/lines/Line2`) with `LineMaterial` for width control. Fallback to `LineBasicMaterial` if GPU budget is tight, but `Line2` gives anti-aliased width which is transformative.

| Property   | Value                                                                                  |
| ---------- | -------------------------------------------------------------------------------------- |
| Line width | `1.2px` (screen-space, via `LineMaterial.linewidth`)                                   |
| Resolution | `128` segments per orbit (current value, good)                                         |
| Dashing    | No dashing for main 8 planets. Dashed for dwarf planets: `dashSize: 0.8, gapSize: 0.4` |

### Color & Opacity Per Orbit

Each orbit ring should be tinted to its planet's identity color but desaturated and low-opacity. The inner orbits (closer to Sun, more illuminated) should be slightly brighter.

| Planet  | Orbit Color | Base Opacity | Glow   |
| ------- | ----------- | ------------ | ------ |
| Mercury | `#8888aa`   | `0.12`       | none   |
| Venus   | `#b8a878`   | `0.14`       | none   |
| Earth   | `#5588aa`   | `0.18`       | subtle |
| Mars    | `#aa6644`   | `0.15`       | none   |
| Jupiter | `#aa8844`   | `0.13`       | none   |
| Saturn  | `#bbaa66`   | `0.11`       | none   |
| Uranus  | `#5599aa`   | `0.08`       | none   |
| Neptune | `#445588`   | `0.06`       | none   |

The outer orbits (Uranus, Neptune) should be the faintest -- they are far from the Sun and visually less important at overview zoom.

### Gradient Opacity Along the Orbit

To add dynamism without GPU cost, vary the per-vertex alpha along the orbit:

- **Near the planet's current position:** opacity at `1.5x base` over a 30-degree arc.
- **Opposite side from planet:** opacity at `0.6x base`.
- Update the bright spot each frame by passing the planet's current orbital angle to a vertex attribute or uniform.

Implementation: Use a `ShaderMaterial` with a `u_planetAngle` uniform. In the vertex shader, compute the angular distance from the current vertex to `u_planetAngle` and modulate alpha:

```glsl
float angleDist = abs(mod(vertexAngle - u_planetAngle + PI, TWO_PI) - PI);
float glow = 1.0 - smoothstep(0.0, 0.6, angleDist); // 0.6 rad = ~34 degrees
float alpha = baseOpacity * (1.0 + glow * 0.5);
```

### Orbital Direction Indicators

Do NOT add arrow indicators. They add visual noise and break immersion. The planets themselves, visibly moving along their paths, communicate direction. If direction must be shown (e.g., educational mode), use 2-3 small chevron sprites (`>`) spaced along the orbit at 120-degree intervals, opacity `0.15`, size `0.3` scene units. But default should be off.

---

## 4. Label Design at Different Zoom Levels

### Zoom Level Definitions (camera distance from Sun)

| Distance | Level    | What's Visible                                                   |
| -------- | -------- | ---------------------------------------------------------------- |
| `> 200`  | Overview | Planet names only, large font                                    |
| `80-200` | System   | Planet names + distance annotations                              |
| `20-80`  | Region   | Focused planet name larger, neighbors smaller, moon names appear |
| `5-20`   | Approach | Target planet name + all its moon names                          |
| `< 5`    | Surface  | Planet name hidden, moon names + surface labels                  |

### Planet Name Labels

**Style: Floating text, NOT glass panels.** Glass panels (frosted rectangles) look good in screenshots but create visual clutter in an interactive 3D scene with 8+ labels. Clean floating text with a subtle shadow is the professional choice (NASA Eyes, SpaceEngine, and Solar System Scope all use this).

**Typography specification:**

| Zoom Level      | Font Size (drei `<Text>`)         | Color                          | Opacity       | Outline                                     |
| --------------- | --------------------------------- | ------------------------------ | ------------- | ------------------------------------------- |
| Overview (>200) | `2.5` (all planets equal)         | `#c8d8e8`                      | `0.7`         | `outlineWidth: 0.04, outlineColor: #000000` |
| System (80-200) | `2.0` base, selected planet `3.0` | `#ddeeff` / `#88ccff` selected | `0.85`        | same                                        |
| Region (20-80)  | focused `4.0`, others `1.5`       | `#ffffff` / `#667788` others   | `1.0` / `0.5` | `outlineWidth: 0.06`                        |
| Approach (5-20) | target `5.0`, hide others         | `#ffffff`                      | `1.0`         | `outlineWidth: 0.08`                        |

**Label positioning:**

- `y = planetRadius * 1.6 + 1.0` (current `1.8 + 1.5` is too high for small planets, too low for Jupiter).
- Use Billboard (`<Billboard follow>`), which is already in place.
- Labels should NOT scale with distance below a minimum screen size of 14px -- use the drei `<Text>` `maxWidth` and dynamic `fontSize` based on camera distance.

### Distance Annotations

Show "XX млн. км" below the planet name when zoom is in the System range (80-200 distance). Use a second `<Text>` element:

```
fontSize: 1.2
color: #667788
opacity: 0.5
position: y = planetRadius * 1.6 - 0.5
```

### Moon Labels

Moon names appear at Region zoom (20-80) for the focused planet only. Use:

```
fontSize: 0.8
color: #99aabb
opacity: 0.6
outlineWidth: 0.02
```

Hidden by default. Fade in when camera is within `30` units of the parent planet. Fade out when beyond `50` units.

### Label Fade Transitions

All label transitions should use smooth opacity interpolation over 0.5 seconds (not instant show/hide). Track target opacity in a ref per label and lerp toward it each frame:

```
currentOpacity += (targetOpacity - currentOpacity) * Math.min(1, dt * 4);
```

---

## 5. Sun Visual Treatment

### Current State

The Sun has a procedural plasma shader (good) with limb darkening, chromosphere reddening, and HDR boost feeding into Bloom. Two point lights provide illumination.

### Target Improvements

#### A. Corona Layers

Add 2 concentric transparent corona shells outside the Sun mesh:

**Inner Corona:**
| Property | Value |
|----------|-------|
| Geometry | `SphereGeometry(SUN_RADIUS * 1.8, 32, 32)` |
| Material | `ShaderMaterial`, BackSide, AdditiveBlending |
| Color | `#ffcc44` at center, `#ff6600` at edge |
| Opacity | `0.15` base, modulated by Fresnel |
| Animation | Slow pulsation: `intensity * (1.0 + sin(time * 0.3) * 0.08)` |

**Outer Corona:**
| Property | Value |
|----------|-------|
| Geometry | `SphereGeometry(SUN_RADIUS * 3.5, 24, 24)` |
| Material | `ShaderMaterial`, BackSide, AdditiveBlending |
| Color | `#ff8833` fading to transparent |
| Opacity | `0.04` -- barely visible, felt more than seen |
| Purpose | Ensures Bloom has something to catch, creating the extended glow halo |

#### B. Lens Flare Effect (Sprite-based, not post-processing)

Add 3-4 small additive sprites between the Sun and camera to simulate optical artifacts:

| Sprite     | Size               | Color     | Opacity | Offset from Sun center |
| ---------- | ------------------ | --------- | ------- | ---------------------- |
| Core flare | `SUN_RADIUS * 0.5` | `#ffffff` | `0.8`   | `0`                    |
| Ring 1     | `SUN_RADIUS * 2.0` | `#ffdd88` | `0.12`  | `0`                    |
| Ring 2     | `SUN_RADIUS * 4.0` | `#ffaa44` | `0.04`  | `0`                    |

These sprites are simple `SpriteMaterial` with a radial gradient texture (32x32 is sufficient). They stack with the Bloom pass to create a convincing solar glow without any new post-processing passes.

#### C. Light Configuration

Replace the current dual point-light setup with a more physically-motivated configuration:

| Light              | Color     | Intensity | Distance | Decay |
| ------------------ | --------- | --------- | -------- | ----- |
| Primary (sunlight) | `#fff5e0` | `180`     | `300`    | `1.5` |
| Warm fill (close)  | `#ff9944` | `30`      | `40`     | `2.0` |
| Ambient            | `#0a0a14` | `0.15`    | --       | --    |

The primary light color `#fff5e0` is warm white -- not orange. Real sunlight is nearly white; the orange cast comes from atmosphere scattering on Earth. In space, sunlight should read as bright warm-white.

#### D. Bloom Interaction

The Sun's shader already outputs HDR values (`col *= 2.0`). The current Bloom settings are:

```
intensity: 1.5, luminanceThreshold: 0.6, luminanceSmoothing: 0.3, mipmapBlur: true
```

Recommended adjustment:

```
intensity: 1.2          (reduce slightly -- current 1.5 over-blooms planet atmospheres)
luminanceThreshold: 0.7  (raise -- only the Sun and bright atmosphere edges should bloom)
luminanceSmoothing: 0.4  (slightly wider falloff for a softer glow)
radius: 0.5             (add explicit radius for wider bloom spread)
mipmapBlur: true        (keep -- GPU efficient)
```

This ensures the Sun dominates the bloom while planet atmospheres get only a subtle halo.

---

## 6. Asteroid Belt & Kuiper Belt Visualization

### Design Philosophy

Belts should be **ambient texture** -- felt as regions of density, not individually trackable particles. Think "dusty ring" not "swarm of rocks."

### Asteroid Belt (2.1 - 3.3 AU visual)

| Property            | Value                                                                                                                                                                                        |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Particle count      | `2000` (current value, good)                                                                                                                                                                 |
| Geometry            | `THREE.Points` with `THREE.BufferGeometry`                                                                                                                                                   |
| Point size          | `0.08 - 0.25` (random per particle, via attribute)                                                                                                                                           |
| Color               | `#8a7b6a` base with per-particle variation `+/- 15%` in RGB                                                                                                                                  |
| Opacity             | `0.25` (entire system)                                                                                                                                                                       |
| Blending            | `NormalBlending` (NOT additive -- they are rocks, not light sources)                                                                                                                         |
| Distribution        | Gaussian cross-section: most particles near the ecliptic plane, `y` spread = `+/- 0.8` scene units with normal distribution                                                                  |
| Motion              | Orbital motion at Kepler speed for the belt's average radius. Individual particles do NOT need unique speeds -- drift the entire Points geometry by rotating it slowly (`0.0002 rad/frame`). |
| Radial distribution | Non-uniform: create a gap at 2.5 AU (Kirkwood gap analog) by reducing density at `0.45 * beltWidth` from inner edge.                                                                         |

**Fragment shader for belt particles:**

```glsl
float dist = length(gl_PointCoord - vec2(0.5));
if (dist > 0.5) discard;
float alpha = smoothstep(0.5, 0.2, dist) * u_opacity;
gl_FragColor = vec4(vColor, alpha);
```

No glow, no bloom. These are rocks.

### Kuiper Belt (30 - 55 AU visual)

| Property            | Value                                                                          |
| ------------------- | ------------------------------------------------------------------------------ |
| Particle count      | `3000` (current value, good)                                                   |
| Point size          | `0.04 - 0.15` (smaller and dimmer than asteroid belt)                          |
| Color               | `#556677` -- cold blue-gray (these are icy bodies far from the Sun)            |
| Opacity             | `0.12` -- very faint                                                           |
| Distribution        | `y` spread = `+/- 3.0` scene units (thicker, more diffuse than asteroid belt)  |
| Inclination scatter | Random inclination `0-20 deg` per particle (Kuiper belt is dynamically hotter) |
| Motion              | Barely perceptible. Rotate at `0.00003 rad/frame`.                             |

### Dwarf Planet Markers

Ceres, Pluto, Eris, Haumea, Makemake should be rendered as small spheres (not points) with a subtle label:

| Property         | Value                                                                     |
| ---------------- | ------------------------------------------------------------------------- |
| Geometry         | `SphereGeometry(visualRadius, 12, 12)`                                    |
| Material         | `MeshLambertMaterial` with `emissive` at `0.1` intensity                  |
| Label            | `fontSize: 1.2, color: #8899aa, opacity: 0.5`                             |
| Label visibility | Fade in when camera < `100` units from the dwarf planet                   |
| Orbit ring       | Dashed line, `dashSize: 0.8, gapSize: 0.5, opacity: 0.08, color: #556677` |

---

## 7. Color Palette

### Background

The space background should NOT be pure black. Pure `#000000` is lifeless and makes the scene feel like a void. Use very dark desaturated blue:

| Element           | Color     | Notes                                                        |
| ----------------- | --------- | ------------------------------------------------------------ |
| Clear color / fog | `#030308` | Near-black with blue undertone. Set via `gl.setClearColor()` |
| Deep space (far)  | `#04040c` | Barely perceptible blue-black                                |
| Nebula/dust hint  | `#0a0814` | Optional: faint purple-blue in the background starfield      |

### Warm Zone (near Sun, < 30 units)

Objects near the Sun should have warm tones:

| Element             | Color                                       |
| ------------------- | ------------------------------------------- |
| Sunlight            | `#fff5e0`                                   |
| Sun corona          | `#ffcc44` to `#ff6600`                      |
| Sun surface darks   | `#991a05`                                   |
| Sun surface brights | `#fff0a0`                                   |
| Inner orbit rings   | `#8888aa` to `#aa8844` (neutral to warm)    |
| Mercury atmosphere  | `#9999bb` (cool gray -- minimal atmosphere) |
| Venus atmosphere    | `#f0c060` (sulfuric yellow)                 |

### Temperate Zone (30-80 units)

| Element                 | Color                                               |
| ----------------------- | --------------------------------------------------- |
| Earth atmosphere        | `#4499ff` (strong blue -- most recognizable planet) |
| Mars atmosphere         | `#dd6633` (dusty red-orange)                        |
| Asteroid belt particles | `#8a7b6a` (warm gray-brown)                         |

### Cold Zone (> 80 units)

As distance from Sun increases, the palette shifts cooler:

| Element               | Color                                               |
| --------------------- | --------------------------------------------------- |
| Jupiter atmosphere    | `#ddaa55` (still warm -- gas giant radiates heat)   |
| Saturn atmosphere     | `#eedd88` (golden, matches rings)                   |
| Saturn rings          | `#ddc488` at `opacity: 0.85`                        |
| Uranus atmosphere     | `#55ccdd` (ice-blue, strong cyan)                   |
| Neptune atmosphere    | `#3366cc` (deep blue, strongest blue in the system) |
| Kuiper belt particles | `#556677` (cold blue-gray)                          |
| Outer orbit rings     | `#445588` to `#5599aa` (cool blues)                 |

### UI Text Colors

| Element                  | Color                                  |
| ------------------------ | -------------------------------------- |
| Planet name (default)    | `#c8d8e8` -- cool white with blue bias |
| Planet name (selected)   | `#88ccff` -- bright cyan-blue          |
| Planet name (dimmed/far) | `#667788` -- desaturated blue-gray     |
| Distance annotation      | `#667788` at `opacity: 0.5`            |
| Moon name                | `#99aabb` at `opacity: 0.6`            |
| Dwarf planet name        | `#8899aa` at `opacity: 0.5`            |

### Color Contrast Rules

1. **Planet atmosphere glow must contrast with the nearest orbit ring color.** Earth's `#4499ff` glow must pop against its `#5588aa` orbit ring -- the glow is brighter and more saturated.
2. **No two adjacent planets should have the same glow color family.** Earth (blue) is flanked by Venus (yellow) and Mars (red) -- natural contrast.
3. **Inner planets warm, outer planets cool.** This mirrors real solar illumination and creates a natural visual gradient.
4. **Stars (background) are white-yellow-blue points. Planets are colored glowing spheres.** The shape and glow differentiate them, not brightness alone.

---

## 8. Implementation Priority

Ranked by visual impact per engineering effort:

| Priority | Change                                                      | Impact                                                | Effort                 |
| -------- | ----------------------------------------------------------- | ----------------------------------------------------- | ---------------------- |
| 1        | Increase atmosphere glow scale + per-planet tuning          | Planets immediately read as planets, not dots         | Low -- adjust uniforms |
| 2        | Adjust Bloom threshold to `0.7` and intensity to `1.2`      | Sun glow controlled, planets not over-bloomed         | Trivial                |
| 3        | Add Sun corona shells (inner + outer)                       | Sun becomes a commanding presence                     | Low -- 2 spheres       |
| 4        | Add dark-side fill light                                    | No planet disappears into blackness                   | Trivial                |
| 5        | Per-planet orbit ring colors + opacity gradient near planet | Orbits feel alive, not static debug lines             | Medium                 |
| 6        | Label zoom-level system with fade transitions               | Professional, uncluttered at every zoom               | Medium                 |
| 7        | Entry camera animation                                      | First impression goes from "loading..." to "arriving" | Low                    |
| 8        | Upgrade orbit rings to `Line2` for width                    | Sharper, anti-aliased orbit lines                     | Medium                 |
| 9        | Belt particle shading (cold outer vs warm inner)            | Spatial depth cue                                     | Low                    |
| 10       | Billboard sprite halos for distant planets                  | Planets visible at any zoom                           | Medium                 |

---

## 9. Reference Benchmarks

These are the specific qualities to match from each reference application:

### From Solar System Scope

- **Atmosphere glow is the defining visual feature** -- every planet is immediately identifiable by its colored halo. Earth is unmistakably blue, Mars unmistakably red.
- **Orbits are subtle, almost invisible** -- just enough to show structure. They never compete with the planets.
- **The Sun is huge and warm** -- it radiates energy through bloom and corona layers, making the center of the scene feel hot.

### From NASA Eyes on the Solar System

- **Labels are clean floating text** with no background panels. They fade in/out smoothly based on what the camera is pointing at.
- **The camera default is slightly elevated** -- you see the ecliptic plane at a ~20 degree angle, which gives depth perception that a pure top-down view lacks.
- **Planets cast no visible shadows on each other** -- shadows are computationally expensive and invisible at solar system scale. Do not implement shadow maps.

### From SpaceEngine

- **The transition from star to planet is seamless** -- as you approach, atmosphere glow grows, texture detail increases, moons appear. There is no "pop."
- **Space is not empty** -- there is always a faint dust/nebula hint in the background, giving depth. The Kuiper belt reads as a region, not individual dots.
- **Lighting is physically motivated** -- the sunlit side is warm white, the dark side is not pitch black (ambient scatter), and the terminator (day/night boundary) has a warm orange transition.

---

## 10. Performance Budget

All recommendations in this document must stay within these limits (per CLAUDE.md rules):

| Resource                       | Budget                                              |
| ------------------------------ | --------------------------------------------------- |
| Draw calls (solar system view) | < 40                                                |
| Textures loaded simultaneously | < 8 (TextureManager LRU)                            |
| Max texture resolution         | 1024x1024                                           |
| Sphere segments (planet)       | 32 (current, good)                                  |
| Sphere segments (atmosphere)   | 24 (can be lower than planet)                       |
| Sphere segments (corona)       | 16 (low detail, large and blurry)                   |
| Belt particles (total)         | 5000 (2000 asteroid + 3000 Kuiper)                  |
| Post-processing passes         | 1 (Bloom only, no additional passes)                |
| `dpr`                          | `[0.5, 1]` (current, keep)                          |
| Antialias                      | `false` (current, keep -- Bloom covers the jaggies) |

Corona shells, atmosphere spheres, and sprite halos are all cheap (< 1 draw call each with instancing or batching). The main cost increase from this guide is the `Line2` orbit rings (8 draw calls vs 8 for `LineBasicMaterial` -- no change) and 5 dwarf planet spheres (+5 draw calls).

**Total estimated draw calls after full implementation: ~35**, well within budget.
