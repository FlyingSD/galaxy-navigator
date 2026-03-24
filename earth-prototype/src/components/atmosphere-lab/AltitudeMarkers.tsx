// ---------------------------------------------------------------------------
// AltitudeMarkers — drei Html labels at altitude levels
// ---------------------------------------------------------------------------

import { Html } from '@react-three/drei'
import { useAtmosphereLabStore } from '../../stores/useAtmosphereLabStore'

const MARKS = [0, 2, 5, 10, 15] // km
const X_OFFSET = 2.8

export function AltitudeMarkers() {
  const output = useAtmosphereLabStore((s) => s.output)
  const temperature = useAtmosphereLabStore((s) => s.input.temperature)

  const effectiveTemp = temperature + output.greenhouseWarming
  const lclKm = Math.min(output.lcl / 1000, 14)

  return (
    <group>
      {MARKS.map((km) => {
        const tempAtAlt = effectiveTemp - output.lapseRate * km
        return (
          <Html
            key={km}
            position={[X_OFFSET, km, 0]}
            style={{ pointerEvents: 'none', userSelect: 'none' }}
          >
            <div className="flex items-center gap-1.5 whitespace-nowrap rounded bg-black/60 px-1.5 py-0.5 text-[10px] backdrop-blur-sm">
              <span className="font-bold text-white/60">{km} км</span>
              <span className="text-white/40">{tempAtAlt.toFixed(0)}°C</span>
            </div>
          </Html>
        )
      })}

      {/* LCL marker */}
      {output.cloudType !== 'none' && (
        <Html
          position={[-X_OFFSET, lclKm, 0]}
          style={{ pointerEvents: 'none', userSelect: 'none' }}
        >
          <div className="whitespace-nowrap rounded border border-cyan-500/30 bg-cyan-500/10 px-1.5 py-0.5 text-[10px] text-cyan-400">
            ☁️ Ниво на кондензация ({output.lcl.toFixed(0)}м)
          </div>
        </Html>
      )}

      {/* Tropopause marker */}
      <Html
        position={[-X_OFFSET, Math.min(output.tropopause, 15), 0]}
        style={{ pointerEvents: 'none', userSelect: 'none' }}
      >
        <div className="whitespace-nowrap rounded border border-yellow-500/30 bg-yellow-500/10 px-1.5 py-0.5 text-[10px] text-yellow-400">
          ━ Тропопауза ({output.tropopause.toFixed(1)} км)
        </div>
      </Html>

      {/* Stability indicator */}
      {output.stabilityClass === 'extreme' && (
        <Html
          position={[0, lclKm + 2, 0]}
          center
          style={{ pointerEvents: 'none', userSelect: 'none' }}
        >
          <div className="animate-pulse rounded bg-red-500/20 px-2 py-1 text-xs font-bold text-red-400">
            ⚠️ Екстремна нестабилност
          </div>
        </Html>
      )}
    </group>
  )
}
