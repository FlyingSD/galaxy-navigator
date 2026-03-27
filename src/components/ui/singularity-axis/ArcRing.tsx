import { useRef, useMemo, useEffect } from 'react';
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
  const cx = -(radius * 0.45);

  // Fire onScrollFocus when focusedIdx changes
  const prevFocused = useRef(focusedIdx);
  useEffect(() => {
    if (!isActive || focusedIdx === prevFocused.current) return;
    prevFocused.current = focusedIdx;
    const item = items[Math.max(0, Math.min(focusedIdx, items.length - 1))];
    if (item) callbacks.onScrollFocus?.(item, depth);
  }, [focusedIdx, isActive, items, depth, callbacks]);

  // Wheel capture on window — intercepts scroll in the axis zone before canvas gets it
  const pushRef = useRef(push);
  useEffect(() => { pushRef.current = push; }, [push]);

  useEffect(() => {
    if (!isActive) return;

    const handler = (e: WheelEvent) => {
      // Scroll zone follows arc curvature + label margin
      const dy = e.clientY - viewH / 2;
      const arcSpan = radius * Math.sin(config.maxAngle);
      if (Math.abs(dy) > arcSpan) return; // outside arc vertical range

      const angle = Math.asin(Math.min(1, Math.abs(dy) / radius));
      const arcX = cx + radius * Math.cos(angle); // arc x at cursor's y
      const LABEL_MARGIN = 180; // covers item labels extending right of the arc

      if (e.clientX < arcX + LABEL_MARGIN) {
        e.preventDefault();
        e.stopPropagation();
        pushRef.current(e.deltaY);
      }
    };
    window.addEventListener('wheel', handler, { passive: false, capture: true });
    return () => window.removeEventListener('wheel', handler, { capture: true });
  }, [isActive]);

  const ringOpacity = isActive ? 1 : Math.max(0.30, 0.55 - distFromActive * 0.12);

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
        cursor: 'default',
        zIndex: isActive ? 10 : 5 - distFromActive,
        pointerEvents: 'none',
      }}
    >
      {/* Ring label */}
      <div
        style={{
          position: 'absolute',
          left: Math.max(8, cx + radius * Math.cos(-config.maxAngle) - 10),
          top: cy + radius * Math.sin(-config.maxAngle) - 26,
          fontSize: 12,
          color: c.accent,
          fontWeight: 700,
          letterSpacing: 2,
          textTransform: 'uppercase',
          opacity: isActive ? 0.9 : 0.7,
          textShadow: `0 0 8px ${c.accent}40`,
          whiteSpace: 'nowrap',
          pointerEvents: 'none',
          fontFamily: "'JetBrains Mono', monospace",
        }}
      >
        {node.label}
      </div>

      {/* Back indicator is rendered by ArcAxis between rings */}

      {/* Ethereal scroll glow — soft light at arc edges hinting "more content" */}
      {isActive && items.length > 3 && (() => {
        const canScrollUp = pos > 0.5;
        const canScrollDown = pos < items.length - 1.5;
        const edgeTopX = cx + radius * Math.cos(-config.maxAngle);
        const edgeTopY = cy + radius * Math.sin(-config.maxAngle);
        const edgeBotX = cx + radius * Math.cos(config.maxAngle);
        const edgeBotY = cy + radius * Math.sin(config.maxAngle);
        // Parent ring color for blending (falls back to own color at root)
        const parentC = depth > 0 ? col(depth - 1) : c;
        const blendColor = `color-mix(in srgb, ${c.accent} 60%, ${parentC.accent})`;
        return (
          <>
            {canScrollUp && (
              <div
                style={{
                  position: 'absolute',
                  left: edgeTopX - 60,
                  top: edgeTopY - 50,
                  width: 140,
                  height: 120,
                  borderRadius: '50%',
                  background: `radial-gradient(ellipse at 60% 70%, ${blendColor}14, ${c.accent}06 40%, transparent 70%)`,
                  filter: 'blur(12px)',
                  pointerEvents: 'none',
                  animation: 'axis-glow-breathe 4s ease-in-out infinite',
                }}
              />
            )}
            {canScrollDown && (
              <div
                style={{
                  position: 'absolute',
                  left: edgeBotX - 60,
                  top: edgeBotY - 70,
                  width: 140,
                  height: 120,
                  borderRadius: '50%',
                  background: `radial-gradient(ellipse at 60% 30%, ${blendColor}14, ${c.accent}06 40%, transparent 70%)`,
                  filter: 'blur(12px)',
                  pointerEvents: 'none',
                  animation: 'axis-glow-breathe 4s ease-in-out infinite 2s',
                }}
              />
            )}
          </>
        );
      })()}

      {/* Items on arc — only rendered on active ring */}
      {isActive && items.map((item, i) => {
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
              transition: 'transform 0.12s, opacity 0.12s',
              pointerEvents: 'auto',
              display: 'flex',
              alignItems: 'center',
              gap: isFocused ? 12 : 8,
              padding: '0 10px',
              cursor: 'pointer',
              background: 'none',
              border: 'none',
              zIndex: isFocused ? 8 : 3,
              whiteSpace: 'nowrap',
              fontFamily: "'JetBrains Mono', 'Outfit', system-ui, sans-serif",
              filter: isFocused && isActive ? `drop-shadow(0 0 12px ${c.accent}40)` : 'none',
            }}
          >
            {/* Icon with glow when focused */}
            <span
              style={{
                fontSize: isFocused ? 20 : 14,
                flexShrink: 0,
                transition: 'all 0.15s',
                textShadow: isFocused && isActive ? `0 0 14px ${c.accent}` : 'none',
              }}
            >
              {item.icon ?? '·'}
            </span>

            {isActive && (
              <span
                style={{
                  fontSize: isFocused ? 17 : 13,
                  color: isFocused
                    ? '#ffffff'
                    : isSelected
                      ? c.accent
                      : c.text,
                  fontWeight: isFocused ? 700 : 400,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  maxWidth: 200,
                  textShadow: isFocused
                    ? `0 0 20px ${c.accent}60, 0 0 4px rgba(255,255,255,0.3)`
                    : 'none',
                  transition: 'all 0.15s',
                }}
              >
                {item.label}
              </span>
            )}

            {/* Children count — always visible for items with kids */}
            {isActive && hasKids && (
              <span
                onClick={(e) => {
                  e.stopPropagation();
                  onInternalDrill(item);
                  callbacks.onDrillDown?.(item, depth);
                }}
                style={{
                  fontSize: 11,
                  fontWeight: 600,
                  padding: '2px 7px',
                  borderRadius: 10,
                  background: isFocused ? col(depth + 1).ring : 'transparent',
                  color: col(depth + 1).accent,
                  border: isFocused ? `1px solid ${col(depth + 1).accent}60` : 'none',
                  cursor: 'pointer',
                  flexShrink: 0,
                  opacity: isFocused ? 1 : 0.5,
                  transition: 'opacity 0.15s',
                  fontFamily: "'JetBrains Mono', monospace",
                }}
              >
                {item.children!.length}
              </span>
            )}

            {/* Drill arrow — focused item with children */}
            {isActive && isFocused && hasKids && (
              <span
                onClick={(e) => {
                  e.stopPropagation();
                  onInternalDrill(item);
                  callbacks.onDrillDown?.(item, depth);
                }}
                style={{
                  fontSize: 18,
                  color: c.accent,
                  cursor: 'pointer',
                  flexShrink: 0,
                  minWidth: 32,
                  minHeight: 32,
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
