# Use Cases -- Why We Use What

For each major feature, this document explains the specific need, the tool chosen, why that tool was chosen over alternatives, known gotchas, and alternatives that were considered.

---

## 1. Rendering 120K Stars (Starfield.tsx)

**Need:** Display 119,600 HYG catalog stars at their real 3D positions with correct colors (B-V temperature) and brightness-dependent sizes, in a single draw call.

**Tool:** `THREE.Points` + `THREE.ShaderMaterial` + `THREE.BufferGeometry` with custom attributes (`position`, `absMag`, `color`).

**Why Points:** Each star is a single vertex rendered as a screen-space square (point sprite). 120K vertices in one Points object = one draw call. Using individual meshes (120K `<mesh>` components) would create 120K draw calls and crash the GPU.

**Why custom shader:** The built-in `PointsMaterial` does not support brightness-dependent sizing based on absolute magnitude, nor spectral color from B-V index. Our vertex shader computes apparent magnitude from absolute magnitude and distance, then maps it to `gl_PointSize` via `BASE * pow(10, -SENSITIVITY * appMag)`. The fragment shader samples a star particle texture for the 4-ray star shape.

**Why BufferGeometry with custom attributes:** `absMag` (Float32Array, 1 component per vertex) and `color` (Float32Array, 3 components per vertex) are custom per-star data that the shader reads. BufferAttributes are the Three.js mechanism for passing per-vertex data to shaders.

**Gotcha -- bounding sphere:** The camera is INSIDE the star cloud. Three.js's automatic bounding sphere computation + frustum culling would hide stars behind the camera. We set an explicit `geo.boundingSphere = new Sphere(origin, 250000)` AND `frustumCulled={false}` on the JSX element.

**Gotcha -- module-level texture:** The star particle texture is loaded at module level (`const starTexture = new THREE.TextureLoader().load(...)`) outside any React component. This ensures it loads once regardless of remounts.

**Alternative considered:** drei `<Stars>` component -- provides decorative random star backdrop but does not support real astronomical positions, magnitudes, or spectral colors. Not suitable for scientific data.

---

## 2. Star Hover Detection (StarInteraction.tsx)

**Need:** Detect which star the mouse is hovering over among 120K stars, without lag.

**Tool:** Custom Octree spatial index (`src/core/Octree.ts`) + angular distance calculation in `useFrame`.

**Why Octree, not R3F raycasting:** R3F's default raycaster would test all 120K points every frame -- far too slow. Our Octree partitions 3D space into cells. `octree.queryRay(cx, cy, cz, dx, dy, dz, threshold)` returns only the ~5-50 stars near the mouse ray, then we compute angular distance to find the closest.

**Why angular distance, not Euclidean:** Stars at different distances should be selectable based on their apparent screen position. A star 10 parsecs away at the mouse position is more important than a star 1000 parsecs away that is slightly closer in 3D but invisible on screen.

**Why throttled (every 3rd frame):** Octree queries + angular math for ~50 candidates is fast but not free. Running every frame wastes CPU when the mouse hasn't moved. We skip 2 frames and only run when `mouseRef.current.moved` is true.

**Why minimum rendered size filter:** Faint stars (small `gl_PointSize`) are invisible on screen. We compute what the shader would output as point size and skip stars below `MIN_RENDERED_SIZE = 5.0`. This prevents hovering over invisible stars.

**Gotcha -- shader constant sync:** The `computeRenderedSize()` function must match the vertex shader formula exactly (`SHADER_BASE`, `SHADER_SENSITIVITY`). If the shader changes, this function must be updated too.

**Alternative considered:** `three-mesh-bvh` for raycast acceleration -- installed but not used for stars. BVH accelerates mesh raycasting, not point cloud angular queries. Our Octree is purpose-built for the angular distance use case.

---

## 3. Star Labels (StarLabels.tsx)

**Need:** Show star names in 3D space that face the camera and scale proportionally to distance, maintaining a constant angular size on screen.

**Tool:** drei `<Billboard>` + `<Text>` components.

**Why Billboard:** Automatically rotates its children to face the camera every frame. Without it, text would appear edge-on when the camera orbits around a star. Billboard solves this with a simple quaternion copy from the camera.

**Why Text over Html:** Text renders as SDF (Signed Distance Field) geometry inside the WebGL context. It participates in 3D depth sorting, respects the camera's projection, and scales with distance naturally. Html creates DOM elements that float above the canvas -- they do not scale with 3D distance and require manual size adjustments.

**Why fontSize scaled by distance:** `fontSize = Math.max(3, dist * FONT_SCALE)` makes the text proportional to the star's distance from origin. Stars far away get larger text (in world units) so they appear the same angular size on screen regardless of distance. The `Math.max(3, ...)` prevents text from becoming invisibly small for nearby stars.

**Gotcha -- outlineWidth is critical:** Without the black outline (`outlineWidth={0.02}, outlineColor="#000000"`), star name text is nearly unreadable against bright star backgrounds. The outline provides contrast.

**Alternative considered:** drei `<Html>` -- would work for labeling but creates DOM nodes per star. With 50+ bright star labels, that is 50+ DOM elements competing with the canvas for compositing. Text renders entirely in WebGL.

---

## 4. Planet Selection Ring (Planet.tsx)

**Need:** Visual highlight when a planet is hovered or selected -- a glowing teal ring that rotates slowly and pulses.

**Tool:** `THREE.RingGeometry` + `THREE.MeshBasicMaterial` with `AdditiveBlending`.

**Why RingGeometry:** A flat ring around the planet. `RingGeometry(innerRadius, outerRadius, segments)` creates an annular shape that sits at the planet's position.

**Why AdditiveBlending:** Adds the teal color to whatever is behind the ring (the planet surface, space background). This creates a glow effect without occluding the planet. Normal blending would paint an opaque teal ring that hides part of the planet.

**Why MeshBasicMaterial:** The ring is pure UI decoration -- it should not respond to lighting (no shadows, no shading). MeshBasicMaterial is unlit and cheaper than MeshStandardMaterial.

**Why animated in useFrame:** The ring rotates (`rotation.z += RING_ROT_SPEED * 0.016`), faces the camera with a 15-degree tilt (`quaternion.setFromEuler(_ringEuler)`), and pulses opacity (`0.45 + 0.15 * Math.sin(t * PI)`). These animations happen at 60fps and would cause re-renders if driven by React state.

**Gotcha -- useMemo + useDispose:** Both the geometry and material are created in `useMemo` and disposed via `useDispose(selRingGeo)` and `useDispose(selRingMat)`. Without useMemo, new objects would be created every render. Without useDispose, they would leak VRAM on unmount.

**Alternative considered:** drei `<Outlines>` -- provides a mesh outline effect but wraps the entire mesh, not a floating ring. Does not support the specific "floating ring with tilt and pulse" aesthetic. `<Ring>` from drei could replace the manual RingGeometry but offers no advantage for our use case since we need custom material properties.

---

## 5. Planet Info Card (SensorReadout.tsx + SensorProjector.tsx)

**Need:** Display a data card next to a selected planet that follows it on screen as the planet orbits, with a tether line connecting the card to the planet's projected position.

**Tool:** Two-part architecture:
1. `SensorProjector` (inside Canvas) -- uses `useFrame` + `Vector3.project()` to compute screen coordinates
2. `SensorReadout` (outside Canvas) -- pure DOM component that reads projected coordinates from a shared module-level ref

**Why two components:** The screen position must be computed inside the Canvas (where `camera` and `size` are available via useFrame). But the data card is a complex DOM structure (text, buttons, SVG tether line) that should NOT be rendered via drei `<Html>` because:
- Html creates a DOM subtree inside a portal managed by R3F, which has different event timing
- We need precise control over z-index and pointer events relative to other UI panels
- The card has interactive buttons that trigger Zustand actions -- easier with regular React

**Why module-level ref (sensorScreenPos):**
```ts
// src/core/sensorState.ts
export const sensorScreenPos = { x: 0, y: 0, valid: false };
```

SensorProjector writes to this every frame. SensorReadout reads it via `setInterval` at ~30fps. This avoids passing data through Zustand (which would trigger re-renders) or through React context.

**Why setInterval in SensorReadout:** We poll at 33ms (~30fps) instead of using `requestAnimationFrame` because:
- The card only needs to update its position smoothly, not at full render rate
- 30fps position updates are indistinguishable from 60fps for a DOM element moving a few pixels per frame
- Lower update rate = fewer React re-renders for the DOM overlay

**Gotcha -- behind-camera check:** When `_v.z > 1` after projection, the planet is behind the camera. We set `valid = false` to hide the card rather than showing it at a nonsensical position.

**Gotcha -- auto-dismiss timing:** The card auto-dismisses on scroll, but with a 500ms grace period after selection. This prevents the programmatic camera movement (flying to the planet) from accidentally dismissing the card.

**Alternative considered:** drei `<Html>` with the card rendered inside Canvas. This works (and is used for the simpler planet name label) but gives less control over DOM stacking, events, and the tether SVG line.

---

## 6. Camera System (CameraController.tsx)

**Need:** Free-flight camera with mouse drag rotation, scroll-wheel movement, WASD controls, fly-to animations, and orbit-follow mode around selected objects.

**Tool:** Single `useFrame` callback + module-level quaternion/position + phase-based handler system.

**Why not drei camera controls (OrbitControls, FlyControls):** Our camera system has unique requirements:
- The camera is always at `(0, 0, 0)` (floating origin pattern) -- standard controls expect the camera to move
- We need seamless transitions between free-flight, fly-to animation, orbit-follow, and constellation-detail fixed camera
- Phase-based architecture (aligning -> pausing -> flying -> follow) with progress refs for smooth interpolation
- Speed scales with distance from origin -- near planets it is slow, in deep space it is fast

**Why module-level quaternion:**
```ts
const _euler = new THREE.Euler();     // scratch for mouse rotation
const _forward = new THREE.Vector3(); // scratch for scroll movement
const _tmpQuat = new THREE.Quaternion();
```

Mouse drag applies euler rotation to `cameraQuat` (module-level shared quaternion). Scroll wheel reads the forward direction from `cameraQuat` and adds to `worldOffset`. All mutation, zero React state.

**Why phase handlers in separate module:** Camera logic is split into handler functions (`handleFlightInit`, `handleAligning`, `handlePausing`, `handleFlying`, `handleFollow`, `handleWASD`, `handleRoll`) imported from `src/core/cameraPhases.ts`. Each handler receives shared refs and returns early if its phase is not active. This keeps the useFrame callback clean and each phase testable.

**Gotcha -- passive: false on wheel:** `canvas.addEventListener('wheel', onWheel, { passive: false })` is required to call `e.preventDefault()`. Without it, the browser scrolls the page AND zooms the camera simultaneously.

**Gotcha -- Escape key cascade:** Pressing Escape goes through a priority cascade: cancel flight -> deselect planet -> deselect constellation -> return to galaxy. Each level checks if it handled the event and sets `handled = true` to prevent falling through.

---

## 7. Warp Transition (Scene Swap)

**Need:** Seamless visual transition when navigating between galaxy view, star system detail, constellation detail, and spacecraft detail.

**Tool:** CSS animation on canvas wrapper + Zustand scene state + conditional rendering.

**Why CSS transition, not WebGL:** The warp effect (scale + blur + fade) affects the ENTIRE canvas output. Doing this in WebGL would require rendering to a texture, then post-processing that texture -- expensive and complex. CSS `transform: scale()` + `filter: blur()` + `opacity` on the canvas DOM element achieves the same visual at zero GPU cost.

**Why conditional rendering, not visibility:** Components are conditionally rendered (`{sceneType === 'star-detail' && <StarDetail />}`) rather than `visible={false}`. This ensures unmounted components dispose their GPU resources (textures, geometries, materials). Setting `visible={false}` keeps everything in VRAM.

**Why double-buffer for star-to-star hops:** When flying from star A to star B, we pre-mount star B's detail view (invisible, `visible={false}`) while star A is still visible. This triggers shader compilation (`gl.compileAsync`) for star B before the swap, preventing a visible stutter when the scene switches. The `SceneCompiler` component manages this.

**Gotcha -- saveGalaxyCamera/restoreGalaxyCamera:** Before entering a detail view, we save the camera's galaxy position and orientation. When returning to galaxy view, we restore them. Without this, the user would lose their place in the galaxy.

---

## 8. Command Palette Search (CommandPalette.tsx)

**Need:** Quick search across all navigable objects (planets, stars, constellations, missions) with keyboard navigation and categorized results.

**Tool:** framer-motion `AnimatePresence` + `motion.div` for entry/exit animations. Pure React for search logic.

**Why framer-motion:** The palette slides in from the top (`initial={{ opacity: 0, y: -20 }}`) and slides out on close (`exit={{ opacity: 0, y: -20 }}`). Without AnimatePresence, the component would instantly disappear when `isOpen` becomes false -- no exit animation.

**Why debounced search:** Search input is debounced at 150ms via `setTimeout`. This prevents re-filtering 200+ items on every keystroke. The debounced value triggers `useMemo` recomputation of search results.

**Why staggered results:** Each result item has a `delay: globalIdx * 0.04` on its entrance animation. This creates a cascading reveal that feels responsive without overwhelming the user.

**Why grouped by category with limits:** Results are grouped by category (Solar System, Constellations, Stars, Missions) with max 5 per category and max 20 total. This prevents one category (e.g., 88 constellations matching "a") from drowning out results from other categories.

**Gotcha -- resetRef pattern:** The parent component passes a `resetRef` that CommandPalette populates with a reset function. Before opening the palette, the parent calls `resetRef.current?.()` to clear previous search state. This avoids stale search results flashing when reopening.

---

## 9. Glassmorphism UI Panels (MainHUD.tsx)

**Need:** Translucent, blurred UI panels with category-colored accents, breadcrumb navigation, and animated decorative elements.

**Tool:** Custom CSS classes (`.glass`, `.glass-glow`) + inline styles with CSS custom properties + imperative DOM animations (Web Animations API).

**Why custom CSS, not Tailwind alone:** The glassmorphism effect requires `backdrop-filter: blur(8px) saturate(1.2)` + semi-transparent background + subtle borders + box-shadow combinations. These are too verbose for Tailwind utility classes and need to be reusable across 10+ panel components.

**Why CSS custom properties for category colors:** Each category (Solar System, Constellations, etc.) has a unique neon color. We set `--cat-r`, `--cat-g`, `--cat-b`, `--cat-color` as CSS custom properties on the panel container, then reference them in child elements. This avoids passing RGB values through 5 levels of React props.

**Why OrganicBeam imperative animation:** The decorative light beam that sweeps down the panel edge uses `requestAnimationFrame` + direct DOM manipulation (`el.style.top`, `el.style.opacity`). Using React state for this would trigger re-renders at 60fps for a purely decorative effect. The Web Animations API (`el.animate(...)`) is used for the pulse effect on the minimized category icon.

**Why three panel states (hidden/minimized/open):** The panel has three visual states managed by `usePanelStore`:
- `hidden` -- returns null, no DOM at all
- `minimized` -- narrow icon sidebar (46px wide)
- `open` -- full panel with categories, search, content

This is controlled by a separate store (`usePanelStore`) to prevent UI state changes from re-rendering 3D components that subscribe to `useAppStore`.

---

## 10. Texture Management (useTexture.ts + TextureManager.ts)

**Need:** Load planet/moon textures on demand, cache them across components, and evict old textures when VRAM budget is exceeded.

**Tool:** Custom `TextureManager` class (LRU cache with reference counting) + `useManagedTexture` React hook.

**Why custom manager, not drei `useTexture`:** drei's `useTexture` hook loads textures via Three.js's `TextureLoader` and caches them per-URL, but does not support:
- Reference counting (knowing when all components using a texture have unmounted)
- LRU eviction (automatically disposing the least-recently-used texture when the cache is full)
- A configurable max texture count (our budget is 40 simultaneous textures)
- KTX2 compressed texture support via basis transcoder

**Why 40-texture limit:** Each 1024x1024 RGBA texture uses ~4MB of VRAM. 40 textures = ~160MB VRAM. Combined with geometries, shaders, and the framebuffer, this keeps total VRAM usage under 500MB -- safe for integrated GPUs.

**Why reference counting:** When a Planet component unmounts (e.g., zooming away), it calls `textureManager.release(path)` which decrements refCount. The texture stays in cache (fast if the user zooms back) but is eligible for eviction. When another component loads a new texture and the cache exceeds 40 entries, the least-recently-accessed texture with refCount=0 is disposed.

**Why `useManagedTexture` returns null initially:** The hook uses `useState<Texture | null>(null)` and sets the texture asynchronously after load completes. Components must handle `null` gracefully -- typically by showing a fallback color material until the texture loads.

**Gotcha -- cancelled flag:** The hook uses a `cancelled` boolean that is set to `true` in the useEffect cleanup. If the component unmounts before the texture loads, the callback checks `if (!cancelled)` before setting state. Without this, React warns about setting state on unmounted components.

---

## 11. Atmosphere Glow (Planet.tsx)

**Need:** A soft, colored glow around each planet's rim that suggests atmosphere.

**Tool:** `THREE.ShaderMaterial` with Fresnel rim shader + `THREE.BackSide` rendering + `AdditiveBlending`.

**Why custom shader:** The Fresnel effect (brighter at glancing angles, transparent when viewed head-on) cannot be achieved with standard Three.js materials. The fragment shader computes `pow(1.0 - dot(viewDir, normal), power)` to create the rim glow.

**Why BackSide:** The atmosphere sphere is 8% larger than the planet (`radius * 1.08`). Rendering only the back faces means the glow appears as a rim around the planet's silhouette. The front faces (which would cover the planet surface) are not drawn.

**Why AdditiveBlending + depthWrite false:** Additive blending adds the glow color to the planet surface behind it. `depthWrite: false` prevents the transparent atmosphere from occluding objects behind it in the depth buffer.

**Why per-planet colors:** Each planet has a scientifically-inspired atmosphere color: Earth is blue (#4488ff), Mars is orange-red (#cc6644), Venus is amber (#e8b862). These are stored in the `ATMOSPHERE_COLORS` record.

**Alternative considered:** drei `<Outlines>` -- creates a mesh outline effect but does not support color, Fresnel falloff, or additive blending. It is designed for selection highlights, not atmospheric effects.

---

## 12. Gas Giant Storm Animation (Planet.tsx)

**Need:** Animated storm bands on Jupiter and Saturn that distort the base texture.

**Tool:** Custom `THREE.ShaderMaterial` with `gasGiant.vert.glsl` / `gasGiant.frag.glsl` + time uniform updated in useFrame.

**Why custom shader over MeshStandardMaterial:** MeshStandardMaterial renders a static texture. Gas giants need animated band distortion that varies over time. The shader samples the planet's JPG texture but applies time-dependent UV distortion to simulate atmospheric turbulence.

**Why time uniform in useFrame:**
```ts
useFrame(({ clock }) => {
  if (isGasGiant) {
    const mat = meshRef.current.material as THREE.ShaderMaterial;
    if (mat.uniforms?.u_time) mat.uniforms.u_time.value = clock.getElapsedTime();
  }
});
```

The uniform is updated directly via ref access -- no React state, no re-renders.

**Gotcha -- shader switch on texture load:** The planet material is created in `useMemo` and depends on `planetTexture`. Before the texture loads, a fallback `MeshLambertMaterial` with a solid color is used. When the texture loads, `useMemo` recomputes and creates the ShaderMaterial. The old material is disposed via `useDispose(planetMat)`.

---

## 13. Kepler Orbit Animation (Planet.tsx)

**Need:** Planets orbit the Sun on elliptical paths using real JPL orbital elements (eccentricity, period, mean anomaly at epoch).

**Tool:** Kepler equation solver + trigonometric position calculation in `useFrame`.

**Why useFrame, not React state:** Orbit positions change every frame. Using React state would trigger 60 re-renders/second per planet (8 planets = 480 re-renders/second). Instead, we directly mutate `groupRef.current.position.x/z` in useFrame.

**Why Kepler equation:** Circular orbits (`x = r * cos(t)`) ignore eccentricity. Mercury's orbit (e=0.2056) is visibly elliptical. The Kepler equation `M = E - e*sin(E)` converts mean anomaly (which advances linearly with time) to eccentric anomaly (which accounts for the planet speeding up at perihelion and slowing at aphelion). We solve it via 10 iterations of fixed-point iteration.

**Why JPL mean anomaly at epoch:** Each planet starts at its REAL position from JPL's J2025 orbital data. Mercury starts at meanAnomalyDeg=174.796, Earth at 358.617, etc. This means the initial view shows planets at astronomically correct positions relative to each other.

---

## 14. Dynamic Planet Scaling (Planet.tsx)

**Need:** Ensure planets are always visible and clickable on screen, even when zoomed out far enough that their real size would be sub-pixel.

**Tool:** Screen-space size check in `useFrame` + dynamic `meshRef.current.scale.setScalar(scale)`.

**Why:** Mercury's radius is 0.16 units. At the default zoom level, it would be ~2 pixels on screen -- invisible and impossible to click. We compute the projected screen size: `screenPx = (radius / distance) * fovFactor`. If below `MIN_SCREEN_PX = 8`, we scale the mesh up so it appears at least 8 pixels.

**Why not LOD:** Three.js LOD switches between pre-made detail levels. We don't have multiple mesh resolutions for planets. We just need them to be visible. Scaling the existing mesh is simpler and achieves the goal.

**Gotcha -- scale reset:** When the camera approaches a planet, `screenPx` exceeds `MIN_SCREEN_PX` and we reset the scale to 1.0. Without this reset, the planet would appear oversized when viewed up close.

---

## 15. Constellation Lines (ConstellationLines.tsx)

**Need:** Draw constellation stick figures on a sky sphere that is always centered on the camera, projecting 2D RA/Dec coordinates to 3D positions every frame.

**Tool:** `THREE.LineSegments` + per-frame position update in `useFrame`.

**Why LineSegments:** All constellation lines in a single draw call. LineSegments interprets pairs of vertices as individual line segments (0-1, 2-3, 4-5, ...), unlike LineLoop which connects all vertices sequentially.

**Why per-frame projection:** Constellation lines must appear on a sky sphere of radius 450,000 centered on the camera (which is at `worldOffset`). As the camera moves through the galaxy, the sky sphere moves with it. We recompute every vertex position every frame by adding `worldOffset` to the RA/Dec-projected direction.

**Alternative considered:** Static sky sphere that moves with the camera via WorldGroup. This works for nearby constellations but introduces parallax for distant stars -- the line endpoints would not match the actual star positions in the Starfield. Per-frame projection ensures exact alignment.

---

## 16. Shader Compilation Pre-warming (SceneCompiler)

**Need:** Prevent visible stutter when entering a star system detail view for the first time (shader compilation can take 200-500ms).

**Tool:** `gl.compileAsync(scene, camera)` called in a `useEffect` when a new star system is mounted but still invisible.

**Why:** Three.js compiles shaders lazily -- the first time a material is rendered, the GPU compiles its GLSL code. For complex materials (star surface, procedural planets), this causes a visible frame drop. By calling `compileAsync` while the scene is invisible (mounted but `visible={false}`), we trigger compilation before the user sees the scene.

**Why double-requestAnimationFrame:** The `useEffect` wraps the compile call in two `requestAnimationFrame` callbacks. This ensures React has finished mounting all child components and their materials before we attempt compilation.

**Why loadingGate:** A module-level flag `loadingGate.ready` is set to `false` before compilation and `true` after. The CameraController checks this gate before starting the warp flight, ensuring the user does not arrive at an uncompiled scene.
