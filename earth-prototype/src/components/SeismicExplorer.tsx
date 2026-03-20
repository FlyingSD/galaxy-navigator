// ---------------------------------------------------------------------------
// SeismicExplorer — educational earthquake mode
// ---------------------------------------------------------------------------
// Combines: real-time data, tectonic plates, filters, info panel,
// Wikipedia links for education. For teachers and students.
// ---------------------------------------------------------------------------

import { useState, useCallback } from 'react'
import { useEarthStore } from '../stores/useEarthStore'
import { wikiSmartFetchByTag } from '../services/wikiService'
// EarthquakeFeature used via store selector

// ---------------------------------------------------------------------------
// USGS feed URLs by time range
// ---------------------------------------------------------------------------

const FEEDS: Record<string, { url: string; label: string }> = {
  '1h': { url: 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_hour.geojson', label: '1 час' },
  '24h': { url: 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson', label: '24 часа' },
  '7d': { url: 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_week.geojson', label: '7 дни' },
  '30d': { url: 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/significant_month.geojson', label: '30 дни' },
}

// ---------------------------------------------------------------------------
// Educational topics
// ---------------------------------------------------------------------------

const EDU_TOPICS = [
  { label: 'Земетресение', tag: 'bg:Земетресение' },
  { label: 'Тектоника', tag: 'bg:Тектоника на плочите' },
  { label: 'Цунами', tag: 'bg:Цунами' },
  { label: 'Скала на Рихтер', tag: 'bg:Скала на Рихтер' },
  { label: 'Сеизмология', tag: 'bg:Сеизмология' },
  { label: 'Огнен пръстен', tag: 'bg:Огнен пръстен' },
  { label: 'P-вълна', tag: 'bg:P-вълна' },
  { label: 'S-вълна', tag: 'bg:S-вълна' },
]

const DID_YOU_KNOW = [
  'P-вълните пътуват 8 км/с — затова първо усещаш леко тресене, а после силен удар от S-вълната.',
  'Всяка степен по Рихтер означава 32× повече енергия. M7 е 32,000× по-силно от M4.',
  '80% от земетресенията са по Огнения пръстен в Тихия океан.',
  'Луната също има "лунотресения" — открити от сеизмографите на Аполо.',
  'Най-силното измерено земетресение: M9.5, Чили, 1960 г.',
  'Земетресенията на дъното на океана причиняват цунами — вълни до 30 м височина.',
  'Тектонските плочи се движат 2-10 см/година — колкото растат ноктите ви.',
  'Сеизмографът е изобретен в Китай през 132 г. от Джан Хън.',
]

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function timeAgo(timestamp: number): string {
  const diff = Date.now() - timestamp
  const mins = Math.floor(diff / 60_000)
  if (mins < 60) return `преди ${mins} мин`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `преди ${hours}ч`
  return `преди ${Math.floor(hours / 24)}д`
}

function magColor(mag: number): string {
  if (mag >= 7) return 'text-red-400'
  if (mag >= 5) return 'text-orange-400'
  if (mag >= 4) return 'text-yellow-400'
  return 'text-white/60'
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function SeismicExplorer() {
  const earthquakes = useEarthStore((s) => s.earthquakes)
  const showEarthquakes = useEarthStore((s) => s.showEarthquakes)
  const showTectonics = useEarthStore((s) => s.showTectonics)
  const [activeFeed, setActiveFeed] = useState('24h')
  const [minMag, setMinMag] = useState(2.5)
  const [tsunamiOnly, setTsunamiOnly] = useState(false)
  const selectedQuake = useEarthStore((s) => s.selectedEarthquake)
  const setSelectedQuake = useEarthStore((s) => s.selectEarthquake)
  const [didYouKnowIdx] = useState(() => Math.floor(Math.random() * DID_YOU_KNOW.length))

  // Activate mode
  const activate = useCallback(() => {
    const store = useEarthStore.getState()
    if (!store.showEarthquakes) store.toggleLayer('earthquakes')
    if (!store.showTectonics) store.toggleLayer('tectonics')
  }, [])

  // Deactivate
  const deactivate = useCallback(() => {
    const store = useEarthStore.getState()
    if (store.showEarthquakes) store.toggleLayer('earthquakes')
    if (store.showTectonics) store.toggleLayer('tectonics')
  }, [])

  // Change feed (would need to refetch with different URL — for now just activate)
  const handleFeedChange = useCallback((key: string) => {
    setActiveFeed(key)
    // TODO: fetch from different USGS endpoint based on key
    activate()
  }, [activate])

  // Open wiki topic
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

  // Filter earthquakes
  const filtered = earthquakes.filter((q) => {
    if (q.magnitude < minMag) return false
    return true
  })

  const sorted = [...filtered].sort((a, b) => b.magnitude - a.magnitude)
  const strongest = sorted[0] ?? null
  const avgMag = filtered.length > 0
    ? (filtered.reduce((s, q) => s + q.magnitude, 0) / filtered.length).toFixed(1)
    : '—'

  // If mode not active, show activation button
  if (!showEarthquakes) {
    return (
      <button
        type="button"
        onClick={activate}
        className="pointer-events-auto fixed left-6 bottom-6 z-30 flex items-center gap-2 rounded-xl border border-red-500/20 bg-black/70 px-4 py-2.5 text-xs font-semibold text-red-400/80 backdrop-blur-xl transition-all hover:border-red-500/40 hover:bg-black/80 hover:text-red-400"
      >
        <span className="text-base">🌋</span>
        Сеизмичен Изследовател
      </button>
    )
  }

  return (
    <div className="pointer-events-auto fixed left-4 top-16 bottom-4 z-30 flex w-[300px] flex-col gap-2">
      {/* Header */}
      <div className="rounded-xl border border-red-500/15 bg-black/70 p-4 backdrop-blur-xl">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-bold tracking-wide text-white">
            🌋 Сеизмичен Изследовател
          </h2>
          <button
            type="button"
            onClick={deactivate}
            className="text-xs text-white/30 hover:text-white/60"
          >
            ✕
          </button>
        </div>

        {/* Time range */}
        <div className="mb-3">
          <div className="mb-1 text-[9px] font-bold tracking-[0.1em] uppercase text-white/25">
            Период
          </div>
          <div className="flex gap-1">
            {Object.entries(FEEDS).map(([key, feed]) => (
              <button
                key={key}
                type="button"
                onClick={() => handleFeedChange(key)}
                className={`flex-1 rounded-md py-1.5 text-[10px] font-semibold transition-colors ${
                  activeFeed === key
                    ? 'bg-red-500/20 text-red-400'
                    : 'bg-white/5 text-white/40 hover:bg-white/10'
                }`}
              >
                {feed.label}
              </button>
            ))}
          </div>
        </div>

        {/* Magnitude slider */}
        <div className="mb-3">
          <div className="mb-1 flex items-center justify-between">
            <span className="text-[9px] font-bold tracking-[0.1em] uppercase text-white/25">
              Мин. магнитуд
            </span>
            <span className="text-xs font-bold text-red-400">M{minMag.toFixed(1)}+</span>
          </div>
          <input
            type="range"
            min={0}
            max={7}
            step={0.5}
            value={minMag}
            onChange={(e) => setMinMag(parseFloat(e.target.value))}
            className="w-full accent-red-500"
          />
        </div>

        {/* Toggles */}
        <div className="flex gap-2">
          <label className="flex items-center gap-1.5 text-[11px] text-white/50">
            <input
              type="checkbox"
              checked={showTectonics}
              onChange={() => useEarthStore.getState().toggleLayer('tectonics')}
              className="accent-red-500"
            />
            Тектонски плочи
          </label>
          <label className="flex items-center gap-1.5 text-[11px] text-white/50">
            <input
              type="checkbox"
              checked={tsunamiOnly}
              onChange={() => setTsunamiOnly(!tsunamiOnly)}
              className="accent-red-500"
            />
            Само цунами
          </label>
        </div>
      </div>

      {/* Stats */}
      <div className="rounded-xl border border-white/8 bg-black/70 p-3 backdrop-blur-xl">
        <div className="grid grid-cols-3 gap-2 text-center">
          <div>
            <div className="text-lg font-bold text-white">{filtered.length}</div>
            <div className="text-[9px] text-white/30">Общо</div>
          </div>
          <div>
            <div className={`text-lg font-bold ${strongest ? magColor(strongest.magnitude) : 'text-white/30'}`}>
              {strongest ? `M${strongest.magnitude.toFixed(1)}` : '—'}
            </div>
            <div className="text-[9px] text-white/30">Най-силно</div>
          </div>
          <div>
            <div className="text-lg font-bold text-white/60">M{avgMag}</div>
            <div className="text-[9px] text-white/30">Средно</div>
          </div>
        </div>
      </div>

      {/* Selected earthquake info */}
      {selectedQuake && (
        <div className="rounded-xl border border-orange-500/15 bg-black/70 p-3 backdrop-blur-xl">
          <div className="mb-1 flex items-center justify-between">
            <span className={`text-lg font-bold ${magColor(selectedQuake.magnitude)}`}>
              M{selectedQuake.magnitude.toFixed(1)}
            </span>
            <button
              type="button"
              onClick={() => setSelectedQuake(null)}
              className="text-xs text-white/30 hover:text-white/60"
            >
              ✕
            </button>
          </div>
          <div className="text-xs text-white/70">{selectedQuake.place}</div>
          <div className="mt-1 flex gap-3 text-[10px] text-white/40">
            <span>Дълбочина: {selectedQuake.depth} км</span>
            <span>{timeAgo(selectedQuake.time)}</span>
          </div>
        </div>
      )}

      {/* Recent earthquakes list */}
      <div className="flex-1 overflow-y-auto rounded-xl border border-white/8 bg-black/70 backdrop-blur-xl scrollbar-thin">
        <div className="p-2">
          <div className="mb-1 px-1 text-[9px] font-bold tracking-[0.1em] uppercase text-white/25">
            Последни ({filtered.length})
          </div>
          {sorted.slice(0, 30).map((q) => (
            <button
              key={q.id}
              type="button"
              onClick={() => setSelectedQuake(q)}
              className={`mb-0.5 w-full rounded-md px-2 py-1.5 text-left transition-colors hover:bg-white/5 ${
                selectedQuake?.id === q.id ? 'bg-white/8' : ''
              }`}
            >
              <div className="flex items-center gap-2">
                <span className={`text-xs font-bold ${magColor(q.magnitude)}`}>
                  M{q.magnitude.toFixed(1)}
                </span>
                <span className="flex-1 truncate text-[11px] text-white/60">
                  {q.place}
                </span>
                <span className="shrink-0 text-[9px] text-white/25">
                  {timeAgo(q.time)}
                </span>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Educational section */}
      <div className="rounded-xl border border-purple-500/10 bg-black/70 p-3 backdrop-blur-xl">
        {/* Did you know */}
        <div className="mb-3 rounded-lg bg-purple-500/5 p-2.5">
          <div className="mb-1 text-[9px] font-bold tracking-[0.1em] uppercase text-purple-400/60">
            Знаеш ли?
          </div>
          <div className="text-[11px] leading-relaxed text-white/50">
            {DID_YOU_KNOW[didYouKnowIdx]}
          </div>
        </div>

        {/* Wiki topics */}
        <div className="text-[9px] font-bold tracking-[0.1em] uppercase text-white/25 mb-1.5">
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
