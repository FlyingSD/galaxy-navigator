# Changelog

All entries are added AFTER verification with `npm run check`.

## Phase 0 — Project Setup

### 2026-03-08
- Project scaffolded: React 19 + TypeScript strict + Vite 7 + Tailwind CSS 4 + R3F + drei
- Basic solar system: Sun, 8 planets with data, orbits, camera controller, info panel
- ESLint strict type-checked config with custom rules (no-any, no-console, consistent-type-imports)
- Prettier + Husky pre-commit + lint-staged
- Vitest config + 8 planet data tests passing
- Knip dead code detection
- `npm run check` pipeline: tsc → eslint → prettier → knip → vitest
- Git repo initialized, develop branch, remote: github.com/FlyingSD/MilkyWay.git
- milkyway-dev Claude Code skill with GPU safety rules + 4 reference files
- Claude Code PostToolUse hook: GPU safety validator on Write|Edit
- CLAUDE.md trimmed to essentials, points to skill
