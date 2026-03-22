# Verification Log

Session: 2026-03-22
Branch: earthcloseup

## Visual Bugs (VISUAL_BUGS.md)

| # | Bug | Fix Status | Verified | Notes |
|---|-----|-----------|----------|-------|
| 1 | Star label sticking during fly-to | FIXED | ⬜ | |
| 2 | Ghost screen coordinates | FIXED | ⬜ | |
| 3 | Star info card survives scene swap | FIXED | ⬜ | |
| 4 | Tether SVG viewport | N/A | ✅ | Component removed |
| 5 | Position snap (0,0) | N/A | ✅ | Component removed |
| 6 | Dismiss orphaned state | FIXED | ⬜ | |
| 7 | Planet emissive glow stuck | FIXED | ⬜ | |
| 8 | highlightedObject3D not cleared | FIXED | ⬜ | |
| 9 | Tether z-index | N/A | ✅ | Component removed |
| 10 | POIPanel z-index | FIXED | ⬜ | |
| 11 | Cursor management | PARTIAL | ⬜ | Unmount cleanup added, no central manager |
| 12 | SunBeacon cursor auto→default | FIXED | ⬜ | |
| 13 | CommandPalette exit animation | N/A | ✅ | Component removed |
| 14 | Search persists across categories | FIXED | ⬜ | |
| 15 | DetailPanel slide replay | FIXED | ⬜ | |
| 16 | Sensor exit race | N/A | ✅ | Component removed |
| 17 | GalacticCoordinates overlap | FIXED | ⬜ | |
| 18 | Narrow screen overlap | OPEN | ⬜ | LOW — not fixed yet |
| 19 | StarLabels cursor stuck | FIXED | ⬜ | |
| 20 | ConstellationLabels cursor stuck | FIXED | ⬜ | |

## Engine Flows (ENGINE_FLOWS.md)

| # | Flow | Status | Verified | Notes |
|---|------|--------|----------|-------|
| 1 | Click planet in 3D | CORRECT | ⬜ | |
| 2 | Click star in 3D | CORRECT | ⬜ | |
| 3 | Click constellation label | CORRECT | ⬜ | |
| 4A | ESC during flight | CORRECT | ⬜ | |
| 4B | ESC orbiting planet | CORRECT | ⬜ | |
| 4C | ESC viewing constellation | CORRECT | ⬜ | |
| 4D | ESC with star pinned | CORRECT | ⬜ | |
| 4E | ESC from star detail | VERIFIED | ⬜ | Capture/bubble separation works |
| 5 | Atlas planet click | MATCHES PRD | ⬜ | Click=overlay, ↗=navigate |
| 6 | Atlas ↗ ПОЛЕТ | FIXED | ⬜ | selectPlanet+setCameraTarget added |
| 7 | Atlas ↗ ТЕЛЕПОРТ | VERIFIED | ⬜ | Works correctly |
| 8 | PlanetContextBar prev/next | FIXED | ⬜ | clearCameraTarget before setCameraTarget |
| 9 | CommandPalette Enter | N/A | ✅ | Component removed |
| 10 | CommandPalette Shift+Enter | N/A | ✅ | Component removed |
| 11 | Keys 1-8 planets | CORRECT | ⬜ | |
| 12 | Key 0/H sun | CORRECT | ⬜ | |
| 13 | Backspace galaxy | CORRECT | ⬜ | |
| 14 | КОДЕКС button | VERIFIED | ✅ | User confirmed working |
| 15 | Scroll while orbiting | FIXED | ⬜ | Wheel dismiss removed |
| 16 | Empty click dismiss | FIXED | ⬜ | clearCameraTarget added |
| 17 | ⌕ sidebar search | N/A | ✅ | Removed with CommandPalette |
| 18 | Atlas hover → 3D highlight | CORRECT | ⬜ | |
| 19 | 3D click → Atlas scroll | CORRECT | ⬜ | |
| 20 | Planet key from detail view | CORRECT | ⬜ | |
| 21 | First load guidance | DEFERRED | ⬜ | PRD Phase 5 |

## UI Components

| Component | Status | Verified | Notes |
|-----------|--------|----------|-------|
| SensorReadout fixed top-right | FIXED | ⬜ | No longer tracks 3D position |
| NavigationSelector flight mode | FIXED | ⬜ | selectPlanet on arrival |
| Dev toggles always visible | FIXED | ⬜ | |
| Selection ring on planets | IMPLEMENTED | ⬜ | |
| PlanetContextBar navigation | FIXED | ⬜ | |
| Zoom-dependent HUD | IMPLEMENTED | ⬜ | GALAXY/SYSTEM/DETAIL |
| Codex gallery tab | IMPLEMENTED | ⬜ | NASA images |
| Codex scan animation | IMPLEMENTED | ⬜ | |

## Playwright E2E Tests (planned)

Will be created after manual verification passes. Test cases from TEST_CHECKLIST.md (132 items).
