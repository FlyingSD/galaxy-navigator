// ---------------------------------------------------------------------------
// TerrainDiveButton — triggers terrain mode for the selected country
// ---------------------------------------------------------------------------

import { useEarthStore } from '../stores/useEarthStore'

export function TerrainDiveButton() {
  const selectedCountryCode = useEarthStore((s) => s.selectedCountryCode)
  const globeZoom = useEarthStore((s) => s.globeZoom)

  // Only show at country zoom with a selected country
  if (selectedCountryCode == null || globeZoom !== 'country') return null

  return (
    <div className="pointer-events-auto absolute bottom-6 right-6">
      <button
        type="button"
        onClick={() => {
          useEarthStore.getState().setTerrainActive(true, selectedCountryCode)
        }}
        className="rounded-xl border border-white/10 bg-black/50 px-5 py-2.5 text-sm text-white backdrop-blur-md transition-colors hover:bg-white/10"
      >
        Разгледай терена
      </button>
    </div>
  )
}
