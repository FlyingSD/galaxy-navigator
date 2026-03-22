import { useState, useEffect, useCallback, useRef } from 'react';
import * as THREE from 'three';
import { SolarSystem } from './components/SolarSystem';
import { SensorReadout } from './components/SensorReadout';
import { POIPanel } from './components/POIPanel';
import { StarTooltip } from './components/StarTooltip';
import { DebugOverlay } from './components/DebugOverlay';
import { WebGLErrorBoundary } from './components/WebGLErrorBoundary';
import { useAppStore } from './stores/useAppStore';
import { PLANETS } from './data/planets';
import { flyToTarget } from './core/flyTo';
import { SolarCompass } from './components/ui/SolarCompass';
import { MainHUD } from './components/ui/MainHUD';
import { DetailPanel } from './components/ui/DetailPanel';
import { CommandPalette } from './components/ui/CommandPalette';
import { GalacticCoordinates } from './components/ui/GalacticCoordinates';
import { PlanetContextBar } from './components/ui/PlanetContextBar';
import { useZoomLevel } from './hooks/useZoomLevel';
import { updateCameraDistance } from './core/cameraDistance';
import './components/ui/glass.css';
import './App.css';

function App() {
  const showOctree = useAppStore((s) => s.showOctree);
  const showConstellations = useAppStore((s) => s.showConstellations);
  const focusedConstellation = useAppStore((s) => s.focusedConstellation);
  const viewingConstellation = useAppStore((s) => s.viewingConstellation);
  const sceneFading = useAppStore((s) => s.sceneFading);
  const activeScene = useAppStore((s) => s.activeScene);
  const selectedPlanet = useAppStore((s) => s.selectedPlanet);

  const zoomLevel = useZoomLevel();

  // Command palette state
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const paletteResetRef = useRef<(() => void) | null>(null);

  // rAF loop to update camera distance (drives useZoomLevel)
  useEffect(() => {
    let frameId: number;
    const tick = () => {
      updateCameraDistance();
      frameId = requestAnimationFrame(tick);
    };
    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, []);

  // Global keydown: "/" or "F" opens command palette, 1-8 planets, 0/H sun, Backspace galaxy
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || (e.target as HTMLElement)?.isContentEditable) return;
      if (isCommandPaletteOpen) return;

      // "/" or "F" — open command palette
      if (e.key === '/' || e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        paletteResetRef.current?.();
        setIsCommandPaletteOpen(true);
        return;
      }

      // 1-8 — teleport to planet by order (1=Mercury … 8=Neptune)
      const digit = parseInt(e.key, 10);
      if (digit >= 1 && digit <= 8) {
        e.preventDefault();
        const store = useAppStore.getState();
        if (store.activeScene.type !== 'galaxy') {
          store.swapToGalaxy();
        }
        store.selectPlanet(PLANETS[digit - 1]);
        return;
      }

      // 0 or H — fly to Sun (home)
      if (e.key === '0' || e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        const store = useAppStore.getState();
        if (store.activeScene.type !== 'galaxy') {
          store.swapToGalaxy();
        }
        store.selectPlanet(null);
        flyToTarget({
          position: new THREE.Vector3(0, 5, 20),
          label: 'Слънце',
        });
        return;
      }

      // Backspace — return to galaxy view
      if (e.key === 'Backspace') {
        e.preventDefault();
        useAppStore.getState().swapToGalaxy();
        return;
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [isCommandPaletteOpen]);

  const closeCommandPalette = useCallback(() => setIsCommandPaletteOpen(false), []);
  const openCommandPalette = useCallback(() => { paletteResetRef.current?.(); setIsCommandPaletteOpen(true); }, []);

  // Clear sceneFading after scene swap settles
  useEffect(() => {
    if (!sceneFading) return;
    const timer = setTimeout(() => {
      useAppStore.getState().setSceneFading(false);
    }, 600);
    return () => clearTimeout(timer);
  }, [viewingConstellation, sceneFading]);

  // Exit detail view → swap back to galaxy
  const handleExitConstellation = useCallback(() => {
    useAppStore.getState().swapToGalaxy();
  }, []);

  // Zoom-level visibility helpers
  const isGalaxy = zoomLevel === 'GALAXY';
  const isSystem = zoomLevel === 'SYSTEM';
  const isDetail = zoomLevel === 'DETAIL';

  return (
    <div className="w-full h-full relative">
      {/* Canvas wrapper — warp applied here */}
      <div className={`w-full h-full ${sceneFading ? 'scene-warp' : 'scene-normal'}`}>
        <WebGLErrorBoundary>
          <SolarSystem />
        </WebGLErrorBoundary>
      </div>

      {/* Breadcrumb is inside MainHUD header */}

      {/* ═══ DETAIL LEVEL: Back buttons ═══ */}
      {isDetail && viewingConstellation && (
        <div className="absolute bottom-6 left-6 z-10 zoom-hud-element zoom-hud-visible">
          <button
            onClick={handleExitConstellation}
            className="glass px-4 py-2 text-sm text-white/80 transition-colors cursor-pointer"
            style={{ borderColor: 'rgba(100, 210, 255, 0.25)' }}
          >
            ← Към Млечния път
          </button>
        </div>
      )}

      {isDetail && activeScene.type === 'star-detail' && !viewingConstellation && (
        <div className="absolute bottom-6 left-6 z-10 zoom-hud-element zoom-hud-visible">
          <button
            onClick={() => useAppStore.getState().swapToGalaxy()}
            className="glass px-4 py-2 text-sm text-white/80 transition-colors cursor-pointer"
            style={{ borderColor: 'rgba(255, 190, 60, 0.25)' }}
          >
            ← Слънчева система
          </button>
        </div>
      )}

      {/* ═══ GALAXY LEVEL: Constellation + Octree toggles ═══ */}
      <div
        className={`fixed top-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-3 zoom-hud-element ${
          isGalaxy && !viewingConstellation && !focusedConstellation
            ? 'zoom-hud-visible'
            : 'zoom-hud-hidden'
        }`}
      >
        <button
          onClick={() => useAppStore.getState().toggleConstellations()}
          className={`px-3 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer border ${
            showConstellations
              ? 'bg-blue-500/20 border-blue-500/40 text-blue-400'
              : 'bg-white/5 border-white/10 text-white/40'
          }`}
        >
          Съзвездия {showConstellations ? 'ВКЛ' : 'ИЗКЛ'}
        </button>
        <button
          onClick={() => useAppStore.getState().toggleOctree()}
          className={`px-3 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer border ${
            showOctree
              ? 'bg-green-500/20 border-green-500/40 text-green-400'
              : 'bg-white/5 border-white/10 text-white/40'
          }`}
        >
          Octree {showOctree ? 'ВКЛ' : 'ИЗКЛ'}
        </button>
      </div>

      {/* ═══ Solar Compass — top center (full in GALAXY, compact in SYSTEM, hidden in DETAIL) ═══ */}
      <div
        className={`absolute top-2 left-1/2 -translate-x-1/2 z-10 pointer-events-none zoom-hud-element ${
          isDetail ? 'zoom-hud-hidden' : 'zoom-hud-visible'
        }`}
      >
        <SolarCompass compact={isSystem} />
      </div>

      {/* ═══ MAIN HUD — left panel ═══ */}
      <MainHUD onOpenSearch={openCommandPalette} />

      {/* ═══ DETAIL PANEL — right, opens on object selection ═══ */}
      <DetailPanel />

      {/* ═══ GALAXY LEVEL: Galactic coordinates — bottom center ═══ */}
      {isGalaxy && <GalacticCoordinates />}

      {/* ═══ SYSTEM LEVEL: Planet context bar — bottom center ═══ */}
      {isSystem && selectedPlanet && <PlanetContextBar />}

      {/* ═══ SYSTEM LEVEL: Scale reference — bottom right ═══ */}
      <div
        className={`fixed bottom-4 right-4 z-5 zoom-hud-element ${
          isSystem && !selectedPlanet ? 'zoom-hud-visible' : 'zoom-hud-hidden'
        }`}
        style={{
          fontSize: 9,
          fontWeight: 500,
          letterSpacing: '0.04em',
          textTransform: 'uppercase' as const,
          color: 'rgba(255, 255, 255, 0.25)',
          fontFamily: "'JetBrains Mono', monospace",
        }}
      >
        Орбита на Нептун = 30 AU
      </div>

      <StarTooltip />
      <DebugOverlay />
      {!viewingConstellation && <POIPanel />}
      <SensorReadout />

      {/* ═══ COMMAND PALETTE — "/" or "F" to open ═══ */}
      <CommandPalette isOpen={isCommandPaletteOpen} onClose={closeCommandPalette} resetRef={paletteResetRef} />
    </div>
  );
}

export default App;
