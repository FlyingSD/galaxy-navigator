import { useState, useEffect, useCallback } from 'react';
import * as THREE from 'three';
import { SolarSystem } from './components/SolarSystem';
import { SensorReadout } from './components/SensorReadout';
import { PreviewCard } from './components/ui/PreviewCard';
import { POIPanel } from './components/POIPanel';
import { StarTooltip } from './components/StarTooltip';
import { DebugOverlay } from './components/DebugOverlay';
import { WebGLErrorBoundary } from './components/WebGLErrorBoundary';
import { useAppStore } from './stores/useAppStore';
import { useMinimapStore } from './stores/useMinimapStore';
import { usePanelStore } from './stores/usePanelStore';
import { PLANETS } from './data/planets';
import { flyToTarget } from './core/flyTo';
import { SolarCompass } from './components/ui/SolarCompass';
import { MainHUD } from './components/ui/MainHUD';
import { SingularityAxis } from './components/ui/SingularityAxis';
import { DetailPanel } from './components/ui/DetailPanel';
import { GalacticCoordinates } from './components/ui/GalacticCoordinates';
import { PlanetContextBar } from './components/ui/PlanetContextBar';
import { LandingPage } from './components/ui/LandingPage';
import { HelpOverlay } from './components/ui/HelpOverlay';
import { WarpTelemetry } from './components/ui/WarpTelemetry';
import { EscIndicator } from './components/ui/EscIndicator';
import { Breadcrumb } from './components/ui/Breadcrumb';
import { useZoomLevel } from './hooks/useZoomLevel';
import { updateCameraDistance } from './core/cameraDistance';
import './components/ui/glass.css';
import './App.css';

function App() {
  const showOctree = useAppStore((s) => s.showOctree);
  const showConstellations = useAppStore((s) => s.showConstellations);
  const webglLost = useAppStore((s) => s.webglLost);
  const sceneError = useAppStore((s) => s.sceneError);
  const viewingConstellation = useAppStore((s) => s.viewingConstellation);
  const sceneFading = useAppStore((s) => s.sceneFading);
  const activeScene = useAppStore((s) => s.activeScene);
  const selectedPlanet = useAppStore((s) => s.selectedPlanet);
  const selectedExoplanet = useAppStore((s) => s.selectedExoplanet);

  const zoomLevel = useZoomLevel();
  const atlasOpen = usePanelStore((s) => s.panels.atlas === 'open');

  // Landing page — always shows on load, dismissed when user clicks "enter"
  const sceneReady = useAppStore((s) => s.sceneReady);
  const [showLanding, setShowLanding] = useState(true);

  // Help overlay — auto-shows once on first visit, then only via "?" button/key
  const HELP_SEEN_KEY = 'stellar-atlas:help-seen';
  const [showHelp, setShowHelp] = useState(false);
  const closeHelp = useCallback(() => {
    setShowHelp(false);
    localStorage.setItem(HELP_SEEN_KEY, '1');
  }, [HELP_SEEN_KEY]);

  // Called by AnimatePresence onExitComplete — landing fade-out is done
  const handleEnterApp = useCallback(() => {
    setShowLanding(false);
    useAppStore.getState().setAppEntered(); // unmounts menu shader, mounts main scene
    if (!localStorage.getItem(HELP_SEEN_KEY)) {
      setTimeout(() => setShowHelp(true), 600);
    }
  }, [HELP_SEEN_KEY]);
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === '?' || (e.key === '/' && e.shiftKey)) {
        e.preventDefault();
        setShowHelp((v) => !v);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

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
      if (e.key === '0' || e.code === 'KeyH') {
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

      // M — toggle holographic minimap (e.code = layout-independent)
      if (e.code === 'KeyM') {
        e.preventDefault();
        useMinimapStore.getState().toggle();
        return;
      }

      // Tab — toggle MainHUD dropdown (navigator)
      if (e.key === 'Tab') {
        e.preventDefault();
        usePanelStore.getState().toggle('atlas');
        return;
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  // Clear sceneFading after scene swap settles
  useEffect(() => {
    if (!sceneFading) return;
    const timer = setTimeout(() => {
      useAppStore.getState().setSceneFading(false);
    }, 600);
    return () => clearTimeout(timer);
  }, [viewingConstellation, sceneFading]);

  // PRD §9: Minimize panels when flight starts, restore when it ends
  const flyTarget = useAppStore((s) => s.flyTarget);
  useEffect(() => {
    const ps = usePanelStore.getState();
    if (flyTarget) {
      ps.minimizeForFlight();
    } else if (ps.flightMinimized) {
      ps.restoreAfterFlight();
      // PRD §9: Auto-open Codex with planet info on arrival
      const planet = useAppStore.getState().selectedPlanet;
      if (planet) {
        const rgb: [number, number, number] = [62, 218, 224];
        ps.selectObject({ label: planet.nameBg ?? planet.name, type: 'planet', rgb });
      }
    }
  }, [flyTarget]);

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
      {/* Canvas wrapper — always mounted, loads behind landing page */}
      <div className={`w-full h-full ${sceneFading ? 'scene-warp' : 'scene-normal'}`}>
        <WebGLErrorBoundary>
          <SolarSystem />
        </WebGLErrorBoundary>
      </div>

      {/* PRD §9: HUD overlay — applies hud-warping during scene transitions */}
      <div className={sceneFading ? 'hud-warping' : ''} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>

      {/* ═══ DETAIL LEVEL: Back buttons — glow text, no box ═══ */}
      {isDetail && viewingConstellation && (
        <div className="absolute bottom-6 left-6 z-10 zoom-hud-element zoom-hud-visible" style={{ pointerEvents: 'auto' }}>
          <span
            onClick={handleExitConstellation}
            style={{ fontSize: 12, fontWeight: 600, color: '#3edae0', cursor: 'pointer', fontFamily: "'Outfit', system-ui, sans-serif", textShadow: '0 0 10px rgba(62,218,224,0.4)', transition: 'text-shadow 0.2s' }}
            onMouseEnter={(e) => { e.currentTarget.style.textShadow = '0 0 16px rgba(62,218,224,0.7)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.textShadow = '0 0 10px rgba(62,218,224,0.4)'; }}
          >
            ← Към Млечния път
          </span>
        </div>
      )}

      {isDetail && activeScene.type === 'star-detail' && !viewingConstellation && (
        <div className="absolute bottom-6 left-6 z-10 zoom-hud-element zoom-hud-visible" style={{ pointerEvents: 'auto' }}>
          <span
            onClick={() => useAppStore.getState().swapToGalaxy()}
            style={{ fontSize: 12, fontWeight: 600, color: '#e8a840', cursor: 'pointer', fontFamily: "'Outfit', system-ui, sans-serif", textShadow: '0 0 10px rgba(232,168,64,0.4)', transition: 'text-shadow 0.2s' }}
            onMouseEnter={(e) => { e.currentTarget.style.textShadow = '0 0 16px rgba(232,168,64,0.7)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.textShadow = '0 0 10px rgba(232,168,64,0.4)'; }}
          >
            ← Слънчева система
          </span>
        </div>
      )}

      {/* ═══ Solar Compass — top center (hidden in DETAIL or when dropdown open) ═══ */}
      <div
        className={`absolute top-2 left-1/2 -translate-x-1/2 z-10 pointer-events-none zoom-hud-element ${
          isDetail || atlasOpen ? 'zoom-hud-hidden' : 'zoom-hud-visible'
        }`}
      >
        <SolarCompass compact={isSystem} />
      </div>

      {/* ═══ Debug toggles — bottom left, subtle ═══ */}
      <div
        className={`fixed bottom-4 left-4 z-5 flex items-center gap-2 zoom-hud-element ${
          isGalaxy ? 'zoom-hud-visible' : 'zoom-hud-hidden'
        }`}
        style={{ pointerEvents: 'auto' }}
      >
        <button
          onClick={() => useAppStore.getState().toggleConstellations()}
          className={`px-2 py-0.5 rounded text-[9px] font-medium transition-colors cursor-pointer border ${
            showConstellations
              ? 'bg-blue-500/15 border-blue-500/30 text-blue-400/70'
              : 'bg-white/3 border-white/6 text-white/25'
          }`}
        >
          Съзвездия
        </button>
        <button
          onClick={() => useAppStore.getState().toggleOctree()}
          className={`px-2 py-0.5 rounded text-[9px] font-medium transition-colors cursor-pointer border ${
            showOctree
              ? 'bg-green-500/15 border-green-500/30 text-green-400/70'
              : 'bg-white/3 border-white/6 text-white/25'
          }`}
        >
          Octree
        </button>
      </div>

      {/* ═══ MAIN HUD — left panel ═══ */}
      <MainHUD />
      <SingularityAxis />

      {/* ═══ DETAIL PANEL — right, opens on object selection ═══ */}
      <DetailPanel />

      {/* ═══ GALAXY LEVEL: Galactic coordinates — bottom center ═══ */}
      {isGalaxy && !selectedPlanet && <GalacticCoordinates />}

      {/* ═══ SYSTEM LEVEL: Planet/Exoplanet context bar — bottom center ═══ */}
      {(selectedPlanet || selectedExoplanet) && <PlanetContextBar />}

      {/* ═══ SYSTEM LEVEL: Scale reference — bottom right ═══ */}
      <div
        className={`fixed bottom-4 right-4 z-5 zoom-hud-element ${
          isSystem && !selectedPlanet ? 'zoom-hud-visible' : 'zoom-hud-hidden'
        }`}
        style={{
          fontSize: 11,
          fontWeight: 500,
          letterSpacing: '0.04em',
          textTransform: 'uppercase' as const,
          color: 'rgba(255, 255, 255, 0.25)',
          fontFamily: "'JetBrains Mono', monospace",
        }}
      >
        Орбита на Нептун = 30 AU
      </div>

      </div>{/* end hud-warping wrapper */}

      <EscIndicator />
      <Breadcrumb />
      <StarTooltip />
      <DebugOverlay />
      {!viewingConstellation && <POIPanel />}
      <SensorReadout />
      <PreviewCard />

      {/* Warp HUD — centered bottom, visible only during flight */}
      <div style={{ position: 'fixed', bottom: 80, left: '50%', transform: 'translateX(-50%)', zIndex: 70, pointerEvents: 'none' }}>
        <WarpTelemetry />
      </div>

      {/* WebGL context lost overlay */}
      {webglLost && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 9999,
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16,
          background: 'rgba(3,5,8,0.92)', backdropFilter: 'blur(8px)',
        }}>
          <div style={{ fontSize: 18, fontWeight: 600, color: '#e06055', fontFamily: "'Outfit', system-ui, sans-serif" }}>
            Графичният контекст е загубен
          </div>
          <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.5)', maxWidth: 320, textAlign: 'center', lineHeight: 1.5, fontFamily: "'Outfit', system-ui, sans-serif" }}>
            GPU-то не може да продължи рендерирането. Това може да се случи при недостиг на видео памет или при превключване на табове.
          </div>
          <button
            onClick={() => window.location.reload()}
            style={{
              marginTop: 8, padding: '10px 28px', fontSize: 13, fontWeight: 600,
              background: 'rgba(224,96,85,0.15)', border: '1px solid rgba(224,96,85,0.4)',
              borderRadius: 6, color: '#e06055', cursor: 'pointer',
              fontFamily: "'JetBrains Mono', monospace", letterSpacing: '0.06em',
              transition: 'all 0.2s',
            }}
            onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(224,96,85,0.25)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(224,96,85,0.15)'; }}
          >
            ПРЕЗАРЕДИ
          </button>
        </div>
      )}

      {/* Scene error overlay — shown when a 3D scene component crashes */}
      {sceneError && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 9998,
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16,
          background: 'rgba(3,5,8,0.85)', backdropFilter: 'blur(6px)',
        }}>
          <div style={{ fontSize: 16, fontWeight: 600, color: '#e8a840', fontFamily: "'Outfit', system-ui, sans-serif" }}>
            Нещо се обърка
          </div>
          <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.5)', maxWidth: 320, textAlign: 'center', lineHeight: 1.5, fontFamily: "'Outfit', system-ui, sans-serif" }}>
            Сцената не може да бъде заредена.
          </div>
          <button
            onClick={() => {
              useAppStore.getState().setSceneError(null);
              useAppStore.getState().swapToGalaxy();
            }}
            style={{
              marginTop: 8, padding: '10px 28px', fontSize: 13, fontWeight: 600,
              background: 'rgba(232,168,64,0.15)', border: '1px solid rgba(232,168,64,0.4)',
              borderRadius: 6, color: '#e8a840', cursor: 'pointer',
              fontFamily: "'JetBrains Mono', monospace", letterSpacing: '0.06em',
              transition: 'all 0.2s',
            }}
            onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(232,168,64,0.25)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(232,168,64,0.15)'; }}
          >
            НАЗАД
          </button>
        </div>
      )}

      {/* Landing page overlay — always shows on load, Canvas renders behind it */}
      {showLanding && <LandingPage onEnter={handleEnterApp} sceneReady={sceneReady} />}

      {/* Help overlay — keyboard shortcuts & controls reference */}
      <HelpOverlay open={showHelp} onClose={closeHelp} />

      {/* Help button — always visible when landing is dismissed */}
      {!showLanding && (
        <button
          className="briefing-help-btn"
          onClick={() => setShowHelp(true)}
          title="Помощ (?)"
        >
          ?
        </button>
      )}

    </div>
  );
}

export default App;
