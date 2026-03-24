// ---------------------------------------------------------------------------
// LabExplanation — template-based Bulgarian explanation of current state
// ---------------------------------------------------------------------------

import { useAtmosphereLabStore } from '../../stores/useAtmosphereLabStore'

export function LabExplanation() {
  const input = useAtmosphereLabStore((s) => s.input)
  const output = useAtmosphereLabStore((s) => s.output)
  const sourceName = useAtmosphereLabStore((s) => s.sourceName)

  const effectiveTemp = input.temperature + output.greenhouseWarming

  // Build explanation sentences
  const lines: string[] = []

  // Temperature + dew point
  if (effectiveTemp > 35) {
    lines.push(`При ${effectiveTemp.toFixed(0)}°C въздухът е много горещ и се издига бързо (силна конвекция).`)
  } else if (effectiveTemp < -10) {
    lines.push(`При ${effectiveTemp.toFixed(0)}°C въздухът е студен и тежък — остава близо до земята.`)
  } else {
    lines.push(`Температура ${effectiveTemp.toFixed(0)}°C с точка на оросяване ${output.dewPoint.toFixed(0)}°C.`)
  }

  // Humidity + clouds
  if (input.humidity < 30) {
    lines.push(`Влажност само ${input.humidity}% — въздухът е много сух, облаци не могат да се формират.`)
  } else if (input.humidity > 80) {
    lines.push(`Влажност ${input.humidity}% — въздухът е наситен с водна пара. Облаци се формират на ${output.lcl.toFixed(0)}м.`)
  } else {
    lines.push(`Влажност ${input.humidity}%. Облаци биха се формирали на ${output.lcl.toFixed(0)}м височина.`)
  }

  // Cloud type
  if (output.cloudType === 'cumulonimbus') {
    lines.push('⛈️ Кумулонимбус — бурен облак, достигащ до тропопаузата. Възможни гръмотевици и проливен дъжд.')
  } else if (output.cloudType === 'stratus') {
    lines.push('☁️ Слоести облаци — нисък, плосък облачен слой. Ръми или лек дъжд.')
  } else if (output.cloudType === 'cumulus') {
    lines.push('☁️ Купести облаци — отделни кълбовидни облаци. Хубаво време, ако не растат.')
  }

  // Precipitation
  if (output.precipType === 'rain') {
    lines.push(`🌧️ Вали дъжд с интензивност ${output.precipRate.toFixed(1)} мм/ч.`)
  } else if (output.precipType === 'snow') {
    lines.push(`🌨️ Вали сняг. Температурата е под 0°C на ниво облаците.`)
  } else if (output.precipType === 'hail') {
    lines.push(`⚠️ Градушка! Силна конвекция (CAPE=${output.cape.toFixed(0)}) изхвърля капки високо, замръзват и падат като лед.`)
  }

  // Stability
  if (output.stabilityClass === 'extreme') {
    lines.push('🌪️ ЕКСТРЕМНА нестабилност! Бурна конвекция, възможни торнадо при такива условия.')
  } else if (output.stabilityClass === 'unstable') {
    lines.push('⚡ Нестабилна атмосфера — издигащият се въздух ускорява, бури са вероятни.')
  } else if (output.stabilityClass === 'stable') {
    lines.push('Стабилна атмосфера — въздухът не се издига, спокойно време.')
  }

  // CO2 / greenhouse
  if (output.greenhouseWarming > 0.5) {
    lines.push(`🏭 CO₂ на ${input.co2} ppm добавя +${output.greenhouseWarming.toFixed(1)}°C чрез парниковия ефект (спрямо прединдустриалните 280 ppm).`)
  }

  // Altitude
  if (input.altitude > 2000) {
    lines.push(`🏔️ На ${input.altitude}м височина температурата пада до ${output.temperatureAtAltitude.toFixed(0)}°C (−${output.lapseRate.toFixed(1)}°C на км).`)
  }

  return (
    <div className="rounded-xl border border-emerald-500/10 bg-black/70 p-4 backdrop-blur-xl">
      <h3 className="mb-2 text-[10px] font-bold tracking-[0.1em] uppercase text-emerald-400/60">
        {sourceName ? `Какво се случва · ${sourceName}` : 'Какво се случва'}
      </h3>
      <div className="flex flex-col gap-2">
        {lines.map((line, i) => (
          <p key={i} className="text-[12px] leading-relaxed text-white/55">{line}</p>
        ))}
      </div>

      {/* Lapse rate explanation */}
      <div className="mt-3 rounded-lg border border-yellow-500/10 bg-yellow-500/5 p-2.5">
        <p className="text-[10px] text-yellow-400/60">
          💡 Температурен градиент: −{output.lapseRate.toFixed(1)}°C на всеки 1000м височина.
          {input.humidity > 70 ? ' По-нисък (влажен адиабатичен) — кондензацията отделя топлина.' : ' Сух адиабатичен — въздухът се охлажда бързо.'}
        </p>
      </div>
    </div>
  )
}
