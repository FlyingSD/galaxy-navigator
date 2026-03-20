// ---------------------------------------------------------------------------
// GlobeZoomIndicator — small HUD element showing current zoom level.
// ---------------------------------------------------------------------------

import { useEarthStore } from '../stores/useEarthStore'
import type { GlobeZoom } from '../data/earthTypes'

const ZOOM_LABELS: Record<GlobeZoom, string> = {
  space: 'Космос',
  globe: 'Глобус',
  continent: 'Континент',
  country: 'Държава',
  terrain: 'Терен',
}

export function GlobeZoomIndicator() {
  const globeZoom = useEarthStore((s) => s.globeZoom)

  return (
    <div className="pointer-events-none fixed right-6 top-6 rounded-xl border border-white/10 bg-black/60 px-4 py-2 backdrop-blur-xl">
      <span className="text-xs font-medium uppercase tracking-wider text-white/50">
        Мащаб
      </span>
      <p className="text-sm font-semibold text-white">
        {ZOOM_LABELS[globeZoom]}
      </p>
    </div>
  )
}
