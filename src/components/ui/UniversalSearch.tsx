import { useState, useCallback, useMemo, useRef } from 'react';
import { searchAll, type SearchResult } from '../../core/searchIndex';

export type { SearchResult };

// ── UniversalSearch component ────────────────────────────────────────────────

interface UniversalSearchProps {
  onSelect: (result: SearchResult) => void;
  /** Compact mode for tight spaces (Codex header) */
  compact?: boolean;
  placeholder?: string;
}

export function UniversalSearch({ onSelect, compact, placeholder }: UniversalSearchProps) {
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const blurTimeout = useRef<ReturnType<typeof setTimeout>>(undefined);

  const results = useMemo(() => searchAll(query), [query]);

  const handleSelect = useCallback((result: SearchResult) => {
    onSelect(result);
    setQuery('');
    inputRef.current?.blur();
  }, [onSelect]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIdx((i) => Math.min(i + 1, results.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIdx((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter' && results[selectedIdx]) {
      e.preventDefault();
      handleSelect(results[selectedIdx]);
    } else if (e.key === 'Escape') {
      setQuery('');
      inputRef.current?.blur();
    }
  }, [results, selectedIdx, handleSelect]);

  const showDropdown = focused && results.length > 0;

  return (
    <div style={{ position: 'relative', flex: compact ? 1 : undefined, width: compact ? undefined : 280 }}>
      <input
        ref={inputRef}
        type="text"
        value={query}
        onChange={(e) => { setQuery(e.target.value); setSelectedIdx(0); }}
        onFocus={() => { clearTimeout(blurTimeout.current); setFocused(true); }}
        onBlur={() => { blurTimeout.current = setTimeout(() => setFocused(false), 150); }}
        onKeyDown={handleKeyDown}
        placeholder={placeholder ?? 'Търси...'}
        style={{
          width: '100%', boxSizing: 'border-box',
          padding: compact ? '4px 8px' : '6px 12px',
          borderRadius: 4,
          background: 'rgba(255,255,255,0.04)',
          border: '1px solid rgba(255,255,255,0.08)',
          color: '#ddd',
          fontSize: compact ? 11 : 13,
          fontFamily: compact ? "'JetBrains Mono', monospace" : "'Outfit', system-ui, sans-serif",
          letterSpacing: '0.03em',
          outline: 'none',
          transition: 'border-color 0.15s',
        }}
        onMouseEnter={(e) => { if (document.activeElement !== e.currentTarget) e.currentTarget.style.borderColor = 'rgba(255,255,255,0.15)'; }}
        onMouseLeave={(e) => { if (document.activeElement !== e.currentTarget) e.currentTarget.style.borderColor = 'rgba(255,255,255,0.08)'; }}
      />

      {showDropdown && (
        <div style={{
          position: 'absolute', top: '100%', left: 0,
          width: compact ? 320 : '100%',
          marginTop: 4, borderRadius: 6, overflow: 'hidden',
          background: 'rgba(6,10,18,0.96)',
          border: '1px solid rgba(255,255,255,0.1)',
          backdropFilter: 'blur(12px)',
          boxShadow: '0 8px 32px rgba(0,0,0,0.6)',
          zIndex: 100, maxHeight: 320, overflowY: 'auto',
        }}>
          {results.map((result, i) => {
            const isSelected = i === selectedIdx;
            return (
              <div
                key={`${result.label}-${result.en}-${i}`}
                onMouseDown={(e) => { e.preventDefault(); handleSelect(result); }}
                onMouseEnter={() => setSelectedIdx(i)}
                style={{
                  display: 'flex', alignItems: 'center', gap: 8,
                  padding: '7px 12px', cursor: 'pointer',
                  background: isSelected ? 'rgba(255,255,255,0.06)' : 'transparent',
                  borderBottom: '1px solid rgba(255,255,255,0.03)',
                  transition: 'background 0.1s',
                }}
              >
                <span style={{ fontSize: 13, color: result.color, opacity: 0.7, flexShrink: 0, width: 18, textAlign: 'center' }}>
                  {result.icon}
                </span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{
                    fontSize: 12, color: '#eee', fontWeight: 600,
                    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                    fontFamily: "'Outfit', system-ui, sans-serif",
                  }}>
                    {result.label}
                  </div>
                  {result.label !== result.en && (
                    <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.3)', marginTop: 1 }}>{result.en}</div>
                  )}
                </div>
                <span style={{
                  fontSize: 9, color: result.color, opacity: 0.5,
                  fontFamily: "'JetBrains Mono', monospace",
                  letterSpacing: '0.05em', flexShrink: 0,
                }}>{result.detail}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
