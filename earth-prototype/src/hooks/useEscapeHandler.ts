import { useEffect } from 'react'
import { useEarthStore } from '../stores/useEarthStore'

export function useEscapeHandler() {
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== 'Escape') return

      const state = useEarthStore.getState()

      // Priority 1: Exit terrain → back to globe
      if (state.terrainActive) {
        state.setTerrainActive(false)
        return
      }

      // Priority 2: Deselect country
      if (state.selectedCountryCode != null) {
        state.selectCountry(null)
        return
      }

      // Priority 3: Back to solar system (will be wired during integration)
      console.log('[ESC] Would return to solar system')
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])
}
