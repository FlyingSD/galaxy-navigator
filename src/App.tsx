import { useState, useEffect, useCallback, lazy, Suspense } from 'react';
import * as THREE from 'three';
import { SensorReadout } from './components/SensorReadout';
import { PreviewCard } from './components/ui/PreviewCard';
import { StarTooltip } from './components/StarTooltip';
import { DebugOverlay } from './components/DebugOverlay';
import { WebGLErrorBoundary } from './components/WebGLErrorBoundary';
import { useAppStore } from './stores/useAppStore';
import { useMinimapStore } from './stores/useMinimapStore';
import { usePanelStore } from './stores/usePanelStore';
import { PLANETS } from './data/planets';
import { flyToTarget } from './core/flyTo';
import { loadSession, restoreCameraFromSave, saveSessionNow } from './core/saveState';
import { SolarCompass } from './components/ui/SolarCompass';
import { GalacticCoordinates } from './components/ui/GalacticCoordinates';
import { PlanetContextBar } from './components/ui/PlanetContextBar';
import { LandingPage } from './components/ui/LandingPage';
import { HelpOverlay } from './components/ui/HelpOverlay';
import { WarpTelemetry } from './components/ui/WarpTelemetry';
import { EscIndicator } from './components/ui/EscIndicator';
import { TimelineConsole } from './components/ui/TimelineConsole';
import { OnboardComputer } from './components/ui/OnboardComputer';
import { EduQuiz } from './components/ui/EduQuiz';
import { generateQuestion } from './core/quizGenerator';
import { useEngagementStore } from './stores/useEngagementStore';
import { useZoomLevel } from './hooks/useZoomLevel';
import { updateCameraDistance } from './core/cameraDistance';
import './components/ui/glass.css';
import './App.css';

// Eagerly PRELOAD the SolarSystem chunk (module eval, starPositions Wave 1)
// but DON'T mount the Canvas until user clicks "Започни".
// This keeps LandingPage 100% smooth — no WebGL shader compilation blocking GPU.
const solarSystemImport = import('./components/SolarSystem');
const SolarSystem = lazy(() => solarSystemImport.then(m => ({ default: m.SolarSystem })));

// Other lazy modules — preloaded via the same chunk dependency tree
const MainHUD = lazy(() => import('./components/ui/MainHUD').then(m => ({ default: m.MainHUD })));
const WorkspacePanel = lazy(() => import('./components/ui/WorkspacePanel').then(m => ({ default: m.WorkspacePanel })));
const SingularityAxis = lazy(() => import('./components/ui/SingularityAxis').then(m => ({ default: m.SingularityAxis })));
const DetailPanel = lazy(() => import('./components/ui/DetailPanel').then(m => ({ default: m.DetailPanel })));
const Breadcrumb = lazy(() => import('./components/ui/Breadcrumb').then(m => ({ default: m.Breadcrumb })));
const POIPanel = lazy(() => import('./components/POIPanel').then(m => ({ default: m.POIPanel })));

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
  const appEntered = useAppStore((s) => s.appEntered);

  const zoomLevel = useZoomLevel();
  const atlasOpen = usePanelStore((s) => s.panels.atlas === 'open');

  // Landing page — always shows on load
  const [showLanding, setShowLanding] = useState(true);

  // Scene mounting: Canvas mounts INVISIBLY as soon as the chunk loads.
  // At this point (~1s) the user watches title fade-in — brief mount stutter
  // is less noticeable than during button interaction.
  // gl.compileAsync() compiles shaders without GPU stall after mount.
  // sceneReady fires AFTER compilation → button enables → smooth click-to-scene.
  const sceneReady = useAppStore((s) => s.sceneReady);
  const [mountScene, setMountScene] = useState(false);
  useEffect(() => {
    // Mount Canvas ASAP after chunk loads — stutter happens during
    // the atmospheric black+shader phase BEFORE any text/buttons appear.
    void solarSystemImport.then(() => setMountScene(true));
  }, []);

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
    useAppStore.getState().setAppEntered(); // starts intro fly-in
    // Start Wave 2 + Octree build NOW — not during LandingPage (keeps it smooth).
    void import('./core/starPositions').then(m => m.startDeferredProcessing());
    if (!localStorage.getItem(HELP_SEEN_KEY)) {
      setTimeout(() => setShowHelp(true), 600);
    }
  }, [HELP_SEEN_KEY]);

  // Called IMMEDIATELY on "Продължи" click — before LandingPage fade starts.
  // Pre-positions camera + restores scene so the fly-in runs BEHIND the fade.
  const handleContinueStart = useCallback(() => {
    const save = loadSession();
    if (!save) return;

    // Buffer camera restore for CameraController intro fly-in
    restoreCameraFromSave(save);

    // Restore scene state DIRECTLY (no swapToStarSystem — avoids warp/flight)
    const sceneUpdates: Record<string, unknown> = {};
    if (save.activeScene.type === 'star-detail') {
      sceneUpdates.activeScene = save.activeScene;
      sceneUpdates.viewingStar = save.activeScene.systemId;
      sceneUpdates.viewingStarGalaxyPos = save.activeScene.galaxyPosition;
    } else if (save.activeScene.type === 'constellation-detail') {
      sceneUpdates.activeScene = save.activeScene;
      sceneUpdates.viewingConstellation = save.activeScene.abbr;
    }
    if (save.selectedPlanetName) {
      const planet = PLANETS.find(p => p.name === save.selectedPlanetName);
      if (planet) sceneUpdates.selectedPlanet = planet;
    }
    if (Object.keys(sceneUpdates).length > 0) {
      useAppStore.setState(sceneUpdates);
    }
    if (!save.showConstellations && useAppStore.getState().showConstellations) {
      useAppStore.getState().toggleConstellations();
    }

    // Start intro fly-in (runs behind the fading LandingPage)
    useAppStore.getState().setAppEntered();
    void import('./core/starPositions').then(m => m.startDeferredProcessing());
  }, []);

  // Called on LandingPage exit complete (after fade) — just remove the overlay
  const handleContinueApp = useCallback(() => {
    setShowLanding(false);
    if (!localStorage.getItem(HELP_SEEN_KEY)) {
      setTimeout(() => setShowHelp(true), 600);
    }
  }, [HELP_SEEN_KEY]);

  // Auto-save every 5s + immediately on tab hide / page unload
  useEffect(() => {
    if (showLanding) return;
    const timer = setInterval(saveSessionNow, 5000);

    const onVisibilityChange = () => { if (document.hidden) saveSessionNow(); };
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('beforeunload', saveSessionNow);

    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('beforeunload', saveSessionNow);
    };
  }, [showLanding]);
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

  // Quiz generator callback
  const handleGenerateQuestion = useCallback(() => {
    const quizzable = useEngagementStore.getState().getQuizzableObjects();
    return generateQuestion(quizzable);
  }, []);

  // Zoom-level visibility helpers
  const isGalaxy = zoomLevel === 'GALAXY';
  const isSystem = zoomLevel === 'SYSTEM';
  const isDetail = zoomLevel === 'DETAIL';

  return (
    <div className="w-full h-full relative">
      {/* Teleport flash overlay — triggered from cameraPhases.ts via DOM */}
      <div id="teleport-flash" />

      {/* Canvas wrapper — mounts invisibly 2s after chunk loads (LandingPage anims settled).
          gl.compileAsync() compiles shaders without GPU stall. sceneReady fires after. */}
      {mountScene && (
        <div className={`w-full h-full ${sceneFading ? 'scene-warp' : 'scene-normal'}`}>
          <WebGLErrorBoundary>
            <Suspense fallback={null}>
              <SolarSystem />
            </Suspense>
          </WebGLErrorBoundary>
        </div>
      )}

      {/* PRD §9: HUD overlay — applies hud-warping during scene transitions.
          opacity: 0 while landing page is visible to prevent UI flash on hard refresh.
          Components stay mounted so shaders/layouts are ready when user enters. */}
      <div className={sceneFading ? 'hud-warping' : ''} style={{ position: 'absolute', inset: 0, pointerEvents: 'none', opacity: appEntered ? 1 : 0, transition: 'opacity 0.4s ease-in' }}>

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

      {/* ═══ MAIN HUD — minimized bar + workspace overlay ═══ */}
      <Suspense fallback={null}>
        <MainHUD />
        <WorkspacePanel />
        <SingularityAxis />
      </Suspense>

      {/* ═══ DETAIL PANEL — right, opens on object selection ═══ */}
      <Suspense fallback={null}>
        <DetailPanel />
      </Suspense>

      {/* ═══ GALAXY LEVEL: Galactic coordinates — bottom center ═══ */}
      {isGalaxy && !selectedPlanet && <GalacticCoordinates />}

      {/* Timeline console moved outside pointer-events:none wrapper — see below */}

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

      {/* ═══ SYSTEM LEVEL: Timeline console — outside pointer-events:none wrapper ═══ */}
      {isSystem && <TimelineConsole />}

      {/* Standalone HUD elements — also hidden until app entered */}
      <div style={{ opacity: appEntered ? 1 : 0, transition: 'opacity 0.4s ease-in' }}>
        <EscIndicator />
        <Suspense fallback={null}>
          <Breadcrumb />
        </Suspense>
        <StarTooltip />
        <DebugOverlay />
        <Suspense fallback={null}>
          {!viewingConstellation && <POIPanel />}
        </Suspense>
        <SensorReadout />
        <PreviewCard />

        {/* Warp HUD — centered bottom, visible only during flight */}
        <div style={{ position: 'fixed', bottom: 80, left: '50%', transform: 'translateX(-50%)', zIndex: 70, pointerEvents: 'none' }}>
          <WarpTelemetry />
        </div>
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
      {showLanding && (
        <LandingPage
          onEnter={handleEnterApp}
          onContinue={handleContinueApp}
          onContinueStart={handleContinueStart}
          onShowHelp={() => setShowHelp(true)}
          sceneReady={sceneReady}
        />
      )}

      {/* Onboard Computer — Wikipedia browser, top-left icon */}
      {appEntered && <OnboardComputer />}

      {/* Edu Quiz — self-positioning: notification bottom-right, expanded center, minimized under codex */}
      {appEntered && <EduQuiz onGenerateQuestion={handleGenerateQuestion} />}

      {/* Help overlay — keyboard shortcuts & controls reference */}
      <HelpOverlay open={showHelp} onClose={closeHelp} />

      {/* Help button — visible when app is entered */}
      {appEntered && (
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
