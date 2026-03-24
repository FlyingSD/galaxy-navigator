import { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ScanningLine, AnimatedDashedLine } from './HudAnimations';
import { PLANETS, DWARF_PLANETS, SUN_DATA } from '../../data/planets';
import { BRIGHT_STARS } from '../../data/brightStars';
import { CONSTELLATION_NAMES_BG } from '../../data/constellationNames';
import { MISSIONS } from './MissionsContent';
import { usePanelStore } from '../../stores/usePanelStore';

// ── Category config ──

interface CategoryConfig {
  id: string;
  label: string;
  icon: string;
  rgb: [number, number, number];
}

const CATEGORIES: CategoryConfig[] = [
  { id: 'solar-system',   label: 'СЛЪНЧЕВА СИСТЕМА', icon: '☉', rgb: [62, 218, 224] },
  { id: 'constellations', label: 'СЪЗВЕЗДИЯ',        icon: '⟡', rgb: [232, 168, 64] },
  { id: 'stars',          label: 'ЗВЕЗДИ',            icon: '✦', rgb: [224, 96, 85] },
  { id: 'missions',       label: 'МИСИИ',             icon: '△', rgb: [74, 222, 128] },
];

function catColor(rgb: [number, number, number], a = 1) {
  return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`;
}

// ── Search result type ──

interface SearchResult {
  category: string;
  name: string;
  nameBg: string;
  detail: string;
  type: 'planet' | 'star' | 'constellation' | 'mission' | 'dso' | 'sun' | 'moon';
  rgb: [number, number, number];
}

// ── Build searchable items once ──

function buildSolarSystemItems(): SearchResult[] {
  const items: SearchResult[] = [];
  // Sun
  items.push({
    category: 'solar-system',
    name: SUN_DATA.name,
    nameBg: SUN_DATA.nameBg,
    detail: SUN_DATA.info.type,
    type: 'sun',
    rgb: [62, 218, 224],
  });
  // Planets + moons
  for (const p of PLANETS) {
    items.push({
      category: 'solar-system',
      name: p.name,
      nameBg: p.nameBg,
      detail: p.info.type,
      type: 'planet',
      rgb: [62, 218, 224],
    });
    for (const m of p.moons) {
      items.push({
        category: 'solar-system',
        name: m.name,
        nameBg: m.nameBg,
        detail: `Спътник на ${p.nameBg}`,
        type: 'moon',
        rgb: [62, 218, 224],
      });
    }
  }
  // Dwarf planets
  for (const dp of DWARF_PLANETS) {
    items.push({
      category: 'solar-system',
      name: dp.name,
      nameBg: dp.nameBg,
      detail: 'Джуджеста планета',
      type: 'planet',
      rgb: [62, 218, 224],
    });
    if (dp.moons) {
      for (const m of dp.moons) {
        items.push({
          category: 'solar-system',
          name: m.name,
          nameBg: m.nameBg,
          detail: `Спътник на ${dp.nameBg}`,
          type: 'moon',
          rgb: [62, 218, 224],
        });
      }
    }
  }
  return items;
}

function buildConstellationItems(): SearchResult[] {
  return Object.entries(CONSTELLATION_NAMES_BG)
    .filter(([abbr]) => !abbr.match(/\d$/)) // skip Cru1/Cru2 duplicates
    .map(([abbr, nameBg]) => ({
      category: 'constellations',
      name: abbr,
      nameBg,
      detail: '',
      type: 'constellation' as const,
      rgb: [232, 168, 64] as [number, number, number],
    }));
}

function buildStarItems(): SearchResult[] {
  return BRIGHT_STARS.map((s) => ({
    category: 'stars',
    name: s.name,
    nameBg: s.nameBg,
    detail: `${s.magnitude.toFixed(2)} mag`,
    type: 'star' as const,
    rgb: [224, 96, 85] as [number, number, number],
  }));
}

function buildMissionItems(): SearchResult[] {
  return MISSIONS.map((m) => ({
    category: 'missions',
    name: m.name,
    nameBg: m.nameBg,
    detail: m.target,
    type: 'mission' as const,
    rgb: [74, 222, 128] as [number, number, number],
  }));
}

// ── Component ──

const MAX_RESULTS = 20;
const MAX_PER_CATEGORY = 5;

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  resetRef: React.MutableRefObject<(() => void) | null>;
}

export function CommandPalette({ isOpen, onClose, resetRef }: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [focusIndex, setFocusIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [debouncedQuery, setDebouncedQuery] = useState('');


  // Expose reset function to parent (called before opening)
  useEffect(() => {
    resetRef.current = () => {
      setQuery('');
      setDebouncedQuery('');
      setFocusIndex(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    };
    return () => { resetRef.current = null; };
  }, [resetRef]);

  // Build all searchable items once
  const allItems = useMemo(() => [
    ...buildSolarSystemItems(),
    ...buildConstellationItems(),
    ...buildStarItems(),
    ...buildMissionItems(),
  ], []);

  // Debounce query — also reset focusIndex when debounced value changes
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setDebouncedQuery(query);
      setFocusIndex(0);
    }, 150);
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, [query]);

  // Search results
  const results = useMemo(() => {
    const q = debouncedQuery.trim().toLowerCase();
    if (q.length < 1) return [];

    // Filter matches
    const matches = allItems.filter(
      (item) =>
        item.nameBg.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q),
    );

    // Group by category, limit per category
    const grouped = new Map<string, SearchResult[]>();
    for (const cat of CATEGORIES) {
      grouped.set(cat.id, []);
    }

    for (const match of matches) {
      const group = grouped.get(match.category);
      if (group && group.length < MAX_PER_CATEGORY) {
        group.push(match);
      }
    }

    // Flatten, respecting max total
    const flat: SearchResult[] = [];
    for (const cat of CATEGORIES) {
      const group = grouped.get(cat.id) ?? [];
      for (const item of group) {
        if (flat.length >= MAX_RESULTS) break;
        flat.push(item);
      }
    }

    return flat;
  }, [debouncedQuery, allItems]);

  // Scroll focused item into view
  useEffect(() => {
    if (!listRef.current) return;
    const el = listRef.current.querySelector(`[data-idx="${focusIndex}"]`);
    if (el) el.scrollIntoView({ block: 'nearest' });
  }, [focusIndex]);

  // Select result — open codex
  const selectResult = useCallback(
    (item: SearchResult) => {
      usePanelStore.getState().selectObject({
        label: item.nameBg,
        type: item.type,
        rgb: item.rgb,
      });
      onClose();
    },
    [onClose],
  );

  // TODO: Wire fly-to navigation once object position resolver is available.
  // Needs: planet positions from orbital state, star positions from BRIGHT_STARS,
  // constellation centers from computeConstellationCenters(), mission positions TBD.
  // Will call useAppStore.getState().setFlyTarget({ position, label }) per object type.
  const navigateToResult = useCallback(
    (_item: SearchResult) => {
      onClose();
    },
    [onClose],
  );

  // Keyboard navigation
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setFocusIndex((prev) => Math.min(prev + 1, results.length - 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setFocusIndex((prev) => Math.max(prev - 1, 0));
      } else if (e.key === 'Enter' && results.length > 0) {
        e.preventDefault();
        if (e.shiftKey) {
          navigateToResult(results[focusIndex]);
        } else {
          selectResult(results[focusIndex]);
        }
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    },
    [results, focusIndex, selectResult, navigateToResult, onClose],
  );

  // Group results for rendering with category headers
  const groupedResults = useMemo(() => {
    const groups: { category: CategoryConfig; items: { item: SearchResult; globalIdx: number }[] }[] = [];
    let globalIdx = 0;
    for (const cat of CATEGORIES) {
      const items: { item: SearchResult; globalIdx: number }[] = [];
      for (const r of results) {
        if (r.category === cat.id) {
          items.push({ item: r, globalIdx });
          globalIdx++;
        }
      }
      if (items.length > 0) {
        groups.push({ category: cat, items });
      }
    }
    return groups;
  }, [results]);

  if (!isOpen) return null;

  const isSearching = query.length > 0 && debouncedQuery !== query;

  // Center palette in viewport, simply use left: 50% + translateX(-50%)
  // This is the most reliable centering approach
  const centerCalc = '50%';

  return (
    <div
      style={{ position: 'fixed', inset: 0, zIndex: 100 }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <AnimatePresence>
        <motion.div
          key="command-palette"
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -20 }}
          transition={{ duration: 0.25, ease: 'easeOut' }}
          className="glass glass-glow"
          style={{
            position: 'fixed',
            top: 80,
            left: '50vw',
            transform: 'translateX(-50%)',
            width: 560,
            maxWidth: 'calc(100vw - 32px)',
            maxHeight: 440,
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Search input */}
          <div style={{ position: 'relative', padding: '12px 16px 10px', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
            <span style={{
              position: 'absolute', left: 28, top: 20,
              color: 'rgba(255,255,255,0.25)', fontSize: 14, pointerEvents: 'none',
            }}>
              &#x2315;
            </span>
            <input
              ref={inputRef}
              className="hud-search"
              type="text"
              placeholder="Търси навсякъде..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={handleKeyDown}
              style={{ paddingRight: 50 }}
            />
            <span style={{
              position: 'absolute', right: 24, top: 19,
              fontSize: 10, fontWeight: 600, letterSpacing: '0.06em',
              color: 'rgba(255,255,255,0.25)',
              border: '1px solid rgba(255,255,255,0.1)',
              borderRadius: 3, padding: '2px 6px',
            }}>
              ESC
            </span>
          </div>

          {/* Results area */}
          <div style={{ display: 'flex', flex: 1, minHeight: 0, overflow: 'hidden' }}>
            {/* ScanningLine on left while searching */}
            {isSearching && (
              <div style={{ flexShrink: 0 }}>
                <ScanningLine height="100%" color="rgba(100,210,255,0.7)" duration={1.5} />
              </div>
            )}

            <div
              ref={listRef}
              className="hud-scroll"
              style={{ flex: 1, overflowY: 'auto', padding: '4px 0' }}
            >
              {query.length === 0 && (
                <div style={{
                  padding: '24px 20px', textAlign: 'center',
                  color: 'rgba(255,255,255,0.3)', fontSize: 12,
                }}>
                  Въведи име на планета, звезда, съзвездие или мисия
                </div>
              )}

              {query.length > 0 && results.length === 0 && debouncedQuery === query && (
                <div style={{
                  padding: '24px 20px', textAlign: 'center',
                  color: 'rgba(255,255,255,0.3)', fontSize: 12,
                }}>
                  Няма резултати за &laquo;{query}&raquo;
                </div>
              )}

              {groupedResults.map((group, gi) => (
                <div key={group.category.id}>
                  {/* Category header */}
                  <div
                    className="hud-subtitle"
                    style={{
                      padding: '8px 16px 4px',
                      color: catColor(group.category.rgb, 0.6),
                      display: 'flex', alignItems: 'center', gap: 6,
                    }}
                  >
                    <span style={{ fontSize: 11 }}>{group.category.icon}</span>
                    {group.category.label}
                  </div>

                  {/* Items */}
                  {group.items.map(({ item, globalIdx }) => {
                    const isFocused = globalIdx === focusIndex;
                    return (
                      <motion.div
                        key={`${item.category}-${item.name}`}
                        data-idx={globalIdx}
                        initial={{ opacity: 0, x: -8 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ duration: 0.15, delay: globalIdx * 0.04 }}
                        onClick={() => selectResult(item)}
                        onMouseEnter={() => setFocusIndex(globalIdx)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          padding: '6px 16px',
                          cursor: 'pointer',
                          borderLeft: isFocused
                            ? '1px solid var(--accent-teal)'
                            : '1px solid transparent',
                          background: isFocused
                            ? 'rgba(255,255,255,0.04)'
                            : 'transparent',
                          transition: 'background 0.15s, border-color 0.15s',
                        }}
                      >
                        {/* Category icon */}
                        <span style={{
                          fontSize: 11, width: 16, textAlign: 'center',
                          color: catColor(item.rgb, 0.5),
                        }}>
                          {CATEGORIES.find((c) => c.id === item.category)?.icon}
                        </span>

                        {/* Name */}
                        <span style={{
                          flex: 1, fontSize: 12, color: '#e8e8ed',
                          fontWeight: isFocused ? 500 : 400,
                        }}>
                          {item.nameBg}
                          {item.name !== item.nameBg && (
                            <span style={{ color: 'rgba(255,255,255,0.3)', marginLeft: 6, fontSize: 11 }}>
                              ({item.name})
                            </span>
                          )}
                        </span>

                        {/* Detail */}
                        {item.detail && (
                          <span style={{
                            fontSize: 10, color: 'rgba(255,255,255,0.3)',
                            flexShrink: 0,
                          }}>
                            {item.detail}
                          </span>
                        )}

                        {/* Nav arrow */}
                        <span style={{
                          fontSize: 11,
                          color: isFocused ? 'var(--accent-teal)' : 'rgba(255,255,255,0.15)',
                          flexShrink: 0,
                          transition: 'color 0.15s',
                        }}>
                          &#x2192;
                        </span>
                      </motion.div>
                    );
                  })}

                  {/* Separator between groups */}
                  {gi < groupedResults.length - 1 && (
                    <div style={{ padding: '4px 16px' }}>
                      <AnimatedDashedLine width="100%" color="white" opacity={0.08} speed={1.5} />
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Footer hint */}
          {results.length > 0 && (
            <div style={{
              padding: '6px 16px',
              borderTop: '1px solid rgba(255,255,255,0.06)',
              display: 'flex', gap: 16,
              fontSize: 10, color: 'rgba(255,255,255,0.25)',
            }}>
              <span><kbd style={kbdStyle}>&#x2191;&#x2193;</kbd> навигация</span>
              <span><kbd style={kbdStyle}>Enter</kbd> отвори</span>
              <span><kbd style={kbdStyle}>Shift+Enter</kbd> лети до</span>
              <span><kbd style={kbdStyle}>Esc</kbd> затвори</span>
            </div>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

const kbdStyle: React.CSSProperties = {
  display: 'inline-block',
  padding: '1px 4px',
  border: '1px solid rgba(255,255,255,0.12)',
  borderRadius: 2,
  fontSize: 9,
  fontFamily: 'monospace',
  marginRight: 3,
};
