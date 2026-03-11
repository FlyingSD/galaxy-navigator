import { SolarSystem } from './components/SolarSystem';
import { InfoPanel } from './components/InfoPanel';
import { POIPanel } from './components/POIPanel';
import { Telemetry } from './components/Telemetry';
import { WebGLErrorBoundary } from './components/WebGLErrorBoundary';
import { useAppStore } from './stores/useAppStore';
import './App.css';

function App() {
  const showOctree = useAppStore((s) => s.showOctree);
  const toggleOctree = useAppStore((s) => s.toggleOctree);

  return (
    <div className="w-full h-full relative">
      <WebGLErrorBoundary>
        <SolarSystem />
      </WebGLErrorBoundary>

      {/* Title */}
      <div className="absolute top-4 left-4 z-10 pointer-events-none">
        <h1 className="text-base font-bold tracking-wide">Млечен път</h1>
        <p className="text-[11px] text-white/40 mt-0.5">
          Скролвай за движение · Дръпни за въртене · Кликни на звезда или планета
        </p>
      </div>

      {/* Octree toggle */}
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

      {/* Telemetry panel */}
      <Telemetry />

      {/* POI Navigation */}
      <POIPanel />

      {/* Info Panel */}
      <InfoPanel />
    </div>
  );
}

export default App;
