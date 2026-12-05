# Coordinates and scale

Read this before writing code that places objects in the scene or moves the camera. Constants are named with the file that defines them; look them up there rather than copying values.

## Units

| Quantity | Scene units | Defined in |
|----------|-------------|------------|
| 1 parsec | 200 (`PARSEC_TO_UNIT`), linear | `src/core/starPositions.ts` |
| 1 light-year | ≈ 61.32 (the inverse of `UNITS_TO_LY`, which is light-years per unit) | `src/lib/scaleUtils.ts` |
| Solar System orbits | `24 · AU^0.55`, a power law, **not** linear | `solarOrbitRadius()` in `src/lib/scaleUtils.ts` (alias `auToVisual` in `src/data/planets.ts`) |
| Exoplanet orbits (star-detail scene) | `log10(AU · 1000 + 1) · 15` | `exoOrbitRadius()` in `src/lib/scaleUtils.ts` |

Stars use the linear parsec scale; the Solar System uses its own compressed scale so that inner planets are not lost next to Neptune; exoplanet orbits in the star-detail scene use a third, logarithmic one. They coexist because each scene works at a very different size. Never convert planet AU with `PARSEC_TO_UNIT`, and never convert star parsecs with `solarOrbitRadius()`.

Conversion helpers (`unitsToLy`, `unitsToAU`, `unitsToParsecs`) live in `src/lib/scaleUtils.ts`. Use them instead of local constants.

## Reference distances

| Object | Scene units |
|--------|-------------|
| Sun | origin (0, 0, 0) |
| Mercury / Earth / Jupiter / Neptune orbit | 14.2 / 24.0 / 59.4 / 156.3 |
| Asteroid belt (2.1–3.3 AU) | 36–46 |
| Kuiper belt (30–55 AU) | 156–218 |
| Alpha Centauri (1.34 pc) | ≈ 268 |
| Camera soft limit / hard limit | 250,000 / 400,000 (`CameraController.tsx`) |
| Constellation sky sphere | 450,000 (`CONSTELLATION_SKY_RADIUS`, `src/data/constellationNames.ts`) |
| Camera far plane | 500,000 (≈ 2,500 pc, ≈ 8,150 ly) |

The orbit values follow from `solarOrbitRadius()` and the AU values in `src/data/planets.ts`. Planet radii in the same file are exaggerated for visibility and are not to scale with the orbits.

## Axes

The HYG catalogue is equatorial: HYG x points to RA 0h, y to RA 6h, z to the north celestial pole. `scripts/build-star-binary.mjs` remaps it when it writes `hyg_stars.bin`:

```
scene X = HYG y · 200     (towards RA 6h)
scene Y = HYG z · 200     (towards the north celestial pole)
scene Z = HYG x · 200     (towards RA 0h, the vernal equinox)
```

So for a scene position (X, Y, Z) at distance r: `RA = atan2(X, Z)`, `Dec = asin(Y / r)`.

Planets orbit in the XZ plane (Y = 0). Orbital inclinations are stored in the data and shown in the UI, but orbits are drawn flat; the ring tilt comes from the planet's axial `tilt`.

## Floating origin

At hundreds of thousands of units from the origin, 32-bit floats on the GPU make objects jitter. The camera therefore **never moves**: it stays at (0, 0, 0), and the world moves the other way.

- `worldOffset` (`src/core/floatingOrigin.ts`) is where the camera would be in world space. The intro starts at (100, 80, 200) and flies in.
- `cameraQuat` in the same file is the camera's orientation.
- `<WorldGroup>` sets its position to `-worldOffset` every frame, so everything inside it is drawn relative to the camera.
- Objects outside `WorldGroup` (for example the constellation lines, `CameraController`, `SunLensFlare`, `SensorProjector`, `PreviewSphere`, `HoloMinimap`, `SimTimeTick`, `ConstellationLabels`, `SpacecraftDetail`) handle the offset themselves or do not need it. `ConstellationDetail` has its own `WorldGroup`.
- In the star-detail scene, distances are measured from the star, not the Sun: use `localDistance()` rather than `worldOffset.length()`.
- `saveGalaxyCamera()` / `restoreGalaxyCamera()` remember the galaxy position before flying into a star system, so the user returns to the same spot.

Common mistakes:

- Reading a planet position as `(0, 0, distance)`. Planets move every frame; read `planetPositions` (`src/core/planetPositions.ts`).
- Projecting a raw world position to the screen without subtracting `worldOffset`. Objects inside `WorldGroup` are already offset; raw data positions are not.
- Placing interactive objects beyond the hard limit (400,000) or beyond the far plane.

## Stars

Pipeline: HYG v4.1 CSV, downloaded by the script (the CSV files in `public/data/` are not used) → `scripts/build-hyg-stars.mjs` (keeps magnitude ≤ 9.0) → `src/data/hyg_stars.json` → `scripts/build-star-binary.mjs` (axis remap, × 200, drops the Sun) → `public/data/hyg_stars.bin` + `hyg_stars_strings.json` → Web Worker (`src/core/starWorker.ts`) → `src/core/starPositions.ts` → `Starfield.tsx`.

The shipped binary holds 83,479 stars. Point size is computed per frame in `src/shaders/star.vert.glsl` from the apparent magnitude seen from the camera:

```glsl
appMag    = absMag + 5.0 * log10(distPc) - 5.0;
pointSize = clamp(50.0 * pow(10.0, -0.22 * appMag), 0.8, 80.0);
```

| Apparent magnitude | -3 | 0 | 1.4 | 3 | 4 | 6 |
|---|---|---|---|---|---|---|
| Point size (px) | 80 | 50 | 24.6 | 10.9 | 6.6 | 2.4 |

`computeRenderedSize()` in `src/components/StarInteraction.tsx` repeats this formula to skip stars too small to see when picking. Its constants must match the shader.

Constellation lines connect real star positions but are projected onto the sky sphere on the GPU (`src/shaders/constellationLine.vert.glsl`): `projected = normalize(star - worldOffset) · CONSTELLATION_SKY_RADIUS`. The line data comes from the `three-starmap` package.

## Visibility thresholds

| What | Rule | Where |
|------|------|-------|
| Solar System | fades 300 → 450 units from the Sun, hidden beyond 450 | `SolarSystem.tsx` |
| Orbit rings | fade 220 → 350 | `OrbitRing.tsx` |
| Zoom level | `GALAXY` → `SYSTEM` below 500, `SYSTEM` → `GALAXY` above 600 (hysteresis); non-galaxy scenes are `DETAIL` | `src/hooks/useZoomLevel.ts` |
| Planet minimum size | a planet is scaled up so it is never smaller than 8 px on screen (`MIN_SCREEN_PX`) | `Planet.tsx` |

## Camera

`<Canvas camera={{ position: [0, 0, 0], fov: 60, near: 0.01, far: 500000 }}>` in `SolarSystem.tsx`. Device pixel ratio comes from the GPU tier (`src/core/gpuTier.ts`). There is no logarithmic depth buffer.

Camera states (`src/core/types.ts`): `intro`, `idle`, `aligning`, `pausing`, `flying`, `orbiting`, `viewing`. The last two are declared but not used.

| Input | Behaviour | Where |
|-------|-----------|-------|
| Drag | rotate, with inertia | `CameraController.tsx` |
| Scroll | move forward/back; speed 1 below 24 units, then falls linearly to a floor of 0.4; never speeds up; touchpads ×0.3 | `CameraController.tsx` |
| W A S D | move; speed `15 · clamp(distance · 0.002, 1, 50)` | `cameraPhases.ts` |
| Space / Shift | up / down | `cameraPhases.ts` |
| Q / E | roll | `cameraPhases.ts` |

**Following a planet.** Orbit distance is `r · 4 + 2` for radius r ≥ 0.3, otherwise `r · 3` (Earth ≈ 6.4, Jupiter 14).

**Flights.** Duration is `clamp(log10(distance + 1) · 4.5, 4, 18)` seconds (≈ 4.7 s for 10 units, 9 s for 100, 18 s for 100,000). A flight aligns, pauses until shaders are ready, then flies on an S-curve (`src/core/sCurve.ts`). When the target is another scene, the swap happens at 28–50 % of the flight, depending on its length. Approach flights skip the align and pause phases.
