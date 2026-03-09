import { useAppStore } from '../stores/useAppStore';

export function InfoPanel() {
  const planet = useAppStore((s) => s.selectedPlanet);
  const selectPlanet = useAppStore((s) => s.selectPlanet);

  if (!planet) return null;

  const info = planet.info;

  const handleClose = () => {
    selectPlanet(null);
  };

  return (
    <div className="absolute right-0 top-0 h-full w-96 bg-black/80 backdrop-blur-xl border-l border-white/10 p-6 overflow-y-auto z-50 animate-slide-in">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-2xl font-bold">{planet.nameBg}</h2>
        <button
          onClick={handleClose}
          className="text-white/50 hover:text-white text-2xl transition-colors cursor-pointer"
        >
          ✕
        </button>
      </div>

      {/* Type badge */}
      <div className="inline-block bg-blue-500/20 text-blue-300 text-xs px-3 py-1 rounded-full mb-4 border border-blue-500/30">
        {info.type}
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-3 mb-6">
        <Stat label="Диаметър" value={info.diameter} />
        <Stat label="Разст. от Слънцето" value={info.distanceFromSun} />
        <Stat label="Ден" value={info.dayLength} />
        <Stat label="Година" value={info.yearLength} />
        <Stat label="Спътници" value={String(info.moons)} />
        <Stat label="Температура" value={info.temperature} />
      </div>

      {/* Facts */}
      <h3 className="text-sm text-white/40 uppercase tracking-wider mb-3">Интересни факти</h3>
      <div className="space-y-3">
        {info.facts.map((fact, i) => (
          <div key={i} className="flex gap-2 text-sm text-white/80">
            <span className="text-yellow-400 mt-0.5">★</span>
            <span>{fact}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-white/5 rounded-lg p-3 border border-white/5">
      <div className="text-[10px] text-white/40 uppercase tracking-wider">{label}</div>
      <div className="text-sm font-medium mt-1">{value}</div>
    </div>
  );
}
