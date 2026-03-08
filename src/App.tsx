import { useState, useCallback } from 'react';
import { SolarSystem } from './components/SolarSystem';
import { InfoPanel } from './components/InfoPanel';
import type { PlanetData } from './data/planets';
import { cameraStore } from './stores/cameraStore';
import './App.css';

function App() {
  const [selectedPlanet, setSelectedPlanet] = useState<PlanetData | null>(null);

  const handleClose = useCallback(() => {
    setSelectedPlanet(null);
    cameraStore.hasTarget = false;
  }, []);

  return (
    <div className="w-full h-full relative">
      {/* 3D Scene */}
      <SolarSystem
        onSelectPlanet={setSelectedPlanet}
        selectedPlanet={selectedPlanet}
      />

      {/* Title */}
      <div className="absolute top-6 left-6 z-10 pointer-events-none">
        <h1 className="text-2xl font-bold tracking-wide">
          Слънчева система
        </h1>
        <p className="text-sm text-white/40 mt-1">
          Кликни на планета за информация · Скролвай за зуум · Дръпни за въртене
        </p>
      </div>

      {/* Info Panel */}
      <InfoPanel planet={selectedPlanet} onClose={handleClose} />
    </div>
  );
}

export default App;
