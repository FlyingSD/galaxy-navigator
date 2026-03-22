import { useEffect, useRef } from 'react';
import { flightState } from '../../core/floatingOrigin';
import { PARSEC_TO_UNIT } from '../../core/starPositions';

/**
 * Warp Telemetry HUD — shows speed, distance, and progress during warp flights.
 *
 * Reads directly from module-level flightState (written by CameraController every frame).
 * Uses rAF for updates — zero React re-renders, zero Zustand subscriptions.
 * Pure DOM manipulation for maximum performance during warp.
 */

// Conversion: Three.js units → light years
// PARSEC_TO_UNIT = 200 (1 parsec = 200 units), 1 parsec = 3.26156 ly
const UNITS_TO_LY = 3.26156 / PARSEC_TO_UNIT;

// Speed of light for display (c multiples)
// If we travel X ly in T seconds of sim time, speed = X/T ly/s
// 1 ly/s = 1 c * (seconds in a year) ≈ 31,557,600 c
// But for display purposes we just show "×c" as a dramatic number

function formatDistance(ly: number): string {
  if (ly < 0.01) return `${(ly * 1000).toFixed(1)} хил. AU`;
  if (ly < 10) return `${ly.toFixed(2)} св.г.`;
  if (ly < 1000) return `${ly.toFixed(1)} св.г.`;
  return `${(ly / 1000).toFixed(1)}k св.г.`;
}


export function WarpTelemetry() {
  const containerRef = useRef<HTMLDivElement>(null);
  const destRef = useRef<HTMLDivElement>(null);
  const speedRef = useRef<HTMLDivElement>(null);
  const distRef = useRef<HTMLDivElement>(null);
  const etaRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const wasActive = useRef(false);

  useEffect(() => {
    let frameId: number;
    let displaySpeed = 0;

    const update = () => {
      const el = containerRef.current;
      if (!el) {
        frameId = requestAnimationFrame(update);
        return;
      }

      if (!flightState.active) {
        // Fade out when flight ends
        if (wasActive.current) {
          el.style.opacity = '0';
          wasActive.current = false;
          displaySpeed = 0;
        }
        if (el.style.display !== 'none' && !wasActive.current) {
          // Wait for fade-out transition to complete
          setTimeout(() => {
            if (!flightState.active && containerRef.current) {
              containerRef.current.style.display = 'none';
            }
          }, 400);
        }
        frameId = requestAnimationFrame(update);
        return;
      }

      // Show and fade in
      el.style.display = 'flex';
      el.style.opacity = '1';
      wasActive.current = true;

      const progress = flightState.progress;
      const totalDist = flightState.totalDistance;
      const remaining = flightState.remainingDistance;

      // Destination
      if (destRef.current) {
        const label = flightState.destinationLabel || '—';
        destRef.current.textContent = `КУРС КЪМ ${label.toUpperCase()}`;
      }

      // Speed — animate smoothly (accelerate fast, decelerate slow)
      if (speedRef.current) {
        const lyPerSec = flightState.speed * UNITS_TO_LY;
        const cTarget = lyPerSec * 31_557_600;
        // Accelerate fast (0.12), decelerate slow (0.04) — feels like real engine
        const lerpRate = cTarget > displaySpeed ? 0.12 : 0.04;
        displaySpeed += (cTarget - displaySpeed) * lerpRate;
        const c = displaySpeed;
        if (c < 0.01) speedRef.current.textContent = '...';
        else if (c < 1) speedRef.current.textContent = `0.${Math.round(c * 100)}`;
        else if (c < 1000) speedRef.current.textContent = `${Math.round(c)}`;
        else if (c < 1_000_000) speedRef.current.textContent = `${(c / 1000).toFixed(1)}K`;
        else speedRef.current.textContent = `${(c / 1_000_000).toFixed(1)}M`;
      }

      // Distance remaining
      if (distRef.current) {
        const remLy = remaining * UNITS_TO_LY;
        if (remLy < 0.001) {
          // Very close — show AU
          distRef.current.textContent = `${(remaining / (PARSEC_TO_UNIT / 206265)).toFixed(1)} AU`;
        } else {
          distRef.current.textContent = formatDistance(remLy);
        }
      }

      // ETA
      if (etaRef.current) {
        if (progress > 0.01 && progress < 0.99) {
          const totalLy = totalDist * UNITS_TO_LY;
          etaRef.current.textContent = formatDistance(totalLy);
        } else {
          etaRef.current.textContent = '—';
        }
      }

      // Progress bar
      if (barRef.current) {
        barRef.current.style.width = `${Math.round(progress * 100)}%`;
      }

      frameId = requestAnimationFrame(update);
    };

    frameId = requestAnimationFrame(update);
    return () => cancelAnimationFrame(frameId);
  }, []);

  return (
    <div
      ref={containerRef}
      style={{
        display: 'none',
        opacity: 0,
        transition: 'opacity 0.4s ease',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 12,
        /* No background, no glass — pure floating text over 3D */
        pointerEvents: 'none',
        userSelect: 'none',
      }}
    >
      {/* Destination label */}
      <div
        ref={destRef}
        style={{
          fontSize: 10,
          fontWeight: 600,
          letterSpacing: '0.14em',
          textTransform: 'uppercase',
          color: '#3edae0',
          fontFamily: "'JetBrains Mono', monospace",
          textShadow: '0 0 10px rgba(62,218,224,0.4)',
        }}
      >
        —
      </div>

      {/* Speed display — number + explanation */}
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 4 }}>
          <span
            ref={speedRef}
            style={{
              fontSize: 28,
              fontWeight: 800,
              color: '#ffffff',
              fontFamily: "'JetBrains Mono', monospace",
              letterSpacing: '-0.02em',
              lineHeight: 1,
            }}
          >
            0
          </span>
          <span style={{ fontSize: 11, fontWeight: 500, color: '#3edae0', fontFamily: "'JetBrains Mono', monospace" }}>×</span>
        </div>
        <span style={{ fontSize: 9, color: 'rgba(255,255,255,0.30)', fontFamily: "'JetBrains Mono', monospace", letterSpacing: '0.08em' }}>СКОРОСТ НА СВЕТЛИНАТА</span>
      </div>

      {/* Progress bar — thin line */}
      <div style={{ position: 'relative', width: 200, height: 2, background: 'rgba(255,255,255,0.06)', overflow: 'hidden' }}>
        <div
          ref={barRef}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            height: '100%',
            width: '0%',
            background: 'linear-gradient(90deg, rgba(62,218,224,0.5), rgba(62,218,224,0.9))',
            boxShadow: '0 0 6px rgba(62,218,224,0.4)',
            transition: 'width 0.1s linear',
          }}
        />
      </div>

      {/* ETA + remaining distance */}
      <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <span ref={distRef} style={{ fontSize: 10, color: 'rgba(255,255,255,0.45)', fontFamily: "'JetBrains Mono', monospace" }}>—</span>
        <span style={{ fontSize: 9, color: 'rgba(255,255,255,0.15)' }}>·</span>
        <span style={{ fontSize: 9, color: 'rgba(255,255,255,0.25)', fontFamily: "'JetBrains Mono', monospace", letterSpacing: '0.04em' }}>ОБЩО</span>
        <span ref={etaRef} style={{ fontSize: 10, color: 'rgba(255,255,255,0.35)', fontFamily: "'JetBrains Mono', monospace" }}>—</span>
      </div>

      {/* ESC cancel — red text, no background */}
      <div style={{ marginTop: 4 }}>
        <span style={{
          fontSize: 10,
          fontWeight: 600,
          letterSpacing: '0.08em',
          color: '#e06055',
          fontFamily: "'JetBrains Mono', monospace",
          textShadow: '0 0 8px rgba(224,96,85,0.3)',
        }}>
          ESC ОТКАЗ
        </span>
      </div>
    </div>
  );
}
