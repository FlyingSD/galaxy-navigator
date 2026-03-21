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
import './components/ui/glass.css';
import './App.css';

function App() {
  const showOctree = useAppStore((s) => s.showOctree);
  const showConstellations = useAppStore((s) => s.showConstellations);
  const focusedConstellation = useAppStore((s) => s.focusedConstellation);
  const viewingConstellation = useAppStore((s) => s.viewingConstellation);
  const sceneFading = useAppStore((s) => s.sceneFading);
  const activeScene = useAppStore((s) => s.activeScene);

  // Command palette state
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const paletteResetRef = useRef<(() => void) | null>(null);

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

  return (
    <div className="w-full h-full relative">
      {/* Canvas wrapper — warp applied here */}
      <div className={`w-full h-full ${sceneFading ? 'scene-warp' : 'scene-normal'}`}>
        <WebGLErrorBoundary>
          <SolarSystem />
        </WebGLErrorBoundary>
      </div>

      {/* Breadcrumb is inside MainHUD header */}

      {/* Back button — in constellation detail view */}
      {viewingConstellation && (
        <div className="absolute bottom-6 left-6 z-10">
          <button
            onClick={handleExitConstellation}
            className="px-4 py-2 bg-white/10 hover:bg-white/20 backdrop-blur border border-white/20 rounded-lg text-sm text-white/80 transition-colors cursor-pointer"
          >
            ← Към Млечния път
          </button>
        </div>
      )}

      {/* Back to galaxy — in star detail view */}
      {activeScene.type === 'star-detail' && !viewingConstellation && (
        <div className="absolute bottom-6 left-6 z-10">
          <button
            onClick={() => useAppStore.getState().swapToGalaxy()}
            className="px-4 py-2 bg-white/10 hover:bg-white/20 backdrop-blur border border-white/20 rounded-lg text-sm text-white/80 transition-colors cursor-pointer"
          >
            ← Слънчева система
          </button>
        </div>
      )}

      {/* Octree toggle — only in main view */}
      {!viewingConstellation && !focusedConstellation && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-3">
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
      )}

      {/* Solar Compass — top center */}
      <div className="absolute top-2 left-1/2 -translate-x-1/2 z-10 pointer-events-none">
        <SolarCompass />
      </div>

      {/* ═══ MAIN HUD — left panel ═══ */}
      <MainHUD onOpenSearch={openCommandPalette} />

      {/* ═══ DETAIL PANEL — right, opens on object selection ═══ */}
      <DetailPanel />

      {/* ScaleIndicator removed — replaced by LocationBreadcrumb + future WarpTelemetry */}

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
