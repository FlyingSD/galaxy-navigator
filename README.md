<div align="center">

# Galactic Navigator

**Interactive 3D atlas of the universe:** 120,000 real stars, the Solar System and 4,500+ exoplanet systems, right in the browser.

[**▶ Live demo**](https://svetlinki.com/galaxy-navigator/) · [Screenshots](#screenshots) · [How it works](docs/ARCHITECTURE.md) · [Quick start](#quick-start)

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-r183-000000?logo=threedotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)
![License](https://img.shields.io/badge/license-AGPL--3.0-blue)

<img src="docs/media/demo.gif" alt="Flight from the start screen into the Solar System" width="820">

</div>

Built as a free educational tool for [Svetlinki learning centre](https://svetlinki.com) in Sofia. The interface and content are in Bulgarian; Wikipedia articles fall back to English.

`main` contains the live version and its latest fixes. An Earth close-up view (terrain, map layers, seismic data) is an unreleased prototype kept on the [`prototype/earth-closeup`](../../tree/prototype/earth-closeup/earth-prototype) branch.

## Screenshots

| | |
|---|---|
| ![The Solar System with the asteroid belt](docs/media/solar-system.jpg) | ![Saturn with the Codex panel](docs/media/saturn-codex.jpg) |
| **The Solar System** with real orbits, the asteroid belt and constellation lines | **Saturn and the Codex**: facts, mythology, observation notes and images for every object |
| ![The TRAPPIST-1 exoplanet system](docs/media/trappist-1.jpg) | ![Start screen with the Milky Way](docs/media/landing.jpg) |
| **TRAPPIST-1**, one of 4,500+ systems from the NASA Exoplanet Archive | **The start screen** with the Milky Way |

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

## Technical highlights

- **120,000 real stars in one draw call.** The catalogue is decoded and coloured in a Web Worker and handed to the GPU as transferable buffers; clicks are resolved with an octree instead of testing every star.
- **A smooth start.** Star objects and the octree are built in small chunks after the user enters, shaders are compiled before the first frame, and the scene and UI load as separate chunks.
- **Precision at galactic scale.** A floating origin keeps the camera at (0, 0, 0) and moves the world instead, so nothing jitters thousands of parsecs from the Sun.
- **Exoplanets generated from real data.** Planets that have never been photographed get a look derived from their measured properties and their host star.
- **Bulgarian first.** Codex texts come from Bulgarian Wikipedia with an English fallback and server-side cached translation.
- **Runs on modest hardware.** GPU tier detection, adaptive resolution, KTX2 textures with an LRU cache and Draco-compressed models.

More in **[How it works](docs/ARCHITECTURE.md)**.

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

## Documentation

| | |
|---|---|
| [How it works](docs/ARCHITECTURE.md) | Startup, scenes, rendering, state and data |
| [All documentation](docs/README.md) | Coordinate system, data flow, code map |
| [Third-party licenses](THIRD_PARTY_LICENSES.md) | Shader code, textures, models and data |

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

## Author

**Кристиан Тимневски** — [Учебен център Светлинки](https://svetlinki.com), София, България

## License

Copyright © 2024–2026 Кристиан Тимневски.

Licensed under the [GNU Affero General Public License v3.0](LICENSE). You may use, study and modify the code, but every copy or modified version, including one that runs as a web service, must keep this copyright notice and be published with its source code under the same license.

Third-party code, textures and data are listed in [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md).
