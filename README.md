<div align="center">

# Galactic Navigator

**Interactive 3D atlas of the universe:** over 80,000 real stars, the Solar System and 4,500+ exoplanet systems, right in the browser.

[**▶ Live demo**](https://svetlinki.com/galaxy-navigator/) · [Screenshots](#screenshots) · [How it works](docs/ARCHITECTURE.md) · [Quick start](#quick-start)

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-r183-000000?logo=threedotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)
![License](https://img.shields.io/badge/license-AGPL--3.0-blue)

<img src="docs/media/demo.gif" alt="Flight from the start screen into the Solar System" width="820">

</div>

Built as a free educational tool for Bulgarian-speaking children and parents. The interface and content are in Bulgarian; Wikipedia articles fall back to English.

The current state and plans are in the [roadmap](docs/ROADMAP.md). An Earth close-up view (terrain, map layers, seismic data) is an unreleased prototype kept on the [`prototype/earth-closeup`](../../tree/prototype/earth-closeup/earth-prototype) branch.

## Screenshots

| | |
|---|---|
| ![The Solar System with the asteroid belt](docs/media/solar-system.jpg) | ![Saturn with the Codex panel](docs/media/saturn-codex.jpg) |
| **The Solar System** with real orbits, the asteroid belt and constellation lines | **Saturn and the Codex**: facts, mythology, observation notes and images for every object |
| ![The TRAPPIST-1 exoplanet system](docs/media/trappist-1.jpg) | ![Start screen with the Milky Way](docs/media/landing.jpg) |
| **TRAPPIST-1**, one of 4,500+ systems from the NASA Exoplanet Archive | **The start screen** with the Milky Way |

## Features

**Stars & Constellations**
- Over 80,000 real stars from the HYG catalogue (magnitude ≤ 9) at true 3D positions
- 88 constellations with interactive labels and mythology
- Constellation detail view with projected star maps
- Star colours from the B-V colour index, computed in a Web Worker and drawn by a custom point shader

**Solar System**
- 8 planets on Kepler orbits from JPL Horizons orbital elements, starting at today's real positions
- 20 moons with NASA/USGS textures
- Procedural rings (Saturn, Uranus) via custom shaders
- Asteroid belt and Kuiper belt
- Sun with procedural surface and lens flare

**Exoplanets**
- 4,560 systems from the NASA Exoplanet Archive
- Habitable zone indicators and Sudarsky classification
- Live data enrichment from the Exoplanet Archive TAP API

**Educational**
- Wikipedia integration (Bulgarian-first, English fallback)
- Quizzes and exploration quests
- Onboard computer with a built-in, filtered Wikipedia browser
- Personal notebook shown as a 3D graph
- Time console: simulation speed, live date and jump to any date

**Navigation**
- Free-flight camera (drag to look, scroll or WASD to fly)
- Click → information, double-click → fly there
- Warp transitions between the galaxy, star systems and constellations
- Navigator ring, searchable catalogue, solar compass and holographic minimap

## Technical highlights

- **80,000+ real stars in one draw call.** The catalogue is decoded and coloured in a Web Worker and handed to the GPU as transferable buffers; clicks are resolved with an octree instead of testing every star.
- **A smooth start.** Star objects and the octree are built in small chunks after the user enters, shaders are compiled before the first frame, and the scene and UI load as separate chunks.
- **Precision at galactic scale.** A floating origin keeps the camera at (0, 0, 0) and moves the world instead, so nothing jitters thousands of parsecs from the Sun.
- **Exoplanets generated from real data.** Planets that have never been photographed get a look derived from their measured properties and their host star.
- **Bulgarian first.** Codex texts come from Bulgarian Wikipedia with an English fallback; in production, translations are cached on the server.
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
| Shaders | Custom GLSL (stars, sun, gas giants, procedural exoplanets, rings, lens flare) |
| Post-processing | Bloom via @react-three/postprocessing |

## Quick Start

```bash
npm install --legacy-peer-deps   # three-shadertoy-material declares an old three.js peer
npm run dev
```

Requires Node.js 20.19+ or 22.12+. No API keys are needed; an optional NASA key is described in the [development guide](CONTRIBUTING.md#setup), together with the commands, the data scripts and the production build.

### External services

All of these are public and need no key: NASA Image Library, NASA Mars Rover API (`DEMO_KEY` by default), NASA Exoplanet Archive (TAP), JPL Small-Body Database, TheSpaceDevs Launch Library, Wikipedia, Wikidata and Wikimedia Commons, MyMemory for EN→BG translation (with Lingva as a fallback in production), and FormSubmit for the contact form.

In development the app calls these services directly. A production build calls the Exoplanet Archive, JPL and translation services through small PHP proxies in `public/api/`, so the host needs PHP. See [Building for production](CONTRIBUTING.md#building-for-production) for the hosting requirements and a current limitation with asset paths.

## Documentation

| | |
|---|---|
| [How it works](docs/ARCHITECTURE.md) | Startup, scenes, rendering, state, data and the rules the code relies on |
| [Coordinates and scale](docs/COORDINATE_SYSTEM.md) | Units, floating origin, camera and visibility thresholds |
| [Design decisions](docs/DECISIONS.md) | Why the main pieces are built the way they are |
| [Development guide](CONTRIBUTING.md) | Setup, commands, data scripts and production build |
| [Roadmap](docs/ROADMAP.md) | Current state, known issues and next steps |
| [Third-party licenses](THIRD_PARTY_LICENSES.md) | Shader code, textures, models, data and music |

## Data Sources

| Source | Data |
|--------|------|
| [HYG Catalog](https://github.com/astronexus/HYG-Database) | Over 80,000 stars (magnitude ≤ 9) with positions, magnitudes and colours |
| [NASA Exoplanet Archive](https://exoplanetarchive.ipac.caltech.edu/) | 4,560 confirmed exoplanet systems |
| [JPL Horizons](https://ssd.jpl.nasa.gov/horizons/) | Planetary orbital elements |
| [ESA Gaia DR3](https://gea.esac.esa.int/) | Extra data for exoplanet host stars |
| [Wikipedia](https://bg.wikipedia.org/) | Educational content (BG + EN) |
| [Stellarium](https://stellarium.org/) | Constellation mythology and sky cultures |
| [NASA Image Library](https://images.nasa.gov/) | Mission images and descriptions |

## Author

**Кристиан Тимневски**

## License

Copyright © 2024–2026 Кристиан Тимневски.

Licensed under the [GNU Affero General Public License v3.0](LICENSE). You may use, study and modify the code, but every copy or modified version, including one that runs as a web service, must keep this copyright notice and be published with its source code under the same license.

Third-party code, textures and data are listed in [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md). The music is original, made by the author with Suno, and is not covered by the AGPL license.
