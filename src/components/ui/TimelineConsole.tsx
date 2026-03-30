import { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import {
  getSimSpeed, setSimSpeed, getSimDate, isLiveMode, isTransitioning,
  enterLiveMode, enterSimMode, jumpToDate, jumpToToday, pause, unpause,
  getEffectiveDaysPerSec, formatAdaptiveDate,
} from '../../core/simTime';
import { usePanelStore } from '../../stores/usePanelStore';
import { MISSIONS, type Mission } from './MissionsContent';

// ── Helpers ──

const MONTHS = ['ЯНУ','ФЕВ','МАР','АПР','МАЙ','ЮНИ','ЮЛИ','АВГ','СЕП','ОКТ','НОЕ','ДЕК'] as const;
const DAYS_LABEL = ['пн','вт','ср','чт','пт','сб','нд'] as const;

function fmtClock(d: Date) { return `${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`; }
function monthDays(y: number, m: number) { return new Date(y, m + 1, 0).getDate(); }
function monthStart(y: number, m: number) { const d = new Date(y, m, 1).getDay(); return d === 0 ? 6 : d - 1; }

// Speed presets: play controls (both modes)
const PLAY_CONTROLS = [
  { v: 'rev' as const,   l: '\u25C0\u25C0' },
  { v: 'pause' as const, l: '\u23F8' },
  { v: 'play' as const,  l: '\u25B6' },
  { v: 'fast' as const,  l: '\u25B6\u25B6' },
  { v: 'turbo' as const, l: '\u25B6\u25B6\u25B6' },
] as const;

// Speed values per mode
const SIM_SPEEDS = { rev: -5, pause: 0, play: 1, fast: 5, turbo: 20 };
const LIVE_SPEEDS = { rev: -100, pause: 0, play: 1, fast: 100, turbo: 1000 };

const ALL_EVENTS = [...MISSIONS].sort((a, b) => a.year - b.year);
const MISSION_RGB: [number, number, number] = [74, 222, 128];

// ── Component ──

export function TimelineConsole() {
  const [open, setOpen] = useState(false);
  const [live, setLive] = useState(false);
  const [speed, setLocalSpeed] = useState(1);
  const [dateStr, setDateStr] = useState('');
  const [clockStr, setClockStr] = useState('');
  const [simYear, setSimYear] = useState(2026);
  const [calYear, setCalYear] = useState(() => new Date().getFullYear());
  const [calMonth, setCalMonth] = useState(() => new Date().getMonth());
  const [calSelectedDay, setCalSelectedDay] = useState(0);
  const rafRef = useRef(0);

  // Toggle panel
  const toggle = useCallback(() => {
    setOpen(prev => {
      if (!prev) {
        // Opening: sync calendar to current sim date
        const d = getSimDate();
        setCalYear(d.getFullYear());
        setCalMonth(d.getMonth());
        setCalSelectedDay(d.getDate());
      }
      return !prev;
    });
  }, []);

  // Mode switches
  const switchToLive = useCallback(() => {
    enterLiveMode();
    setLive(true);
  }, []);

  const switchToSim = useCallback(() => {
    enterSimMode();
    setLive(false);
  }, []);

  // Play control click
  const clickPlay = useCallback((key: 'rev' | 'pause' | 'play' | 'fast' | 'turbo') => {
    const speeds = isLiveMode() ? LIVE_SPEEDS : SIM_SPEEDS;
    const v = speeds[key];
    if (key === 'pause') {
      pause();
    } else {
      unpause();
      setSimSpeed(v);
    }
    setLocalSpeed(v);
  }, []);

  // Active play button
  function activePlay(spd: number): 'rev' | 'pause' | 'play' | 'fast' | 'turbo' {
    if (spd === 0) return 'pause';
    const speeds = isLiveMode() ? LIVE_SPEEDS : SIM_SPEEDS;
    if (spd === speeds.rev) return 'rev';
    if (spd === speeds.turbo) return 'turbo';
    if (spd === speeds.fast) return 'fast';
    if (spd < 0) return 'rev';
    return 'play';
  }

  // Calendar day click (LIVE only)
  const clickDay = useCallback((day: number) => {
    if (!isLiveMode()) return;
    jumpToDate(new Date(Date.UTC(calYear, calMonth, day)));
    setCalSelectedDay(day);
  }, [calYear, calMonth]);

  // Event click
  const clickEvent = useCallback((m: Mission) => {
    if (isLiveMode()) {
      // LIVE: jump to date + open Codex
      jumpToDate(new Date(Date.UTC(m.year, 0, 1)));
      setCalYear(m.year);
      setCalMonth(0);
      setCalSelectedDay(1);
    }
    // Both modes: open Codex
    usePanelStore.getState().selectObject({ label: m.nameBg, type: 'mission', rgb: MISSION_RGB });
  }, []);

  // Today button (LIVE only)
  const clickToday = useCallback(() => {
    jumpToToday();
    const n = new Date();
    setCalYear(n.getFullYear());
    setCalMonth(n.getMonth());
    setCalSelectedDay(n.getDate());
  }, []);

  // Sync display
  useEffect(() => {
    let f = 0;
    const tick = () => {
      f++;
      if (f % 4 === 0) {
        const d = getSimDate();
        const dps = getEffectiveDaysPerSec();
        setDateStr(formatAdaptiveDate(d, dps));
        setClockStr(fmtClock(d));
        setSimYear(d.getFullYear());
        setLive(isLiveMode());
        setLocalSpeed(getSimSpeed());
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, []);

  // Calendar grid
  const calCells = useMemo(() => {
    const total = monthDays(calYear, calMonth);
    const off = monthStart(calYear, calMonth);
    const c: (number | null)[] = [];
    for (let i = 0; i < off; i++) c.push(null);
    for (let d = 1; d <= total; d++) c.push(d);
    return c;
  }, [calYear, calMonth]);

  // Events near simYear
  const nearEvents = useMemo(() => {
    const idx = ALL_EVENTS.findIndex(e => e.year >= simYear);
    const s = Math.max(0, (idx === -1 ? ALL_EVENTS.length : idx) - 3);
    return ALL_EVENTS.slice(s, s + 12);
  }, [simYear]);

  const today = new Date();
  const current = activePlay(speed);
  const calDisabled = !live;

  return (
    <>
      {/* Toggle tab */}
      <button
        onClick={toggle}
        style={{
          position: 'fixed', bottom: open ? 220 : 0, left: '50%', transform: 'translateX(-50%)',
          width: 80, height: 26, zIndex: 46,
          background: 'rgba(10, 8, 4, 0.7)', backdropFilter: 'blur(16px)',
          border: `2px solid ${open ? 'rgba(232, 168, 64, 0.5)' : 'rgba(232, 168, 64, 0.35)'}`, borderBottom: 'none',
          borderRadius: '8px 8px 0 0', cursor: 'pointer',
          color: open ? '#e8a840' : 'rgba(232, 168, 64, 0.7)',
          fontSize: 11, display: 'flex', alignItems: 'center', justifyContent: 'center',
          transition: 'bottom 0.4s cubic-bezier(0.4,0,0.15,1), color 0.2s, box-shadow 0.2s',
          fontFamily: "'JetBrains Mono', monospace",
          boxShadow: `0 0 10px rgba(232, 168, 64, 0.15), 0 0 25px rgba(232, 168, 64, 0.06)`,
        }}
      >
        {open ? '\u25BC' : '\u25B2'}
      </button>

      {/* Panel */}
      <div style={{
        position: 'fixed', bottom: 0, left: '50%',
        transform: `translateX(-50%) translateY(${open ? '0' : '100%'})`,
        opacity: open ? 1 : 0,
        transition: 'transform 0.4s cubic-bezier(0.4,0,0.15,1), opacity 0.3s ease',
        pointerEvents: open ? 'auto' : 'none',
        width: 'min(960px, 92vw)', height: 240, zIndex: 45,
        background: 'rgba(10,12,18,0.85)', backdropFilter: 'blur(28px) saturate(1.4)',
        border: '1px solid rgba(255,255,255,0.07)', borderBottom: 'none',
        borderRadius: '10px 10px 0 0',
        boxShadow: '0 -4px 40px rgba(0,0,0,0.5)',
        display: 'flex', color: '#e8e8ed',
        fontFamily: "'JetBrains Mono', 'Outfit', monospace",
      }}>

        {/* ═══ LEFT: Calendar ═══ */}
        <div style={{
          width: 210, padding: '14px 16px', display: 'flex', flexDirection: 'column',
          borderRight: '1px solid rgba(255,255,255,0.06)',
          opacity: calDisabled ? 0.35 : 1,
          pointerEvents: calDisabled ? 'none' : 'auto',
          transition: 'opacity 0.3s',
        }}>
          {/* Year */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, marginBottom: 4 }}>
            <CalNav onClick={() => setCalYear(y => y - 10)}>{'\u00AB'}</CalNav>
            <CalNav onClick={() => setCalYear(y => y - 1)}>{'\u2039'}</CalNav>
            <span style={{ fontSize: 15, fontWeight: 700, letterSpacing: '0.1em', color: 'rgba(255,255,255,0.75)', minWidth: 50, textAlign: 'center' }}>
              {calYear}
            </span>
            <CalNav onClick={() => setCalYear(y => y + 1)}>{'\u203A'}</CalNav>
            <CalNav onClick={() => setCalYear(y => y + 10)}>{'\u00BB'}</CalNav>
          </div>
          {/* Month */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
            <CalNav onClick={() => { if (calMonth === 0) { setCalMonth(11); setCalYear(y => y-1); } else setCalMonth(m => m-1); }} size={13}>{'\u25C0'}</CalNav>
            <span style={{ fontSize: 12, fontWeight: 600, letterSpacing: '0.08em', color: 'rgba(255,255,255,0.5)' }}>
              {MONTHS[calMonth]}
            </span>
            <CalNav onClick={() => { if (calMonth === 11) { setCalMonth(0); setCalYear(y => y+1); } else setCalMonth(m => m+1); }} size={13}>{'\u25B6'}</CalNav>
          </div>
          {/* Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 1, textAlign: 'center' }}>
            {DAYS_LABEL.map(d => <span key={d} style={{ fontSize: 9, color: 'rgba(255,255,255,0.2)', padding: '2px 0', textTransform: 'uppercase' }}>{d}</span>)}
            {calCells.map((day, i) => day === null
              ? <span key={`e${i}`} />
              : <button key={day} onClick={() => clickDay(day)} style={{
                  fontSize: 11, padding: '3px 0', borderRadius: 2, background: 'none', border: 'none',
                  fontFamily: "'JetBrains Mono', monospace",
                  cursor: calDisabled ? 'default' : 'pointer',
                  color: (day === today.getDate() && calMonth === today.getMonth() && calYear === today.getFullYear())
                    ? 'rgba(100,210,255,0.9)' : 'rgba(255,255,255,0.45)',
                  fontWeight: (day === calSelectedDay && calMonth === calMonth) ? 700 : 400,
                  backgroundColor: (day === calSelectedDay) ? 'rgba(100,210,255,0.12)' : 'transparent',
                }}>{day}</button>
            )}
          </div>
          {/* Today button */}
          {live && (
            <button onClick={clickToday} style={{
              marginTop: 8, background: 'none', border: '1px solid rgba(255,255,255,0.08)',
              color: 'rgba(255,255,255,0.5)', fontSize: 10, padding: '4px 0', borderRadius: 3,
              cursor: 'pointer', fontFamily: 'inherit', letterSpacing: '0.06em', textTransform: 'uppercase',
              transition: 'all 0.15s', width: '100%',
            }}>СЕГА</button>
          )}
        </div>

        {/* ═══ CENTER: Date + Controls ═══ */}
        <div style={{ flex: 1, padding: 16, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12 }}>
          {/* Date display — adaptive precision */}
          <div style={{
            fontSize: 24, fontWeight: 700, letterSpacing: '0.12em',
            color: live ? 'rgba(64,224,128,0.9)' : '#ffffff',
            textShadow: '0 0 20px rgba(100,210,255,0.12), 0 2px 12px rgba(0,0,0,0.5)',
            transition: 'color 0.4s',
          }}>
            {isTransitioning() ? '\u2192 ...'
              : live ? dateStr
              : `${speed === 0 ? 'ПАУЗА' : `${speed}\u00D7`}`}
          </div>
          {live && speed === 0 && !isTransitioning() && (
            <span style={{ fontSize: 12, color: 'rgba(255,255,255,0.25)', letterSpacing: '0.06em', marginTop: -6 }}>{clockStr}</span>
          )}

          {/* Play controls — always visible, both modes */}
          <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
            {PLAY_CONTROLS.map(c => (
              <button key={c.v} onClick={() => clickPlay(c.v)} style={{
                background: current === c.v ? (live ? 'rgba(64,224,128,0.08)' : 'rgba(100,210,255,0.08)') : 'rgba(255,255,255,0.04)',
                border: current === c.v ? `1px solid ${live ? 'rgba(64,224,128,0.25)' : 'rgba(100,210,255,0.25)'}` : '1px solid rgba(255,255,255,0.06)',
                color: current === c.v ? (live ? 'rgba(64,224,128,0.95)' : 'rgba(100,210,255,0.95)') : 'rgba(255,255,255,0.5)',
                fontWeight: current === c.v ? 700 : 500,
                fontSize: 15, padding: '8px 14px', borderRadius: 4, cursor: 'pointer',
                fontFamily: "'JetBrains Mono', monospace", transition: 'all 0.15s',
              }}>{c.l}</button>
            ))}
          </div>

          {/* Mode switch — СИМУЛАЦИЯ / LIVE */}
          <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
            <button onClick={switchToSim} style={{
              fontSize: 12, cursor: 'pointer', padding: '6px 16px', borderRadius: 4,
              fontFamily: "'JetBrains Mono', monospace", letterSpacing: '0.05em',
              fontWeight: !live ? 700 : 500,
              color: !live ? 'rgba(100,210,255,0.95)' : 'rgba(255,255,255,0.4)',
              background: !live ? 'rgba(100,210,255,0.08)' : 'rgba(255,255,255,0.04)',
              border: !live ? '1px solid rgba(100,210,255,0.25)' : '1px solid rgba(255,255,255,0.06)',
              transition: 'all 0.2s',
            }}>СИМУЛАЦИЯ</button>
            <button onClick={switchToLive} style={{
              fontSize: 12, cursor: 'pointer', padding: '6px 16px', borderRadius: 4,
              fontFamily: "'JetBrains Mono', monospace", letterSpacing: '0.05em',
              fontWeight: live ? 700 : 500,
              color: live ? 'rgba(64,224,128,0.95)' : 'rgba(255,255,255,0.4)',
              background: live ? 'rgba(64,224,128,0.08)' : 'rgba(255,255,255,0.04)',
              border: live ? '1px solid rgba(64,224,128,0.25)' : '1px solid rgba(255,255,255,0.06)',
              textShadow: live ? '0 0 12px rgba(64,224,128,0.3)' : 'none',
              transition: 'all 0.2s',
            }}>LIVE</button>
          </div>
        </div>

        {/* ═══ RIGHT: Events ═══ */}
        <div style={{ width: 260, padding: '12px 8px 12px 16px', display: 'flex', flexDirection: 'column', borderLeft: '1px solid rgba(255,255,255,0.06)' }}>
          <div style={{ fontSize: 11, fontWeight: 500, letterSpacing: '0.04em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.5)', marginBottom: 8, paddingLeft: 8 }}>
            КОСМИЧЕСКИ МИСИИ
          </div>
          <div className="hud-scroll" style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 1 }}>
            {nearEvents.map(ev => {
              const cur = ev.year === simYear;
              const past = ev.year < simYear;
              return (
                <button key={ev.id} onClick={() => clickEvent(ev)} style={{
                  display: 'flex', alignItems: 'center', gap: 10, padding: '6px 8px',
                  textAlign: 'left', width: '100%', opacity: past ? 0.35 : 1,
                  background: cur ? 'rgba(100,180,255,0.06)' : 'transparent',
                  border: 'none', borderLeft: cur ? '2px solid rgba(100,180,255,0.4)' : '2px solid transparent',
                  borderRadius: 2, cursor: 'pointer', color: 'inherit',
                  fontFamily: "'JetBrains Mono', 'Outfit', monospace", transition: 'background 0.15s',
                }}>
                  <span style={{
                    fontSize: 11, fontWeight: 700, minWidth: 36,
                    color: ev.status === 'active' ? 'rgba(74,222,128,0.8)' : ev.status === 'planned' ? 'rgba(100,180,255,0.8)' : 'rgba(255,255,255,0.35)',
                  }}>{ev.year}</span>
                  <span style={{ fontSize: 12, color: cur ? '#f0f0f5' : 'rgba(255,255,255,0.7)', flex: 1 }}>{ev.nameBg}</span>
                  <span style={{ fontSize: 9, color: 'rgba(255,255,255,0.2)', letterSpacing: '0.06em' }}>{ev.agency}</span>
                </button>
              );
            })}
          </div>
        </div>

      </div>
    </>
  );
}

/** Calendar navigation button */
function CalNav({ onClick, children, size = 11 }: { onClick: () => void; children: React.ReactNode; size?: number }) {
  return (
    <button onClick={onClick} style={{
      background: 'none', border: 'none', color: 'rgba(255,255,255,0.3)',
      fontSize: size, cursor: 'pointer', padding: '2px 5px', transition: 'color 0.15s',
    }}>{children}</button>
  );
}
