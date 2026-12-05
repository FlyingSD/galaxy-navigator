# Roadmap and current state

**Last updated:** 5 December 2026. Update this file whenever you finish, start or drop something, so the next person (or the next session) knows where to pick up.

## Where things stand

- **`main`:** the current version. The latest changes: the intro and ambient music keep working after an HDMI or Miracast display change, the star count shown in the app is corrected from "120 000" to "над 80 000", and `index.html` and `package.json` now state the AGPL-3.0 licence instead of "All rights reserved".
- **`prototype/earth-closeup`:** an unfinished Earth close-up view (terrain, map layers, seismic data) in `earth-prototype/`. It was never released.
- **Documentation:** rewritten and checked against the code on 5 December 2026 (README, ARCHITECTURE, COORDINATE_SYSTEM, DECISIONS, CONTRIBUTING, this file).

## Known issues

Confirmed in the code on the date above.

1. **Root-relative asset paths.** Most code loads `/data/`, `/textures/`, `/models/`, `/audio/`, `/basis/` and `/draco/` from the domain root instead of using `assetPath()` (`src/core/assetPath.ts`), in about two dozen files (for example `starWorker.ts`, `quizGenerator.ts`, `ambientMusic.ts`, `Nebulae.tsx`, `Planet.tsx`, `AsteroidBelt.tsx`, `Oumuamua.tsx`, `TextureManager.ts`, `Satellites.tsx`). Find them all with:
   ```bash
   git grep -nE "['\"\`]/(data|textures|models|audio|basis|draco)/" -- src ':!src/_archive'
   ```
   Until this is fixed, the app works only when those folders are available at the root of the domain. The PHP proxy URLs are hard-coded to `/galaxy-navigator/api/` (`nasaService.ts`, `wikiService.ts`).
2. **Contact form address in the code.** The landing-page form posts to FormSubmit with the author's e-mail address written into `LandingPage.tsx`. A fork would send its messages to the author. Move it to a build-time variable.
3. **Quality checks are red.** `tsc -b` passes. ESLint reports 98 errors and 77 warnings; Prettier would reformat 110 files; knip reports 44 unused files, three unused dependencies (`three-shadertoy-material`, `react-force-graph-3d`, `d3-force-clustering`) and three imported packages missing from `package.json` (`camera-controls`, `maath`, `detect-gpu`, which currently arrive through drei); Vitest: 9 of 80 tests fail, and 4 test files fail to load (`planets.test.ts`, `buildPOIData.test.ts`, `useDispose.test.ts` and an archived test that the Vitest config still picks up).
4. **Missing dev dependencies and leftover config.** `@playwright/test` (for `e2e/`) and `ktx2-encoder` (for `scripts/convert-to-ktx2.mjs`) are not in `package.json`. The `lint-staged` block in `package.json` is no longer used, since the pre-commit hook was emptied.
5. **About 145 MB of unused files ship with every build.** In `public/`: `data/gaia_stars.bin` (93 MB), `data/hyg_v42.csv` (33 MB), `data/hyg_v42.csv.gz` (13 MB), `data/hyg_v41.csv` (a 14-byte "404: Not Found" file), the ESO panoramas `textures/cosmos/eso_milkyway*.jpg` (16 MB), `data/octree/` and the other unused data files listed in ARCHITECTURE.
6. **Dead code outside `src/_archive/`.** Components that are never rendered: `MainHUD` (returns nothing in every state), `MainHUDContent`, `POIPanel`, `NavigationSelector`, `StellarProfile`, `OrbitalSimSpeed`, `ScaleIndicator`, `WelcomeBriefing`, `BlackHole`, `MinimapPanel`, `MinimapMarkers` and the `Globe*` components; also `src/core/starViewpoint.ts`, the only reader of the 8 MB `src/data/hyg_stars.json`. Unused state and effects: the CSS warp (`sceneFading` is never set to `true`), `toggleOctree` (no caller), `focusedConstellation` (never set), the screen position written by `SensorProjector` (never read) and the planet atmosphere material (created and disposed but never attached to a mesh). `npm run knip` gives the full file list.
7. **Star picking size does not match the shader.** `computeRenderedSize()` in `StarInteraction.tsx` uses `SHADER_BASE = 40`, while `star.vert.glsl` uses `50.0`.
8. **Dwarf planets are in the data but not drawn.** `DWARF_PLANETS` in `src/data/planets.ts` is used only by a test.
9. **Stale comments.** `App.tsx` mentions a command palette opened with "/" or "F" that no longer exists; `star.vert.glsl` says Sirius clamps at 65 px, while the code clamps at 80.

## To investigate

Not confirmed yet; check before acting.

- **Sky coordinates readout.** `GalacticCoordinates.tsx` computes RA as `atan2(-z, x)`. With the axis mapping in `build-star-binary.mjs` the inverse should be `atan2(x, z)`, so the readout may be off by 6 hours.
- **Turning off effects.** `SunLensFlare` registers a `useFrame` with priority 1, which makes React Three Fiber stop rendering automatically. If the user disables bloom or post-processing, the canvas may stop updating.
- **Content Security Policy.** `public/_headers` does not allow `images-api.nasa.gov` or `formsubmit.co` in `connect-src`. Check whether the host applies this file at all; if it does, NASA images and the contact form would be blocked.
- **Shader and asset licences.** The landing-page shader in `GalaxyMenuCanvas.tsx` is based on Frank Hugenroth's 2015 shader, `gasGiant.frag.glsl` cites Shadertoy techniques, and the lens flare comes from Cosmos Journeyer, which based it on a Shadertoy shader. Shaders published on Shadertoy often carry a non-commercial licence unless the author says otherwise, which would not fit AGPL. Confirm the original licences or replace the code. Also confirm where the asteroid and ʻOumuamua models come from (see THIRD_PARTY_LICENSES.md).
- **Keys 1–8.** The in-app help says they teleport to a planet; the handler in `App.tsx` appears only to select it. Check in the browser.

## Next steps

Suggested order:

1. Switch all public file URLs to `assetPath()` and test a build under a sub-path.
2. Move the contact address to a build variable.
3. Delete the unused data files and dead components; remove the unused dependencies (this also removes the need for `--legacy-peer-deps`).
4. Make `npm run check` pass: fix or delete the broken tests, add the missing dependencies, then fix lint and formatting.
5. Resolve the items under "To investigate".
6. Decide whether to finish the Earth close-up prototype or leave it on its branch.
