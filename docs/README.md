# Documentation

| Document | Read it when you want to know |
|----------|-------------------------------|
| [ROADMAP.md](ROADMAP.md) | What state the project is in, what is broken and what comes next |
| [ARCHITECTURE.md](ARCHITECTURE.md) | How the app is built, and the rules the code relies on |
| [COORDINATE_SYSTEM.md](COORDINATE_SYSTEM.md) | How units, scale, the floating origin and the camera work |
| [DECISIONS.md](DECISIONS.md) | Why the main pieces are built the way they are |
| [../CONTRIBUTING.md](../CONTRIBUTING.md) | How to set up, run, check, rebuild the data and build for production |
| [../THIRD_PARTY_LICENSES.md](../THIRD_PARTY_LICENSES.md) | Whose code, textures, data and music the project uses |

Other folders here: `media/` holds the screenshots and the demo GIF used in the README, and `codex-data/` holds source datasets that `scripts/merge-codex-data.mjs` merges into the Codex texts (`bg-quality-report`, `dso-discoveries`, `nasa-apod-archive`, `stellarium-bg-translations` and `surface-features` are not used by any script at the moment).

The documents describe purpose, rules and reasons and point to the files that hold the details. They avoid line numbers, counts of code, detailed file trees and call graphs, which go stale with every change; exact figures live in the dated roadmap or next to the constant they come from. If you change behaviour that a document describes, update it in the same commit.
