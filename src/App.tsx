import { useEffect, useCallback } from 'react';
import { SolarSystem } from './components/SolarSystem';
import { InfoPanel } from './components/InfoPanel';
import { POIPanel } from './components/POIPanel';
import { Telemetry } from './components/Telemetry';
import { WebGLErrorBoundary } from './components/WebGLErrorBoundary';
import { useAppStore } from './stores/useAppStore';
import './App.css';

// Bulgarian constellation names for title display
const NAMES_BG: Record<string, string> = {
  Ari: 'Овен',
  Tau: 'Телец',
  Gem: 'Близнаци',
  Cnc: 'Рак',
  Leo: 'Лъв',
  Vir: 'Дева',
  Lib: 'Везни',
  Sco: 'Скорпион',
  Sgr: 'Стрелец',
  Cap: 'Козирог',
  Aqr: 'Водолей',
  Psc: 'Риби',
  Ori: 'Орион',
  UMa: 'Голяма мечка',
  UMi: 'Малка мечка',
  Cas: 'Касиопея',
  Cyg: 'Лебед',
  Aql: 'Орел',
  Lyr: 'Лира',
  And: 'Андромеда',
  Per: 'Персей',
  Peg: 'Пегас',
  Dra: 'Дракон',
  Her: 'Херкулес',
  CMa: 'Голямо куче',
  Cru: 'Южен кръст',
  Cen: 'Кентавър',
};

function App() {
  const showOctree = useAppStore((s) => s.showOctree);
  const toggleOctree = useAppStore((s) => s.toggleOctree);
  const focusedConstellation = useAppStore((s) => s.focusedConstellation);
  const viewingConstellation = useAppStore((s) => s.viewingConstellation);
  const sceneFading = useAppStore((s) => s.sceneFading);
  const transitionSnapshot = useAppStore((s) => s.transitionSnapshot);
  const transitionReady = useAppStore((s) => s.transitionReady);
  const activeScene = useAppStore((s) => s.activeScene);

  // Clear sceneFading after scene swap settles
  useEffect(() => {
    if (!sceneFading) return;
    const timer = setTimeout(() => {
      useAppStore.getState().setSceneFading(false);
    }, 600);
    return () => clearTimeout(timer);
  }, [viewingConstellation, sceneFading]);

  // Safety timeout: clear transition overlay if onTransitionEnd doesn't fire
  useEffect(() => {
    if (!transitionSnapshot || !transitionReady) return;
    const timer = setTimeout(() => {
      useAppStore.getState().clearTransition();
    }, 500);
    return () => clearTimeout(timer);
  }, [transitionSnapshot, transitionReady]);

  // "Explore" button → warp into constellation detail
  const handleExplore = useCallback(() => {
    const abbr = useAppStore.getState().focusedConstellation;
    if (!abbr) return;
    useAppStore.getState().setSceneFading(true);
    setTimeout(() => {
      useAppStore.getState().setViewingConstellation(abbr);
    }, 700);
  }, []);

  // Exit detail view → warp back to constellation viewing position
  const handleExitConstellation = useCallback(() => {
    const abbr = useAppStore.getState().viewingConstellation;
    useAppStore.getState().setSceneFading(true);
    setTimeout(() => {
      const store = useAppStore.getState();
      store.setViewingConstellation(null);
      if (abbr) {
        store.setReturnToConstellation(abbr);
      }
    }, 500);
  }, []);

  const focusedName = focusedConstellation
    ? (NAMES_BG[focusedConstellation] ?? focusedConstellation)
    : null;
  const viewingName = viewingConstellation
    ? (NAMES_BG[viewingConstellation] ?? viewingConstellation)
    : null;

  return (
    <div className="w-full h-full relative">
      {/* Canvas wrapper — warp applied here */}
      <div className={`w-full h-full ${sceneFading ? 'scene-warp' : 'scene-normal'}`}>
        <WebGLErrorBoundary>
          <SolarSystem />
        </WebGLErrorBoundary>
      </div>

      {/* Canvas swap transition overlay */}
      {transitionSnapshot && (
        <img
          src={transitionSnapshot}
          className="absolute inset-0 w-full h-full object-cover pointer-events-none"
          style={{
            opacity: transitionReady ? 0 : 1,
            transition: transitionReady ? 'opacity 300ms ease-in-out' : 'none',
            zIndex: 5,
          }}
          onTransitionEnd={() => useAppStore.getState().clearTransition()}
          alt=""
        />
      )}

      {/* Title */}
      <div className="absolute top-4 left-4 z-10 pointer-events-none">
        {viewingConstellation ? (
          <>
            <h1 className="text-base font-bold tracking-wide">{viewingName}</h1>
            <p className="text-[11px] text-white/40 mt-0.5">
              Дръпни за въртене · Скролвай за приближаване · ESC за връщане
            </p>
          </>
        ) : activeScene.type === 'star-detail' ? (
          <>
            <h1 className="text-base font-bold tracking-wide">Звездна система</h1>
            <p className="text-[11px] text-white/40 mt-0.5">
              Скролвай за движение · Дръпни за въртене · ESC за връщане
            </p>
          </>
        ) : (
          <>
            <h1 className="text-base font-bold tracking-wide">{focusedName ?? 'Млечен път'}</h1>
            <p className="text-[11px] text-white/40 mt-0.5">
              {focusedConstellation
                ? 'Скролвай за приближаване · ESC за връщане'
                : 'Скролвай за движение · Дръпни за въртене · Кликни на звезда или планета'}
            </p>
          </>
        )}
      </div>

      {/* "Explore" button — appears after fly-to arrives at constellation */}
      {focusedConstellation && !viewingConstellation && (
        <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-10 animate-slide-in">
          <button
            onClick={handleExplore}
            className="px-6 py-2.5 bg-blue-500/20 hover:bg-blue-500/30 backdrop-blur-lg border border-blue-400/30 rounded-xl text-sm text-blue-200 transition-colors cursor-pointer"
          >
            Разгледай {focusedName}
          </button>
        </div>
      )}

      {/* Back button — in detail view */}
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
            onClick={toggleOctree}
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

      <Telemetry />
      {!viewingConstellation && <POIPanel />}
      <InfoPanel />
    </div>
  );
}

export default App;
