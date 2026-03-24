// ---------------------------------------------------------------------------
// LabPresets — preset condition buttons
// ---------------------------------------------------------------------------

import { useAtmosphereLabStore } from '../../stores/useAtmosphereLabStore'
import { PRESETS } from '../../data/atmospherePresets'

export function LabPresets() {
  const applyPreset = useAtmosphereLabStore((s) => s.applyPreset)

  return (
    <div className="rounded-xl border border-white/8 bg-black/70 p-3 backdrop-blur-xl">
      <h3 className="mb-2 text-[10px] font-bold tracking-[0.1em] uppercase text-white/30">
        Начална точка
      </h3>
      <div className="grid grid-cols-2 gap-1.5">
        {PRESETS.map((preset) => (
          <button
            key={preset.name}
            type="button"
            onClick={() => applyPreset(preset)}
            className="rounded-lg border border-white/6 bg-white/3 px-2.5 py-2 text-left transition-colors hover:border-emerald-500/20 hover:bg-emerald-500/5"
          >
            <div className="text-[12px]">
              <span>{preset.icon}</span>{' '}
              <span className="font-semibold text-white/80">{preset.name}</span>
            </div>
            <div className="text-[9px] text-white/30">{preset.desc}</div>
          </button>
        ))}
      </div>
    </div>
  )
}
