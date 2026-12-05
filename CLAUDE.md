# Galactic Navigator

Interactive 3D atlas of the universe in the browser: over 80,000 real stars, the Solar System and thousands of exoplanet systems. React 19, TypeScript (strict), Three.js r183 through React Three Fiber 9 and drei 10, Zustand 5, Vite 7, Tailwind 4. Live at https://svetlinki.com/galaxy-navigator/. Licensed AGPL-3.0.

## Start here

1. **[docs/ROADMAP.md](docs/ROADMAP.md)**: current state, known issues and next steps. Read it first, and update it when you finish, start or drop something.
2. **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**: how the app is built, and the **invariants** that must not be broken.
3. **[docs/COORDINATE_SYSTEM.md](docs/COORDINATE_SYSTEM.md)**: read before touching camera, positions or scale.
4. **[docs/DECISIONS.md](docs/DECISIONS.md)**: why things are built the way they are. Add an entry for any new choice someone could undo by accident.
5. **[CONTRIBUTING.md](CONTRIBUTING.md)**: setup, commands, data scripts and the production build.

## Commands

```bash
npm install --legacy-peer-deps   # the flag is required (old peer in an unused package)
npm run dev                      # http://localhost:5173
npm run build                    # tsc -b + vite build
npx tsc -b                       # type check (passes)
npx eslint <files you changed>   # the full lint run has existing errors
npx prettier --check <files>
npm run test                     # Vitest; some tests already fail, see ROADMAP
npm run knip                     # unused files, exports, dependencies
```

`npm run check` runs everything but is currently red because of existing problems. Judge your change by the files you touched: no new type errors, no new lint errors, formatted, no new knip findings.

## Rules that matter most

- **Floating origin.** The camera stays at (0, 0, 0); move `worldOffset` / `cameraQuat` in `src/core/floatingOrigin.ts`.
- **Render loop.** No `new Vector3/Quaternion/Matrix4` inside `useFrame` (reuse module-level scratch objects); read stores with `getState()` there; keep per-frame values out of React state.
- **GPU memory.** Textures through `TextureManager`; dispose what you create; drei `<Clone>`, never `scene.clone()`.
- **Separate scales.** Stars: 200 units per parsec. Solar System: `solarOrbitRadius()`. Exoplanet orbits in star-detail: `exoOrbitRadius()`. All in `src/lib/scaleUtils.ts`; never mix them.
- **Public files.** Build URLs with `assetPath()`; most old code still uses root paths (known issue).
- **UI panels** need a `data-ui-panel` attribute, or clicks inside them close the scanner readout.
- **Language.** Text the user sees is Bulgarian; code, comments and commits are English, with `feat:` / `fix:` / `docs:` / `refactor:` / `perf:` / `chore:` prefixes.

## Traps

- Several components are in the tree but never rendered (`MainHUD`, `POIPanel`, `NavigationSelector`, `MainHUDContent`, the `Globe*` components and more). Before editing a component, check that something actually renders it; `npm run knip` lists unused files.
- `src/_archive/` is dead code. Do not import from it or update it.
- Not everything in `public/data/` is used. ARCHITECTURE lists the files that are not.
- `VITE_BASE` must be set in the shell at build time; Vite does not read it from `.env`. In Git Bash on Windows prefix `MSYS_NO_PATHCONV=1`, or the value is rewritten into a Windows path (see CONTRIBUTING.md).
- `npm run preview` cannot run the PHP proxies in `public/api/`.

## Branches and private notes

- `main` is the current version. `prototype/earth-closeup` holds the unfinished Earth close-up view.
- How and where the live demo is hosted is not part of this repository. If a `CLAUDE.local.md` exists next to this file, it holds the maintainer's private notes (hosting, uploads, live state). Never copy anything from it into tracked files, commit messages or pull requests.

## Keeping the docs true

The previous docs went stale because they listed line numbers, counts of files and components, detailed file trees and who-calls-whom tables. Do not reintroduce those. Write purpose, rules and reasons, and point to the file that holds the details. Exact figures belong in the dated ROADMAP or next to the constant they come from. When you change behaviour that a document describes, update the document in the same commit.
