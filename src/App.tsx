import { useEffect, useCallback } from 'react';
import { SolarSystem } from './components/SolarSystem';
import { InfoPanel } from './components/InfoPanel';
import { POIPanel } from './components/POIPanel';
import { StarTooltip } from './components/StarTooltip';
import { DebugOverlay } from './components/DebugOverlay';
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
  const showConstellations = useAppStore((s) => s.showConstellations);
  const toggleConstellations = useAppStore((s) => s.toggleConstellations);
  const focusedConstellation = useAppStore((s) => s.focusedConstellation);
  const viewingConstellation = useAppStore((s) => s.viewingConstellation);
  const sceneFading = useAppStore((s) => s.sceneFading);
  const activeScene = useAppStore((s) => s.activeScene);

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
            onClick={toggleConstellations}
            className={`px-3 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer border ${
              showConstellations
                ? 'bg-blue-500/20 border-blue-500/40 text-blue-400'
                : 'bg-white/5 border-white/10 text-white/40'
            }`}
          >
            Съзвездия {showConstellations ? 'ВКЛ' : 'ИЗКЛ'}
          </button>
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

      <StarTooltip />
      <DebugOverlay />
      {!viewingConstellation && <POIPanel />}
      <InfoPanel />
    </div>
  );
}

export default App;
