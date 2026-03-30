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
