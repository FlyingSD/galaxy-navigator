import { useState, useCallback, useRef, useEffect } from 'react';
import { Orbit } from 'lucide-react';
import { usePanelStore } from '../../stores/usePanelStore';
import {
  wikiSmartFetch,
  wikiSuggest,
  translateArticle,
} from '../../services/wikiService';
import type {
  WikiArticle,
  WikiSuggestion,
  WikiLang,
  WikidataInfo,
} from '../../services/wikiTypes';

// ── Content filter — centralized in src/data/contentFilter.ts ────────────────
import {
  isBlockedQuery,
  isBlockedSuggestion,
  isBlockedArticle,
  BLOCKED_MESSAGE,
} from '../../data/contentFilter';

// ── Related articles noise filter ────────────────────────────────────────────

const RELATED_NOISE_RE = /wayback|webarchive|archive\.org|шаблон|template|ISBN|ISSN|DOI|PMID|Wikimedia|Commons|Уикипедия|Wikipedia:|Category:|Категория:|Portal:|Портал:|Module:|Модул:|disambiguation|пояснение/i;

function filterRelatedNoise(title: string): boolean {
  return !RELATED_NOISE_RE.test(title);
}

// ── Discovery keywords (космически теми + наука + култура) ──────────────────

const DISCOVERY_KEYWORDS = [
  { label: 'Слънчева система', icon: '☉' },
  { label: 'Черна дупка', icon: '◉' },
  { label: 'Млечен път', icon: '✦' },
  { label: 'Неутронна звезда', icon: '★' },
  { label: 'Телескоп Джеймс Уеб', icon: '◈' },
  { label: 'Космическа станция', icon: '△' },
  { label: 'Тъмна материя', icon: '◆' },
  { label: 'Суперновa', icon: '✸' },
  { label: 'Екзопланета', icon: '●' },
  { label: 'Гравитационни вълни', icon: '∿' },
  { label: 'Голям взрив', icon: '⊕' },
  { label: 'Марс', icon: '○' },
  { label: 'Юпитер', icon: '○' },
  { label: 'Андромеда', icon: '◎' },
  { label: 'Космология', icon: '∞' },
  { label: 'България', icon: '◇' },
];

// ── Language badge ──────────────────────────────────────────────────────────

function LangBadge({ lang }: { lang: WikiLang }) {
  const styles: Record<WikiLang, { bg: string; color: string; label: string }> = {
    bg:        { bg: 'rgba(74,222,128,0.12)', color: 'rgba(74,222,128,0.8)', label: 'BG' },
    'bg-auto': { bg: 'rgba(232,168,64,0.12)', color: 'rgba(232,168,64,0.8)', label: 'AUTO' },
    en:        { bg: 'rgba(100,180,255,0.12)', color: 'rgba(100,180,255,0.8)', label: 'EN' },
  };
  const s = styles[lang];
  return (
    <span style={{
      display: 'inline-block', borderRadius: 3, padding: '2px 6px',
      fontSize: 11, fontWeight: 700, letterSpacing: '0.1em',
      background: s.bg, color: s.color, fontFamily: "'JetBrains Mono', monospace",
    }}>
      {s.label}
    </span>
  );
}

// ── Shimmer placeholder ─────────────────────────────────────────────────────

function Shimmer({ width = '100%', height = 14 }: { width?: string; height?: number }) {
  return (
    <div style={{
      width, height, borderRadius: 4, marginBottom: 8,
      background: 'rgba(255,255,255,0.04)',
      animation: 'pulse-placeholder 1.5s ease-in-out infinite',
    }} />
  );
}

// ── Wikidata info card ──────────────────────────────────────────────────────

const fmtNum = new Intl.NumberFormat('bg-BG');

function WikidataCard({ data }: { data: WikidataInfo }) {
  const hasData = data.coordinates || data.population != null || data.area != null
    || data.elevation != null || data.website;
  if (!hasData) return null;

  return (
    <div style={{
      marginBottom: 16, borderRadius: 6,
      border: '1px solid rgba(255,255,255,0.06)',
      background: 'rgba(255,255,255,0.02)', padding: 12,
    }}>
      <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.12em', color: 'rgba(255,255,255,0.2)', marginBottom: 8, fontFamily: "'JetBrains Mono', monospace" }}>
        WIKIDATA · {data.qid}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px 16px', fontSize: 12 }}>
        {data.coordinates && (
          <div style={{ gridColumn: 'span 2', color: 'rgba(255,255,255,0.35)' }}>
            <span style={{ color: 'rgba(255,255,255,0.2)' }}>Координати: </span>
            {data.coordinates.lat.toFixed(4)}°, {data.coordinates.lon.toFixed(4)}°
          </div>
        )}
        {data.population != null && (
          <div style={{ color: 'rgba(255,255,255,0.35)' }}>
            <span style={{ color: 'rgba(255,255,255,0.2)' }}>Население: </span>
            {fmtNum.format(data.population)}
          </div>
        )}
        {data.area != null && (
          <div style={{ color: 'rgba(255,255,255,0.35)' }}>
            <span style={{ color: 'rgba(255,255,255,0.2)' }}>Площ: </span>
            {fmtNum.format(Math.round(data.area))} км²
          </div>
        )}
        {data.elevation != null && (
          <div style={{ color: 'rgba(255,255,255,0.35)' }}>
            <span style={{ color: 'rgba(255,255,255,0.2)' }}>Височина: </span>
            {fmtNum.format(Math.round(data.elevation))} м
          </div>
        )}
        {data.website && (
          <div style={{ gridColumn: 'span 2', color: 'rgba(255,255,255,0.35)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            <span style={{ color: 'rgba(255,255,255,0.2)' }}>Сайт: </span>
            <a href={data.website} target="_blank" rel="noopener noreferrer"
              style={{ color: 'rgba(170,130,255,0.7)', textDecoration: 'none' }}>
              {data.website.replace(/^https?:\/\//, '').slice(0, 40)}
            </a>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Main Component ──────────────────────────────────────────────────────────

export function OnboardComputer() {
  // Panel state (via store)
  const panelState = usePanelStore((s) => s.panels.onboard);
  const codexMinimized = usePanelStore((s) => s.panels.codex === 'minimized');
  const notegraphMinimized = usePanelStore((s) => s.panels.notegraph === 'minimized');
  const open = panelState === 'open';
  const minimized = panelState === 'minimized';

  // Article state
  const [article, setArticle] = useState<WikiArticle | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [suggestions, setSuggestions] = useState<WikiSuggestion[]>([]);
  const [history, setHistory] = useState<string[]>([]);
  const [translating, setTranslating] = useState(false);

  // Refs
  const abortRef = useRef<AbortController | null>(null);
  const suggestTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Cancel pending requests
  const cancelPending = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      cancelPending();
      if (suggestTimerRef.current) clearTimeout(suggestTimerRef.current);
    };
  }, [cancelPending]);

  // Focus input when panel opens
  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [open]);

  // Keyboard: block game controls only when focus is INSIDE the panel
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      // Check if event originates from inside our panel
      const insidePanel = panelRef.current?.contains(e.target as Node);

      // ESC — close panel from anywhere
      if (e.key === 'Escape' && insidePanel) {
        e.stopPropagation();
        e.preventDefault();
        usePanelStore.getState().minimize('onboard');
        return;
      }

      // Only block game keys when focus is inside the panel
      if (!insidePanel) return;

      const tag = (e.target as HTMLElement)?.tagName;
      // Inside input — let character through but block game handlers from stealing it
      if (tag === 'INPUT' || tag === 'TEXTAREA') {
        // Stop ALL propagation so DebugOverlay/App.tsx don't intercept
        e.stopPropagation();
        return;
      }

      // Clicked on article/panel area — block game controls
      // e.key for special keys (layout-independent), e.code for physical keys
      const blockedKeys = ['Tab', 'Backspace', ' '];
      const isDigit = e.key >= '0' && e.key <= '9';
      const isGameKey = blockedKeys.includes(e.key) || isDigit
        || e.code === 'KeyM' || e.code === 'KeyH' || e.code === 'Backquote';

      if (isGameKey) {
        e.stopPropagation();
        e.preventDefault();
      }
    };
    window.addEventListener('keydown', handler, true);
    return () => window.removeEventListener('keydown', handler, true);
  }, [open]);

  // ── Fetch article ──
  const fetchArticle = useCallback(async (query: string) => {
    cancelPending();
    setLoading(true);
    setError(null);
    setSuggestions([]);

    // Push current to history
    if (article) {
      setHistory((h) => [...h, article.title]);
    }

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const result = await wikiSmartFetch(query, controller.signal);
      if (controller.signal.aborted) return;
      if (result) {
        // Post-fetch content filter — check categories
        if (isBlockedArticle(result)) {
          setArticle(null);
          setError(BLOCKED_MESSAGE);
          if (!controller.signal.aborted) setLoading(false);
          return;
        }
        setArticle(result);
      } else {
        setArticle(null);
        setError(`Няма резултати за „${query}"`);
      }
    } catch {
      if (!controller.signal.aborted) {
        setError('Грешка при зареждане');
      }
    }
    if (!controller.signal.aborted) setLoading(false);
  }, [article, cancelPending]);

  // ── Search (with content filter) ──
  const handleSearch = useCallback((query: string) => {
    if (!query.trim()) return;
    if (isBlockedQuery(query)) {
      setSearchQuery(query);
      setSuggestions([]);
      setArticle(null);
      setError(BLOCKED_MESSAGE);
      return;
    }
    setSearchQuery(query);
    void fetchArticle(query);
  }, [fetchArticle]);

  // ── Suggest (debounced, filtered) ──
  const handleSuggestInput = useCallback((value: string) => {
    setSearchQuery(value);
    if (suggestTimerRef.current) clearTimeout(suggestTimerRef.current);
    if (value.trim().length < 2) { setSuggestions([]); return; }
    // Block suggestions for blocked queries entirely
    if (isBlockedQuery(value)) { setSuggestions([]); return; }
    suggestTimerRef.current = setTimeout(async () => {
      try {
        const results = await wikiSuggest(value);
        // Filter out individual blocked suggestions
        setSuggestions(results.filter((s) => !isBlockedSuggestion(s.title)));
      } catch { /* ignore */ }
    }, 300);
  }, []);

  // ── Select suggestion ──
  const handleSelectSuggestion = useCallback((s: WikiSuggestion) => {
    setSuggestions([]);
    setSearchQuery(s.title);
    void fetchArticle(s.title);
  }, [fetchArticle]);

  // ── Related / keyword click ──
  const handleRelatedClick = useCallback((title: string) => {
    setSearchQuery(title);
    void fetchArticle(title);
  }, [fetchArticle]);

  // ── Back ──
  const handleBack = useCallback(() => {
    if (history.length === 0) return;
    const prevTitle = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    cancelPending();
    setLoading(true);
    setError(null);
    const controller = new AbortController();
    abortRef.current = controller;
    void wikiSmartFetch(prevTitle, controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      setArticle(result);
      setLoading(false);
      setSearchQuery(prevTitle);
    });
  }, [history, cancelPending]);

  // ── Translate ──
  const handleTranslate = useCallback(async () => {
    if (!article || article.lang === 'bg') return;
    setTranslating(true);
    try {
      const translated = await translateArticle(article);
      if (translated.images.length === 0 && article.images.length > 0) {
        translated.images = article.images;
      }
      setArticle(translated);
    } catch { /* keep original */ }
    setTranslating(false);
  }, [article]);

  // ── Hover state for button ──
  const [hovered, setHovered] = useState(false);

  // ── Drag state ──
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const posRef = useRef(pos);
  useEffect(() => { posRef.current = pos; }, [pos]);

  // ── Panel actions ──
  const handleOpen = useCallback(() => {
    setHovered(false);
    setPos({ x: 0, y: 0 });
    usePanelStore.getState().open('onboard');
  }, []);

  const handleMinimize = useCallback(() => {
    usePanelStore.getState().minimize('onboard');
  }, []);

  const handleClose = useCallback(() => {
    usePanelStore.getState().close('onboard');
  }, []);


  // ════════════════════════════════════════════════════════════════════════════
  // RENDER: Icon button (when closed)
  // ════════════════════════════════════════════════════════════════════════════

  // Hidden — button top-left
  if (!open && !minimized) {
    return (
      <button
        onClick={handleOpen}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        style={{
          position: 'fixed', top: 16, left: 16, zIndex: 55, height: 40,
          display: 'flex', alignItems: 'center',
          gap: hovered ? 10 : 0,
          padding: hovered ? '0 16px 0 12px' : '0 10px',
          background: hovered ? 'rgba(10, 6, 20, 0.85)' : 'rgba(6, 4, 14, 0.6)',
          backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)',
          border: `1px solid ${hovered ? 'rgba(140, 80, 255, 0.6)' : 'rgba(140, 80, 255, 0.3)'}`,
          borderRadius: 20,
          color: hovered ? '#c084fc' : '#a855f7',
          cursor: 'pointer',
          transition: 'all 0.35s cubic-bezier(0.16, 1, 0.3, 1)',
          pointerEvents: 'auto',
          boxShadow: hovered
            ? '0 0 12px rgba(140, 80, 255, 0.4), 0 0 30px rgba(140, 80, 255, 0.15)'
            : '0 0 8px rgba(140, 80, 255, 0.2)',
          overflow: 'hidden', whiteSpace: 'nowrap',
        }}
      >
        <Orbit size={20} strokeWidth={1.6} style={{ flexShrink: 0, transition: 'transform 0.35s', transform: hovered ? 'rotate(90deg)' : 'rotate(0deg)' }} />
        <span style={{
          fontSize: 11, fontWeight: 600,
          fontFamily: "'JetBrains Mono', monospace",
          letterSpacing: '0.06em',
          opacity: hovered ? 1 : 0,
          maxWidth: hovered ? 200 : 0,
          transition: 'opacity 0.3s ease, max-width 0.35s cubic-bezier(0.16, 1, 0.3, 1)',
        }}>ГАЛАКТИЧЕСКИ ИНТЕРНЕТ</span>
      </button>
    );
  }

  // Minimized — tab on right edge, stacked below codex + notegraph
  if (minimized) {
    let slotIndex = 0;
    if (codexMinimized) slotIndex++;
    if (notegraphMinimized) slotIndex++;
    const topOffset = `calc(50% + ${slotIndex * 60}px)`;

    return (
      <div
        data-ui-panel="onboard-computer"
        onClick={handleOpen}
        style={{
          position: 'absolute', top: topOffset, right: 0,
          zIndex: 25, pointerEvents: 'auto', cursor: 'pointer',
          display: 'flex', alignItems: 'center', gap: 8,
          padding: '10px 14px 10px 16px',
          borderRadius: '8px 0 0 8px',
          background: 'rgba(6,10,18,0.9)',
          border: '1px solid rgba(168,85,247,0.25)',
          borderRight: 'none',
          boxShadow: '0 0 16px rgba(168,85,247,0.15)',
          backdropFilter: 'blur(12px)',
          transition: 'all 0.2s',
        }}
        onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'rgba(168,85,247,0.5)'; }}
        onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'rgba(168,85,247,0.25)'; }}
      >
        <div style={{ width: 3, height: 28, borderRadius: 2, background: '#a855f7', boxShadow: '0 0 8px rgba(168,85,247,0.4)' }} />
        <Orbit size={14} strokeWidth={1.6} color="#a855f7" />
        <div>
          <div style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.1em', color: 'rgba(255,255,255,0.4)', fontFamily: "'JetBrains Mono', monospace" }}>ГАЛ. ИНТЕРНЕТ</div>
          <div style={{ fontSize: 12, fontWeight: 700, color: '#a855f7', fontFamily: "'Outfit', system-ui, sans-serif" }}>
            {article ? article.title : 'Wikipedia'}
          </div>
        </div>
      </div>
    );
  }

  // ════════════════════════════════════════════════════════════════════════════
  // RENDER: Floating screen (no backdrop — doesn't block other panels)
  // ════════════════════════════════════════════════════════════════════════════

  return (
    <div
      ref={panelRef}
      data-ui-panel="onboard-computer"
      style={{
        position: 'fixed',
        left: `calc(50vw - min(780px, 70vw) / 2 + ${pos.x}px)`,
        top: `calc(50vh - min(520px, 65vh) / 2 + ${pos.y}px)`,
        zIndex: 200,
        width: 'min(780px, 70vw)',
        height: 'min(520px, 65vh)',
        display: 'flex',
        flexDirection: 'column',
        borderRadius: 12,
        overflow: 'hidden',
        border: '1px solid rgba(255, 255, 255, 0.18)',
        background: 'rgba(220, 225, 240, 0.08)',
        backdropFilter: 'blur(24px)',
        WebkitBackdropFilter: 'blur(24px)',
        boxShadow: '0 16px 60px rgba(0,0,0,0.4), inset 0 1px 0 rgba(255,255,255,0.12), 0 0 0 1px rgba(255,255,255,0.04)',
        pointerEvents: 'auto',
      }}
    >
        {/* ── TOP: Drag handle bar ── */}
        <div
          onMouseDown={(e) => {
            if ((e.target as HTMLElement).closest('button')) return;
            const startX = e.clientX;
            const startY = e.clientY;
            const orig = { ...posRef.current };
            document.body.style.cursor = 'grabbing';

            const onMove = (ev: MouseEvent) => {
              setPos({
                x: orig.x + (ev.clientX - startX),
                y: orig.y + (ev.clientY - startY),
              });
            };
            const onUp = () => {
              document.body.style.cursor = '';
              window.removeEventListener('mousemove', onMove);
              window.removeEventListener('mouseup', onUp);
            };
            window.addEventListener('mousemove', onMove);
            window.addEventListener('mouseup', onUp);
          }}
          style={{
            height: 32, flexShrink: 0,
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            padding: '0 12px',
            cursor: 'grab',
            borderBottom: '1px solid rgba(255,255,255,0.06)',
            background: 'rgba(255,255,255,0.03)',
            userSelect: 'none',
          }}
        >
          <div style={{
            fontSize: 11, fontWeight: 700, letterSpacing: '0.12em',
            color: 'rgba(255,255,255,0.25)',
            fontFamily: "'JetBrains Mono', monospace",
          }}>
            ГАЛАКТИЧЕСКИ ИНТЕРНЕТ
          </div>
          <div style={{ display: 'flex', gap: 2 }}>
            <button
              onClick={handleMinimize}
              style={{
                width: 22, height: 22, display: 'flex',
                alignItems: 'center', justifyContent: 'center',
                borderRadius: '50%', border: 'none', background: 'transparent',
                color: 'rgba(255,255,255,0.25)', fontSize: 12,
                cursor: 'pointer', transition: 'all 0.15s',
              }}
              onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.08)'; e.currentTarget.style.color = 'rgba(255,255,255,0.6)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'rgba(255,255,255,0.25)'; }}
              aria-label="Минимизирай"
            >
              —
            </button>
            <button
              onClick={handleClose}
              style={{
                width: 22, height: 22, display: 'flex',
                alignItems: 'center', justifyContent: 'center',
                borderRadius: '50%', border: 'none', background: 'transparent',
                color: 'rgba(255,255,255,0.25)', fontSize: 12,
                cursor: 'pointer', transition: 'all 0.15s',
              }}
              onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.08)'; e.currentTarget.style.color = 'rgba(255,255,255,0.6)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'rgba(255,255,255,0.25)'; }}
            aria-label="Затвори"
          >
            ✕
            </button>
          </div>
        </div>

        {/* ── Content area (below drag bar) ── */}
        <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>

        {/* ── LEFT: Navigation ── */}
        <div style={{
          width: 220, flexShrink: 0,
          display: 'flex', flexDirection: 'column',
          borderRight: '1px solid rgba(255,255,255,0.08)',
        }}>
          {/* Search */}
          <div style={{ padding: '12px 16px 12px', borderBottom: '1px solid rgba(255,255,255,0.04)' }}>

            {/* Search input */}
            <div style={{ position: 'relative' }}>
              <span style={{
                position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)',
                fontSize: 12, color: 'rgba(255,255,255,0.2)', pointerEvents: 'none',
              }}>
                ⌕
              </span>
              <input
                ref={inputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => handleSuggestInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && searchQuery.trim()) handleSearch(searchQuery.trim());
                }}
                placeholder="Търси в Wikipedia..."
                style={{
                  width: '100%',
                  borderRadius: 6,
                  border: '1px solid rgba(255,255,255,0.08)',
                  background: 'rgba(255,255,255,0.04)',
                  padding: '8px 12px 8px 28px',
                  fontSize: 12,
                  color: '#e0e0e0',
                  outline: 'none',
                  fontFamily: "'Outfit', system-ui, sans-serif",
                  transition: 'border-color 0.2s',
                }}
                onFocus={(e) => { e.currentTarget.style.borderColor = 'rgba(170,130,255,0.3)'; }}
                onBlur={(e) => { e.currentTarget.style.borderColor = 'rgba(255,255,255,0.08)'; }}
              />
            </div>

            {/* Suggestions dropdown */}
            {suggestions.length > 0 && (
              <div style={{
                marginTop: 4, maxHeight: 200, overflowY: 'auto',
                borderRadius: 6, border: '1px solid rgba(255,255,255,0.08)',
                background: 'rgba(12, 14, 22, 0.95)',
              }}>
                {suggestions.map((s) => (
                  <button
                    key={`${s.lang}-${s.title}`}
                    onClick={() => handleSelectSuggestion(s)}
                    style={{
                      display: 'block', width: '100%', textAlign: 'left',
                      padding: '8px 12px', border: 'none', cursor: 'pointer',
                      background: 'transparent', color: 'rgba(255,255,255,0.6)',
                      fontSize: 12, fontFamily: 'inherit',
                      borderBottom: '1px solid rgba(255,255,255,0.03)',
                      transition: 'background 0.15s',
                    }}
                    onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(170,130,255,0.08)'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <LangBadge lang={s.lang} />
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.title}</span>
                    </div>
                    {s.desc && (
                      <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.35)', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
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
              onClick={handleBack}
              style={{
                margin: '8px 12px 0', padding: '6px 8px', textAlign: 'left',
                fontSize: 11, color: 'rgba(255,255,255,0.35)', background: 'transparent',
                border: 'none', borderRadius: 4, cursor: 'pointer',
                fontFamily: 'inherit', transition: 'background 0.15s',
              }}
              onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.04)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
            >
              ← Назад
            </button>
          )}

          {/* Related articles */}
          <div className="hud-scroll" style={{ flex: 1, overflowY: 'auto', padding: '8px 12px' }}>
            {article ? (
              <>
                {article.related.filter(filterRelatedNoise).length > 0 && (
                  <div>
                    <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.12em', color: 'rgba(255,255,255,0.2)', marginBottom: 8, fontFamily: "'JetBrains Mono', monospace" }}>
                      СВЪРЗАНИ СТАТИИ
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                      {article.related.filter(filterRelatedNoise).map((title) => (
                        <button
                          key={title}
                          onClick={() => handleRelatedClick(title)}
                          style={{
                            textAlign: 'left', padding: '5px 8px', borderRadius: 4,
                            fontSize: 13, color: 'rgba(255,255,255,0.5)', background: 'transparent',
                            border: 'none', cursor: 'pointer', fontFamily: 'inherit',
                            transition: 'background 0.15s',
                          }}
                          onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.04)'; e.currentTarget.style.color = 'rgba(255,255,255,0.7)'; }}
                          onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'rgba(255,255,255,0.45)'; }}
                        >
                          {title}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </>
            ) : (
              /* Discovery keywords — when no article loaded */
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.12em', color: 'rgba(255,255,255,0.2)', marginBottom: 8, fontFamily: "'JetBrains Mono', monospace" }}>
                  РАЗГЛЕДАЙ
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {DISCOVERY_KEYWORDS.map((kw) => (
                    <button
                      key={kw.label}
                      onClick={() => handleRelatedClick(kw.label)}
                      style={{
                        display: 'flex', alignItems: 'center', gap: 6,
                        borderRadius: 8, border: '1px solid rgba(255,255,255,0.06)',
                        background: 'rgba(255,255,255,0.02)', padding: '8px 12px',
                        fontSize: 13, color: 'rgba(255,255,255,0.5)', cursor: 'pointer',
                        fontFamily: 'inherit', transition: 'all 0.15s',
                      }}
                      onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'rgba(170,130,255,0.15)'; e.currentTarget.style.background = 'rgba(170,130,255,0.06)'; e.currentTarget.style.color = 'rgba(255,255,255,0.7)'; }}
                      onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'rgba(255,255,255,0.06)'; e.currentTarget.style.background = 'rgba(255,255,255,0.02)'; e.currentTarget.style.color = 'rgba(255,255,255,0.45)'; }}
                    >
                      <span style={{ fontSize: 14, opacity: 0.6 }}>{kw.icon}</span>
                      {kw.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ── CENTER: Article content ── */}
        <div className="hud-scroll" style={{
          flex: 1, overflowY: 'auto', padding: 24,
          fontFamily: "'Outfit', system-ui, sans-serif",
        }}>
          {loading ? (
            <>
              <Shimmer width="60%" height={20} />
              <Shimmer width="100%" />
              <Shimmer width="90%" />
              <Shimmer width="80%" />
              <Shimmer width="85%" />
              <Shimmer width="70%" />
              <div style={{ marginTop: 16, fontSize: 12, color: 'rgba(255,255,255,0.25)' }}>
                Търся в bg.wikipedia, после en.wikipedia...
              </div>
            </>
          ) : error ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
              <div style={{ fontSize: 36, marginBottom: 12, opacity: 0.3 }}>⚠</div>
              <div style={{ fontSize: 14, fontWeight: 600, color: '#e0e0e0' }}>Грешка</div>
              <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.35)', marginTop: 4 }}>{error}</div>
            </div>
          ) : !article ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', textAlign: 'center' }}>
              <div style={{ marginBottom: 16, opacity: 0.15 }}><Orbit size={40} strokeWidth={1.2} /></div>
              <div style={{ fontSize: 16, fontWeight: 700, color: 'rgba(255,255,255,0.8)', marginBottom: 8 }}>
                Бордови компютър
              </div>
              <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.3)', maxWidth: 380, lineHeight: 1.7 }}>
                Търси или избери тема, за да заредиш статия от Wikipedia.
                Цялото съдържание остава тук — не напускаш кораба.
              </div>
            </div>
          ) : article.isDisambiguation ? (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                <LangBadge lang={article.lang} />
                <span style={{ borderRadius: 3, background: 'rgba(232,168,64,0.12)', color: 'rgba(232,168,64,0.8)', padding: '2px 6px', fontSize: 9, fontWeight: 700 }}>
                  ПОЯСНЕНИЕ
                </span>
              </div>
              <h1 style={{ fontSize: 22, fontWeight: 700, color: '#e8e8f0', margin: '0 0 16px' }}>{article.title}</h1>
              <div style={{ fontSize: 14, lineHeight: 1.85, color: 'rgba(255,255,255,0.55)', whiteSpace: 'pre-line' }}>
                {article.extract}
              </div>
              <div style={{ marginTop: 16, fontSize: 12, color: 'rgba(255,255,255,0.25)' }}>
                Тази страница е пояснителна — изберете по-конкретна тема от свързаните статии вляво.
              </div>
            </>
          ) : (
            <>
              {/* Language + translate */}
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                <LangBadge lang={article.lang} />
                {article.lang === 'en' && (
                  <button
                    onClick={() => void handleTranslate()}
                    disabled={translating}
                    style={{
                      display: 'inline-flex', alignItems: 'center', gap: 4,
                      borderRadius: 6, border: '1px solid rgba(100,180,255,0.2)',
                      background: 'rgba(100,180,255,0.08)', padding: '4px 10px',
                      fontSize: 11, fontWeight: 600, color: 'rgba(100,180,255,0.8)',
                      cursor: translating ? 'default' : 'pointer', fontFamily: 'inherit',
                      opacity: translating ? 0.5 : 1, transition: 'background 0.15s',
                    }}
                    onMouseEnter={(e) => { if (!translating) e.currentTarget.style.background = 'rgba(100,180,255,0.15)'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(100,180,255,0.08)'; }}
                  >
                    {translating ? '⏳ Превеждам...' : '⟲ Преведи на BG'}
                  </button>
                )}
                {article.lang === 'bg-auto' && (
                  <span style={{ fontSize: 10, color: 'rgba(255,255,255,0.3)', fontStyle: 'italic' }}>
                    Автоматичен превод
                  </span>
                )}
              </div>

              {/* Title */}
              <h1 style={{ fontSize: 22, fontWeight: 700, color: '#e8e8f0', margin: '0 0 16px', lineHeight: 1.3 }}>
                {article.title}
              </h1>

              {/* Wikidata */}
              {article.wikidata && <WikidataCard data={article.wikidata} />}

              {/* Extract */}
              <div style={{
                fontSize: 14, lineHeight: 1.85,
                color: 'rgba(255,255,255,0.55)',
                whiteSpace: 'pre-line',
                WebkitUserSelect: 'text',
                userSelect: 'text',
              }}>
                {article.extract}
              </div>

              {/* External link */}
              <div style={{ marginTop: 24, paddingTop: 16, borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                <a
                  href={article.fullurl}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ fontSize: 12, fontWeight: 600, color: 'rgba(170,130,255,0.7)', textDecoration: 'none', transition: 'color 0.15s' }}
                  onMouseEnter={(e) => { e.currentTarget.style.color = 'rgba(170,130,255,1)'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(170,130,255,0.7)'; }}
                >
                  Отвори в Wikipedia →
                </a>
              </div>
            </>
          )}
        </div>

        {/* ── RIGHT: Images ── */}
        <div className="hud-scroll" style={{
          width: 180, flexShrink: 0,
          display: 'flex', flexDirection: 'column', gap: 8,
          overflowY: 'auto', padding: 12,
          borderLeft: '1px solid rgba(255,255,255,0.08)',
        }}>
          <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.12em', color: 'rgba(255,255,255,0.2)', marginBottom: 4, fontFamily: "'JetBrains Mono', monospace" }}>
            ИЗОБРАЖЕНИЯ
          </div>

          {loading ? (
            <>
              <Shimmer height={140} />
              <Shimmer height={140} />
            </>
          ) : (() => {
            const images = article?.images ?? [];
            if (images.length === 0 && !article?.thumbnail) {
              return (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', paddingTop: 40, color: 'rgba(255,255,255,0.15)' }}>
                  <div style={{ fontSize: 24, marginBottom: 8 }}>◻</div>
                  <span style={{ fontSize: 11 }}>{article ? 'Няма изображения' : 'Избери статия'}</span>
                </div>
              );
            }

            return (
              <>
                {images.map((img, i) => (
                  <div key={i} style={{
                    overflow: 'hidden', borderRadius: 6,
                    border: '1px solid rgba(255,255,255,0.06)',
                    background: 'rgba(255,255,255,0.02)',
                  }}>
                    <a href={img.full} target="_blank" rel="noopener noreferrer">
                      <img
                        src={img.url}
                        alt={img.caption || article?.title || ''}
                        style={{ width: '100%', height: 140, objectFit: 'cover', display: 'block' }}
                        loading="lazy"
                        onError={(e) => {
                          const parent = (e.target as HTMLElement).closest('div');
                          if (parent) parent.style.display = 'none';
                        }}
                      />
                    </a>
                    {img.caption && (
                      <div style={{ padding: '6px 8px', fontSize: 10, lineHeight: 1.4, color: 'rgba(255,255,255,0.3)' }}>
                        {img.caption}
                      </div>
                    )}
                  </div>
                ))}

                {/* Thumbnail fallback */}
                {images.length === 0 && article?.thumbnail && (
                  <div style={{
                    overflow: 'hidden', borderRadius: 6,
                    border: '1px solid rgba(255,255,255,0.06)',
                    background: 'rgba(255,255,255,0.02)',
                  }}>
                    <img
                      src={article.thumbnail}
                      alt={article.title}
                      style={{ width: '100%', height: 140, objectFit: 'cover', display: 'block' }}
                      loading="lazy"
                    />
                  </div>
                )}
              </>
            );
          })()}
        </div>

        </div>{/* end content area */}
      </div>
  );
}
