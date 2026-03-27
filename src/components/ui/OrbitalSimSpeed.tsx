import { useState, useCallback } from 'react';

interface OrbitalSimSpeedProps {
  initialSpeed?: number; // 1 = 1 real day/sec
}

function formatSimDate(): string {
  // Demo: static date for preview
  return 'Nov 12, 2045';
}

export function OrbitalSimSpeed({ initialSpeed = 30 }: OrbitalSimSpeedProps) {
  const [speed, setSpeed] = useState(initialSpeed);

  const handleChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setSpeed(Number(e.target.value));
  }, []);

  return (
    <div className="glass glass-glow hud-animate-in" style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '10px 20px' }}>
      {/* Earth icon + compare button */}
      <button
        className="fly-to-badge"
        style={{
          padding: '6px 12px',
          fontSize: 11,
          whiteSpace: 'nowrap',
          flexShrink: 0,
        }}
      >
        🌍 СРАВНИ С ЗЕМЯТА
      </button>

      {/* Speed control */}
      <div style={{ flex: 1, minWidth: 200 }}>
        <div
          className="hud-label"
          style={{
            textAlign: 'center',
            marginBottom: 4,
            fontSize: 11,
            letterSpacing: '0.1em',
          }}
        >
          ORBITAL SIM SPEED
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className="hud-label" style={{ fontSize: 11, whiteSpace: 'nowrap' }}>
            [ 1 sec = 1 Real Day ]
          </span>

          <input
            className="hud-slider"
            type="range"
            min={1}
            max={365}
            value={speed}
            onChange={handleChange}
            style={{ flex: 1 }}
          />

          <span className="hud-label" style={{ fontSize: 11, whiteSpace: 'nowrap' }}>
            [ 1 sec = 1 Month ]
          </span>
        </div>

        <div
          className="hud-label"
          style={{
            textAlign: 'center',
            marginTop: 4,
            color: 'rgba(255,255,255,0.4)',
          }}
        >
          Sim Date: {formatSimDate()} / Sim Speed: {speed * 40}x
        </div>
      </div>

      {/* System info */}
      <div
        className="glass-inner"
        style={{
          padding: '8px 14px',
          flexShrink: 0,
        }}
      >
        <div className="hud-label" style={{ marginBottom: 2 }}>SYSTEM:</div>
        <div className="hud-value" style={{ fontSize: 11 }}>[ALPHA CASSIOPEIAE]</div>
        <div className="hud-label" style={{ marginTop: 2 }}>
          Exoplanets: 0 (Status: Stable)
        </div>
      </div>
    </div>
  );
}
