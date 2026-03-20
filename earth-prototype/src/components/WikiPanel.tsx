// ---------------------------------------------------------------------------
// WikiPanel — 3-column glassmorphism Wikipedia browser
// ---------------------------------------------------------------------------
// LEFT:   Navigation — search, keywords, related articles, history
// CENTER: Article content — full text, language badge, translate button
// RIGHT:  Images gallery
// ---------------------------------------------------------------------------
// All navigation stays in-app. Related links fetch new articles internally.
// External Wikipedia link only shown explicitly at the bottom.
// ---------------------------------------------------------------------------

import { useState, useCallback, useRef, useEffect } from 'react'
import { useEarthStore } from '../stores/useEarthStore'
import {
  wikiSmartFetch,
  wikiSuggest,
  translateArticle,
} from '../services/wikiService'
import type { WikiArticle, WikiSuggestion, WikiLang, WikidataInfo } from '../data/wikiTypes'

// ---------------------------------------------------------------------------
// Suggested keywords for discovery (shown when no article is loaded)
// ---------------------------------------------------------------------------

const DISCOVERY_KEYWORDS = [
  // Geography
  { label: 'Планета Земя', icon: '🌍' },
  { label: 'Континенти', icon: '🗺️' },
  { label: 'Океани', icon: '🌊' },
  { label: 'Атмосфера', icon: '☁️' },
  // Space
  { label: 'Слънчева система', icon: '☀️' },
  { label: 'Луна', icon: '🌙' },
  { label: 'Международна космическа станция', icon: '🛰️' },
  { label: 'Млечен път', icon: '✨' },
  // Science
  { label: 'Тектоника на плочите', icon: '🌋' },
  { label: 'Климат', icon: '🌡️' },
  { label: 'Земетресение', icon: '📊' },
  { label: 'Кръговрат на водата', icon: '💧' },
  // Culture
  { label: 'България', icon: '🇧🇬' },
  { label: 'ЮНЕСКО', icon: '🏛️' },
  { label: 'Олимпийски игри', icon: '🏅' },
  { label: 'Антарктида', icon: '🧊' },
]

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function LangBadge({ lang }: { lang: WikiLang }) {
  if (lang === 'bg') {
    return (
      <span className="inline-block rounded px-2 py-0.5 text-[10px] font-bold tracking-wider uppercase bg-green-500/15 text-green-400">
        BG
      </span>
    )
  }
  if (lang === 'bg-auto') {
    return (
      <span className="inline-block rounded px-2 py-0.5 text-[10px] font-bold tracking-wider uppercase bg-orange-500/15 text-orange-400">
        AUTO-BG
      </span>
    )
  }
  return (
    <span className="inline-block rounded px-2 py-0.5 text-[10px] font-bold tracking-wider uppercase bg-blue-500/15 text-blue-400">
      EN
    </span>
  )
}

function Shimmer({ className = '' }: { className?: string }) {
  return (
    <div
      className={`animate-pulse rounded-md bg-white/5 ${className}`}
    />
  )
}

// ---------------------------------------------------------------------------
// Wikidata info card
// ---------------------------------------------------------------------------

const fmtNum = new Intl.NumberFormat('bg-BG')

function WikidataCard({
  data,
  onFlyTo,
}: {
  data: WikidataInfo
  onFlyTo: (lat: number, lon: number) => void
}) {
  const hasAnyData =
    data.coordinates ||
    data.population != null ||
    data.area != null ||
    data.elevation != null ||
    data.website

  if (!hasAnyData) return null

  return (
    <div className="mb-4 rounded-lg border border-white/8 bg-white/3 p-3">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-[9px] font-bold tracking-[0.12em] uppercase text-white/25">
          Wikidata · {data.qid}
        </span>
        {data.coordinates && (
          <button
            type="button"
            onClick={() => onFlyTo(data.coordinates!.lat, data.coordinates!.lon)}
            className="inline-flex items-center gap-1 rounded-md border border-cyan-500/25 bg-cyan-500/10 px-2.5 py-1 text-[10px] font-bold tracking-wider uppercase text-cyan-400 transition-colors hover:bg-cyan-500/20"
          >
            Лети до
          </button>
        )}
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
        {data.coordinates && (
          <div className="col-span-2 flex gap-2 text-white/40">
            <span className="text-white/25">Координати:</span>
            {data.coordinates.lat.toFixed(4)}°, {data.coordinates.lon.toFixed(4)}°
          </div>
        )}
        {data.population != null && (
          <div className="text-white/40">
            <span className="text-white/25">Население: </span>
            {fmtNum.format(data.population)}
          </div>
        )}
        {data.area != null && (
          <div className="text-white/40">
            <span className="text-white/25">Площ: </span>
            {fmtNum.format(Math.round(data.area))} км²
          </div>
        )}
        {data.elevation != null && (
          <div className="text-white/40">
            <span className="text-white/25">Височина: </span>
            {fmtNum.format(Math.round(data.elevation))} м
          </div>
        )}
        {data.website && (
          <div className="col-span-2 truncate text-white/40">
            <span className="text-white/25">Сайт: </span>
            <a
              href={data.website}
              target="_blank"
              rel="noopener noreferrer"
              className="text-purple-400 no-underline hover:text-purple-300"
            >
              {data.website.replace(/^https?:\/\//, '').slice(0, 40)}
            </a>
          </div>
        )}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Left panel — Navigation
// ---------------------------------------------------------------------------

function WikiLeftPanel({
  article,
  suggestions,
  searchQuery,
  history,
  onSearch,
  onSuggestInput,
  onSelectSuggestion,
  onKeywordClick,
  onRelatedClick,
  onBack,
}: {
  article: WikiArticle | null
  suggestions: WikiSuggestion[]
  searchQuery: string
  history: string[]
  onSearch: (query: string) => void
  onSuggestInput: (query: string) => void
  onSelectSuggestion: (s: WikiSuggestion) => void
  onKeywordClick: (keyword: string) => void
  onRelatedClick: (title: string) => void
  onBack: () => void
}) {
  const [localQuery, setLocalQuery] = useState(searchQuery)
  const inputRef = useRef<HTMLInputElement>(null)

  const handleInput = useCallback(
    (value: string) => {
      setLocalQuery(value)
      onSuggestInput(value)
    },
    [onSuggestInput],
  )

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter' && localQuery.trim()) {
        onSearch(localQuery.trim())
      }
    },
    [localQuery, onSearch],
  )

  return (
    <div className="flex w-[260px] shrink-0 flex-col rounded-xl border border-white/10 bg-black/60 backdrop-blur-xl">
      {/* Header */}
      <div className="border-b border-white/5 px-4 py-3">
        <div className="mb-2 text-[10px] font-bold tracking-[0.15em] uppercase text-white/30">
          Енциклопедия
        </div>

        {/* Search input */}
        <div className="relative">
          <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-white/25">
            ⌕
          </span>
          <input
            ref={inputRef}
            type="text"
            value={localQuery}
            onChange={(e) => handleInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Търси в Wikipedia..."
            className="w-full rounded-lg border border-white/10 bg-white/5 py-2 pl-7 pr-3 text-xs text-white placeholder-white/25 outline-none transition-colors focus:border-cyan-500/30"
          />
        </div>

        {/* Suggestions dropdown */}
        {suggestions.length > 0 && (
          <div className="mt-1 max-h-48 overflow-y-auto rounded-lg border border-white/10 bg-[#1a1a2e]">
            {suggestions.map((s) => (
              <button
                key={`${s.lang}-${s.title}`}
                type="button"
                onClick={() => {
                  onSelectSuggestion(s)
                  setLocalQuery(s.title)
                }}
                className="block w-full border-b border-white/5 px-3 py-2 text-left text-xs text-white/70 transition-colors hover:bg-purple-500/10 last:border-b-0"
              >
                <div className="flex items-center gap-2">
                  <LangBadge lang={s.lang} />
                  <span className="truncate">{s.title}</span>
                </div>
                {s.desc && (
                  <div className="mt-0.5 truncate text-[10px] text-white/35">
                    {s.desc}
                  </div>
                )}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Back button */}
      {history.length > 0 && (
        <button
          type="button"
          onClick={onBack}
          className="mx-3 mt-2 rounded-md px-2 py-1.5 text-left text-[11px] text-white/40 transition-colors hover:bg-white/5 hover:text-white/70"
        >
          ← Назад
        </button>
      )}

      {/* Content area */}
      <div className="flex-1 overflow-y-auto px-3 py-2 scrollbar-thin">
        {article ? (
          <>
            {/* Keywords */}
            {article.keywords.length > 0 && (
              <div className="mb-3">
                <div className="mb-2 text-[9px] font-bold tracking-[0.15em] uppercase text-white/25">
                  Ключови думи
                </div>
                <div className="flex flex-wrap gap-1">
                  {article.keywords.map((kw) => (
                    <button
                      key={kw}
                      type="button"
                      onClick={() => onKeywordClick(kw)}
                      className="rounded-full border border-white/8 bg-white/4 px-2.5 py-1 text-[10px] text-white/50 transition-colors hover:border-purple-500/20 hover:bg-purple-500/10 hover:text-white/70"
                    >
                      {kw}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Related articles */}
            {article.related.length > 0 && (
              <div>
                <div className="mb-2 text-[9px] font-bold tracking-[0.15em] uppercase text-white/25">
                  Свързани статии
                </div>
                <div className="flex flex-col gap-0.5">
                  {article.related.map((title) => (
                    <button
                      key={title}
                      type="button"
                      onClick={() => onRelatedClick(title)}
                      className="rounded-md px-2 py-1.5 text-left text-[11px] text-white/50 transition-colors hover:bg-white/5 hover:text-white/80"
                    >
                      {title}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        ) : (
          /* Discovery keywords — when no article is loaded */
          <div>
            <div className="mb-2 text-[9px] font-bold tracking-[0.15em] uppercase text-white/25">
              Разгледай
            </div>
            <div className="flex flex-wrap gap-1.5">
              {DISCOVERY_KEYWORDS.map((kw) => (
                <button
                  key={kw.label}
                  type="button"
                  onClick={() => onKeywordClick(kw.label)}
                  className="flex items-center gap-1 rounded-lg border border-white/8 bg-white/3 px-2.5 py-1.5 text-[11px] text-white/50 transition-all hover:border-purple-500/20 hover:bg-purple-500/8 hover:text-white/70"
                >
                  <span>{kw.icon}</span>
                  {kw.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Center panel — Article content
// ---------------------------------------------------------------------------

function WikiCenterPanel({
  article,
  loading,
  error,
  onTranslate,
  onFlyTo,
  translating,
}: {
  article: WikiArticle | null
  loading: boolean
  error: string | null
  onTranslate: () => void
  onFlyTo: (lat: number, lon: number) => void
  translating: boolean
}) {
  if (loading) {
    return (
      <div className="flex-1 rounded-xl border border-white/10 bg-black/60 p-6 backdrop-blur-xl">
        <Shimmer className="mb-4 h-5 w-3/5" />
        <Shimmer className="mb-2 h-3.5 w-full" />
        <Shimmer className="mb-2 h-3.5 w-11/12" />
        <Shimmer className="mb-2 h-3.5 w-4/5" />
        <Shimmer className="mb-2 h-3.5 w-9/12" />
        <Shimmer className="h-3.5 w-3/4" />
        <p className="mt-4 text-xs text-white/30">
          Търся в bg.wikipedia, после en.wikipedia...
        </p>
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-white/10 bg-black/60 p-6 backdrop-blur-xl">
        <div className="mb-3 text-4xl">⚠️</div>
        <h3 className="mb-1 text-sm font-semibold text-white">Грешка</h3>
        <p className="text-xs text-white/40">{error}</p>
      </div>
    )
  }

  if (!article) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-white/10 bg-black/60 p-6 backdrop-blur-xl">
        <div className="mb-4 text-5xl">📖</div>
        <h2 className="mb-2 font-mono text-lg font-bold text-white">
          Енциклопедия
        </h2>
        <p className="max-w-md text-center text-sm leading-relaxed text-white/40">
          Търси или избери ключова дума, за да заредиш статия от Wikipedia.
          Цялото съдържание остава тук — не напускаш приложението.
        </p>
      </div>
    )
  }

  // Disambiguation page warning
  if (article.isDisambiguation) {
    return (
      <div className="flex-1 rounded-xl border border-white/10 bg-black/60 p-6 backdrop-blur-xl">
        <div className="mb-3 flex items-center gap-2">
          <LangBadge lang={article.lang} />
          <span className="rounded bg-yellow-500/15 px-2 py-0.5 text-[10px] font-bold text-yellow-400">
            ПОЯСНЕНИЕ
          </span>
        </div>
        <h1 className="mb-4 text-xl font-bold text-white">{article.title}</h1>
        <p className="text-sm leading-relaxed text-white/60 whitespace-pre-line">
          {article.extract}
        </p>
        <p className="mt-4 text-xs text-white/30">
          Тази страница е пояснителна — изберете по-конкретна тема от свързаните статии вляво.
        </p>
      </div>
    )
  }

  return (
    <div className="flex-1 overflow-y-auto rounded-xl border border-white/10 bg-black/60 p-6 backdrop-blur-xl scrollbar-thin">
      {/* Language + translate */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <LangBadge lang={article.lang} />
        {article.lang === 'en' && (
          <button
            type="button"
            onClick={onTranslate}
            disabled={translating}
            className="inline-flex items-center gap-1 rounded-lg border border-blue-500/20 bg-blue-500/10 px-3 py-1 text-[11px] font-semibold text-blue-400 transition-colors hover:bg-blue-500/20 disabled:opacity-50"
          >
            {translating ? '⏳ Превеждам...' : '🌐 Преведи на български'}
          </button>
        )}
        {article.lang === 'bg-auto' && (
          <span className="text-[10px] italic text-white/35">
            Автоматичен превод
          </span>
        )}
      </div>

      {/* Title */}
      <h1 className="mb-4 text-2xl leading-tight font-bold text-white">
        {article.title}
      </h1>

      {/* Wikidata structured info (coordinates, population, etc.) */}
      {article.wikidata && (
        <WikidataCard data={article.wikidata} onFlyTo={onFlyTo} />
      )}

      {/* Extract — rendered as plain text (safe, explaintext:true from API) */}
      <div className="text-sm leading-[1.85] text-white/60 whitespace-pre-line">
        {article.extract}
      </div>

      {/* External link (clearly marked) */}
      <div className="mt-6 border-t border-white/8 pt-4">
        <a
          href={article.fullurl}
          target="_blank"
          rel="noopener noreferrer"
          className="text-xs font-semibold text-purple-400 no-underline transition-colors hover:text-purple-300"
        >
          Отвори в Wikipedia →
        </a>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Right panel — Images
// ---------------------------------------------------------------------------

function WikiRightPanel({
  article,
  loading,
}: {
  article: WikiArticle | null
  loading: boolean
}) {
  if (loading) {
    return (
      <div className="flex w-[240px] shrink-0 flex-col gap-2 rounded-xl border border-white/10 bg-black/60 p-4 backdrop-blur-xl">
        <div className="mb-1 text-[9px] font-bold tracking-[0.15em] uppercase text-white/25">
          Изображения
        </div>
        <Shimmer className="h-36 rounded-lg" />
        <Shimmer className="h-36 rounded-lg" />
      </div>
    )
  }

  const images = article?.images ?? []

  return (
    <div className="flex w-[240px] shrink-0 flex-col gap-2 overflow-y-auto rounded-xl border border-white/10 bg-black/60 p-4 backdrop-blur-xl scrollbar-thin">
      <div className="mb-1 text-[9px] font-bold tracking-[0.15em] uppercase text-white/25">
        Изображения
      </div>

      {images.length === 0 ? (
        <div className="flex flex-col items-center py-8 text-white/20">
          <div className="mb-2 text-2xl">🖼️</div>
          <span className="text-[11px]">
            {article ? 'Няма изображения' : 'Избери статия'}
          </span>
        </div>
      ) : (
        images.map((img, i) => (
          <div
            key={i}
            className="overflow-hidden rounded-lg border border-white/8 bg-white/3"
          >
            <a href={img.full} target="_blank" rel="noopener noreferrer">
              <img
                src={img.url}
                alt={img.caption || article?.title || ''}
                className="h-36 w-full object-cover"
                loading="lazy"
                onError={(e) => {
                  // Hide broken images
                  const parent = (e.target as HTMLElement).closest('div')
                  if (parent) parent.style.display = 'none'
                }}
              />
            </a>
            {img.caption && (
              <div className="px-2.5 py-1.5 text-[10px] leading-snug text-white/40">
                {img.caption}
              </div>
            )}
          </div>
        ))
      )}

      {/* Thumbnail from article if no gallery images */}
      {images.length === 0 && article?.thumbnail && (
        <div className="overflow-hidden rounded-lg border border-white/8 bg-white/3">
          <img
            src={article.thumbnail}
            alt={article.title}
            className="h-36 w-full object-cover"
            loading="lazy"
          />
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Main WikiPanel
// ---------------------------------------------------------------------------

export function WikiPanel() {
  const article = useEarthStore((s) => s.wikiArticle)
  const loading = useEarthStore((s) => s.wikiLoading)
  const error = useEarthStore((s) => s.wikiError)
  const suggestions = useEarthStore((s) => s.wikiSuggestions)
  const searchQuery = useEarthStore((s) => s.wikiSearchQuery)
  const history = useEarthStore((s) => s.wikiHistory)
  const wikiOpen = useEarthStore((s) => s.wikiOpen)

  const [translating, setTranslating] = useState(false)

  // AbortController for cancelling stale requests (FIX #6)
  const abortRef = useRef<AbortController | null>(null)
  const suggestTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Cancel any ongoing request
  const cancelPending = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort()
      abortRef.current = null
    }
  }, [])

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      cancelPending()
      if (suggestTimerRef.current) clearTimeout(suggestTimerRef.current)
    }
  }, [cancelPending])

  // --- Fetch article ---
  const fetchArticle = useCallback(
    async (query: string) => {
      cancelPending()

      const store = useEarthStore.getState()
      store.setWikiLoading(true)
      store.setWikiError(null)
      store.setWikiSuggestions([])
      store.setWikiSearchQuery(query)

      // Push current to history if we have one
      if (store.wikiArticle) {
        store.pushWikiHistory(store.wikiArticle.title)
      }

      const controller = new AbortController()
      abortRef.current = controller

      try {
        const result = await wikiSmartFetch(query, controller.signal)
        // Check if this request was superseded
        if (controller.signal.aborted) return

        if (result) {
          store.setWikiArticle(result)
          store.setWikiLoading(false)
        } else {
          store.setWikiArticle(null)
          store.setWikiError('Няма резултати за „' + query + '"')
          store.setWikiLoading(false)
        }
      } catch {
        if (!controller.signal.aborted) {
          store.setWikiError('Грешка при зареждане')
          store.setWikiLoading(false)
        }
      }
    },
    [cancelPending],
  )

  // --- Search ---
  const handleSearch = useCallback(
    (query: string) => {
      if (!query.trim()) return
      const store = useEarthStore.getState()
      if (!store.wikiOpen) store.setWikiOpen(true)
      void fetchArticle(query)
    },
    [fetchArticle],
  )

  // --- Suggest input (debounced) ---
  const handleSuggestInput = useCallback(
    (query: string) => {
      const store = useEarthStore.getState()
      store.setWikiSearchQuery(query)

      if (suggestTimerRef.current) clearTimeout(suggestTimerRef.current)

      if (query.trim().length < 2) {
        store.setWikiSuggestions([])
        return
      }

      suggestTimerRef.current = setTimeout(async () => {
        try {
          const results = await wikiSuggest(query)
          useEarthStore.getState().setWikiSuggestions(results)
        } catch {
          // Ignore suggest errors
        }
      }, 300)
    },
    [],
  )

  // --- Select suggestion ---
  const handleSelectSuggestion = useCallback(
    (s: WikiSuggestion) => {
      useEarthStore.getState().setWikiSuggestions([])
      void fetchArticle(s.title)
    },
    [fetchArticle],
  )

  // --- Keyword / Related click ---
  const handleKeywordClick = useCallback(
    (keyword: string) => {
      const store = useEarthStore.getState()
      if (!store.wikiOpen) store.setWikiOpen(true)
      void fetchArticle(keyword)
    },
    [fetchArticle],
  )

  const handleRelatedClick = useCallback(
    (title: string) => {
      void fetchArticle(title)
    },
    [fetchArticle],
  )

  // --- Back ---
  const handleBack = useCallback(() => {
    const store = useEarthStore.getState()
    const prevTitle = store.popWikiHistory()
    if (prevTitle) {
      // Don't push to history when going back
      cancelPending()
      store.setWikiLoading(true)
      store.setWikiError(null)

      const controller = new AbortController()
      abortRef.current = controller

      void wikiSmartFetch(prevTitle, controller.signal).then((result) => {
        if (controller.signal.aborted) return
        store.setWikiArticle(result)
        store.setWikiLoading(false)
      })
    }
  }, [cancelPending])

  // --- Translate ---
  const handleTranslate = useCallback(async () => {
    if (!article || article.lang === 'bg') return
    setTranslating(true)
    try {
      const translated = await translateArticle(article)
      // Keep original images if translated version has none
      if (translated.images.length === 0 && article.images.length > 0) {
        translated.images = article.images
      }
      useEarthStore.getState().setWikiArticle(translated)
    } catch {
      // Translation failed silently — keep original
    }
    setTranslating(false)
  }, [article])

  // --- Fly to coordinates ---
  const handleFlyTo = useCallback((lat: number, lon: number) => {
    // Import navigateToCountry from EarthGlobe to fly the camera
    // This is a module-level function, safe to import
    import('./EarthGlobe').then((mod) => {
      if (mod.navigateToCountry) {
        mod.navigateToCountry(lat, lon, '')
      }
    })
  }, [])

  // --- Toggle panel ---
  const togglePanel = useCallback(() => {
    const store = useEarthStore.getState()
    store.setWikiOpen(!store.wikiOpen)
  }, [])

  // --- Toggle button (always visible) ---
  if (!wikiOpen) {
    return (
      <button
        type="button"
        onClick={togglePanel}
        className="pointer-events-auto fixed right-6 bottom-6 z-30 flex items-center gap-2 rounded-xl border border-white/15 bg-black/70 px-4 py-2.5 text-xs font-semibold text-white/60 backdrop-blur-xl transition-all hover:border-purple-500/30 hover:bg-black/80 hover:text-white/90"
      >
        <span className="text-base">📖</span>
        Енциклопедия
      </button>
    )
  }

  return (
    <div className="pointer-events-auto fixed inset-x-4 bottom-4 top-16 z-30 flex gap-3">
      {/* Left: Navigation */}
      <WikiLeftPanel
        article={article}
        suggestions={suggestions}
        searchQuery={searchQuery}
        history={history}
        onSearch={handleSearch}
        onSuggestInput={handleSuggestInput}
        onSelectSuggestion={handleSelectSuggestion}
        onKeywordClick={handleKeywordClick}
        onRelatedClick={handleRelatedClick}
        onBack={handleBack}
      />

      {/* Center: Article */}
      <WikiCenterPanel
        article={article}
        loading={loading}
        error={error}
        onTranslate={handleTranslate}
        onFlyTo={handleFlyTo}
        translating={translating}
      />

      {/* Right: Images */}
      <WikiRightPanel article={article} loading={loading} />

      {/* Close button */}
      <button
        type="button"
        onClick={togglePanel}
        className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full text-white/30 transition-colors hover:bg-white/10 hover:text-white/70"
        aria-label="Затвори енциклопедията"
      >
        ✕
      </button>
    </div>
  )
}
