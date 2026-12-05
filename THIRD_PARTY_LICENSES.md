# Third-Party Licenses

The code of Galactic Navigator is licensed under the [GNU AGPL-3.0](LICENSE). This file lists the material by other authors that the project uses or adapts, and the terms it comes under. Where the terms are not stated in the repository, the entry says so.

## Cosmos Journeyer: shader code

Several GLSL shaders are adapted from [Cosmos Journeyer](https://github.com/BarthPaleologue/CosmosJourneyer) by Barthélemy Paléologue, licensed under **AGPL-3.0**. Original copyright: © 2024 Barthélemy Paléologue <barth.paleologue@cosmosjourneyer.com>. These derivative works are subject to the [GNU Affero General Public License v3.0](https://www.gnu.org/licenses/agpl-3.0.html).

| File | Origin |
|------|--------|
| `src/shaders/sun.vert.glsl` | Ported from the starMaterial shader |
| `src/shaders/proceduralRing.vert.glsl` | Based on the rings shader |
| `src/shaders/proceduralRing.frag.glsl` | Based on ringsPatternLUT.glsl |
| `src/shaders/rockyPlanet.vert.glsl` | Adapted from telluricPlanetMaterial |
| `src/shaders/gasPlanet.vert.glsl` | Adapted from gasPlanetMaterial |
| `src/shaders/gasPlanet.frag.glsl` | Based on gasPlanetMaterial (4D simplex noise) |
| `src/components/SunLensFlare.tsx` (inline shader) | Based on lensflare.glsl, which Cosmos Journeyer in turn based on [a Shadertoy shader](https://www.shadertoy.com/view/wlcyzj) |
| `src/lib/specrend.ts` | TypeScript port of the specrend utility |
| `src/shaders/nebula.frag.glsl` (not used at the moment) | Based on starmapNebulaFog.glsl |
| `src/shaders/lensflare.frag.glsl` (not used at the moment) | Based on lensflare.glsl |

`src/shaders/cosmos/` contains unmodified reference copies of Cosmos Journeyer shaders. They are not imported by any runtime code and are not part of the production bundle.

## Other shader code

| File | Origin | Terms |
|------|--------|-------|
| `src/shaders/rockyPlanet.frag.glsl` | Adapted from a procedural planet renderer by jsulpis | GPL-3.0, as stated in the file (compatible with AGPL-3.0) |
| `src/shaders/gasGiant.frag.glsl` | Uses techniques from form.dev (noise/jupiter-shader) and Shadertoy examples | not stated in the repository |
| Landing-page shader in `src/components/ui/GalaxyMenuCanvas.tsx` | Based on a 2015 galaxy shader by Frank Hugenroth | not stated in the repository |

## Bundled libraries

| Files | Library | Terms |
|-------|---------|-------|
| `public/draco/` | [Draco](https://github.com/google/draco) decoder by Google | Apache-2.0 |
| `public/basis/` | [Basis Universal](https://github.com/BinomialLLC/basis_universal) transcoder by Binomial | Apache-2.0 |

npm dependencies keep their own licences, listed in their packages.

## Textures, models, data and audio

These materials belong to their respective owners and are used under their own terms, not under this project's license. For the datasets in `docs/codex-data/`, the terms are as recorded in each file's metadata.

| Material | Source | Terms |
|----------|--------|-------|
| Planet textures and the sky background (`textures/cosmos/milkyway_4k.jpg`, which appears to be the Solar System Scope Milky Way texture) | [Solar System Scope](https://www.solarsystemscope.com/textures/) | CC BY 4.0 |
| Milky Way panoramas `eso_milkyway*.jpg` (in the repository, not used at the moment) | [ESO](https://www.eso.org/public/images/) | see source |
| Moon textures, mission images and descriptions | NASA / USGS, [NASA Image Library](https://images.nasa.gov/), NASA APOD | Public domain |
| Spacecraft models | [NASA 3D Resources](https://github.com/nasa/NASA-3D-Resources) | see source |
| Asteroid and ʻOumuamua models (`asteroid.glb`, `asteroid2.glb`, `oumuamua.glb`) | believed to come from Cosmos Journeyer's assets; origin not recorded | to be confirmed |
| Star catalogue | [HYG Database](https://github.com/astronexus/HYG-Database) v4.1, [ESA Gaia DR3](https://gea.esac.esa.int/) | see source |
| Constellation line data | [three-starmap](https://github.com/mathiasbno/three-starmap) (npm package) | MIT |
| Exoplanets and orbital elements | [NASA Exoplanet Archive](https://exoplanetarchive.ipac.caltech.edu/), [JPL Horizons](https://ssd.jpl.nasa.gov/horizons/) | see source |
| Exoplanet descriptions | [Open Exoplanet Catalogue](https://github.com/OpenExoplanetCatalogue/open_exoplanet_catalogue) | MIT |
| Star name origins | [cyschneck/iau-star-names](https://github.com/cyschneck/iau-star-names) | MIT |
| Habitable exoplanet list | [Stellarium](https://github.com/Stellarium/stellarium-data) stellarium-data | GPL-2.0+ |
| Constellation mythology | [Stellarium](https://github.com/Stellarium/stellarium-skycultures) sky cultures | CC BY-SA 4.0 |
| Constellation articles | [NOIRLab](https://noirlab.edu/) | CC BY 4.0 |
| Messier object images and data | NASA Hubble Messier Catalog | Public domain |
| Educational text | [Wikipedia](https://bg.wikipedia.org/) | CC BY-SA |
| Music (`public/audio/*.ogg`) | Original tracks by the author, created with [Suno](https://suno.com) | Not covered by the AGPL-3.0 license; not for reuse |
