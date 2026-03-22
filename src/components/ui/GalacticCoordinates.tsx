import { useEffect, useRef } from 'react';
import { worldOffset } from '../../core/floatingOrigin';
import { PARSEC_TO_UNIT } from '../../core/starPositions';

/**
 * Galactic coordinate readout — bottom center.
 * Shows RA / Dec / Distance in a simplified human-readable format.
 *
 * Pure rAF — zero React re-renders. Throttled to ~10fps.
 * Converts worldOffset (x,y,z in Three.js units) → equatorial coordinates.
 *
 * HYG coordinate system: x = front (towards RA=0), y = up (towards Dec=+90), z = right
 * RA = atan2(-z, x), Dec = asin(y / r)
 */

const RAD_TO_DEG = 180 / Math.PI;
const THROTTLE_MS = 100; // ~10fps

export function GalacticCoordinates() {
  const raRef = useRef<HTMLSpanElement>(null);
  const decRef = useRef<HTMLSpanElement>(null);
  const distRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    let frameId: number;
    let lastUpdate = 0;

    const update = (time: number) => {
      if (time - lastUpdate < THROTTLE_MS) {
        frameId = requestAnimationFrame(update);
        return;
      }
      lastUpdate = time;

      const ra = raRef.current;
      const dec = decRef.current;
      const dist = distRef.current;
      if (!ra || !dec || !dist) {
        frameId = requestAnimationFrame(update);
        return;
      }

      const x = worldOffset.x;
      const y = worldOffset.y;
      const z = worldOffset.z;
      const r = Math.sqrt(x * x + y * y + z * z);

      if (r < 0.01) {
        ra.textContent = '0h 0m';
        dec.textContent = '+0.0°';
        dist.textContent = '0 св.г.';
        frameId = requestAnimationFrame(update);
        return;
      }

      // RA: atan2(-z, x) → hours (0-24h)
      let raRad = Math.atan2(-z, x);
      if (raRad < 0) raRad += Math.PI * 2;
      const raHours = (raRad / (Math.PI * 2)) * 24;
      const raH = Math.floor(raHours);
      const raM = Math.floor((raHours - raH) * 60);

      // Dec: asin(y / r) → degrees (-90 to +90)
      const decDeg = Math.asin(y / r) * RAD_TO_DEG;
      const decSign = decDeg >= 0 ? '+' : '';

      // Distance in light-years (1 parsec = 3.26156 ly)
      const parsecs = r / PARSEC_TO_UNIT;
      const ly = parsecs * 3.26156;

      ra.textContent = `${raH}h ${raM.toString().padStart(2, '0')}m`;
      dec.textContent = `${decSign}${decDeg.toFixed(1)}°`;

      if (ly < 0.01) {
        dist.textContent = 'Слънце';
      } else if (ly < 10) {
        dist.textContent = `${ly.toFixed(1)} св.г.`;
      } else if (ly < 1000) {
        dist.textContent = `${Math.round(ly)} св.г.`;
      } else {
        dist.textContent = `${(ly / 1000).toFixed(1)}k св.г.`;
      }

      frameId = requestAnimationFrame(update);
    };

    frameId = requestAnimationFrame(update);
    return () => cancelAnimationFrame(frameId);
  }, []);

  return (
    <div
      className="galactic-coords"
      style={{
        position: 'fixed',
        bottom: 16,
        left: '50%',
        transform: 'translateX(-50%)',
        pointerEvents: 'none',
        userSelect: 'none',
        zIndex: 5,
        display: 'flex',
        gap: 16,
        alignItems: 'center',
        fontFamily: "'JetBrains Mono', 'Fira Code', 'Cascadia Code', monospace",
        fontSize: 10,
        fontWeight: 500,
        letterSpacing: '0.04em',
        textTransform: 'uppercase',
        color: 'rgba(255, 255, 255, 0.35)',
      }}
    >
      <span>
        <span style={{ color: 'rgba(255,255,255,0.2)', marginRight: 4 }}>RA</span>
        <span ref={raRef}>0h 00m</span>
      </span>
      <span style={{ color: 'rgba(255,255,255,0.12)' }}>·</span>
      <span>
        <span style={{ color: 'rgba(255,255,255,0.2)', marginRight: 4 }}>DEC</span>
        <span ref={decRef}>+0.0°</span>
      </span>
      <span style={{ color: 'rgba(255,255,255,0.12)' }}>·</span>
      <span>
        <span style={{ color: 'rgba(255,255,255,0.2)', marginRight: 4 }}>РАЗСТ</span>
        <span ref={distRef}>0 св.г.</span>
      </span>
    </div>
  );
}
