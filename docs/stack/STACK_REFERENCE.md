# Stack Reference

Comprehensive documentation of every major library in this project, how we actually use it (with file references), official patterns we follow, and pitfalls we have hit.

---

## React Three Fiber (R3F) v9

R3F is the React renderer for Three.js. It translates JSX elements like `<mesh>`, `<points>`, `<group>` into Three.js objects and manages their lifecycle through React's reconciler.

### Canvas Setup (SolarSystem.tsx)

Our single `<Canvas>` lives in `src/components/SolarSystem.tsx`. There is exactly one WebGL context for the entire application -- all scene swaps (galaxy, star-detail, constellation-detail, spacecraft-detail) happen via conditional rendering inside the same Canvas, not by creating multiple canvases.

```tsx
<Canvas
  camera={{ position: [0, 0, 0], fov: 60, near: 0.01, far: 500000 }}
  dpr={[0.5, 1]}
  gl={{
    powerPreference: 'high-performance',
    antialias: false,
    stencil: false,
    depth: true,
    toneMapping: 4, // ACESFilmicToneMapping
    toneMappingExposure: 0.5,
  }}
/>
```

**Why these props:**
- `camera.near: 0.01` -- planets can be very small (Mercury radius ~0.2 units). A larger near plane clips them when orbiting close.
- `camera.far: 500000` -- stars are at real parsec-scaled distances (PARSEC_TO_UNIT=200). The farthest visible stars are ~250K units away.
- `dpr: [0.5, 1]` -- range for AdaptiveDpr. On weak GPUs the DPR drops to 0.5; on strong GPUs it stays at native. This is a critical performance lever for 120K stars + post-processing.
- `antialias: false` -- we use post-processing (Bloom), which provides its own anti-aliasing through the multi-pass pipeline. Enabling canvas antialias on top wastes GPU.
- `stencil: false` -- no stencil-based effects used. Saves a framebuffer attachment.
- `toneMapping: 4` (ACESFilmic) -- needed for HDR bloom. Stars and the Sun emit values > 1.0; ACES compresses them into displayable range.

### useFrame

`useFrame` is our per-frame update loop. It runs before every render at ~60fps. It receives `(state, delta)` where `state` contains camera, gl, scene, size, clock, etc.

**How we use it (15+ components):**

| Component | What useFrame does |
|---|---|
| `CameraController.tsx` | Reads flight/follow state, applies quaternion to camera, handles WASD |
| `Planet.tsx` | Kepler orbit position, self-rotation, dynamic scaling, selection ring animation |
| `StarInteraction.tsx` | Throttled hover detection via Octree.queryRay (every 3rd frame), sprite pulse |
| `ConstellationLines.tsx` | Projects constellation endpoints onto sky sphere (r=450K) |
| `SensorProjector.tsx` | Projects selected planet's world position to screen coordinates |
| `Starfield.tsx` | (indirect) Shader uniforms updated via shared galaxyUniforms ref |

**Critical rules we enforce:**

1. **Never `new THREE.*()` inside useFrame.** Every Vector3, Quaternion, Matrix4 used in useFrame is declared at module level as a "scratch" variable. This prevents garbage collector pressure at 60fps.

   ```ts
   // TOP OF FILE — module-level scratch vectors
   const _worldPos = new THREE.Vector3();
   const _ringQuat = new THREE.Quaternion();

   // INSIDE useFrame — reuse, never allocate
   useFrame(() => {
     _worldPos.copy(groupRef.current.position);
     // ...
   });
   ```

2. **Never use Zustand hook selectors inside useFrame.** Hook selectors like `useAppStore((s) => s.flyTarget)` cause React re-renders when the value changes. Inside useFrame, always use `useAppStore.getState()` to read the latest state synchronously without triggering renders.

   ```ts
   // WRONG — triggers re-render on every flyTarget change
   const flyTarget = useAppStore((s) => s.flyTarget);
   useFrame(() => { /* uses flyTarget */ });

   // RIGHT — reads synchronously, zero re-renders
   useFrame(() => {
     const { flyTarget } = useAppStore.getState();
   });
   ```

3. **Always check `ref.current` before access.** Refs can be null if the component hasn't mounted yet or has been conditionally removed.

4. **Throttle expensive operations.** StarInteraction runs hover detection every 3rd frame (`frameSkip.current < 3`) and only when the mouse has moved (`mouseRef.current.moved`).

5. **Use delta for time-dependent animations.** `meshRef.current.rotation.y += rotSpeed * 0.016` uses a fixed timestep approximation; for smoother results use the `dt` parameter.

### Event System

R3F intercepts pointer events on the canvas and raycasts them against meshes that have `onClick`, `onPointerOver`, `onPointerOut`, `onPointerDown`, `onPointerUp`, `onDoubleClick` handlers.

**How it works:**
- R3F uses a default raycaster that fires against all meshes with event handlers.
- Events bubble up through the scene graph (parent groups receive child events).
- `event.stopPropagation()` prevents bubbling, just like DOM events.
- The `event` object (`ThreeEvent<MouseEvent>`) contains `event.object` (the mesh), `event.point` (world intersection), `event.distance`, etc.

**How we use it:**

In `Planet.tsx`, each planet mesh has `onClick`, `onPointerOver`, `onPointerOut`:
```tsx
<mesh
  onClick={handleClick}        // select planet, start camera follow
  onPointerOver={handlePointerOver}  // change cursor, set emissive
  onPointerOut={handlePointerOut}    // reset cursor, reset emissive
  geometry={planetGeo}
  material={planetMat}
/>
```

We also use a drag threshold (`dragState.distance > DRAG_THRESHOLD`) to distinguish clicks from drags -- without this, dragging to rotate the camera would accidentally select planets.

**Pitfall -- invisible hit meshes:** `ClickableMoon` uses an invisible sphere (`visible={false}`) with a larger radius than the visual moon as a click target. R3F still raycasts against invisible meshes that have event handlers. This is intentional -- moons are tiny and hard to click otherwise.

**Pitfall -- Starfield not using R3F events:** The 120K star Points geometry does NOT use R3F's event system. Raycasting against 120K points would be too slow. Instead, `StarInteraction.tsx` implements its own hover detection using an Octree spatial index and angular distance calculations, running inside useFrame.

### Render Priority and frustumCulled

- `<points ... renderOrder={-1} frustumCulled={false} />` in Starfield.tsx: renderOrder=-1 ensures stars render before planets. frustumCulled=false is required because the camera is always INSIDE the star sphere (bounding sphere radius 250K), so Three.js's frustum culling would incorrectly hide all stars.
- `<sprite ... renderOrder={10} />` in StarInteraction.tsx: hover sprites render on top of stars.

---

## drei v10

drei provides 100+ ready-made R3F components. We use a subset; the project rules mandate checking drei before writing manual solutions.

### Html -- 3D-Tracked DOM Elements

**What it does:** Renders arbitrary HTML/React content and positions it in screen space to match a 3D world position. Every frame, it projects the parent group's world position through the camera's projection matrix to get 2D pixel coordinates, then applies CSS `transform: translate(...)` to the wrapper div.

**File:** `src/components/StarInteraction.tsx`, `src/components/Planet.tsx`

**StarInteraction usage** (star info popup):
```tsx
<Html
  position={selectedInfo.pos}   // [x, y, z] world coordinates
  center={false}
  style={{
    pointerEvents: 'none',
    transform: `translate(${offset.x}px, ${offset.y}px)`,
  }}
  zIndexRange={[50, 0]}
>
  {/* connector line + info card */}
</Html>
```

**Planet.tsx usage** (selected planet label):
```tsx
<Html position={[0, data.radius + 0.5, 0]} center>
  <div className="bg-black/70 backdrop-blur ...">
    {data.nameBg}
  </div>
</Html>
```

**Key props we use:**
- `position` -- 3D offset from parent group
- `center` -- applies `-50%, -50%` CSS transform to center the HTML on the projected point
- `zIndexRange` -- controls DOM stacking order; `[50, 0]` keeps star popups above canvas but below UI panels
- `style.pointerEvents` -- set to 'none' on wrappers to prevent HTML from intercepting 3D canvas clicks

**How projection works internally:** Html uses `Vector3.project(camera)` every frame to convert the world position to NDC (-1 to 1), then maps to pixel coordinates via `(ndc.x * 0.5 + 0.5) * canvasWidth`. This is the same math our SensorProjector.tsx does manually for the SensorReadout overlay.

**Pitfall:** Html elements inside Canvas render into the DOM, not into the WebGL context. They have a separate lifecycle from 3D objects. When the camera moves rapidly (warp flight), Html labels can lag by one frame because the projection happens before the DOM update. For timing-critical overlays, we use the manual SensorProjector + SensorReadout approach instead of drei Html.

### Billboard + Text -- Camera-Facing Labels

**What it does:** Billboard wraps children in a `<group>` that automatically rotates to face the camera every frame (quaternion copy from camera). Text renders SDF text using troika-three-text under the hood.

**File:** `src/components/StarLabels.tsx`, `src/components/Planet.tsx`

**StarLabels usage:**
```tsx
<Billboard
  position={[star.position[0], star.position[1] + star.offsetY, star.position[2]]}
  follow={true}
>
  <Text
    fontSize={star.fontSize}      // scaled by distance for constant angular size
    color="#c8d4e8"
    anchorX="center"
    anchorY="bottom"
    fillOpacity={0.7}
    outlineWidth={0.02}           // thin black outline for readability against stars
    outlineColor="#000000"
  >
    {star.nameBg}
  </Text>
</Billboard>
```

**Planet.tsx usage** (planet names):
```tsx
<Billboard follow position={[0, data.radius * 1.8 + 1.5, 0]}>
  <Text fontSize={Math.max(data.radius * 2, 3)} color={isSelected ? '#88ccff' : '#ccdde8'} ...>
    {data.nameBg}
  </Text>
</Billboard>
```

**Key props:**
- `follow={true}` -- actively tracks camera every frame (vs static initial orientation)
- `lockX/lockY/lockZ` -- prevent rotation on specific axes (not used by us)
- `Text.fontSize` -- in world units, not pixels. We scale by distance for constant angular size.
- `Text.anchorX/anchorY` -- alignment relative to the position point
- `Text.outlineWidth/outlineColor` -- critical for readability against bright star backgrounds

**Why Billboard+Text over Html:** Billboard+Text renders into the 3D scene as actual geometry (SDF quads). This means it respects depth sorting, renders at 3D scale, and does not create DOM elements. Html creates DOM elements that float above the canvas. We use Billboard+Text for always-visible labels (planet names, star names) and Html for interactive overlays (info cards, buttons).

### Bvh -- Raycast Acceleration

**File:** `src/components/SolarSystem.tsx`

```tsx
<Bvh firstHitOnly>
  <GalaxyContent />
</Bvh>
```

Wraps the solar system content (Sun, planets, orbits) in a BVH acceleration structure from `three-mesh-bvh`. `firstHitOnly` stops after the first intersection, which is faster for click detection where we only care about the frontmost object.

### PerformanceMonitor + AdaptiveDpr

**File:** `src/components/SolarSystem.tsx`

```tsx
<PerformanceMonitor onDecline={() => void 0}>
  <AdaptiveDpr pixelated />
</PerformanceMonitor>
```

PerformanceMonitor measures average FPS over time and provides a 0-1 factor. AdaptiveDpr automatically adjusts the canvas DPR within the range set on `<Canvas dpr={[0.5, 1]}>`. When FPS drops, DPR decreases (rendering fewer pixels). `pixelated` uses CSS `image-rendering: pixelated` to avoid blurry upscaling.

---

## Three.js r183

### Points + Custom Shader (Starfield)

**File:** `src/components/Starfield.tsx`

The 119,600 HYG catalog stars render as a single `THREE.Points` object with a custom `THREE.ShaderMaterial`. This is ONE draw call for all stars.

**Geometry setup:**
```ts
const geo = new THREE.BufferGeometry();
geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));  // xyz per star
geo.setAttribute('absMag', new THREE.BufferAttribute(absMags, 1));      // absolute magnitude
geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));        // rgb from B-V temperature
geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0,0,0), 250_000);
```

**Why explicit boundingSphere:** The camera starts at origin and is always INSIDE the star cloud. Three.js computes bounding spheres and culls objects entirely outside the camera frustum. Without an explicit large bounding sphere, Three.js would compute a tight one, and frustum culling would hide stars behind the camera. We also set `frustumCulled={false}` on the JSX element as a belt-and-suspenders approach.

**Custom attributes:** `absMag` and `color` are custom per-vertex attributes. The vertex shader reads them to compute `gl_PointSize` (brighter stars = larger points) and pass color to the fragment shader. The formula matches inverse-square brightness: `gl_PointSize = BASE * pow(10, -SENSITIVITY * apparentMag)`.

### AdditiveBlending

Used extensively for glow effects:
- Atmosphere shader (`Planet.tsx`): `blending: THREE.AdditiveBlending` on the atmosphere sphere creates a rim glow that adds to the planet surface behind it
- Star sprites (`Starfield.tsx`): Additive blending makes overlapping stars brighter, not opaque
- Selection ring (`Planet.tsx`): `blending: THREE.AdditiveBlending` creates a teal glow ring
- Hover sprites (`StarInteraction.tsx`): Additive blending for the hover circle

**When to use:** Additive blending adds the fragment color to whatever is already in the framebuffer. It creates light-emitting effects (glows, flares, fire). It should NOT be used for opaque surfaces or UI elements.

### Dispose Pattern

Three.js does NOT automatically free GPU resources (textures, geometries, materials, render targets). You must call `.dispose()` explicitly. Failing to do so leaks VRAM until the page is closed or the WebGL context is lost.

**Our pattern (useDispose hook):**

`src/hooks/useDispose.ts`:
```ts
export function useDispose(resource: Disposable | null) {
  useEffect(() => {
    return () => { resource?.dispose(); };
  }, [resource]);
}
```

Used in `Planet.tsx`:
```ts
useDispose(planetGeo);
useDispose(atmosGeo);
useDispose(planetMat);
useDispose(atmosMat);
useDispose(ringGeo);
useDispose(ringMat);
useDispose(selRingGeo);
useDispose(selRingMat);
```

**CRITICAL PITFALL -- useDisposeAll with inline arrays:**

```ts
// WRONG -- creates new array reference every render, triggers cleanup EVERY RENDER
useDisposeAll([geo, mat]);

// RIGHT -- dispose each resource individually
useDispose(geo);
useDispose(mat);
```

`useDisposeAll` takes an array as its dependency. If you pass an inline array literal `[geo, mat]`, React sees a new array reference every render, runs the cleanup (disposing the resources!), and re-runs the effect. This causes resources to be disposed and re-created every single frame.

**TextureManager (LRU cache):**

`src/lib/TextureManager.ts` manages texture lifecycle with reference counting and LRU eviction:
- Max 40 textures in cache simultaneously
- `load(path)` increments refCount; `release(path)` decrements it
- When cache exceeds 40 entries, the least-recently-accessed texture with refCount=0 is disposed
- `useManagedTexture` hook handles load on mount and release on unmount
- Warns when textures exceed 1024x1024 (our max resolution rule)
- Supports KTX2 compressed textures via basis transcoder

### RingGeometry + ShaderMaterial (Planet Rings)

Saturn and Uranus use procedural ring shaders ported from Cosmos Journeyer (AGPL). The geometry is `THREE.RingGeometry(innerRadius, outerRadius, 64)` and the material is a `THREE.ShaderMaterial` with uniforms for seed, frequency, ice/dust albedo, and sun direction.

Key material properties for rings:
- `transparent: true` -- rings have gaps (alpha < 1)
- `side: THREE.DoubleSide` -- visible from both above and below
- `depthWrite: false` -- prevents depth artifacts with the planet surface behind

### Vector3.project() for Screen-Space Projection

Used in `SensorProjector.tsx` and `StarInteraction.tsx` to convert 3D world positions to 2D screen coordinates:

```ts
_v.copy(target.position);
_v.project(camera);
// _v.x and _v.y are now in NDC range [-1, 1]
screenX = (_v.x * 0.5 + 0.5) * size.width;
screenY = ((-_v.y) * 0.5 + 0.5) * size.height;
// _v.z > 1 means the point is behind the camera
```

This is the same math that drei's `<Html>` component uses internally, but we do it manually when we need the screen position in a DOM component (SensorReadout) that lives outside the Canvas.

---

## Zustand v5

### Store Structure

**File:** `src/stores/useAppStore.ts`

Single store with `create<AppState>()`. Contains:
- Selection state: `selectedPlanet`, `cameraTarget`, `flyTarget`
- Navigation state: `viewingConstellation`, `viewingStar`, `viewingSpacecraft`
- Scene state: `activeScene` (discriminated union: `{ type: 'galaxy' }` | `{ type: 'star-detail', systemId, galaxyPosition }` | etc.)
- UI state: `showOctree`, `showConstellations`, `sceneFading`, `webglLost`
- Actions: `selectPlanet()`, `setCameraTarget()`, `swapToStarSystem()`, `swapToGalaxy()`, etc.

### getState() vs Hook Selectors

**Rule: Inside useFrame, ALWAYS use `getState()`. In React render, use hook selectors.**

```ts
// In React component render — hook selector triggers re-render when value changes
const selectedPlanet = useAppStore((s) => s.selectedPlanet);

// In useFrame — getState() reads synchronously, zero re-renders
useFrame(() => {
  const { activeScene } = useAppStore.getState();
  const highlighted = useAppStore.getState().highlightedObject3D;
});
```

**Why:** Hook selectors subscribe to the store and trigger React re-renders when the selected value changes. Inside useFrame (which runs 60 times/second), a re-render would be catastrophic for performance. `getState()` reads the current snapshot synchronously without subscribing.

### Actions Modify Module-Level State

Several store actions directly mutate module-level objects (`worldOffset`, `cameraQuat`) instead of storing them in Zustand state:

```ts
swapToConstellation: (abbr) => {
  worldOffset.set(0, 0, 80);        // Direct mutation of module-level Vector3
  cameraQuat.setFromRotationMatrix(lookMat);  // Direct mutation
  set({ activeScene: { type: 'constellation-detail', abbr }, ... });
},
```

**Why:** Camera position/quaternion change every frame. Storing them in Zustand would trigger re-renders 60 times/second. Instead, they live as module-level `THREE.Vector3` and `THREE.Quaternion` in `src/core/floatingOrigin.ts`, mutated directly by `CameraController.useFrame` and store actions.

### Scratch Vectors in Store

Even the store uses module-level scratch vectors to avoid allocations:

```ts
const _scratchVec3 = new THREE.Vector3();  // module level

setCameraTarget: (position, radius) => {
  _scratchVec3.copy(position);
  set({ cameraTarget: { position: _scratchVec3.clone(), radius } });
},
```

Note the `.clone()` -- the store state must own its own Vector3 instance, but we use a scratch vector for the intermediate `copy()` to check for no-op updates before cloning.

### Second Store: usePanelStore

`src/stores/usePanelStore.ts` manages UI panel state (atlas open/minimized/hidden, codex, search). It is separate from useAppStore to prevent UI state changes from re-rendering 3D components.

---

## framer-motion

### AnimatePresence -- Exit Animations

**File:** `src/components/ui/CommandPalette.tsx`, `src/components/ui/MainHUD.tsx`

AnimatePresence enables exit animations on components that are conditionally rendered. Without it, React instantly removes DOM elements -- with it, the element stays in the DOM until its `exit` animation completes.

**CommandPalette usage:**
```tsx
<AnimatePresence>
  <motion.div
    key="command-palette"
    initial={{ opacity: 0, y: -20 }}
    animate={{ opacity: 1, y: 0 }}
    exit={{ opacity: 0, y: -20 }}
    transition={{ duration: 0.25, ease: 'easeOut' }}
  >
    {/* search results */}
  </motion.div>
</AnimatePresence>
```

**MainHUD usage** (planet overlay transitions):
```tsx
<AnimatePresence mode="wait">
  <PlanetOverlay key={overlayPlanetData.name} ... />
</AnimatePresence>
```

**mode="wait":** The entering component waits until the exiting component's animation completes. Used for sequential content transitions (switching between planet detail overlays).

### Staggered List Animations (CommandPalette)

Search results animate in with staggered delays:
```tsx
<motion.div
  initial={{ opacity: 0, x: -8 }}
  animate={{ opacity: 1, x: 0 }}
  transition={{ duration: 0.15, delay: globalIdx * 0.04 }}
>
```

Each result item slides in from the left with a 40ms stagger. This creates a cascading reveal effect.

### Critical Pitfalls

1. **AnimatePresence must wrap the conditional, not be inside it:**
   ```tsx
   // WRONG -- AnimatePresence unmounts with the component, no exit animation
   {isOpen && <AnimatePresence><motion.div exit={...} /></AnimatePresence>}

   // RIGHT -- AnimatePresence stays mounted, manages child lifecycle
   <AnimatePresence>{isOpen && <motion.div exit={...} />}</AnimatePresence>
   ```

2. **Children need unique `key` props.** AnimatePresence tracks components by key. Without a key, React cannot tell which component is exiting vs entering.

3. **Do not wrap in Fragment inside AnimatePresence.** Each direct child must be a motion component with a unique key. Fragments prevent AnimatePresence from tracking individual children.

---

## Tailwind CSS 4 + Custom Glassmorphism

### Tailwind Usage

Tailwind is used for utility classes on DOM overlays (NOT on 3D content). Examples from Planet.tsx:
```tsx
<div className="bg-black/70 backdrop-blur px-3 py-1 rounded-full text-white text-sm whitespace-nowrap border border-white/20">
```

### Custom Glass Classes

Defined in `src/styles/glass.css` (or equivalent), used throughout the UI:
- `.glass` -- base glassmorphism: `rgba(255, 255, 255, 0.07)` background + `backdrop-filter: blur(8px) saturate(1.2)` + subtle border
- `.glass-glow` -- adds ambient box-shadow glow
- `.hud-title`, `.hud-subtitle`, `.hud-label`, `.hud-value`, `.hud-body` -- typography tokens
- `.hud-scroll` -- custom scrollbar styling
- `.hud-search` -- search input styling
- `.hud-slide-left` -- panel slide-in animation

### Category Neon Colors

Each content category has an RGB triplet used for borders, glows, and text:
- Solar System: teal `[62, 218, 224]`
- Constellations: amber `[232, 168, 64]`
- Deep Space: coral `[224, 96, 85]`
- Missions: green `[74, 222, 128]`

These are applied via inline styles using CSS custom properties:
```tsx
function catColorVars(rgb) {
  return { '--cat-r': rgb[0], '--cat-g': rgb[1], '--cat-b': rgb[2], '--cat-color': `rgb(...)` };
}
```

---

## Post-Processing (@react-three/postprocessing v3)

### Bloom

**File:** `src/components/SolarSystem.tsx`

```tsx
<EffectComposer>
  <Bloom intensity={1.5} luminanceThreshold={0.6} luminanceSmoothing={0.3} mipmapBlur />
</EffectComposer>
```

- `luminanceThreshold: 0.6` -- only fragments brighter than 0.6 get bloom. This prevents dark surfaces from glowing.
- `mipmapBlur` -- uses mipmap-based blur which is faster than Gaussian and produces smoother results.
- `intensity: 1.5` -- moderate bloom. Stars and the Sun have `toneMapped: false` on their materials, which means their raw color values (> 1.0) pass through to the bloom filter at full brightness.

**Why toneMapped: false matters:** By default, R3F applies ACESFilmic tone mapping to all materials. This compresses HDR values into [0, 1]. For stars and the Sun, we disable tone mapping so their bright values reach the bloom threshold and create visible glow.

---

## Vite 7 + vite-plugin-glsl

### GLSL Imports

`vite-plugin-glsl` allows importing `.glsl` files directly as strings:

```ts
import vertexShader from '../shaders/star.vert.glsl';
import fragmentShader from '../shaders/star.frag.glsl';
```

These are passed to `THREE.ShaderMaterial({ vertexShader, fragmentShader, ... })`. Vite processes them at build time -- no runtime fetch.

### Lazy Loading

Scene detail views are lazy-loaded to avoid downloading code for views the user may never visit:

```ts
const StarDetail = lazy(() => import('./StarDetail').then(m => ({ default: m.StarDetail })));
const ConstellationDetail = lazy(() => import('./ConstellationDetail').then(m => ({ default: m.ConstellationDetail })));
const SpacecraftDetail = lazy(() => import('./SpacecraftDetail').then(m => ({ default: m.SpacecraftDetail })));
```

Each is wrapped in `<Suspense fallback={null}>` inside the Canvas. The `null` fallback means the rest of the scene keeps rendering while the chunk downloads.

---

## Floating Origin Pattern

**Files:** `src/core/floatingOrigin.ts`, `src/components/WorldGroup.tsx`, `src/components/CameraController.tsx`

### Why

Three.js uses 32-bit floats for vertex positions. At distances > 10K units from origin, floating-point precision degrades and objects start to jitter. Our star distances reach 250K+ units.

### How

The camera is ALWAYS at position `(0, 0, 0)`. Instead of moving the camera, we move the ENTIRE WORLD in the opposite direction via `worldOffset` (a module-level `THREE.Vector3`).

`WorldGroup.tsx` applies the negated offset every frame:
```ts
useFrame(() => {
  groupRef.current.position.set(-worldOffset.x, -worldOffset.y, -worldOffset.z);
});
```

This keeps all geometry near the origin where float32 precision is best, while the user perceives camera movement through space.

### Module-Level Shared State

```ts
// src/core/floatingOrigin.ts
export const worldOffset = new THREE.Vector3();   // "camera position" in galaxy space
export const cameraQuat = new THREE.Quaternion();  // camera orientation
export const dragState = { distance: 0 };          // accumulated drag pixels
export const flightState = { active: false, intensity: 0 };
```

These are NOT in Zustand because they change every frame. Storing them in Zustand would trigger re-renders at 60fps. Instead, they are plain mutable objects read directly by useFrame callbacks.
