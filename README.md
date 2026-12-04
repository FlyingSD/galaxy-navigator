# Galactic Navigator

Interactive 3D atlas of the universe — from the Milky Way and constellations down to the Solar System and planet surfaces. Built for education, powered by real NASA data.

![Galactic Navigator: flight from the landing screen into the Solar System](docs/media/demo.gif)

**Live:** [svetlinki.com/galaxy-navigator](https://svetlinki.com/galaxy-navigator/)

`main` contains the live version and its latest fixes. An Earth close-up view (terrain, map layers, seismic data) is an unreleased prototype kept on the [`prototype/earth-closeup`](../../tree/prototype/earth-closeup/earth-prototype) branch.

## Features

**Stars & Constellations**
- 119,600 real stars from the HYG catalog at true 3D positions
- 88 constellations with interactive labels and mythology
- Constellation detail view with projected star maps
- B-V color temperature rendering via custom GLSL shaders

**Solar System**
- 8 planets + 5 dwarf planets with JPL Horizons orbital elements
- 22 moons with NASA/USGS textures
- Procedural rings (Saturn, Uranus) via custom shaders
- Asteroid belt and Kuiper belt
- Sun with procedural surface and lens flare

**Exoplanets**
- 4,553 systems from the NASA Exoplanet Archive
- Habitable zone indicators and Sudarsky classification
- Live data enrichment from NASA TAP API

**Educational**
- Wikipedia integration (Bulgarian-first, English fallback)
- Interactive quiz system
- Onboard computer with live article browser
- Timeline console for space mission history

**Navigation**
- Free-flight camera (scroll to fly, drag to look)
- Click → info panel, double-click → fly to orbit
- Warp transitions between galaxy, star systems, and constellations
- Solar compass and HUD minimap

## Tech Stack

| Layer | Technology |
|-------|-----------|
| UI | React 19 + TypeScript 5.9 (strict) |
| 3D | Three.js r183 + React Three Fiber 9 + drei 10 |
| Build | Vite 7 |
| Styling | Tailwind CSS 4 + custom glassmorphism |
| State | Zustand 5 |
| Shaders | Custom GLSL (sun, nebula, gas giants, rings, atmosphere, lens flare) |
| Post-processing | Bloom via @react-three/postprocessing |

## Quick Start

```bash
npm install --legacy-peer-deps   # three-shadertoy-material declares an old three.js peer
npm run dev
```

No API keys are required to run it locally.

### Configuration

Copy `.env.example` to `.env` if you want to change the defaults:

| Variable | Required | Purpose |
|----------|----------|---------|
| `VITE_NASA_API_KEY` | No | Free key from [api.nasa.gov](https://api.nasa.gov), used only for Mars rover mission data. Falls back to NASA's shared, rate-limited `DEMO_KEY`. |
| `VITE_BASE` | No | Base path of the build, e.g. `/galaxy-navigator/` when hosted under a sub-path. |

### External services

All of these are public and need no key: NASA Image Library, NASA Exoplanet Archive (TAP), JPL Small-Body Database, TheSpaceDevs Launch Library, Wikipedia and Wikidata, MyMemory and Lingva for EN→BG translation, and FormSubmit for the contact form.

### Production

`npm run dev` calls these services directly. A production build calls the Exoplanet Archive, JPL and translation services through small PHP proxies in `public/api/` (CORS and a translation cache). They are copied into the build output, so the host needs PHP, and the app expects them at `/galaxy-navigator/api/`. Edit the allowed origins at the top of each proxy for your domain.

## Scripts

| Command | What it does |
|---------|-------------|
| `npm run dev` | Vite dev server with HMR |
| `npm run build` | Production build |
| `npm run check` | Full QA: typecheck + lint + format + dead code + tests |
| `npm run lint` | ESLint |
| `npm run format` | Prettier |
| `npm run test` | Vitest |

## Data Sources

| Source | Data |
|--------|------|
| [HYG Catalog](https://github.com/astronexus/HYG-Database) | 119,600 stars with positions, magnitudes, spectral types |
| [NASA Exoplanet Archive](https://exoplanetarchive.ipac.caltech.edu/) | 4,553 confirmed exoplanet systems |
| [JPL Horizons](https://ssd.jpl.nasa.gov/horizons/) | Planetary orbital elements |
| [ESA Gaia DR3](https://gea.esac.esa.int/) | Stellar parallax and photometry |
| [Wikipedia](https://bg.wikipedia.org/) | Educational content (BG + EN) |
| [Stellarium](https://stellarium.org/) | Constellation mythology and sky cultures |
| [NASA Image Library](https://images.nasa.gov/) | Mission images and descriptions |

## Performance

- LOD system — texture and geometry detail scale with zoom level
- TextureManager — LRU cache (max 40), automatic GPU disposal
- GPU tier detection — auto-adjusts quality for low-end hardware
- Octree spatial index for raycasting across 119K stars
- Single draw calls — `THREE.Points` for stars, `THREE.LineSegments` for constellations

## Author

**Кристиан Тимневски** — [Учебен център Светлинки](https://svetlinki.com), София, България

## License

Copyright © 2024–2026 Кристиан Тимневски.

Licensed under the [GNU Affero General Public License v3.0](LICENSE). You may use, study and modify the code, but every copy or modified version, including one that runs as a web service, must keep this copyright notice and be published with its source code under the same license.

Third-party code, textures and data are listed in [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md).
