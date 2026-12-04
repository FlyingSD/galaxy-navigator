# Third-Party Licenses

## Cosmos Journeyer — Shader Code

Several GLSL shaders in this project are adapted from
[Cosmos Journeyer](https://github.com/BarthPaleologue/CosmosJourneyer)
by Barthélemy Paléologue, licensed under **AGPL-3.0**.

### Affected files

| File | Origin |
|------|--------|
| `src/shaders/sun.vert.glsl` | Ported from CosmosJourneyer starMaterial |
| `src/shaders/nebula.frag.glsl` | Based on starmapNebulaFog.glsl |
| `src/shaders/proceduralRing.vert.glsl` | Based on rings shader |
| `src/shaders/proceduralRing.frag.glsl` | Based on ringsPatternLUT.glsl |
| `src/shaders/rockyPlanet.vert.glsl` | Adapted from telluricPlanetMaterial |
| `src/shaders/lensflare.frag.glsl` | Based on lensflare.glsl |
| `src/shaders/gasPlanet.vert.glsl` | Adapted from gasPlanetMaterial |
| `src/shaders/gasPlanet.frag.glsl` | Based on gasPlanetMaterial (4D simplex noise) |
| `src/lib/specrend.ts` | TypeScript port of specrend utility |

### License

These derivative works are subject to the
[GNU Affero General Public License v3.0](https://www.gnu.org/licenses/agpl-3.0.html).

Original copyright: © 2024 Barthélemy Paléologue <barth.paleologue@cosmosjourneyer.com>

### Reference files (not used in production build)

The directory `src/shaders/cosmos/` contains unmodified reference copies of
Cosmos Journeyer shaders. These are **not imported** by any runtime code and
are excluded from the production bundle.

## Textures, models and data

These materials belong to their respective owners and are used under their own
terms, not under this project's license.

| Material | Source | Terms |
|----------|--------|-------|
| Planet and star-field textures | [Solar System Scope](https://www.solarsystemscope.com/textures/) | CC BY 4.0 |
| Milky Way panorama (`eso_milkyway*.jpg`) | [ESO](https://www.eso.org/public/images/) | see source |
| Moon textures, mission images and descriptions | NASA / USGS, [NASA Image Library](https://images.nasa.gov/), NASA APOD | Public domain |
| Spacecraft models | [NASA 3D Resources](https://github.com/nasa/NASA-3D-Resources) | see source |
| Star catalogue | [HYG Database](https://github.com/astronexus/HYG-Database), [ESA Gaia DR3](https://gea.esac.esa.int/) | see source |
| Exoplanets and orbital elements | [NASA Exoplanet Archive](https://exoplanetarchive.ipac.caltech.edu/), [JPL Horizons](https://ssd.jpl.nasa.gov/horizons/) | see source |
| Constellation mythology | [Stellarium](https://github.com/Stellarium/stellarium-skycultures) sky cultures | CC BY-SA 4.0 |
| Constellation articles | [NOIRLab](https://noirlab.edu/) | CC BY 4.0 |
| Educational text | [Wikipedia](https://bg.wikipedia.org/) | CC BY-SA |
