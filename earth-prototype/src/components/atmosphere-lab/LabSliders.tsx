// ---------------------------------------------------------------------------
// LabSliders — DOM input sliders for atmospheric conditions
// ---------------------------------------------------------------------------

import { useAtmosphereLabStore } from '../../stores/useAtmosphereLabStore'

interface SliderDef {
  field: 'temperature' | 'humidity' | 'pressure' | 'altitude' | 'co2'
  label: string
  unit: string
  min: number
  max: number
  step: number
  color: string
}

const SLIDERS: SliderDef[] = [
  { field: 'temperature', label: 'Температура', unit: '°C', min: -40, max: 50, step: 1, color: 'accent-red-500' },
  { field: 'humidity', label: 'Влажност', unit: '%', min: 0, max: 100, step: 1, color: 'accent-blue-500' },
  { field: 'pressure', label: 'Налягане', unit: 'hPa', min: 950, max: 1050, step: 1, color: 'accent-purple-500' },
  { field: 'altitude', label: 'Височина', unit: 'м', min: 0, max: 5000, step: 50, color: 'accent-emerald-500' },
  { field: 'co2', label: 'CO₂', unit: 'ppm', min: 200, max: 800, step: 10, color: 'accent-orange-500' },
]

export function LabSliders() {
  const input = useAtmosphereLabStore((s) => s.input)
  const output = useAtmosphereLabStore((s) => s.output)
  const setInput = useAtmosphereLabStore((s) => s.setInput)

  return (
    <div className="rounded-xl border border-white/8 bg-black/70 p-4 backdrop-blur-xl">
      <h3 className="mb-3 text-[10px] font-bold tracking-[0.1em] uppercase text-white/30">
        Условия
      </h3>

      <div className="flex flex-col gap-3">
        {SLIDERS.map((s) => (
          <div key={s.field}>
            <div className="mb-1 flex items-center justify-between">
              <span className="text-[11px] text-white/50">{s.label}</span>
              <span className="text-xs font-bold text-white">
                {input[s.field]} {s.unit}
              </span>
            </div>
            <input
              type="range"
              min={s.min}
              max={s.max}
              step={s.step}
              value={input[s.field]}
              onChange={(e) => setInput(s.field, parseFloat(e.target.value))}
              className={`w-full ${s.color}`}
            />
          </div>
        ))}
      </div>

      {/* Derived values readout */}
      <div className="mt-4 border-t border-white/6 pt-3">
        <h3 className="mb-2 text-[10px] font-bold tracking-[0.1em] uppercase text-white/30">
          Изчислено
        </h3>
        <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[11px]">
          <span className="text-white/35">Точка на оросяване</span>
          <span className="text-right text-white/70">{output.dewPoint.toFixed(1)}°C</span>
          <span className="text-white/35">Ниво на облаците</span>
          <span className="text-right text-white/70">{output.lcl.toFixed(0)} м</span>
          <span className="text-white/35">CAPE</span>
          <span className="text-right text-white/70">{output.cape.toFixed(0)} J/kg</span>
          <span className="text-white/35">Тип облак</span>
          <span className="text-right text-white/70">{output.cloudType}</span>
          <span className="text-white/35">Валежи</span>
          <span className="text-right text-white/70">{output.precipRate.toFixed(1)} мм/ч ({output.precipType})</span>
          <span className="text-white/35">Вятър</span>
          <span className="text-right text-white/70">{output.windSpeed.toFixed(1)} м/с</span>
          {output.greenhouseWarming > 0.1 && (
            <>
              <span className="text-white/35">CO₂ затопляне</span>
              <span className="text-right text-orange-400">+{output.greenhouseWarming.toFixed(1)}°C</span>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
