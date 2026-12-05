# Development guide

How to set up, run, check, rebuild the data and build Galactic Navigator for production. For how the code is organised, read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md); for the current state and known problems, [docs/ROADMAP.md](docs/ROADMAP.md).

## Requirements

- Node.js 20.19+ or 22.12+ (required by Vite 7). The project is developed on Node 24.
- A browser with WebGL 2.

## Setup

```bash
git clone https://github.com/FlyingSD/galaxy-navigator.git
cd galaxy-navigator
npm install --legacy-peer-deps
npm run dev            # http://localhost:5173
```

`--legacy-peer-deps` is needed because `three-shadertoy-material` declares an old three.js peer. The package is not used by the code, so removing it would make the flag unnecessary.

No API keys are needed. Optionally copy `.env.example` to `.env`:

| Variable | Purpose |
|----------|---------|
| `VITE_NASA_API_KEY` | Free key from [api.nasa.gov](https://api.nasa.gov), used only for Mars rover mission data. Without it the app uses NASA's shared, rate-limited `DEMO_KEY`. |

## Commands

| Command | What it does |
|---------|--------------|
| `npm run dev` | Development server with hot reload |
| `npm run build` | Type check and production build into `dist/` |
| `npm run preview` | Serves `dist/` locally (the PHP proxies do not run here) |
| `npm run lint` | ESLint |
| `npm run format` / `format:check` | Prettier on `src/` |
| `npm run test` | Unit tests (Vitest, jsdom) |
| `npm run knip` | Unused files, exports and dependencies |
| `npm run check` | `tsc` → ESLint → Prettier → knip → Vitest, stopping at the first failure |

Not all of these pass yet; the current state is listed in the [roadmap](docs/ROADMAP.md#known-issues). The Husky pre-commit hook no longer runs anything, so run Prettier and ESLint on the files you changed before committing, and make sure you add no new errors.

**End-to-end tests** (`e2e/`) use Playwright, which is not in `package.json` yet:

```bash
npm install -D @playwright/test --legacy-peer-deps
npx playwright install chromium
npx playwright test          # starts the dev server itself
```

The config opens a visible browser window and allows up to five minutes per test.

## Working on the code

- Follow the [invariants in ARCHITECTURE.md](docs/ARCHITECTURE.md#invariants). They exist because breaking them causes jitter, stutter or a black screen on weaker hardware.
- Read [docs/COORDINATE_SYSTEM.md](docs/COORDINATE_SYSTEM.md) before writing code that positions objects or moves the camera.
- TypeScript runs in strict mode. Avoid `any`.
- Text the user sees is in Bulgarian. Code, comments and commit messages are in English.
- Commit messages use a type prefix: `feat:`, `fix:`, `docs:`, `refactor:`, `perf:`, `chore:`.
- When you make a choice someone could undo by accident, add an entry to [docs/DECISIONS.md](docs/DECISIONS.md).
- `src/_archive/` is dead code kept for reference. Do not import from it.

**Branches.** `main` holds the current version. `prototype/earth-closeup` holds the unfinished Earth close-up view. Use a branch for larger work.

## Rebuilding the data

The app reads pre-built files from `public/data/` and a few generated modules in `src/data/`. Rebuild them only when you want fresher data; the scripts download from public sources and can take a while. Run them from the repository root with `node scripts/<name>.mjs`.

| Data | Script | Writes |
|------|--------|--------|
| Stars, step 1 (HYG v4.1, magnitude ≤ 9) | `build-hyg-stars.mjs` | `src/data/hyg_stars.json` |
| Stars, step 2 (binary for the Web Worker) | `build-star-binary.mjs` | `public/data/hyg_stars.bin`, `hyg_stars_strings.json` |
| Exoplanets (NASA Exoplanet Archive) | `fetch-exoplanets.mjs` | `public/data/exoplanets.json` |
| Facts about exoplanet systems | `generate-system-facts.mjs` | `public/data/system-facts.json` |
| Codex texts (Wikipedia) | `fetch-educational-content.mjs`, `fetch-extra-content.mjs` | `public/data/educational-content.json`, `educational-extra.json` |
| Deep-sky objects and other entries | `fetch-cosmic-objects.mjs`, `fetch-cosmic-extras.mjs` | `public/data/cosmic-objects.json`, `cosmic-extras.json` |
| Gaia data for exoplanet host stars | `fetch-gaia-enrichment.mjs` | `public/data/gaia-enrichment.json` |
| Constellation mythology (Stellarium) | `fetch-stellarium-mythology.mjs` | `public/data/stellarium-mythology.json` |
| Extra source datasets in `docs/codex-data/` | `merge-codex-data.mjs` | merges into the Codex JSON files above |
| Bulgarian names for the object tree | `build-cosmic-names.mjs` | `src/data/cosmicNamesBg.ts` |
| Search and ID index | `build-data-index.mjs` (run last) | `src/data/dataIndex.ts` |
| KTX2 textures | `convert-to-ktx2.mjs` (needs `npm install -D ktx2-encoder`) | `.ktx2` files in `public/textures/` |
| Compressed spacecraft models | `optimize-models.mjs` (uses `@gltf-transform/cli` through `npx`) | `public/models/spacecraft/` |

The other files in `scripts/` are one-off audits, data checks and translation helpers used during development.

## Building for production

`npm run build` writes a static site to `dist/`. It includes the three PHP proxies (`api/`) and the prototype page `prototypes/galaxy-menu/`.

Hosting requirements:

- Any static web host. PHP is needed only for the proxies in `api/`, which forward requests to the NASA Exoplanet Archive, the JPL Small-Body Database and the translation services.
- `translate-proxy.php` must be able to create its cache folder (`.translation-cache/` next to `api/`).
- Put your own domain in `$allowed_origins` at the top of each file in `public/api/`. The app calls the proxies at `/galaxy-navigator/api/` (`nasaService.ts`, `wikiService.ts`); change that path if yours differs.

**Known limitation: serve it from the root of a domain.** Most code loads `/data/`, `/textures/`, `/models/`, `/audio/`, `/basis/` and `/draco/` from the root of the domain instead of going through `assetPath()`, so the app currently works only when those folders are available at the domain root. Once the paths are fixed (see the [roadmap](docs/ROADMAP.md)), it can be built for a sub-path. Vite does not read `VITE_BASE` from `.env`, because the config reads `process.env` directly, so set it in the shell:

```bash
# macOS / Linux
VITE_BASE=/galaxy-navigator/ npm run build

# Windows PowerShell
$env:VITE_BASE = '/galaxy-navigator/'; npm run build

# Windows Git Bash: turn off path conversion, otherwise the value
# silently becomes "C:/Program Files/Git/galaxy-navigator/"
MSYS_NO_PATHCONV=1 VITE_BASE=/galaxy-navigator/ npm run build
```

Then check that `dist/index.html` refers to `/galaxy-navigator/assets/...`.
