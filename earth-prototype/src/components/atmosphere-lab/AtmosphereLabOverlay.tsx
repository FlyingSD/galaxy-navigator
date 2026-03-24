// ---------------------------------------------------------------------------
// AtmosphereLabOverlay — full-screen overlay with R3F Canvas + DOM panels
// ---------------------------------------------------------------------------

import { Suspense, useEffect } from 'react'
import { Canvas } from '@react-three/fiber'
import { useAtmosphereLabStore } from '../../stores/useAtmosphereLabStore'
import { AtmosphereLabScene } from './AtmosphereLabScene'
import { LabSliders } from './LabSliders'
import { LabExplanation } from './LabExplanation'
import { LabPresets } from './LabPresets'

export function AtmosphereLabOverlay() {
  const labOpen = useAtmosphereLabStore((s) => s.labOpen)
  const openLab = useAtmosphereLabStore((s) => s.openLab)
  const closeLab = useAtmosphereLabStore((s) => s.closeLab)

  // ESC to close
  useEffect(() => {
    if (!labOpen) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeLab() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [labOpen, closeLab])

  if (!labOpen) {
    return (
      <button
        type="button"
        onClick={openLab}
        className="pointer-events-auto fixed left-6 bottom-36 z-30 flex items-center gap-2 rounded-xl border border-emerald-500/20 bg-black/70 px-4 py-2.5 text-xs font-semibold text-emerald-400/80 backdrop-blur-xl transition-all hover:border-emerald-500/40 hover:bg-black/80 hover:text-emerald-400"
      >
        <span className="text-base">🧪</span>
        Атмосферна лаборатория
      </button>
    )
  }

  return (
    <div className="pointer-events-auto fixed inset-0 z-50 flex bg-black/90">
      {/* Left: R3F Canvas */}
      <div className="flex-1 relative">
        <Canvas camera={{ position: [0, 6, 18], fov: 50 }} gl={{ antialias: true }}>
          <Suspense fallback={null}>
            <AtmosphereLabScene />
          </Suspense>
        </Canvas>

        {/* Close button */}
        <button
          type="button"
          onClick={closeLab}
          className="absolute top-4 left-4 flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-white/40 hover:bg-black/80 hover:text-white/80"
        >
          ✕
        </button>

        {/* Title */}
        <div className="absolute top-4 left-14">
          <h1 className="text-sm font-bold text-white">🧪 Атмосферна Лаборатория</h1>
          <p className="text-[10px] text-white/30">8 клас · Строеж и процеси в атмосферата</p>
        </div>
      </div>

      {/* Right: DOM panels */}
      <div className="w-[340px] flex flex-col gap-2 overflow-y-auto p-3 scrollbar-thin">
        <LabPresets />
        <LabSliders />
        <LabExplanation />
      </div>
    </div>
  )
}
