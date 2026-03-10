import { useCallback } from 'react';
import { SolarSystem } from './components/SolarSystem';
import { InfoPanel } from './components/InfoPanel';
import { WebGLErrorBoundary } from './components/WebGLErrorBoundary';
import { useAppStore } from './stores/useAppStore';
import { cameraControlsRef } from './core/cameraRef';
import './App.css';

function App() {
  const zoomLevel = useAppStore((s) => s.zoomLevel);
  const title = zoomLevel <= 1 ? 'Млечен път' : 'Слънчева система';

  const flyToSun = useCallback(() => {
    if (!cameraControlsRef) return;
    // Deselect planet, then fly to overview of solar system
    useAppStore.getState().selectPlanet(null);
    void cameraControlsRef.setLookAt(0, 30, 60, 0, 0, 0, true);
  }, []);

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
          Скролвай за движение · Дръпни за въртене · Кликни на планета за информация
        </p>
      </div>

      {/* Navigation */}
      <button
        onClick={flyToSun}
        className="absolute bottom-6 left-6 z-10 px-4 py-2 bg-white/10 hover:bg-white/20 backdrop-blur border border-white/20 rounded-lg text-sm text-white/80 transition-colors cursor-pointer"
      >
        Към Слънцето
      </button>

      {/* Info Panel */}
      <InfoPanel />
    </div>
  );
}

export default App;
