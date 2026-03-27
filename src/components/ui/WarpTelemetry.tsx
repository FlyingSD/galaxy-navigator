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

// Conversion constants
// PARSEC_TO_UNIT = 200 (1 parsec = 200 units), 1 parsec = 3.26156 ly
const UNITS_TO_LY = 3.26156 / PARSEC_TO_UNIT;
// 1 ly = 63,241.077 AU
const LY_TO_AU = 63_241.077;
// 1 unit in AU: (1 / PARSEC_TO_UNIT) parsec * 206265 AU/parsec
const UNITS_TO_AU = 206_265 / PARSEC_TO_UNIT;

function formatDistance(ly: number): string {
  if (ly < 0.001) {
    // Show in AU for very short distances
    const au = ly * LY_TO_AU;
    if (au < 0.01) return `${(au * 1000).toFixed(0)} хил. км`;
    return `${au.toFixed(1)} AU`;
  }
  if (ly < 10) return `${ly.toFixed(2)} св.г.`;
  if (ly < 1000) return `${ly.toFixed(1)} св.г.`;
  return `${(ly / 1000).toFixed(1)}k св.г.`;
}

function formatSpeed(c: number): string {
  if (c < 0.01) return '...';
  if (c < 1) return `0.${Math.round(c * 100)}`;
  if (c < 1000) return `${Math.round(c)}`;
  if (c < 1_000_000) return `${(c / 1000).toFixed(1)}K`;
  return `${(c / 1_000_000).toFixed(1)}M`;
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
        // ly/s → multiples of c: ly/s * seconds_per_year = ly/year = c
        const cTarget = lyPerSec * 31_557_600;
        // Accelerate fast (0.12), decelerate slow (0.04)
        const lerpRate = cTarget > displaySpeed ? 0.12 : 0.04;
        displaySpeed += (cTarget - displaySpeed) * lerpRate;
        speedRef.current.textContent = formatSpeed(displaySpeed);
      }

      // Distance remaining
      if (distRef.current) {
        const remLy = remaining * UNITS_TO_LY;
        if (remLy < 0.001) {
          // Very close — show AU directly
          const remAU = remaining * UNITS_TO_AU;
          distRef.current.textContent = `${remAU.toFixed(1)} AU`;
        } else {
          distRef.current.textContent = formatDistance(remLy);
        }
      }

      // Total distance
      if (etaRef.current) {
        if (totalDist > 0) {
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
        pointerEvents: 'none',
        userSelect: 'none',
      }}
    >
      {/* Destination label */}
      <div
        ref={destRef}
        style={{
          fontSize: 11,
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

      {/* Speed display — number × СКОРОСТ НА СВЕТЛИНАТА */}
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
        <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.30)', fontFamily: "'JetBrains Mono', monospace", letterSpacing: '0.08em' }}>СКОРОСТ НА СВЕТЛИНАТА</span>
      </div>

      {/* Progress bar — thin line with gradient fill */}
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

      {/* Distance remaining · ОБЩО total */}
      <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <span ref={distRef} style={{ fontSize: 11, color: 'rgba(255,255,255,0.45)', fontFamily: "'JetBrains Mono', monospace" }}>—</span>
        <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.15)' }}>·</span>
        <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.25)', fontFamily: "'JetBrains Mono', monospace", letterSpacing: '0.04em' }}>ОБЩО</span>
        <span ref={etaRef} style={{ fontSize: 11, color: 'rgba(255,255,255,0.35)', fontFamily: "'JetBrains Mono', monospace" }}>—</span>
      </div>

      {/* ESC cancel */}
      <div style={{ marginTop: 4 }}>
        <span style={{
          fontSize: 11,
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
