# Design decisions

Short records of the choices that shape the code, written as lightweight [architecture decision records](https://adr.github.io/): the situation, what was decided and what follows from it. Add a new entry when you make a choice that someone would otherwise undo by accident. Do not rewrite old entries; if a decision changes, add a new one that replaces it.

---

## 1. All stars are one `THREE.Points` object with a custom shader

**Context.** The sky shows tens of thousands of real stars at their true 3D positions, each with its own colour and a brightness that depends on the distance from the camera. One mesh per star would mean one draw call per star.

**Decision.** Every star is a vertex in a single `THREE.Points` object. A custom shader computes the apparent magnitude from the camera's position and turns it into a point size; colour and absolute magnitude are per-vertex attributes. drei's `<Stars>` was rejected because it only draws random decorative stars.

**Consequences.** All stars cost one draw call. The camera is inside the cloud, so the geometry has a large explicit bounding sphere and frustum culling is turned off. Any change to the size formula in `star.vert.glsl` must be repeated in `StarInteraction.tsx` (see decision 2).

## 2. Star picking uses an octree and angular distance, not raycasting

**Context.** Hover and click must find the star under the mouse among tens of thousands of points without slowing down the frame. R3F's raycaster would test every point, and `three-mesh-bvh` accelerates meshes, not point clouds.

**Decision.** A purpose-built octree (`src/core/Octree.ts`) returns the few stars near the mouse ray, and the closest one is chosen by angular distance on screen, so a nearby faint star does not beat a bright one the user is actually pointing at. Stars too small to see are skipped by repeating the shader's size formula, and the query runs only when the mouse has moved.

**Consequences.** Picking is cheap, but `computeRenderedSize()` and the shader must stay in sync.

## 3. The camera never moves: floating origin

**Context.** Distances of hundreds of thousands of scene units exceed what 32-bit floats on the GPU can represent precisely, and objects start to jitter.

**Decision.** The camera stays at (0, 0, 0). The world is moved by the opposite of `worldOffset` through `<WorldGroup>`.

**Consequences.** Everything that computes positions must know whether it works in world space or camera space. See [COORDINATE_SYSTEM.md](COORDINATE_SYSTEM.md).

## 4. Real parsecs for stars, a compressed scale for the Solar System

**Context.** At a true linear scale, the inner planets would be invisible next to Neptune, and the Solar System would be a dot next to the nearest star.

**Decision.** Stars use a linear 200 units per parsec. Solar System orbits use a power law, `24 · AU^0.55`, which spreads out the inner planets and compresses the outer ones; planet radii are exaggerated and planets never shrink below 8 px on screen.

**Consequences.** There are two scales in one scene, and exoplanet orbits in the star-detail scene use a third, logarithmic one (`exoOrbitRadius()`). Mixing them is a common mistake; the helpers in `src/lib/scaleUtils.ts` keep them apart.

## 5. The star catalogue is a pre-built binary decoded in a Web Worker

**Context.** Parsing a large text catalogue on the main thread would freeze the landing page.

**Decision.** `scripts/build-star-binary.mjs` writes `hyg_stars.bin` with 11 floats per star (positions already remapped and scaled). A Web Worker fetches it, converts B-V colour to RGB and returns GPU-ready arrays as transferable buffers. Star objects and the octree are then built in small chunks after the user enters.

**Consequences.** Changing the star data means re-running the build scripts. The main thread never parses the catalogue.

## 6. Textures go through a custom manager with reference counting and an LRU limit

**Context.** Planet and moon textures are loaded on demand and shared between components. drei's `useTexture` caches by URL but cannot tell when nobody uses a texture any more, has no eviction and no KTX2 support.

**Decision.** `TextureManager` (`src/lib/TextureManager.ts`) counts references, keeps at most 40 textures and disposes the least recently used one that nobody holds. At about 4 MB per 1K texture, that is roughly 160 MB of video memory, chosen to stay safe on integrated GPUs. `useManagedTexture` returns `null` until the texture has loaded, so components show a fallback colour first.

**Consequences.** Components must release what they load and handle the `null` state.

## 7. Planets move by Kepler's equation, outside React state

**Context.** Orbits should be elliptical and start from real positions, and updating React state for every planet on every frame would mean hundreds of re-renders per second.

**Decision.** Positions come from JPL orbital elements solved with Kepler's equation and are written straight to the objects inside `useFrame`. A simulation clock (`src/core/simTime.ts`) offers a fast mode and a live mode that shows the real positions for a chosen date.

**Consequences.** Other code reads planet positions from `planetPositions`, never from the static data.

## 8. Shaders are compiled before they are shown

**Context.** Three.js compiles a shader the first time it is drawn, which causes a visible stutter when a complex scene appears.

**Decision.** New scenes are mounted invisibly and compiled with `gl.compileAsync()`, and a flight waits at the `pausing` phase until compilation has finished. At startup the canvas is warmed up the same way while the landing page is shown.

**Consequences.** Arriving in a new star system does not stutter, at the cost of a short pause before long flights.

## 9. Labels are WebGL text, not HTML

**Context.** Star and planet names must face the camera, sort correctly in depth and keep a readable size.

**Decision.** drei's `<Billboard>` and `<Text>` render the labels inside the WebGL scene, with an outline for contrast. `<Html>` was rejected because every label would be a separate DOM element above the canvas.

**Consequences.** Labels are cheap and sorted in depth, but their size has to be scaled with distance in code.

## 10. Production calls some APIs through small PHP proxies

**Context.** The app is meant to run on plain static hosting, without a server of its own. Some public APIs (the NASA Exoplanet Archive, the JPL Small-Body Database and the translation services) cannot be called from the browser because of CORS, and repeated translations should not hit the free services every time.

**Decision.** Three PHP scripts in `public/api/` forward these requests, allow only the site's own origin and cache translations on the server. Development calls the services directly.

**Consequences.** The host needs PHP. `npm run preview` cannot reach the proxies.

## 11. The interface is in Bulgarian

**Context.** The app was built as a free educational tool for Bulgarian-speaking children and parents.

**Decision.** All text the user sees is in Bulgarian, and Codex articles come from Bulgarian Wikipedia first, with an English fallback and translation. Code, comments and commit messages are in English.

**Consequences.** Content scripts translate and clean Bulgarian text, and new UI text must be written in Bulgarian.

## 12. The code is licensed under AGPL-3.0

**Context.** The project is public as a portfolio piece. The author wants others to be able to learn from it, but not to republish it as their own closed product. Several shaders are also adapted from Cosmos Journeyer, which is AGPL-3.0.

**Decision.** The code is licensed under the GNU Affero General Public License v3.0 (December 2026). Anyone who runs a modified copy, including as a website, must publish its source under the same license and keep the copyright notice.

**Consequences.** Third-party material must be compatible and credited in [THIRD_PARTY_LICENSES.md](../THIRD_PARTY_LICENSES.md). Assets that are not code, such as the music, are not covered by this license.
