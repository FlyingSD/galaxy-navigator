import { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import {
  getSimSpeed, setSimSpeed, getSimDate, isLiveMode, enterLiveMode, enterSimMode,
  jumpToDate, jumpToToday,
} from '../../core/simTime';
import { usePanelStore } from '../../stores/usePanelStore';
import { MISSIONS, type Mission } from './MissionsContent';

// ── Date formatting ──

const BG_MONTHS = [
  'ЯНУ', 'ФЕВ', 'МАР', 'АПР', 'МАЙ', 'ЮНИ',
  'ЮЛИ', 'АВГ', 'СЕП', 'ОКТ', 'НОЕ', 'ДЕК',
] as const;

function formatDate(d: Date): string {
  return `${d.getDate()}  ${BG_MONTHS[d.getMonth()]}  ${d.getFullYear()}`;
}

function formatClock(d: Date): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

// ── Speed presets ──

const SPEEDS = [
  { value: -10, label: '\u25C0\u25C0' },
  { value: -1,  label: '\u25C0' },
  { value: 0,   label: '\u23F8' },
  { value: 1,   label: '\u25B6' },
  { value: 5,   label: '\u25B6\u25B6' },
  { value: 20,  label: '\u25B6\u25B6\u25B6' },
] as const;

// ── Events sorted ──

const EVENTS: (Mission & { dateStr: string })[] = [...MISSIONS]
  .sort((a, b) => a.year - b.year)
  .map((m) => ({ ...m, dateStr: String(m.year) }));

const MISSION_RGB: [number, number, number] = [74, 222, 128];

// ── Shared style helper ──

function ctrlBtn(active: boolean, activeColor = 'rgba(100, 210, 255, 0.9)'): React.CSSProperties {
  return {
    background: 'none',
    border: 'none',
    color: active ? activeColor : 'rgba(255,255,255,0.45)',
    fontSize: 13,
    fontWeight: active ? 700 : 500,
    cursor: 'pointer',
    padding: '6px 10px',
    transition: 'color 0.2s',
    fontFamily: "'JetBrains Mono', 'Outfit', monospace",
    letterSpacing: '0.04em',
  };
}

// ── Component ──

export function OrbitalSimSpeed() {
  const [realMode, setRealMode] = useState(() => isLiveMode());
  const [speed, setLocalSpeed] = useState(() => getSimSpeed());
  const [dateStr, setDateStr] = useState('');
  const [clockStr, setClockStr] = useState('');
  const [showEvents, setShowEvents] = useState(false);
  const [simYear, setSimYear] = useState(2026);
  const rafRef = useRef(0);

  const toggleRealTime = useCallback(() => {
    const next = !realMode;
    if (next) enterLiveMode(); else enterSimMode();
    setRealMode(next);
    if (!next) { setSimSpeed(1); setLocalSpeed(1); }
  }, [realMode]);

  const updateSpeed = useCallback((v: number) => {
    setSimSpeed(v); setLocalSpeed(v);
  }, []);

  const handleEventClick = useCallback((mission: Mission) => {
    jumpToDate(new Date(Date.UTC(mission.year, 0, 1)));
    usePanelStore.getState().selectObject({
      label: mission.nameBg, type: 'mission', rgb: MISSION_RGB,
    });
  }, []);

  // Sync at ~15fps
  useEffect(() => {
    let frame = 0;
    const sync = () => {
      frame++;
      if (frame % 4 === 0) {
        const d = getSimDate();
        setDateStr(formatDate(d));
        setClockStr(formatClock(d));
        setSimYear(d.getFullYear());
        const rt = isLiveMode();
        setRealMode(rt);
        if (!rt) setLocalSpeed(getSimSpeed());
      }
      rafRef.current = requestAnimationFrame(sync);
    };
    rafRef.current = requestAnimationFrame(sync);
    return () => cancelAnimationFrame(rafRef.current);
  }, []);

  const nearEvents = useMemo(() => {
    const idx = EVENTS.findIndex((e) => e.year >= simYear);
    const start = Math.max(0, (idx === -1 ? EVENTS.length : idx) - 3);
    return EVENTS.slice(start, start + 10);
  }, [simYear]);

  return (
    <div
      data-ui-panel="sim-speed"
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 4,
        pointerEvents: 'auto',
        fontFamily: "'JetBrains Mono', 'Outfit', monospace",
      }}
    >
      {/* ── Date ── */}
      <div style={{
        fontSize: 20,
        fontWeight: 700,
        letterSpacing: '0.1em',
        color: realMode ? 'rgba(64, 224, 128, 0.9)' : '#f0f0f5',
        transition: 'color 0.5s',
        textShadow: '0 2px 12px rgba(0,0,0,0.6)',
        display: 'flex',
        alignItems: 'baseline',
        gap: 12,
      }}>
        <span>{dateStr}</span>
        {realMode && (
          <span style={{ fontSize: 14, color: 'rgba(255,255,255,0.3)' }}>
            {clockStr}
          </span>
        )}
      </div>

      {/* ── Controls bar ── */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: 0,
        background: 'radial-gradient(ellipse at 50% 50%, rgba(8,12,20,0.6) 0%, transparent 100%)',
        backdropFilter: 'blur(8px)',
        WebkitBackdropFilter: 'blur(8px)',
        padding: '2px 6px',
        borderRadius: 4,
      }}>
        {/* LIVE toggle */}
        <button
          onClick={toggleRealTime}
          style={ctrlBtn(realMode, 'rgba(64, 224, 128, 0.9)')}
          onMouseEnter={(e) => { if (!realMode) e.currentTarget.style.color = 'rgba(255,255,255,0.7)'; }}
          onMouseLeave={(e) => { if (!realMode) e.currentTarget.style.color = 'rgba(255,255,255,0.45)'; }}
        >
          {realMode ? '\u25C9 LIVE' : '\u25CB LIVE'}
        </button>

        {/* Speed controls (normal mode only) */}
        {!realMode && (
          <>
            <Dot />
            {SPEEDS.map((s) => (
              <button
                key={s.value}
                onClick={() => updateSpeed(s.value)}
                style={ctrlBtn(speed === s.value)}
                onMouseEnter={(e) => { if (speed !== s.value) e.currentTarget.style.color = 'rgba(255,255,255,0.7)'; }}
                onMouseLeave={(e) => { if (speed !== s.value) e.currentTarget.style.color = 'rgba(255,255,255,0.45)'; }}
              >
                {s.label}
              </button>
            ))}
          </>
        )}

        {/* ДНЕС (normal mode) */}
        {!realMode && (
          <>
            <Dot />
            <button
              onClick={jumpToToday}
              style={ctrlBtn(false)}
              onMouseEnter={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,0.7)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,0.45)'; }}
            >
              ДНЕС
            </button>
          </>
        )}

        {/* СЪБИТИЯ toggle */}
        <Dot />
        <button
          onClick={() => setShowEvents((v) => !v)}
          style={ctrlBtn(showEvents)}
          onMouseEnter={(e) => { if (!showEvents) e.currentTarget.style.color = 'rgba(255,255,255,0.7)'; }}
          onMouseLeave={(e) => { if (!showEvents) e.currentTarget.style.color = 'rgba(255,255,255,0.45)'; }}
        >
          СЪБИТИЯ {showEvents ? '\u25B4' : '\u25BE'}
        </button>
      </div>

      {/* ── Events panel ── */}
      {showEvents && (
        <div
          className="glass glass-glow hud-animate-in"
          style={{
            width: 380,
            maxHeight: 260,
            overflowY: 'auto',
            padding: '10px 8px',
            display: 'flex',
            flexDirection: 'column',
            gap: 2,
            marginTop: 4,
          }}
        >
          <div className="hud-label" style={{ padding: '2px 10px 8px' }}>
            КОСМИЧЕСКИ МИСИИ
          </div>
          {nearEvents.map((ev) => {
            const isCurrent = ev.year === simYear;
            const isPast = ev.year < simYear;
            return (
              <button
                key={ev.id}
                onClick={() => handleEventClick(ev)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  padding: '7px 10px',
                  textAlign: 'left',
                  width: '100%',
                  opacity: isPast ? 0.4 : 1,
                  background: isCurrent ? 'rgba(100, 180, 255, 0.08)' : 'transparent',
                  border: 'none',
                  borderLeft: isCurrent ? '2px solid rgba(100, 180, 255, 0.5)' : '2px solid transparent',
                  borderRadius: 3,
                  fontFamily: 'inherit',
                  cursor: 'pointer',
                  transition: 'background 0.15s',
                  color: 'inherit',
                }}
                onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.05)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = isCurrent ? 'rgba(100, 180, 255, 0.08)' : 'transparent'; }}
              >
                <span style={{
                  fontSize: 12,
                  fontWeight: 700,
                  minWidth: 38,
                  color: ev.status === 'active' ? 'rgba(74, 222, 128, 0.8)'
                    : ev.status === 'planned' ? 'rgba(100, 180, 255, 0.8)'
                    : 'rgba(255,255,255,0.4)',
                }}>
                  {ev.dateStr}
                </span>
                <span style={{
                  fontSize: 13,
                  color: isCurrent ? '#f0f0f5' : 'rgba(255,255,255,0.7)',
                  flex: 1,
                }}>
                  {ev.nameBg}
                </span>
                <span style={{
                  fontSize: 10,
                  color: 'rgba(255,255,255,0.25)',
                  letterSpacing: '0.06em',
                }}>
                  {ev.agency}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Tiny dot separator */
function Dot() {
  return <span style={{ color: 'rgba(255,255,255,0.12)', fontSize: 8, padding: '0 2px' }}>{'\u00B7'}</span>;
}
