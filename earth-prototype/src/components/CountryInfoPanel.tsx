// ---------------------------------------------------------------------------
// CountryInfoPanel — glassmorphism panel showing selected country data
// ---------------------------------------------------------------------------

import { useCallback } from 'react'
import { useEarthStore } from '../stores/useEarthStore'
import { wikiSmartFetchCountry, wikiSmartFetchByTag } from '../services/wikiService'
import type { CountryData, WeatherData } from '../data/earthTypes'

// ---------------------------------------------------------------------------
// Formatters
// ---------------------------------------------------------------------------

const fmtPopulation = new Intl.NumberFormat('bg-BG')
const fmtArea = new Intl.NumberFormat('bg-BG', { maximumFractionDigits: 0 })

function formatTemperature(t: number): string {
  return `${t.toFixed(1)} °C`
}

function formatWindSpeed(w: number): string {
  return `${w.toFixed(1)} м/с`
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function InfoRow({ label, value }: { label: string; value: string }) {
  if (!value) return null
  return (
    <div className="flex justify-between gap-3 py-1">
      <span className="shrink-0 text-white/50">{label}</span>
      <span className="text-right text-white/90">{value}</span>
    </div>
  )
}

function WeatherSection({ weather }: { weather: WeatherData }) {
  return (
    <div className="mt-3 border-t border-white/10 pt-3">
      <h4 className="mb-2 text-xs font-semibold tracking-wider text-white/40 uppercase">
        Време
      </h4>
      <InfoRow label="Температура" value={`${formatTemperature(weather.temperature)} (усеща се ${formatTemperature(weather.feelsLike)})`} />
      <InfoRow label="Вятър" value={`${formatWindSpeed(weather.windSpeed)}, пориви ${formatWindSpeed(weather.windGusts)}`} />
      <InfoRow label="Влажност" value={`${weather.humidity}%`} />
      <InfoRow label="Облачност" value={`${weather.cloudCover}% — ${weather.description}`} />
      <InfoRow label="Налягане" value={`${Math.round(weather.pressure)} hPa`} />
      <InfoRow label="UV индекс" value={`${weather.uvIndex}`} />
      {weather.precipitation > 0 && (
        <InfoRow label="Валежи" value={`${weather.precipitation} мм`} />
      )}
    </div>
  )
}

function CountryDetails({ data }: { data: CountryData }) {
  const languagesStr = Object.values(data.languages).join(', ')

  const currencyEntries = Object.values(data.currencies)
  const currencyStr =
    currencyEntries.length > 0
      ? `${currencyEntries[0].name} (${currencyEntries[0].symbol})`
      : ''

  const bordersStr = data.borders.length > 0 ? data.borders.join(', ') : 'Няма'

  return (
    <>
      <InfoRow label="Столица" value={data.capital} />
      <InfoRow label="Население" value={fmtPopulation.format(data.population)} />
      <InfoRow label="Площ" value={`${fmtArea.format(data.area)} км²`} />
      <InfoRow label="Регион" value={data.region} />
      <InfoRow label="Подрегион" value={data.subregion} />
      <InfoRow label="Езици" value={languagesStr} />
      <InfoRow label="Валута" value={currencyStr} />
      <InfoRow label="Граничи с" value={bordersStr} />
    </>
  )
}

// ---------------------------------------------------------------------------
// "Научи повече" — triggers Wikipedia fetch
// ---------------------------------------------------------------------------

function LearnMoreButton({ nameEnglish, nameDisplay }: { nameEnglish: string; nameDisplay: string }) {
  const wikiLoading = useEarthStore((s) => s.wikiLoading)
  const clickedWikiTag = useEarthStore((s) => s.clickedWikiTag)

  const handleClick = useCallback(() => {
    const store = useEarthStore.getState()

    if (store.wikiArticle) {
      store.pushWikiHistory(store.wikiArticle.title)
    }

    store.setWikiLoading(true)
    store.setWikiError(null)
    store.setWikiOpen(true)

    // If Nominatim gave us an exact Wikipedia tag, use it (most reliable)
    // Otherwise fall back to English country name
    const fetchPromise = clickedWikiTag
      ? wikiSmartFetchByTag(clickedWikiTag)
      : wikiSmartFetchCountry(nameEnglish)

    void fetchPromise.then((article) => {
      const s = useEarthStore.getState()
      s.setWikiArticle(article)
      s.setWikiLoading(false)
      if (!article) {
        s.setWikiError('Няма Wikipedia статия за „' + nameDisplay + '"')
      }
    })
  }, [nameEnglish, nameDisplay, clickedWikiTag])

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={wikiLoading}
      className="mt-4 w-full rounded-xl border border-purple-500/20 bg-purple-500/10 py-2 text-xs font-semibold text-purple-400 transition-colors hover:bg-purple-500/20 disabled:opacity-50"
    >
      {wikiLoading ? 'Зареждане...' : '📖 Научи повече'}
    </button>
  )
}

// ---------------------------------------------------------------------------
// Main panel
// ---------------------------------------------------------------------------

export function CountryInfoPanel() {
  const selectedCountryData = useEarthStore((s) => s.selectedCountryData)
  const selectedCountryCode = useEarthStore((s) => s.selectedCountryCode)
  const weatherCache = useEarthStore((s) => s.weatherCache)
  const selectCountry = useEarthStore((s) => s.selectCountry)

  const isVisible = selectedCountryCode != null

  // Weather for the selected country (if available)
  const weather: WeatherData | undefined = selectedCountryCode
    ? weatherCache.get(selectedCountryCode)
    : undefined

  return (
    <div
      className={`pointer-events-auto fixed left-6 top-1/2 z-20 max-w-sm -translate-y-1/2 rounded-2xl border border-white/10 bg-black/60 p-5 shadow-2xl backdrop-blur-xl transition-all duration-300 ${
        isVisible
          ? 'translate-x-0 opacity-100'
          : 'pointer-events-none -translate-x-8 opacity-0'
      }`}
    >
      {/* Close button */}
      <button
        onClick={() => selectCountry(null)}
        className="absolute right-3 top-3 flex h-7 w-7 items-center justify-center rounded-full text-white/40 transition-colors hover:bg-white/10 hover:text-white/80"
        aria-label="Затвори"
      >
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M1 1l12 12M13 1L1 13" />
        </svg>
      </button>

      {selectedCountryData ? (
        <>
          {/* Header: flag + name */}
          <div className="mb-4 flex items-center gap-3">
            <img
              src={selectedCountryData.flagSvg}
              alt={`Флаг на ${selectedCountryData.name}`}
              className="h-8 w-12 rounded border border-white/10 object-cover shadow-md"
            />
            <div>
              <h3 className="text-lg leading-tight font-semibold text-white">
                {selectedCountryData.name}
              </h3>
              <span className="text-xs text-white/40">{selectedCountryData.code}</span>
            </div>
          </div>

          {/* Country details */}
          <div className="text-sm">
            <CountryDetails data={selectedCountryData} />
          </div>

          {/* Weather */}
          {weather && <WeatherSection weather={weather} />}

          {/* Learn more — opens Wikipedia */}
          <LearnMoreButton nameEnglish={selectedCountryData.nameEnglish ?? selectedCountryData.name} nameDisplay={selectedCountryData.name} />
        </>
      ) : (
        // Loading state — we have a code but data hasn't arrived yet
        <div className="flex items-center gap-2 py-4 text-sm text-white/50">
          <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
            <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" className="opacity-25" />
            <path d="M12 2a10 10 0 0 1 10 10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" className="opacity-75" />
          </svg>
          Зареждане на данни за {selectedCountryCode}...
        </div>
      )}
    </div>
  )
}
