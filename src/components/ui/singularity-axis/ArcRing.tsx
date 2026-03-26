import { useRef, useMemo, useCallback, useEffect } from 'react';
import type { AxisNode, ArcConfig, AxisCallbacks } from './types';
import { ARC_DEFAULTS, col } from './arc-config';
import { useScrollPhysics } from './useScrollPhysics';

interface ArcRingProps {
  node: AxisNode;
  depth: number;
  isActive: boolean;
  distFromActive: number;
  radius: number;
  viewH: number;
  selectedId?: string;
  config?: ArcConfig;
  callbacks: AxisCallbacks;
  onActivate: (depth: number) => void;
  onInternalSelect: (item: AxisNode) => void;
  onInternalDrill: (item: AxisNode) => void;
}

export function ArcRing({
  node,
  depth,
  isActive,
  distFromActive,
  radius,
  viewH,
  selectedId,
  config = ARC_DEFAULTS,
  callbacks,
  onActivate,
  onInternalSelect,
  onInternalDrill,
}: ArcRingProps) {
  const items = useMemo(() => node.children ?? [], [node.children]);
  const { pos, focusedIdx, push, jumpTo } = useScrollPhysics(items.length, config);
  const ringRef = useRef<HTMLDivElement>(null);
  const c = col(depth);
  const cy = viewH / 2;
  const cx = -(radius * 0.5);

  // Fire onScrollFocus when focusedIdx changes
  const prevFocused = useRef(focusedIdx);
  useEffect(() => {
    if (!isActive || focusedIdx === prevFocused.current) return;
    prevFocused.current = focusedIdx;
    const item = items[Math.max(0, Math.min(focusedIdx, items.length - 1))];
    if (item) callbacks.onScrollFocus?.(item, depth);
  }, [focusedIdx, isActive, items, depth, callbacks]);

  const handleWheel = useCallback(
    (e: WheelEvent) => {
      if (!isActive) return;
      e.preventDefault();
      e.stopPropagation();
      push(e.deltaY);
    },
    [isActive, push],
  );

  useEffect(() => {
    const el = ringRef.current;
    if (!el || !isActive) return;
    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [handleWheel, isActive]);

  const ringOpacity = isActive ? 1 : Math.max(0.15, 0.5 - distFromActive * 0.15);

  return (
    <div
      ref={ringRef}
      onClick={() => {
        if (!isActive) {
          onActivate(depth);
          callbacks.onBackStep?.(depth);
        }
      }}
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        width: cx + radius + 280,
        height: viewH,
        opacity: ringOpacity,
        transition: 'opacity 0.4s',
        cursor: isActive ? 'default' : 'pointer',
        zIndex: isActive ? 10 : 5 - distFromActive,
        pointerEvents: 'auto',
      }}
    >
      {/* Ring label */}
      <div
        style={{
          position: 'absolute',
          left: Math.max(8, cx + radius * Math.cos(-config.maxAngle) - 10),
          top: cy + radius * Math.sin(-config.maxAngle) - 26,
          fontSize: isActive ? 11 : 9,
          color: c.accent,
          fontWeight: 700,
          letterSpacing: 2,
          textTransform: 'uppercase',
          opacity: isActive ? 0.9 : 0.5,
          whiteSpace: 'nowrap',
          pointerEvents: 'none',
          fontFamily: "'JetBrains Mono', monospace",
        }}
      >
        {node.label}
      </div>

      {/* Items on arc */}
      {items.map((item, i) => {
        const dist = i - pos;
        const angle = dist * config.angularGap;

        if (Math.abs(angle) > config.maxAngle + 0.1) return null;

        const x = cx + radius * Math.cos(angle);
        const y = cy + radius * Math.sin(angle);
        const absDist = Math.abs(dist);
        const scale = Math.max(0.5, 1 - 0.08 * absDist);
        const itemOpacity = Math.max(0.08, 1 - 0.22 * absDist);
        const isFocused = i === focusedIdx;
        const isSelected = selectedId === item.id;
        const hasKids = (item.children?.length ?? 0) > 0;

        return (
          <div
            key={item.id}
            onMouseEnter={() => {
              if (isActive && depth === 0) {
                callbacks.onHoverPreview?.(item.id);
              }
            }}
            onMouseLeave={() => {
              if (isActive && depth === 0) {
                callbacks.onHoverPreview?.(null);
              }
            }}
            onClick={(e) => {
              if (!isActive) {
                onActivate(depth);
                callbacks.onBackStep?.(depth);
                return;
              }
              e.stopPropagation();
              jumpTo(i);
              onInternalSelect(item);
              callbacks.onItemClick?.(item, depth);
            }}
            onDoubleClick={(e) => {
              if (!isActive || !hasKids) return;
              e.stopPropagation();
              onInternalDrill(item);
              callbacks.onDrillDown?.(item, depth);
            }}
            style={{
              position: 'absolute',
              left: x,
              top: y - 24,
              height: 48,
              minWidth: 44,
              transform: `scale(${scale})`,
              transformOrigin: 'left center',
              opacity: itemOpacity,
              transition: 'transform 0.08s, opacity 0.08s',
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              padding: '0 14px',
              borderRadius: 10,
              cursor: 'pointer',
              background:
                isFocused && isActive ? 'rgba(10,14,26,0.88)' : 'transparent',
              borderLeft:
                isFocused && isActive
                  ? `3px solid ${c.accent}`
                  : '3px solid transparent',
              zIndex: isFocused ? 8 : 3,
              whiteSpace: 'nowrap',
              fontFamily: "'JetBrains Mono', 'Outfit', system-ui, sans-serif",
            }}
          >
            <span
              style={{
                fontSize: isFocused ? 22 : 16,
                flexShrink: 0,
                transition: 'font-size 0.15s',
              }}
            >
              {item.icon ?? '·'}
            </span>

            {isActive && (
              <span
                style={{
                  fontSize: isFocused ? 16 : 13,
                  color: isFocused
                    ? '#ffffff'
                    : isSelected
                      ? c.accent
                      : c.text,
                  fontWeight: isFocused ? 700 : 400,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  maxWidth: 180,
                }}
              >
                {item.label}
              </span>
            )}

            {/* Satellite badges / +N drill trigger */}
            {isActive && isFocused && hasKids && (
              <span
                onClick={(e) => {
                  e.stopPropagation();
                  onInternalDrill(item);
                  callbacks.onDrillDown?.(item, depth);
                }}
                style={{
                  minWidth: 44,
                  minHeight: 36,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 12,
                  fontWeight: 700,
                  padding: '4px 12px',
                  borderRadius: 14,
                  background: col(depth + 1).ring,
                  color: col(depth + 1).accent,
                  border: `1px solid ${col(depth + 1).accent}80`,
                  cursor: 'pointer',
                  flexShrink: 0,
                }}
              >
                {(item.children?.length ?? 0) <= 5
                  ? item.children!.map((_, ci) => (
                      <span
                        key={ci}
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: '50%',
                          background: col(depth + 1).accent,
                          margin: '0 2px',
                          display: 'inline-block',
                        }}
                      />
                    ))
                  : `+${item.children!.length}`}
              </span>
            )}

            {isActive && isFocused && hasKids && (
              <span
                onClick={(e) => {
                  e.stopPropagation();
                  onInternalDrill(item);
                  callbacks.onDrillDown?.(item, depth);
                }}
                style={{
                  fontSize: 22,
                  color: c.accent,
                  cursor: 'pointer',
                  flexShrink: 0,
                  minWidth: 44,
                  minHeight: 44,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                ▸
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}
