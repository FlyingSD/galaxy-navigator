import { SolarSystem } from './components/SolarSystem';
import { InfoPanel } from './components/InfoPanel';
import { WebGLErrorBoundary } from './components/WebGLErrorBoundary';
import { useAppStore } from './stores/useAppStore';
import './App.css';

function App() {
  const zoomLevel = useAppStore((s) => s.zoomLevel);
  const title = zoomLevel <= 1 ? 'Млечен път' : 'Слънчева система';

  return (
    <div className="w-full h-full relative">
      {/* 3D Scene */}
      <WebGLErrorBoundary>
        <SolarSystem />
      </WebGLErrorBoundary>

      {/* Title */}
      <div className="absolute top-6 left-6 z-10 pointer-events-none">
        <h1 className="text-2xl font-bold tracking-wide">{title}</h1>
        <p className="text-sm text-white/40 mt-1">
          Кликни на планета за информация · Скролвай за зуум · Дръпни за въртене
        </p>
      </div>

      {/* Info Panel */}
      <InfoPanel />
    </div>
  );
}

export default App;
