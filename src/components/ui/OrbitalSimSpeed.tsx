import { useState, useCallback, useEffect, useRef } from 'react';
import { getSimSpeed, setSimSpeed, getSimDate, jumpToToday } from '../../core/simTime';

// Bulgarian month names
const BG_MONTHS = [
  'яну', 'фев', 'мар', 'апр', 'май', 'юни',
  'юли', 'авг', 'сеп', 'окт', 'ное', 'дек',
] as const;

function formatBgDate(d: Date): string {
  const day = d.getDate();
  const month = BG_MONTHS[d.getMonth()];
  const year = d.getFullYear();
  return `${day} ${month} ${year}`;
}

// Preset speed steps
const SPEED_PRESETS = [
  { label: '\u25C0\u25C0', value: -10, title: 'Обратно 10\u00D7' },
  { label: '\u25C0', value: -1, title: 'Обратно 1\u00D7' },
  { label: '\u23F8', value: 0, title: 'Пауза' },
  { label: '\u25B6', value: 1, title: 'Нормално' },
  { label: '\u25B6\u25B6', value: 5, title: '5\u00D7' },
  { label: '\u25B6\u25B6\u25B6', value: 20, title: '20\u00D7' },
] as const;

const btnBase: React.CSSProperties = {
  padding: '4px 8px',
  fontSize: 11,
  borderRadius: 4,
  cursor: 'pointer',
  transition: 'all 0.15s',
  border: '1px solid rgba(255, 255, 255, 0.1)',
  background: 'rgba(255, 255, 255, 0.06)',
  color: 'rgba(255,255,255,0.6)',
};

const btnActive: React.CSSProperties = {
  ...btnBase,
  fontWeight: 700,
  background: 'rgba(100, 180, 255, 0.25)',
  border: '1px solid rgba(100, 180, 255, 0.5)',
  color: '#fff',
};

export function OrbitalSimSpeed() {
  const [speed, setLocalSpeed] = useState(() => getSimSpeed());
  const [dateStr, setDateStr] = useState(() => formatBgDate(getSimDate()));
  const rafRef = useRef(0);

  const updateSpeed = useCallback((newSpeed: number) => {
    setSimSpeed(newSpeed);
    setLocalSpeed(newSpeed);
  }, []);

  const handleSlider = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      updateSpeed(Number(e.target.value));
    },
    [updateSpeed],
  );

  const handleToday = useCallback(() => {
    jumpToToday();
    updateSpeed(1);
  }, [updateSpeed]);

  // Sync speed + date from module-level state at ~20fps (every 3 frames)
  useEffect(() => {
    let frame = 0;
    const sync = () => {
      frame++;
      if (frame % 3 === 0) {
        const current = getSimSpeed();
        setLocalSpeed((prev) => (prev !== current ? current : prev));
        setDateStr(formatBgDate(getSimDate()));
      }
      rafRef.current = requestAnimationFrame(sync);
    };
    rafRef.current = requestAnimationFrame(sync);
    return () => cancelAnimationFrame(rafRef.current);
  }, []);

  const isPaused = speed === 0;
  const isReverse = speed < 0;

  return (
    <div
      data-ui-panel="sim-speed"
      className="glass glass-glow hud-animate-in"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        padding: '10px 16px',
        pointerEvents: 'auto',
        minWidth: 300,
      }}
    >
      {/* Row 1: Calendar date + Today button */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div
          style={{
            fontSize: 14,
            fontWeight: 600,
            color: '#f0f0f5',
            letterSpacing: '0.02em',
            fontFamily: "'JetBrains Mono', monospace",
          }}
        >
          {dateStr}
        </div>
        <button
          onClick={handleToday}
          title="Върни на днешна дата"
          style={{
            ...btnBase,
            fontSize: 10,
            padding: '3px 8px',
            letterSpacing: '0.05em',
            textTransform: 'uppercase' as const,
          }}
        >
          Днес
        </button>
      </div>

      {/* Row 2: Speed presets + slider + readout */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        {/* Preset buttons */}
        <div style={{ display: 'flex', gap: 3 }}>
          {SPEED_PRESETS.map((preset) => (
            <button
              key={preset.value}
              title={preset.title}
              onClick={() => updateSpeed(preset.value)}
              style={speed === preset.value ? btnActive : btnBase}
            >
              {preset.label}
            </button>
          ))}
        </div>

        {/* Fine slider */}
        <div style={{ flex: 1, minWidth: 80 }}>
          <input
            type="range"
            min={-20}
            max={50}
            step={1}
            value={speed}
            onChange={handleSlider}
            style={{
              width: '100%',
              accentColor: isReverse ? '#ff6b6b' : isPaused ? '#888' : '#64b4ff',
            }}
          />
        </div>

        {/* Speed readout */}
        <div
          className="hud-label"
          style={{
            fontSize: 11,
            minWidth: 50,
            textAlign: 'right',
            color: isReverse ? '#ff6b6b' : isPaused ? '#888' : 'rgba(255,255,255,0.6)',
          }}
        >
          {isPaused ? 'ПАУЗА' : `${speed}\u00D7`}
        </div>
      </div>
    </div>
  );
}
