import { useEarthStore } from '../stores/useEarthStore'

export function EarthBackButton() {
  const selectedCountryCode = useEarthStore((s) => s.selectedCountryCode)

  function handleClick() {
    if (selectedCountryCode != null) {
      useEarthStore.getState().selectCountry(null)
      return
    }
    // Will be wired to swapToGalaxy() during integration
    console.log('[EarthBackButton] Would return to solar system')
  }

  return (
    <div className="pointer-events-auto absolute left-6 top-6">
      <button
        type="button"
        onClick={handleClick}
        className="rounded-xl border border-white/10 bg-black/50 px-5 py-2.5 text-sm text-white backdrop-blur-md transition-colors hover:bg-white/10"
      >
        ← Назад
      </button>
    </div>
  )
}
