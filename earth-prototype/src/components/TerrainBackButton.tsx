// ---------------------------------------------------------------------------
// TerrainBackButton — return from terrain view to globe
// ---------------------------------------------------------------------------

import { useEarthStore } from '../stores/useEarthStore'

export function TerrainBackButton() {
  return (
    <div className="pointer-events-auto fixed left-6 top-6 z-50">
      <button
        type="button"
        onClick={() => {
          useEarthStore.getState().setTerrainActive(false)
        }}
        className="rounded-xl border border-white/10 bg-black/50 px-5 py-2.5 text-sm text-white backdrop-blur-md transition-colors hover:bg-white/10"
      >
        ← Обратно към глобуса
      </button>
    </div>
  )
}
