import { useState, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { GalaxyMenuCanvas } from './GalaxyMenuCanvas';
import { hasSavedSession } from '../../core/saveState';
import { isMusicEnabled, setMusicEnabled, getUserSettings, setSetting } from '../../core/userSettings';
import { getGraphicsOverride, setGraphicsOverride, getDetectedTier, getHardwareInfo } from '../../core/gpuTier';

/* ── Twinkling stars data ── */
const STARS = [
  { top: '5%', left: '8%', anim: 1, delay: 0, size: 3, glow: true },
  { top: '12%', left: '72%', anim: 2, delay: 1.2, size: 3, glow: true },
  { top: '8%', left: '45%', anim: 3, delay: 0.5, size: 2, glow: false },
  { top: '22%', left: '15%', anim: 2, delay: 2.1, size: 3, glow: true },
  { top: '18%', left: '88%', anim: 1, delay: 0.8, size: 2, glow: false },
  { top: '35%', left: '5%', anim: 3, delay: 3.2, size: 3, glow: true },
  { top: '78%', left: '12%', anim: 1, delay: 1.5, size: 2, glow: false },
  { top: '85%', left: '82%', anim: 2, delay: 0.3, size: 3, glow: true },
  { top: '72%', left: '92%', anim: 3, delay: 2.8, size: 2, glow: false },
  { top: '92%', left: '35%', anim: 1, delay: 4.0, size: 3, glow: true },
  { top: '45%', left: '95%', anim: 2, delay: 1.8, size: 2, glow: false },
  { top: '3%', left: '30%', anim: 3, delay: 3.5, size: 2, glow: false },
  { top: '60%', left: '3%', anim: 1, delay: 0.6, size: 3, glow: true },
  { top: '88%', left: '60%', anim: 2, delay: 2.4, size: 2, glow: false },
  { top: '15%', left: '58%', anim: 1, delay: 1.0, size: 2, glow: false },
];

const TWINKLE_DURATIONS = [4.2, 5.8, 6.1, 7.3, 5.0, 4.7];

interface LandingAudioAPI {
  fadeOut?: () => void;
  gainNode?: { gain: { value: number } };
}

function getLandingAudio(): LandingAudioAPI | null {
  return (window as unknown as Record<string, unknown>).__landingAudio as LandingAudioAPI | null;
}

interface LandingPageProps {
  onEnter: () => void;
  onContinue: () => void;
  /** Called immediately on "Продължи" click, BEFORE fade — pre-positions camera */
  onContinueStart?: () => void;
  onShowHelp: () => void;
  sceneReady: boolean;
}

export function LandingPage({ onEnter, onContinue, onContinueStart, onShowHelp, sceneReady }: LandingPageProps) {
  const [exiting, setExiting] = useState(false);
  const [showReady, setShowReady] = useState(false);
  const [muted, setMuted] = useState(false);
  const [showAbout, setShowAbout] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [musicOn, setMusicOn] = useState(isMusicEnabled);
  const [gfxOverride, setGfxOverride] = useState<number | null>(getGraphicsOverride);
  const starsRef = useRef<HTMLDivElement>(null);
  const mouseRef = useRef({ x: 0, y: 0, cx: 0, cy: 0 });
  const exitModeRef = useRef<'new' | 'continue'>('new');

  const hasSave = hasSavedSession();

  useEffect(() => {
    if (!sceneReady) return;
    const t = setTimeout(() => setShowReady(true), 300);
    return () => clearTimeout(t);
  }, [sceneReady]);

  const fadeOutAndExit = useCallback((mode: 'new' | 'continue') => {
    if (!showReady || exiting) return;
    exitModeRef.current = mode;
    if (mode === 'continue' && onContinueStart) onContinueStart();
    setExiting(true);
  }, [showReady, exiting, onContinueStart]);

  const handleEnter = useCallback(() => fadeOutAndExit('new'), [fadeOutAndExit]);
  const handleContinue = useCallback(() => fadeOutAndExit('continue'), [fadeOutAndExit]);

  const handleExitComplete = useCallback(() => {
    if (exitModeRef.current === 'continue') {
      onContinue();
    } else {
      onEnter();
    }
  }, [onEnter, onContinue]);

  // Mute toggle
  const toggleMute = useCallback(() => {
    const audio = getLandingAudio();
    if (!audio?.gainNode) return;
    setMuted(prev => {
      const next = !prev;
      audio.gainNode!.gain.value = next ? 0 : 0.4;
      return next;
    });
  }, []);

  // Keyboard: Enter/Space
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (showAbout || showSettings) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        e.stopPropagation();
        // Enter continues if save exists, otherwise starts new
        if (hasSave) handleContinue();
        else handleEnter();
      }
    };
    window.addEventListener('keydown', handler, { capture: true });
    return () => window.removeEventListener('keydown', handler, { capture: true });
  }, [handleEnter, handleContinue, hasSave, showAbout, showSettings]);

  // Mouse parallax for stars
  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      mouseRef.current.x = (e.clientX / window.innerWidth - 0.5) * 2;
      mouseRef.current.y = (e.clientY / window.innerHeight - 0.5) * 2;
    };
    window.addEventListener('mousemove', onMove);

    let raf = 0;
    const tick = () => {
      const m = mouseRef.current;
      m.cx += (m.x - m.cx) * 0.03;
      m.cy += (m.y - m.cy) * 0.03;
      const container = starsRef.current;
      if (container) {
        const stars = container.children;
        for (let i = 0; i < stars.length; i++) {
          const depth = 0.5 + (i % 3) * 0.3;
          const el = stars[i] as HTMLElement;
          el.style.transform = `translate(${-m.cx * 12 * depth}px, ${-m.cy * 12 * depth}px)`;
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      window.removeEventListener('mousemove', onMove);
      cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <AnimatePresence onExitComplete={handleExitComplete}>
      {!exiting && (
        <motion.div
          className="landing-fullscreen"
          initial={{ opacity: 1 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.8, ease: [0.4, 0, 0.2, 1] }}
        >
          {/* Radial gradient base */}
          <div style={{
            position: 'absolute', inset: 0,
            background: 'radial-gradient(ellipse at 55% 50%, rgba(18,16,22,1) 0%, rgba(6,5,8,1) 40%, #000 75%)',
          }} />

          {/* Galaxy shader — own WebGL context, R3F not mounted yet */}
          <GalaxyMenuCanvas />

          {/* Twinkling stars with parallax */}
          <div ref={starsRef} style={{ position: 'absolute', inset: 0, zIndex: 5, pointerEvents: 'none' }}>
            {STARS.map((s, i) => (
              <div
                key={i}
                style={{
                  position: 'absolute',
                  top: s.top,
                  left: s.left,
                  width: s.size,
                  height: s.size,
                  borderRadius: '50%',
                  background: 'radial-gradient(circle, rgba(255,255,255,0.9) 0%, rgba(255,255,255,0) 70%)',
                  boxShadow: s.glow ? '0 0 3px #fff' : 'none',
                  animation: `landing-twinkle${s.anim} ${TWINKLE_DURATIONS[i % TWINKLE_DURATIONS.length]}s ease-in-out infinite ${s.delay}s`,
                }}
              />
            ))}
          </div>

          {/* Menu UI — bottom left */}
          <div style={{
            position: 'absolute', inset: 0, zIndex: 10,
            display: 'flex', flexDirection: 'column', justifyContent: 'flex-end',
            padding: '0 0 80px 60px', pointerEvents: 'none',
          }}>
            <motion.h1
              className="landing-title"
              initial={{ opacity: 0, y: 30, filter: 'blur(10px)' }}
              animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
              transition={{ delay: 1.8, duration: 1.2, ease: [0.16, 1, 0.3, 1] }}
              style={{ lineHeight: 1.1, marginBottom: 4 }}
            >
              <span className="landing-title-line">ГАЛАКТИЧЕСКИ</span>
              <span className="landing-title-line landing-title-accent">НАВИГАТОР</span>
            </motion.h1>

            <motion.p
              className="landing-subtitle"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 2.5, duration: 0.8 }}
              style={{ marginBottom: 36 }}
            >
              Интерактивен атлас на Вселената
            </motion.p>

            {/* Menu items */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 3.0, duration: 0.7 }}
              style={{ display: 'flex', flexDirection: 'column', gap: 0, pointerEvents: 'auto' }}
            >
              {/* Continue — top position, primary when save exists */}
              {hasSave && (
                <button
                  className="landing-menu-item landing-menu-primary"
                  onClick={handleContinue}
                  disabled={!showReady}
                >
                  {showReady ? 'Продължи' : 'Зареждане…'}
                </button>
              )}

              <button
                className={`landing-menu-item ${hasSave ? '' : 'landing-menu-primary'}`}
                onClick={handleEnter}
                disabled={!showReady}
              >
                {showReady ? 'Ново изследване' : 'Зареждане…'}
              </button>

              <button
                className="landing-menu-item"
                onClick={onShowHelp}
              >
                Управление
              </button>

              <button
                className="landing-menu-item"
                onClick={() => setShowSettings(true)}
              >
                Настройки
              </button>

              <button
                className="landing-menu-item"
                onClick={() => setShowAbout(true)}
              >
                За проекта
              </button>
            </motion.div>
          </div>

          {/* Bottom right — mute + facebook */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 3.5, duration: 0.5 }}
            style={{
              position: 'absolute', bottom: 40, right: 40, zIndex: 20,
              display: 'flex', gap: 8, alignItems: 'center',
            }}
          >
            <a
              href="https://www.facebook.com/svetlinkiMA"
              target="_blank"
              rel="noopener noreferrer"
              style={{
                background: 'none', border: '1px solid rgba(255,255,255,0.12)',
                borderRadius: 8, padding: '8px 12px',
                color: 'rgba(255,255,255,0.5)', cursor: 'pointer',
                backdropFilter: 'blur(8px)',
                transition: 'color 0.2s, border-color 0.2s',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                textDecoration: 'none',
              }}
              title="Светлинки във Facebook"
              onMouseEnter={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,0.8)'; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.25)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,0.5)'; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.12)'; }}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
              </svg>
            </a>
            <button
              onClick={toggleMute}
              style={{
                background: 'none', border: '1px solid rgba(255,255,255,0.12)',
                borderRadius: 8, padding: '8px 12px',
                color: 'rgba(255,255,255,0.5)', cursor: 'pointer',
                fontFamily: "'Outfit', system-ui, sans-serif",
                fontSize: 18, lineHeight: 1,
                backdropFilter: 'blur(8px)',
                transition: 'color 0.2s, border-color 0.2s',
              }}
              title={muted ? 'Включи звука' : 'Изключи звука'}
            >
              {muted ? '🔇' : '🔊'}
            </button>
          </motion.div>

          {/* Settings modal — white glass, galaxy visible through */}
          <AnimatePresence>
            {showSettings && (() => {
              const hw = getHardwareInfo();
              const toggleMusic = () => {
                const val = !musicOn;
                setMusicOn(val);
                setMusicEnabled(val);
                const audio = getLandingAudio();
                if (audio?.gainNode) audio.gainNode.gain.value = val ? 0.4 : 0;
                if (!val) setMuted(true); else setMuted(false);
              };
              const toggleStyle = (on: boolean) => ({
                width: 38, height: 20, borderRadius: 10, position: 'relative' as const,
                background: on ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.15)',
                border: `1px solid ${on ? 'rgba(255,255,255,0.5)' : 'rgba(255,255,255,0.15)'}`,
                transition: 'all 0.3s ease',
                boxShadow: on ? '0 0 10px rgba(255,255,255,0.1)' : 'none',
              });
              const knobStyle = (on: boolean) => ({
                width: 14, height: 14, borderRadius: 7,
                background: on ? '#fff' : 'rgba(255,255,255,0.35)',
                position: 'absolute' as const, top: 2, left: on ? 20 : 2,
                transition: 'all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)',
                boxShadow: on ? '0 0 6px rgba(255,255,255,0.4)' : 'none',
              });
              const presets = [
                { value: null, label: 'АВТО', badge: `НИВО ${getDetectedTier()}` },
                { value: 1, label: 'НИСКО', badge: null },
                { value: 2, label: 'СРЕДНО', badge: null },
                { value: 3, label: 'ВИСОКО', badge: null },
              ] as const;
              return (
              <motion.div
                className="help-overlay-backdrop"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.25 }}
                onClick={() => setShowSettings(false)}
              >
                <motion.div
                  className="help-overlay-panel glass glass-glow"
                  initial={{ opacity: 0, y: 24, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 16, scale: 0.98 }}
                  transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                  onClick={e => e.stopPropagation()}
                  style={{ maxWidth: 520 }}
                >
                  {/* Header */}
                  <div className="help-header">
                    <span style={{ fontSize: 13, fontWeight: 700, letterSpacing: '0.08em', color: 'rgba(255,255,255,0.85)' }}>
                      НАСТРОЙКИ
                    </span>
                    <button className="help-close" onClick={() => setShowSettings(false)} title="Затвори (ESC)">
                      ✕
                    </button>
                  </div>

                  {/* GPU info card */}
                  <div style={{ margin: '20px 32px 0', padding: '16px 20px', borderRadius: 8, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.06)' }}>
                    <div style={{ fontSize: 10, fontWeight: 600, letterSpacing: '0.15em', color: 'rgba(255,255,255,0.3)', marginBottom: 10 }}>ХАРДУЕР</div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px 24px' }}>
                      <div>
                        <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.3)', letterSpacing: '0.05em' }}>GPU</div>
                        <div style={{ fontSize: 13, fontWeight: 500, color: 'rgba(255,255,255,0.8)', marginTop: 2 }}>{hw.gpu}</div>
                      </div>
                      <div>
                        <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.3)', letterSpacing: '0.05em' }}>ПРЕПОРЪКА</div>
                        <div style={{ fontSize: 13, fontWeight: 600, color: '#fac329', marginTop: 2 }}>{hw.tierLabel}</div>
                      </div>
                      <div>
                        <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.3)', letterSpacing: '0.05em' }}>ДИСПЛЕЙ</div>
                        <div style={{ fontSize: 13, fontWeight: 500, color: 'rgba(255,255,255,0.8)', marginTop: 2 }}>{hw.resolution} @{hw.dpr}x</div>
                      </div>
                      <div>
                        <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.3)', letterSpacing: '0.05em' }}>СИСТЕМА</div>
                        <div style={{ fontSize: 13, fontWeight: 500, color: 'rgba(255,255,255,0.8)', marginTop: 2 }}>{hw.ram ? `${hw.ram} GB RAM` : '—'}{hw.cores ? ` · ${hw.cores} ядра` : ''}</div>
                      </div>
                    </div>
                  </div>

                  {/* Disclaimer */}
                  <div style={{ margin: '10px 32px 0', fontSize: 10, lineHeight: 1.5, color: 'rgba(255,255,255,0.2)' }}>
                    Стойностите за RAM са приблизителни — браузърите ограничават достъпа до хардуерна информация.
                  </div>

                  {/* Divider */}
                  <div style={{ margin: '20px 32px 0', height: 1, background: 'rgba(255,255,255,0.06)' }} />

                  {/* ── Graphics ── */}
                  <div style={{ padding: '20px 32px 0' }}>
                    <div style={{ fontSize: 10, fontWeight: 600, letterSpacing: '0.15em', color: 'rgba(255,255,255,0.3)', marginBottom: 14 }}>КАЧЕСТВО</div>

                    {/* Preset row */}
                    <div style={{ display: 'flex', gap: 6, marginBottom: 16 }}>
                      {presets.map(opt => {
                        const sel = gfxOverride === opt.value;
                        return (
                          <button
                            key={String(opt.value)}
                            onClick={() => { setGfxOverride(opt.value); setGraphicsOverride(opt.value); }}
                            style={{
                              flex: 1, padding: '10px 0', borderRadius: 6, cursor: 'pointer',
                              fontFamily: "'Outfit', system-ui, sans-serif",
                              fontSize: 11, fontWeight: 600, letterSpacing: '0.08em',
                              background: sel ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.03)',
                              border: `1px solid ${sel ? 'rgba(255,255,255,0.25)' : 'rgba(255,255,255,0.06)'}`,
                              color: sel ? '#fff' : 'rgba(255,255,255,0.4)',
                              transition: 'all 0.2s',
                              boxShadow: sel ? '0 0 16px rgba(255,255,255,0.05), inset 0 1px 0 rgba(255,255,255,0.1)' : 'none',
                              position: 'relative',
                            }}
                          >
                            {opt.label}
                            {opt.badge && sel && (
                              <span style={{ display: 'block', fontSize: 8, fontWeight: 500, color: '#fac329', marginTop: 2, letterSpacing: '0.1em' }}>
                                {opt.badge}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {/* Fine-grained toggles */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                      {([
                        { key: 'bloom' as const, label: 'Bloom', desc: 'Сияние около ярки обекти' },
                        { key: 'postProcessing' as const, label: 'Пост-обработка', desc: 'Визуални ефекти (bloom, цветова корекция)' },
                        { key: 'starLabels' as const, label: 'Имена на звезди', desc: 'Текстови етикети в галактиката' },
                        { key: 'constellationLines' as const, label: 'Съзвездия', desc: 'Линии между звездите' },
                      ]).map(item => {
                        const userS = getUserSettings();
                        const on = userS[item.key];
                        return (
                          <div
                            key={item.key}
                            onClick={() => setSetting(item.key, !on)}
                            style={{
                              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                              cursor: 'pointer', padding: '9px 16px', borderRadius: 6,
                              background: 'rgba(255,255,255,0.02)',
                              border: '1px solid rgba(255,255,255,0.04)',
                              transition: 'background 0.15s',
                            }}
                            onMouseEnter={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.05)'; }}
                            onMouseLeave={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.02)'; }}
                          >
                            <div>
                              <div style={{ fontSize: 13, fontWeight: 500, color: 'rgba(255,255,255,0.7)' }}>{item.label}</div>
                              <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.25)', marginTop: 1 }}>{item.desc}</div>
                            </div>
                            <div style={toggleStyle(on)}><div style={knobStyle(on)} /></div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Divider */}
                  <div style={{ margin: '20px 32px 0', height: 1, background: 'rgba(255,255,255,0.06)' }} />

                  {/* ── Audio ── */}
                  <div style={{ padding: '20px 32px' }}>
                    <div style={{ fontSize: 10, fontWeight: 600, letterSpacing: '0.15em', color: 'rgba(255,255,255,0.3)', marginBottom: 14 }}>АУДИО</div>

                    <div
                      onClick={toggleMusic}
                      style={{
                        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                        cursor: 'pointer', padding: '10px 16px', borderRadius: 6,
                        background: 'rgba(255,255,255,0.03)',
                        border: '1px solid rgba(255,255,255,0.06)',
                        transition: 'background 0.15s',
                      }}
                      onMouseEnter={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.06)'; }}
                      onMouseLeave={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.03)'; }}
                    >
                      <span style={{ fontSize: 13, fontWeight: 500, color: 'rgba(255,255,255,0.7)' }}>Музика</span>
                      <div style={toggleStyle(musicOn)}><div style={knobStyle(musicOn)} /></div>
                    </div>
                  </div>
                </motion.div>
              </motion.div>
              );
            })()}
          </AnimatePresence>

          {/* About modal */}
          <AnimatePresence>
            {showAbout && (
              <motion.div
                className="help-overlay-backdrop"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.25 }}
                onClick={() => setShowAbout(false)}
              >
                <motion.div
                  className="help-overlay-panel glass glass-glow"
                  initial={{ opacity: 0, y: 24, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 16, scale: 0.98 }}
                  transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                  onClick={e => e.stopPropagation()}
                  style={{ maxWidth: 560 }}
                >
                  {/* Header */}
                  <div className="help-header">
                    <h2 style={{
                      fontSize: 15, fontWeight: 700, color: 'rgba(255,255,255,0.85)',
                      margin: 0, letterSpacing: '0.08em',
                    }}>
                      ЗА ПРОЕКТА
                    </h2>
                    <button className="help-close" onClick={() => setShowAbout(false)} title="Затвори (ESC)">
                      ✕
                    </button>
                  </div>

                  <h3 style={{
                    fontSize: 16, fontWeight: 700, color: '#f0f2f8',
                    marginBottom: 4, letterSpacing: '0.04em',
                  }}>
                    ГАЛАКТИЧЕСКИ НАВИГАТОР
                  </h3>
                  <p style={{
                    fontSize: 11, color: 'rgba(255,255,255,0.3)',
                    letterSpacing: '0.12em', marginBottom: 20,
                  }}>
                    от Учебен център Светлинки
                  </p>

                  {/* What */}
                  <p style={{ fontSize: 14, lineHeight: 1.75, marginBottom: 14 }}>
                    Безплатен интерактивен 3D атлас на Вселената. От Млечния път
                    до повърхността на планетите: 120 000 реални звезди, 88 съзвездия,
                    8 планети с истински орбити и над 4 500 екзопланетни системи
                    по данни от NASA.
                  </p>

                  {/* Why */}
                  <h3 style={{
                    fontSize: 13, fontWeight: 600, color: '#3edae0',
                    letterSpacing: '0.08em', marginBottom: 8, marginTop: 20,
                  }}>
                    ЗАЩО
                  </h3>
                  <p style={{ fontSize: 13, lineHeight: 1.75, marginBottom: 14 }}>
                    В българските училища астрономията се учи от учебник и плоски
                    картинки. Децата заучават имена, но не усещат мащаба. Когато
                    ученикът сам лети до Юпитер и вижда колко е голям, урокът остава.
                  </p>

                  {/* For whom */}
                  <h3 style={{
                    fontSize: 13, fontWeight: 600, color: '#a78bfa',
                    letterSpacing: '0.08em', marginBottom: 8, marginTop: 20,
                  }}>
                    ЗА КОГО
                  </h3>
                  <p style={{ fontSize: 13, lineHeight: 1.75, marginBottom: 14 }}>
                    От първокласници до професори. Целият интерфейс е на български.
                  </p>

                  {/* Who */}
                  <h3 style={{
                    fontSize: 13, fontWeight: 600, color: '#e8a840',
                    letterSpacing: '0.08em', marginBottom: 8, marginTop: 20,
                  }}>
                    КОЙ
                  </h3>
                  <p style={{ fontSize: 13, lineHeight: 1.75, marginBottom: 14 }}>
                    <span style={{ color: '#e8a840' }}>Кристиан Тимневски</span>{' '}
                    няма нито ден формално обучение по програмиране. Целият код
                    е написан с помощта на AI (Claude), от архитектурата до
                    последния шейдър.
                  </p>
                  <p style={{ fontSize: 13, lineHeight: 1.75, marginBottom: 14 }}>
                    <span style={{ color: '#e8a840' }}>Деница Илчева</span>{' '}
                    е инструктор по ментална аритметика и човекът, заради който този
                    проект съществува. Заедно водят{' '}
                    <span style={{ color: '#e8a840' }}>Учебен център Светлинки</span>{' '}
                    в София, където деца от 4 до 12 години учат математика с абакус
                    и очевидно понякога летят до Юпитер.
                  </p>

                  {/* How */}
                  <h3 style={{
                    fontSize: 13, fontWeight: 600, color: '#60a5fa',
                    letterSpacing: '0.08em', marginBottom: 8, marginTop: 20,
                  }}>
                    НАПРАВЕН С
                  </h3>
                  <div style={{ fontSize: 12, lineHeight: 2, marginBottom: 14, color: 'rgba(255,255,255,0.55)' }}>
                    <span style={{ color: 'rgba(255,255,255,0.7)' }}>Код:</span> Claude (Anthropic) ·{' '}
                    <span style={{ color: 'rgba(255,255,255,0.7)' }}>Визуали:</span> Gemini (Google) ·{' '}
                    <span style={{ color: 'rgba(255,255,255,0.7)' }}>Музика:</span> Suno<br />
                    <span style={{ color: 'rgba(255,255,255,0.7)' }}>Данни:</span> NASA Exoplanet Archive · HYG Star Catalog · Wikipedia<br />
                    <span style={{ color: 'rgba(255,255,255,0.7)' }}>Стак:</span> React · Three.js · TypeScript · Vite
                  </div>

                  {/* Contact + links */}
                  <div style={{
                    fontSize: 12, lineHeight: 1.8, color: 'rgba(255,255,255,0.4)',
                    marginTop: 20, paddingTop: 16,
                    borderTop: '1px solid rgba(255,255,255,0.06)',
                    display: 'flex', gap: 20, flexWrap: 'wrap',
                  }}>
                    <a href="https://www.facebook.com/svetlinkiMA" target="_blank" rel="noopener noreferrer"
                      style={{ color: 'rgba(255,255,255,0.5)', textDecoration: 'none', transition: 'color 0.2s' }}
                      onMouseEnter={e => { e.currentTarget.style.color = '#e8a840'; }}
                      onMouseLeave={e => { e.currentTarget.style.color = 'rgba(255,255,255,0.5)'; }}
                    >Светлинки във Facebook</a>
                    <a href="https://www.facebook.com/profile.php?id=100076733018531" target="_blank" rel="noopener noreferrer"
                      style={{ color: 'rgba(255,255,255,0.5)', textDecoration: 'none', transition: 'color 0.2s' }}
                      onMouseEnter={e => { e.currentTarget.style.color = '#60a5fa'; }}
                      onMouseLeave={e => { e.currentTarget.style.color = 'rgba(255,255,255,0.5)'; }}
                    >Бъгове и обратна връзка</a>
                  </div>


                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
