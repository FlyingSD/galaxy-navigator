import { useEffect, useRef } from 'react';
import { starHoverState } from '../core/starHoverState';

/**
 * Star hover name label — shows star name on hover.
 * Info panel is handled by drei <Html> in StarInteraction.
 * 3D sprites handle reticle (hover) and pin (selected).
 */
export function StarTooltip() {
  const hoverNameRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let frameId: number;
    let lastVersion = -1;

    const update = () => {
      const el = hoverNameRef.current;
      if (!el) { frameId = requestAnimationFrame(update); return; }

      const h = starHoverState.hovered;
      const isHoveringPinned = h && starHoverState.selected && h === starHoverState.selected;

      if (h && !isHoveringPinned) {
        // Update content on version change
        if (lastVersion !== starHoverState.version) {
          lastVersion = starHoverState.version;
          el.textContent = h.name ?? (h.hr ? `HR ${h.hr}` : h.hd ? `HD ${h.hd}` : '');
        }
        el.style.display = 'block';
        el.style.transform = `translate(${starHoverState.hoveredScreenX + 20}px, ${starHoverState.hoveredScreenY - 8}px)`;
      } else {
        el.style.display = 'none';
      }

      frameId = requestAnimationFrame(update);
    };

    frameId = requestAnimationFrame(update);
    return () => cancelAnimationFrame(frameId);
  }, []);

  return (
    <div
      ref={hoverNameRef}
      className="fixed top-0 left-0 pointer-events-none z-50"
      style={{
        display: 'none',
        fontSize: 12,
        fontWeight: 500,
        color: 'rgba(255,255,255,0.8)',
        textShadow: '0 0 8px rgba(0,0,0,0.9), 0 1px 3px rgba(0,0,0,0.9)',
        letterSpacing: '0.04em',
        whiteSpace: 'nowrap',
      }}
    />
  );
}
