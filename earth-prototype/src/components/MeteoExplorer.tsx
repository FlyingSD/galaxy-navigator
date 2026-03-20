// ---------------------------------------------------------------------------
// MeteoExplorer — educational weather mode
// ---------------------------------------------------------------------------
// NASA GIBS satellite overlay + Open-Meteo point data + Wikipedia education.
// Only ONE overlay layer active at a time (GPU safe).
// ---------------------------------------------------------------------------

import { useState, useCallback } from 'react'
import { useEarthStore } from '../stores/useEarthStore'
import { wikiSmartFetchByTag } from '../services/wikiService'
import { GIBS_LAYERS } from './MeteoOverlay'
import type { WeatherData } from '../data/earthTypes'

// ---------------------------------------------------------------------------
// Educational topics
// ---------------------------------------------------------------------------

const EDU_TOPICS = [
  { label: 'Климат', tag: 'bg:Климат' },
  { label: 'Атмосфера', tag: 'bg:Атмосфера' },
  { label: 'Кръговрат на водата', tag: 'bg:Кръговрат на водата' },
  { label: 'Глобално затопляне', tag: 'bg:Глобално затопляне' },
  { label: 'Парников ефект', tag: 'bg:Парников ефект' },
  { label: 'Ел Ниньо', tag: 'bg:Ел Ниньо' },
  { label: 'Торнадо', tag: 'bg:Торнадо' },
  { label: 'Ураган', tag: 'bg:Ураган' },
]

const DID_YOU_KNOW = [
  'Земята получава 174 петавата слънчева енергия — 30% се отразява обратно в космоса.',
  'Сахара не винаги е била пустиня — преди 6000 години е била зелена саванна.',
  'Антарктида е най-сухият континент — получава по-малко валежи от Сахара.',
  'Мълнията загрява въздуха до 30,000°C — 5 пъти по-горещо от повърхността на Слънцето.',
  'Облаците тежат средно 500 тона — но не падат защото капките са по-леки от въздуха под тях.',
  'Най-високата измерена температура: 56.7°C в Долината на смъртта, САЩ (1913).',
  'Океанските течения пренасят топлина от екватора към полюсите — като климатичен конвейер.',
]

// WMO weather codes → Bulgarian description + emoji (used by forecast)
export function wmoCodeToDescription(code: number): { text: string; emoji: string } {
  if (code === 0) return { text: 'Ясно', emoji: '☀️' }
  if (code <= 3) return { text: 'Частично облачно', emoji: '⛅' }
  if (code <= 49) return { text: 'Мъгла', emoji: '🌫️' }
  if (code <= 59) return { text: 'Ръми', emoji: '🌦️' }
  if (code <= 69) return { text: 'Дъжд', emoji: '🌧️' }
  if (code <= 79) return { text: 'Сняг', emoji: '🌨️' }
  if (code <= 84) return { text: 'Дъжд с градушка', emoji: '🌧️' }
  if (code <= 94) return { text: 'Гръмотевична буря', emoji: '⛈️' }
  return { text: 'Буря', emoji: '🌪️' }
}

function windDirectionName(deg: number): string {
  const dirs = ['С', 'СИ', 'И', 'ЮИ', 'Ю', 'ЮЗ', 'З', 'СЗ']
  return dirs[Math.round(deg / 45) % 8]
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

interface MeteoExplorerProps {
  activeLayer: string | null
  onLayerChange: (key: string | null) => void
}

export function MeteoExplorer({ activeLayer, onLayerChange }: MeteoExplorerProps) {
  const selectedCountryData = useEarthStore((s) => s.selectedCountryData)
  const weatherCache = useEarthStore((s) => s.weatherCache)
  const selectedCountryCode = useEarthStore((s) => s.selectedCountryCode)

  const [didYouKnowIdx] = useState(() => Math.floor(Math.random() * DID_YOU_KNOW.length))

  const weather: WeatherData | undefined = selectedCountryCode
    ? weatherCache.get(selectedCountryCode)
    : undefined

  // Activate/deactivate
  const activate = useCallback(() => {
    onLayerChange('trueColor')
  }, [onLayerChange])

  const deactivate = useCallback(() => {
    onLayerChange(null)
  }, [onLayerChange])

  const openWikiTopic = useCallback((tag: string) => {
    const store = useEarthStore.getState()
    store.setWikiLoading(true)
    store.setWikiError(null)
    store.setWikiOpen(true)
    void wikiSmartFetchByTag(tag).then((article) => {
      const s = useEarthStore.getState()
      s.setWikiArticle(article)
      s.setWikiLoading(false)
    })
  }, [])

  // If not active, show activation button
  if (!activeLayer) {
    return (
      <button
        type="button"
        onClick={activate}
        className="pointer-events-auto fixed left-6 bottom-20 z-30 flex items-center gap-2 rounded-xl border border-cyan-500/20 bg-black/70 px-4 py-2.5 text-xs font-semibold text-cyan-400/80 backdrop-blur-xl transition-all hover:border-cyan-500/40 hover:bg-black/80 hover:text-cyan-400"
      >
        <span className="text-base">🌤️</span>
        Метео Изследовател
      </button>
    )
  }

  const currentLayerInfo = GIBS_LAYERS[activeLayer]

  return (
    <div className="pointer-events-auto fixed right-4 top-16 bottom-4 z-30 flex w-[300px] flex-col gap-2">
      {/* Header */}
      <div className="rounded-xl border border-cyan-500/15 bg-black/70 p-4 backdrop-blur-xl">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-bold tracking-wide text-white">
            🌤️ Метео Изследовател
          </h2>
          <button type="button" onClick={deactivate} className="text-xs text-white/30 hover:text-white/60">
            ✕
          </button>
        </div>

        {/* Layer selector */}
        <div className="mb-2 text-[9px] font-bold tracking-[0.1em] uppercase text-white/25">
          Сателитен слой
        </div>
        <div className="grid grid-cols-2 gap-1">
          {Object.entries(GIBS_LAYERS).map(([key, layer]) => (
            <button
              key={key}
              type="button"
              onClick={() => onLayerChange(key)}
              className={`rounded-md px-2 py-1.5 text-left text-[10px] transition-colors ${
                activeLayer === key
                  ? 'bg-cyan-500/20 text-cyan-400 font-semibold'
                  : 'bg-white/5 text-white/40 hover:bg-white/10'
              }`}
            >
              {layer.icon} {layer.label}
            </button>
          ))}
        </div>

        {/* Current layer description */}
        {currentLayerInfo && (
          <div className="mt-2 rounded-md bg-cyan-500/5 p-2 text-[10px] leading-relaxed text-white/40">
            {currentLayerInfo.description}
          </div>
        )}
      </div>

      {/* Weather data (if a country/place is selected) */}
      {weather && (
        <div className="rounded-xl border border-white/8 bg-black/70 p-3 backdrop-blur-xl">
          <div className="mb-2 text-[9px] font-bold tracking-[0.1em] uppercase text-white/25">
            Текущо метео {selectedCountryData ? `· ${selectedCountryData.name}` : ''}
          </div>
          <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
            <div className="text-white/40">🌡️ Температура</div>
            <div className="text-right text-white/80">{weather.temperature.toFixed(1)}°C</div>

            <div className="text-white/40">🤔 Усеща се</div>
            <div className="text-right text-white/80">{weather.feelsLike.toFixed(1)}°C</div>

            <div className="text-white/40">💨 Вятър</div>
            <div className="text-right text-white/80">{weather.windSpeed.toFixed(1)} м/с {windDirectionName(weather.windDirection)}</div>

            <div className="text-white/40">💧 Влажност</div>
            <div className="text-right text-white/80">{weather.humidity}%</div>

            <div className="text-white/40">☁️ Облачност</div>
            <div className="text-right text-white/80">{weather.cloudCover}%</div>

            <div className="text-white/40">📊 Налягане</div>
            <div className="text-right text-white/80">{Math.round(weather.pressure)} hPa</div>

            <div className="text-white/40">☀️ UV индекс</div>
            <div className="text-right text-white/80">{weather.uvIndex}</div>

            {weather.precipitation > 0 && (
              <>
                <div className="text-white/40">🌧️ Валежи</div>
                <div className="text-right text-white/80">{weather.precipitation} мм</div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Did you know */}
      <div className="rounded-xl border border-purple-500/10 bg-black/70 p-3 backdrop-blur-xl">
        <div className="mb-2 rounded-lg bg-purple-500/5 p-2.5">
          <div className="mb-1 text-[9px] font-bold tracking-[0.1em] uppercase text-purple-400/60">
            Знаеш ли?
          </div>
          <div className="text-[11px] leading-relaxed text-white/50">
            {DID_YOU_KNOW[didYouKnowIdx]}
          </div>
        </div>

        {/* Wiki topics */}
        <div className="mb-1.5 text-[9px] font-bold tracking-[0.1em] uppercase text-white/25">
          Научи повече
        </div>
        <div className="flex flex-wrap gap-1">
          {EDU_TOPICS.map((topic) => (
            <button
              key={topic.tag}
              type="button"
              onClick={() => openWikiTopic(topic.tag)}
              className="rounded-md border border-purple-500/10 bg-purple-500/5 px-2 py-1 text-[10px] text-purple-400/70 transition-colors hover:bg-purple-500/15 hover:text-purple-400"
            >
              📖 {topic.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
