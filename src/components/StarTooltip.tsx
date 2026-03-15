import { useEffect, useRef } from 'react';
import { starHoverState } from '../core/starHoverState';
import { HR_TO_SYSTEM } from '../data/starSystems';
import hdToSystem from '../data/hdToSystem.json';
import { starDistanceLy } from '../core/starPositions';

const _hdToSystem = hdToSystem as Record<string, string>;

// Reticle dimensions
const RETICLE_SIZE = 48;

/**
 * Star hover reticle + tooltip.
 * Phase 1 (0-1s): targeting circle spins and shrinks (focusing).
 * Phase 2 (animationend): star info fades in beside the reticle.
 * Uses rAF for positioning, animationend for perfect sync.
 */
export function StarTooltip() {
  const containerRef = useRef<HTMLDivElement>(null);
  const reticleRef = useRef<HTMLDivElement>(null);
  const reticleInnerRef = useRef<HTMLDivElement>(null);
  const infoRef = useRef<HTMLDivElement>(null);
  const nameRef = useRef<HTMLSpanElement>(null);
  const magRef = useRef<HTMLSpanElement>(null);
  const detailRef = useRef<HTMLDivElement>(null);
  const hintRef = useRef<HTMLDivElement>(null);
  const lastVersion = useRef(-1);
  const infoShown = useRef(false);
  const infoTimer = useRef<ReturnType<typeof setTimeout>>(
    0 as unknown as ReturnType<typeof setTimeout>,
  );

  // Listen for reticle focus animation end → start idle spin
  useEffect(() => {
    const inner = reticleInnerRef.current;
    if (!inner) return;

    const onAnimEnd = (e: AnimationEvent) => {
      if (e.animationName !== 'reticle-focus') return;
      if (reticleRef.current) {
        reticleRef.current.classList.add('reticle-idle');
      }
    };

    inner.addEventListener('animationend', onAnimEnd);
    return () => inner.removeEventListener('animationend', onAnimEnd);
  }, []);

  // rAF loop — positioning + hover state tracking (no timing logic)
  useEffect(() => {
    let frameId: number;

    const update = () => {
      const el = containerRef.current;
      if (!el) {
        frameId = requestAnimationFrame(update);
        return;
      }

      // Not hovering → hide everything
      if (!starHoverState.active || !starHoverState.star) {
        if (el.style.display !== 'none') {
          el.style.display = 'none';
          lastVersion.current = starHoverState.version;
          infoShown.current = false;
        }
        frameId = requestAnimationFrame(update);
        return;
      }

      el.style.display = 'block';

      // Position container at star screen coordinates
      el.style.transform = `translate(${starHoverState.screenX}px, ${starHoverState.screenY}px)`;

      // New star hovered → restart focus animation, hide info
      if (lastVersion.current !== starHoverState.version) {
        lastVersion.current = starHoverState.version;
        infoShown.current = false;

        // Restart reticle focus animation (remove + re-add class)
        const inner = reticleInnerRef.current;
        if (inner) {
          inner.classList.remove('reticle-focus');
          void inner.offsetWidth; // force reflow to restart animation
          inner.classList.add('reticle-focus');
        }

        // Remove idle spin class (re-added by animationend)
        if (reticleRef.current) {
          reticleRef.current.classList.remove('reticle-idle');
        }

        // Hide info panel, schedule show to finish with reticle focus
        clearTimeout(infoTimer.current);
        if (infoRef.current) {
          infoRef.current.classList.remove('tooltip-info-in');
          infoRef.current.style.opacity = '0';
          infoRef.current.style.display = 'none';
        }
        // tooltip-info-in is 350ms, reticle-focus is 1000ms → start at 650ms so both end together
        infoTimer.current = setTimeout(() => {
          if (!infoShown.current && starHoverState.active && infoRef.current) {
            infoShown.current = true;
            infoRef.current.style.display = 'block';
            infoRef.current.style.opacity = '1';
            infoRef.current.classList.add('tooltip-info-in');
          }
        }, 650);

        // Update content (only once per star)
        const star = starHoverState.star;

        if (nameRef.current) {
          const name =
            star.name ?? (star.hr ? `HR ${star.hr}` : star.hd ? `HD ${star.hd}` : 'Звезда');
          nameRef.current.textContent = name;
          nameRef.current.className = star.name ? 'text-white font-medium' : 'text-white/60';
        }

        if (magRef.current) {
          magRef.current.textContent = `m${star.mag.toFixed(1)}`;
        }

        if (detailRef.current) {
          const distLy = starDistanceLy(star);
          const parts: string[] = [];
          parts.push(distLy < 100 ? `${distLy.toFixed(1)} св.г.` : `${Math.round(distLy)} св.г.`);
          if (star.constellation) parts.push(star.constellation);
          detailRef.current.textContent = parts.join(' \u00B7 ');
        }

        if (hintRef.current) {
          const hasExoSystem =
            (star.hr ? HR_TO_SYSTEM[star.hr] != null : false) ||
            (star.hd ? _hdToSystem[String(star.hd)] != null : false);
          hintRef.current.textContent =
            hasExoSystem && star.hasExoplanets
              ? 'Кликни за изследване \u2022 има екзопланети'
              : 'Кликни за изследване';
        }
      }

      frameId = requestAnimationFrame(update);
    };

    frameId = requestAnimationFrame(update);
    return () => cancelAnimationFrame(frameId);
  }, []);

  return (
    <div
      ref={containerRef}
      className="fixed top-0 left-0 pointer-events-none z-50"
      style={{ display: 'none' }}
    >
      {/* Reticle — centered on star position */}
      <div
        ref={reticleRef}
        style={{
          position: 'absolute',
          left: -RETICLE_SIZE / 2,
          top: -RETICLE_SIZE / 2,
          width: RETICLE_SIZE,
          height: RETICLE_SIZE,
        }}
      >
        <div ref={reticleInnerRef}>
          <svg
            width={RETICLE_SIZE}
            height={RETICLE_SIZE}
            viewBox={`0 0 ${RETICLE_SIZE} ${RETICLE_SIZE}`}
            fill="none"
          >
            <circle
              cx="24"
              cy="24"
              r="17"
              stroke="rgba(140, 210, 255, 0.9)"
              strokeWidth="2.5"
              strokeDasharray="17.5 9.3"
              strokeLinecap="round"
            />
          </svg>
        </div>
      </div>

      {/* Info panel — appears after focus, offset to the right */}
      <div
        ref={infoRef}
        className="absolute bg-black/80 backdrop-blur-sm px-2.5 py-1.5 rounded-lg border border-white/15 text-xs whitespace-nowrap"
        style={{
          display: 'none',
          opacity: 0,
          left: RETICLE_SIZE / 2 + 6,
          top: -8,
        }}
      >
        <div className="flex items-center gap-2">
          <span ref={nameRef} className="text-white font-medium" />
          <span ref={magRef} className="text-white/40" />
        </div>
        <div ref={detailRef} className="text-white/30 text-[10px]" />
        <div ref={hintRef} className="text-blue-400/70 text-[10px] mt-0.5" />
      </div>
    </div>
  );
}
