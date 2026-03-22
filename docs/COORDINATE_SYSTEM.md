# Coordinate System & Scale Reference

Critical reference for positioning cameras, objects, and computing distances
in the 3D space explorer. Read this before writing any code that places
objects in the scene or moves the camera.

---

## 1. Units and Scales

### The Fundamental Constant

```
PARSEC_TO_UNIT = 200
```

One real parsec maps to 200 Three.js units. This is a **linear** scale --
no logarithmic compression. Stars sit at their real proportional 3D positions.

**Source:** `src/core/starPositions.ts` line 5

### Conversion Formulas

| From | To Three.js units | Formula |
|------|-------------------|---------|
| Parsecs | Units | `parsecs * 200` |
| Light-years | Units | `ly / 3.26156 * 200` (= `ly * 61.33`) |
| AU | Units (solar system) | `24 * AU^0.55` (power-law, not linear!) |
| Units | Parsecs | `units / 200` |
| Units | Light-years | `units / 200 * 3.26156` (= `units * 0.01631`) |

### Key Constants

```typescript
// src/core/starPositions.ts
PARSEC_TO_UNIT = 200;

// src/components/ui/ScaleIndicator.tsx, WarpTelemetry.tsx
UNITS_TO_LY = 3.26156 / PARSEC_TO_UNIT;  // = 0.01630780

// src/data/constellationNames.ts
CONSTELLATION_SKY_RADIUS = 450_000;

// src/core/scaleConstants.ts (LEGACY -- used by older code, not the main pipeline)
WORLD_SCALE = 3000;  // for log10-based star placement (NOT used by current Starfield)

// src/data/planets.ts
TIME_SCALE = 8;  // 1 real second = 8 simulated days
```

### Reference Distances

| Object | Real Distance | Scene Units |
|--------|--------------|-------------|
| Sun (origin) | 0 | (0, 0, 0) |
| Mercury orbit | 0.387 AU | ~14 units |
| Earth orbit | 1.0 AU | ~24 units |
| Jupiter orbit | 5.2 AU | ~55 units |
| Neptune orbit | 30.2 AU | ~156 units |
| Asteroid belt | 2.1--3.3 AU | ~34--43 units |
| Kuiper belt | 30--55 AU | ~156--220 units |
| Solar system visibility cutoff | -- | 350 units |
| Alpha Centauri | 1.34 pc / 4.37 ly | ~268 units |
| Camera soft limit | -- | 250,000 units |
| Camera hard limit | -- | 400,000 units |
| Camera far plane | -- | 500,000 units |
| Constellation sky sphere | -- | 450,000 units |

---

## 2. Coordinate Axes

### HYG Catalog vs Three.js

The HYG star catalog uses equatorial coordinates where:
- HYG x points toward RA=0h (vernal equinox)
- HYG y points toward RA=6h
- HYG z points toward Dec=+90 (north celestial pole)

These are **remapped** to Three.js coordinates in `build-star-binary.mjs`:

```
Three.js X = HYG y * PARSEC_TO_UNIT
Three.js Y = HYG z * PARSEC_TO_UNIT
Three.js Z = HYG x * PARSEC_TO_UNIT
```

**Source:** `scripts/build-star-binary.mjs` lines 101-103

This means in Three.js space:
- **X axis** = toward RA=6h direction
- **Y axis** = toward north celestial pole (Dec=+90)
- **Z axis** = toward vernal equinox (RA=0h)

### Equatorial Coordinate Recovery

To convert Three.js world position back to RA/Dec (used by `GalacticCoordinates.tsx`):

```typescript
// src/components/ui/GalacticCoordinates.tsx
RA  = atan2(-z, x)  // radians, then convert to hours (0-24h)
Dec = asin(y / r)    // radians, then convert to degrees (-90 to +90)
```

### Solar System Plane

The solar system sits at the origin. Planets orbit in the **XZ plane**
(Y=0). Kepler elements produce (x, z) positions with y=0 for zero-inclination
orbits. Orbital inclination tilts orbits slightly out of this plane.

---

## 3. Planet Positions

### Orbital Mechanics

Planet positions are computed every frame via Kepler's equation in `Planet.tsx`:

```typescript
function keplerPosition(t, distance, eccentricity, periodDays, meanAnomalyDeg0):
  n = orbitSpeedFromPeriod(periodDays)     // rad/s, accelerated by TIME_SCALE
  M = M0 + n * t                           // mean anomaly at time t
  E = solveKepler(M, eccentricity)          // eccentric anomaly (10 iterations)
  x = distance * (cos(E) - eccentricity)
  z = distance * sqrt(1 - e^2) * sin(E)
  return [x, z]
```

**Source:** `src/components/Planet.tsx` lines 188-207

The result is placed on `groupRef.position.x` and `groupRef.position.z`.
Y is always 0 (simplified -- real inclinations are in the data but only
applied to ring tilt, not orbit rendering).

### The `distance` Field: Power-Law Compression

Planet `distance` values are **NOT** linear AU. They use a power-law function
to spread inner planets and compress outer ones:

```typescript
// src/data/planets.ts
function auToVisual(au: number): number {
  return 24 * Math.pow(au, 0.55);
}
```

| Planet | Real AU | `auToVisual(AU)` = scene units |
|--------|---------|-------------------------------|
| Mercury | 0.387 | 14.4 |
| Venus | 0.723 | 20.1 |
| Earth | 1.001 | 24.0 |
| Mars | 1.524 | 30.1 |
| Jupiter | 5.203 | 55.1 |
| Saturn | 9.556 | 75.7 |
| Uranus | 19.301 | 110.8 |
| Neptune | 30.184 | 141.3 |

This compression is **only** for the solar system. Stars use linear
`parsecs * 200` with no compression.

### Visual Radius (Exaggerated)

Planet `radius` values are **not to scale** with orbit distances. They are
chosen for visual clarity:

| Planet | radius (scene units) | Real radius (km) |
|--------|---------------------|-------------------|
| Sun | 4.0 | 695,700 |
| Mercury | 0.5 | 2,439 |
| Venus | 1.0 | 6,052 |
| Earth | 1.1 | 6,371 |
| Mars | 0.7 | 3,390 |
| Jupiter | 3.0 | 69,911 |
| Saturn | 2.6 | 58,232 |
| Uranus | 1.8 | 25,362 |
| Neptune | 1.7 | 24,624 |

At true scale, Earth would be ~0.00003 units across at Neptune's orbit
distance of ~141 units. The visual radii are orders of magnitude larger
than reality to make planets clickable and visible.

### Dynamic Scaling (MIN_SCREEN_PX)

Even with exaggerated radii, distant planets can become sub-pixel. Planet.tsx
enforces a minimum apparent screen size:

```typescript
const MIN_SCREEN_PX = 8;

// In useFrame:
const screenPx = (data.radius / dist) * fovFactor;
if (screenPx < MIN_SCREEN_PX) {
  mesh.scale.setScalar(MIN_SCREEN_PX / screenPx);
} else {
  mesh.scale.setScalar(1);
}
```

**Source:** `src/components/Planet.tsx` lines 211, 431-447

This means a planet is **always at least 8 pixels** on screen, regardless
of camera distance. The mesh scale reverts to 1.0 when close enough.

### Planet Position Sharing

`planetPositions` (`src/core/planetPositions.ts`) is a module-level
`Map<string, THREE.Vector3>` updated by `Planet.tsx` every frame. UI
components like `PlanetContextBar.tsx` read from this map to navigate
between planets.

---

## 4. Star Positions

### Pipeline

1. **HYG CSV** (119,600 stars with x, y, z in parsecs)
2. **build-star-binary.mjs** remaps coordinates and multiplies by 200
3. **hyg_stars.bin** (pre-computed binary, fetched by Web Worker)
4. **starWorker.ts** sends Float32Array to main thread (zero-copy transfer)
5. **starPositions.ts** populates `stars[]` array + builds octree
6. **Starfield.tsx** uploads positions to GPU as `THREE.Points` (1 draw call)

### Star Point Sizes

Star point sizes are computed per-frame in the vertex shader based on
**apparent magnitude from the camera's current position**:

```glsl
// src/shaders/star.vert.glsl
float distPc = dist / u_parsecToUnit;
float appMag = absMag + 5.0 * log10(distPc) - 5.0;
float rawSize = 50.0 * pow(10.0, -0.22 * appMag);
gl_PointSize = clamp(rawSize, 0.8, 80.0);
```

This means stars get brighter/larger as you approach them, matching real
astronomical brightness falloff.

| Apparent Magnitude | Point Size (px) |
|-------------------|-----------------|
| -3.0 (e.g. Sirius up close) | 80 (clamped max) |
| 0.0 | ~50 |
| 1.4 | ~27 |
| 3.0 | ~12 |
| 4.0 | ~7 |
| 6.0 | ~2 |

### Constellation Lines (Sky Sphere Projection)

Constellation lines connect real 3D star positions but are **projected**
onto a fixed-radius sky sphere centered on the camera. This happens
entirely on the GPU:

```glsl
// src/shaders/constellationLine.vert.glsl
vec3 dir = starPosition - u_worldOffset;
vec3 projected = dir * (u_skyRadius / length(dir));
```

- `u_skyRadius = CONSTELLATION_SKY_RADIUS = 450,000`
- Lines always appear at the same angular position regardless of camera distance
- The projection preserves direction but normalizes distance to the sky sphere radius

**Source:** `src/data/constellationNames.ts` line 5,
`src/components/ConstellationLines.tsx` lines 52-58

### Star Distance Utility

```typescript
// src/core/starPositions.ts
function starDistanceLy(star: StarPosition): number {
  const dist = Math.sqrt(star.x**2 + star.y**2 + star.z**2);
  return (dist / PARSEC_TO_UNIT) * 3.26156;
}
```

---

## 5. Floating Origin

### The Problem

At distances of 100,000+ Three.js units from origin, `float32` precision
causes visible jitter (objects shimmer/wobble). The camera far plane is
500,000 units, so precision loss is severe at the edges.

### The Solution

The camera **never moves** from (0, 0, 0). Instead, the entire world
moves in the opposite direction.

```
Camera actual position: always (0, 0, 0)
Camera "virtual" position: worldOffset (where it "would be" in world space)
World objects rendered at: (real position - worldOffset)
```

**Source:** `src/core/floatingOrigin.ts`

### Key Variables

```typescript
// src/core/floatingOrigin.ts
export const worldOffset = new THREE.Vector3(0, 30, 80);  // initial position
export const cameraQuat = new THREE.Quaternion();           // camera orientation
export const flightState = { ... };                         // warp flight telemetry
export const dragState = { distance: 0 };                   // drag detection
```

### WorldGroup Component

All non-skybox content is wrapped in `<WorldGroup>`:

```typescript
// src/components/WorldGroup.tsx
useFrame(() => {
  groupRef.current.position.set(-worldOffset.x, -worldOffset.y, -worldOffset.z);
});
```

This shifts everything by `-worldOffset`, so objects at worldOffset's
position appear at camera origin (0, 0, 0).

### What Lives OUTSIDE WorldGroup

- **ConstellationLines**: Rendered at origin, sky-sphere projection handles
  offset via `u_worldOffset` uniform
- **WarpParticles**: Visual effect centered on camera
- **EffectComposer**: Post-processing
- **SunLensFlare**: Computed relative to camera

### Galaxy Camera Save/Restore

When flying to a star system, the galaxy camera position is saved:

```typescript
saveGalaxyCamera();     // saves worldOffset + cameraQuat
restoreGalaxyCamera();  // restores them (one-shot, consumed after use)
```

This allows returning to the exact position after visiting a star system.

---

## 6. Camera System

### Canvas Configuration

```tsx
// src/components/SolarSystem.tsx
<Canvas
  camera={{ position: [0, 0, 0], fov: 60, near: 0.01, far: 500000 }}
  dpr={[0.5, 1]}
/>
```

- **FOV:** 60 degrees
- **Near plane:** 0.01 units (allows seeing objects ~1cm away in scene scale)
- **Far plane:** 500,000 units (~2,500 parsecs = ~8,150 light-years)
- **DPR:** Adaptive, 0.5-1.0 (managed by PerformanceMonitor + AdaptiveDpr)

### Camera States

```
'idle'     → free-flight or orbit mode
'aligning' → rotating to face fly target (1.5s)
'pausing'  → waiting for shader compilation (0.8s minimum)
'flying'   → warp flight interpolation
```

**Source:** `src/core/cameraPhases.ts`

### Free-Flight Controls

| Input | Action | Speed Scaling |
|-------|--------|--------------|
| Mouse drag | Rotate camera (euler angles applied to cameraQuat) | Fixed: 0.003 rad/px |
| Scroll wheel | Move forward/backward along camera forward vector | Distance-adaptive: `max(1, min(dist*0.002, 50))` |
| W/S | Forward/backward | 15 * speedScale * dt |
| A/D | Strafe left/right | 15 * speedScale * dt |
| Space/Shift | Up/down | 15 * speedScale * dt |
| Q/E | Roll left/right | 1.5 rad/s |

**Scroll speed scaling** (`CameraController.tsx` lines 119-138):
- At 0 units from origin: speed scale = 1
- At 10,000 units: speed scale = 20
- At 25,000+ units: speed scale = 50 (capped)
- Soft limit at 250,000 units: exponential damping
- Hard limit at 400,000 units: position clamped

### Planet Follow (Orbit Mode)

When a planet is selected, camera enters orbit mode:

```typescript
// Orbit distance from planet
const orbitDist = r >= 0.3 ? r * 4 + 2 : r * 3;
```

| Planet | radius | Default orbit distance |
|--------|--------|----------------------|
| Mercury | 0.5 | 4.0 |
| Earth | 1.1 | 6.4 |
| Jupiter | 3.0 | 14.0 |
| Saturn | 2.6 | 12.4 |

- Mouse drag: orbit theta/phi around planet
- Scroll: zoom in/out (min = radius * 2.5, max = radius * 20 + 50)
- Escape: exit orbit mode

### Fly-To System

Flight duration is logarithmic based on distance:

```typescript
const raw = Math.log10(distance + 1) * 4.5;
refs.flightDuration.current = Math.max(4.0, Math.min(18.0, raw));
```

| Distance (units) | Flight duration |
|-------------------|----------------|
| 10 | 4.0s (minimum) |
| 100 | ~9.0s |
| 1,000 | ~13.5s |
| 100,000 | ~18.0s (maximum) |

Flight phases:
1. **Align** (1.5s): Rotate camera to face target
2. **Pause** (0.8s min): Wait for shader compilation
3. **Fly** (4-18s): S-curve interpolation of worldOffset + cameraQuat
4. **Scene swap**: At ~50% flight progress, swap to star-detail scene

---

## 7. Distance Computations in UI

### SolarCompass (direction + distance to Sun)

```typescript
// src/components/ui/SolarCompass.tsx
const dist = worldOffset.length();  // distance to Sun in scene units

// Within solar system (< 200 units = 1 parsec):
const au = dist * (206265 / 200);   // 1 pc = 206,265 AU, 200 units/pc

// Beyond solar system:
const ly = (dist / 200) * 3.26156;
```

### ScaleIndicator (proximity radar)

```typescript
// src/components/ui/ScaleIndicator.tsx
const UNITS_TO_LY = 3.26156 / PARSEC_TO_UNIT;  // 0.01631
const QUERY_RADIUS = PARSEC_TO_UNIT * 150;       // 30,000 units = ~490 ly

// Distance to each star:
const distLy = dist * UNITS_TO_LY;

// Sun distance approximation for sub-ly display:
// distLy < 1 → show as AU: `${(distLy * 1000).toFixed(0)} AU`
// (rough -- 1 ly = ~63,241 AU, but 1000 is used for display simplification)
```

### GalacticCoordinates (RA/Dec readout)

```typescript
// src/components/ui/GalacticCoordinates.tsx
const parsecs = r / PARSEC_TO_UNIT;
const ly = parsecs * 3.26156;
```

---

## 8. Common Mistakes

### WRONG: Using planet.distance as a Z coordinate

```typescript
// WRONG -- orbit is elliptical, not a fixed point
camera.position.set(0, 0, planet.distance);

// CORRECT -- read the current computed position
const pos = planetPositions.get('Earth');
if (pos) camera.position.copy(pos);
```

Planet positions change every frame via Kepler's equation. Never assume
a planet is at `(0, 0, distance)` or any fixed position.

### WRONG: Forgetting worldOffset for screen positions

```typescript
// WRONG -- camera is always at (0,0,0), this gives wrong result
const screenPos = planet3DPosition.project(camera);

// CORRECT -- account for floating origin
const relativePos = planet3DPosition.clone().sub(worldOffset);
// Objects inside WorldGroup are already offset, but raw positions are not
```

### WRONG: Placing objects beyond the far plane

```typescript
// WRONG -- far plane is 500,000, this object will be clipped
const pos = new THREE.Vector3(0, 0, -600000);

// Camera hard limit is 400,000 units from origin
// Constellation sky sphere is at 450,000 (within far plane)
// Never place interactive objects beyond ~400,000 units
```

### WRONG: Mixing unit systems

```typescript
// WRONG -- mixing AU (solar system) with parsec units (galaxy)
const starPos = starDistanceParsecs * PARSEC_TO_UNIT;  // correct for stars
const planetPos = planetDistanceAU * PARSEC_TO_UNIT;    // WRONG for planets

// CORRECT for planets:
const planetPos = auToVisual(planetDistanceAU);  // power-law compression
```

Solar system uses `auToVisual()` (power-law). Stars use `parsecs * 200`
(linear). These are **different scales** that coexist because the solar
system is tiny compared to interstellar distances.

### WRONG: Assuming linear AU scale in the solar system

```typescript
// WRONG -- auToVisual is NOT linear
const midpoint = (auToVisual(1.0) + auToVisual(5.2)) / 2;
// This is NOT the visual position of 3.1 AU

// CORRECT -- apply the function to the AU value
const midpoint = auToVisual(3.1);
```

### WRONG: Computing positions without the HYG coordinate swap

```typescript
// WRONG -- HYG and Three.js axes are different
const threePos = new THREE.Vector3(hygX * 200, hygY * 200, hygZ * 200);

// CORRECT -- apply the axis remap
const threePos = new THREE.Vector3(
  hygY * PARSEC_TO_UNIT,  // Three.js X = HYG Y
  hygZ * PARSEC_TO_UNIT,  // Three.js Y = HYG Z
  hygX * PARSEC_TO_UNIT,  // Three.js Z = HYG X
);
```

### WRONG: Creating new Vector3 in useFrame

```typescript
// WRONG -- allocates every frame, causes GC pressure
useFrame(() => {
  const pos = new THREE.Vector3(x, y, z);  // BAD
});

// CORRECT -- module-level scratch vector
const _scratchVec = new THREE.Vector3();
useFrame(() => {
  _scratchVec.set(x, y, z);  // reuse
});
```

---

## 9. Quick Reference Card

```
1 parsec       = 200 Three.js units
1 light-year   = 61.33 Three.js units
1 AU (solar)   = auToVisual(1.0) = 24 units (power-law, not linear!)

Sun            = origin (0, 0, 0)
Earth orbit    ~ 24 units from origin
Neptune orbit  ~ 141 units from origin
Nearest star   ~ 268 units from origin
Far plane      = 500,000 units

Camera is always at (0, 0, 0).
worldOffset = where the camera "would be" in world space.
WorldGroup position = -worldOffset.

HYG → Three.js: X=hygY*200, Y=hygZ*200, Z=hygX*200
RA = atan2(-z, x), Dec = asin(y / r)
```
