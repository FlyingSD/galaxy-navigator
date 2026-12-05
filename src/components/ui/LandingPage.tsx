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
  /** Called immediately on "Ново изследване" click, BEFORE fade — starts intro fly-in */
  onEnterStart?: () => void;
  onShowHelp: () => void;
  sceneReady: boolean;
}

export function LandingPage({ onEnter, onContinue, onContinueStart, onEnterStart, onShowHelp, sceneReady }: LandingPageProps) {
  const [exiting, setExiting] = useState(false);
  const [showReady, setShowReady] = useState(false);
  const [muted, setMuted] = useState(false);
  const [showAbout, setShowAbout] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [musicOn, setMusicOn] = useState(isMusicEnabled);
  const [gfxOverride, setGfxOverride] = useState<number | null>(getGraphicsOverride);
  const [showContactForm, setShowContactForm] = useState(false);
  const [contactStatus, setContactStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [aboutTab, setAboutTab] = useState<'about' | 'dev'>('about');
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
    if (mode === 'new' && onEnterStart) onEnterStart();
    setExiting(true);
  }, [showReady, exiting, onContinueStart, onEnterStart]);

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

                  {/* Tabs */}
                  <div style={{ display: 'flex', gap: 4, marginBottom: 20 }}>
                    {(['about', 'dev'] as const).map(tab => {
                      const active = aboutTab === tab;
                      const label = tab === 'about' ? 'За проекта' : 'За разработчици';
                      return (
                        <button
                          key={tab}
                          onClick={() => setAboutTab(tab)}
                          style={{
                            flex: 1, padding: '10px 0', borderRadius: 6, cursor: 'pointer',
                            fontFamily: "'Outfit', system-ui, sans-serif",
                            fontSize: 13, fontWeight: 600, letterSpacing: '0.04em',
                            background: active ? 'rgba(255,255,255,0.1)' : 'rgba(255,255,255,0.03)',
                            border: `1px solid ${active ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.06)'}`,
                            color: active ? '#fff' : 'rgba(255,255,255,0.4)',
                            transition: 'all 0.2s',
                          }}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>

                  {aboutTab === 'about' ? (
                    <>
                      <h3 style={{
                        fontSize: 20, fontWeight: 700, color: '#f0f2f8',
                        marginBottom: 4, letterSpacing: '0.04em',
                      }}>
                        ГАЛАКТИЧЕСКИ НАВИГАТОР
                      </h3>
                      <p style={{
                        fontSize: 13, color: 'rgba(255,255,255,0.3)',
                        letterSpacing: '0.12em', marginBottom: 24,
                      }}>
                        от Учебен център Светлинки
                      </p>

                      <p style={{ fontSize: 15, lineHeight: 1.75, marginBottom: 16 }}>
                        Галактически Навигатор е безплатен интерактивен 3D атлас на
                        Вселената с изцяло български интерфейс. Летиш до далечни звезди,
                        изследваш екзопланетни системи, разглеждаш съзвездия с митологията
                        зад тях и се разхождаш между планетите на Слънчевата система.
                        Всичко е изградено върху реални данни от NASA и работи директно
                        в браузъра, без инсталация.
                      </p>

                      <p style={{ fontSize: 14, lineHeight: 1.75, marginBottom: 16 }}>
                        Проектът не замества учителя и не предлага готови уроци. Той е
                        нагледно средство, което преподавателят може да отвори в час.
                        Ученикът разглежда, чете и пита, а учителят обяснява.
                      </p>

                      <p style={{ fontSize: 14, lineHeight: 1.75, marginBottom: 16 }}>
                        Вграденият „Галактически интернет" извлича статии от цялата
                        Wikipedia на живо на български, не само за космоса. За разлика
                        от генеративните модели, които работят вероятностно и могат да
                        халюцинират, Wikipedia е детерминистична: написана и проверена
                        от хора, с конкретни източници. Учителят получава достоверна
                        основа, която в комбинация с AI дава много по-добър резултат
                        от празен промпт. Качеството идва от данните.
                      </p>

                      <p style={{ fontSize: 14, lineHeight: 1.75, marginBottom: 16 }}>
                        Зад проекта стоят{' '}
                        <span style={{ color: '#e8a840' }}>Кристиан Тимневски</span> и{' '}
                        <span style={{ color: '#e8a840' }}>Деница Илчева</span> от{' '}
                        <span style={{ color: '#e8a840' }}>Учебен център Светлинки</span>{' '}
                        в София, където деца от 4 до 12 години учат ментална аритметика
                        с абакус. Кристиан няма нито ден формално обучение по
                        програмиране, целият код е създаден от AI (Claude Code и Gemini). Деница е
                        инструктор и човекът, заради който този проект изобщо съществува.
                      </p>

                      {/* Made with */}
                      <div style={{
                        marginTop: 20, paddingTop: 16,
                        borderTop: '1px solid rgba(255,255,255,0.06)',
                      }}>
                        <div style={{ fontSize: 10, fontWeight: 600, letterSpacing: '0.15em', color: 'rgba(255,255,255,0.3)', marginBottom: 10 }}>
                          НАПРАВЕН С
                        </div>
                        <div style={{ fontSize: 12, lineHeight: 2, color: 'rgba(255,255,255,0.55)' }}>
                          <span style={{ color: 'rgba(255,255,255,0.7)' }}>Код:</span> Claude (Anthropic) ·{' '}
                          <span style={{ color: 'rgba(255,255,255,0.7)' }}>Визуали:</span> Gemini (Google) ·{' '}
                          <span style={{ color: 'rgba(255,255,255,0.7)' }}>Музика:</span> Suno<br />
                          <span style={{ color: 'rgba(255,255,255,0.7)' }}>Данни:</span> NASA Exoplanet Archive · HYG Star Catalog · Wikipedia<br />
                          <span style={{ color: 'rgba(255,255,255,0.7)' }}>Стак:</span> React · Three.js · TypeScript · Vite
                        </div>
                      </div>
                    </>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                      {([
                        { title: 'Floating Origin', text: 'Камерата е винаги в нулата, светът се движи около нея. Без това обекти на милиони единици треперят от float32 грешки.' },
                        { title: 'Octree', text: 'Над 80 000 звезди в пространствено дърво. Клик и hover работят за милисекунди вместо да обхождат всичко.' },
                        { title: 'Спектрални цветове (CIE 1931)', text: 'Цветът на всяка звезда се изчислява физически: B-V индекс → температура → Planck спектър → CIE colour matching → RGB. Реална спектрална наука.' },
                        { title: 'Процедурни екзопланети', text: 'Всяка от 4 500+ планети се генерира от реалните си NASA параметри. Детерминистично: същата планета винаги изглежда еднакво.' },
                        { title: 'Camera State Machine', text: 'Четири фази на полет с логаритмична продължителност. Плавен преход между сцени с различен мащаб.' },
                        { title: 'Voronoi глобус', text: 'Навигационната minimap генерира интерактивни клетки от Fibonacci spiral върху сфера. Всяка клетка е бутон.' },
                        { title: 'LRU Texture Cache', text: 'Текстурите се зареждат при приближаване и се освобождават при отдалечаване с reference counting. Без това GPU паметта свършва.' },
                        { title: '11 715 обекта в един каталог', text: 'Данни от 11 източника (NASA, HYG, Stellarium, Wikipedia) обединени в един searchable индекс с български и английски имена.' },
                        { title: 'Engagement + Quiz', text: 'Системата следи какво си разглеждал и колко дълго. Куизът се генерира от обектите които реално си видял.' },
                        { title: 'Note Graph', text: 'Бележките са нодове в 3D force-directed граф. Свързваш ги, тагваш ги (факт, въпрос, идея), въртиш графа в пространството.' },
                      ]).map(item => (
                        <div key={item.title}>
                          <div style={{ fontSize: 13, fontWeight: 600, color: '#60a5fa', marginBottom: 4 }}>
                            {item.title}
                          </div>
                          <div style={{ fontSize: 13, lineHeight: 1.65, color: 'rgba(255,255,255,0.55)' }}>
                            {item.text}
                          </div>
                        </div>
                      ))}

                      <div style={{
                        marginTop: 8, paddingTop: 16,
                        borderTop: '1px solid rgba(255,255,255,0.06)',
                        fontSize: 12, color: 'rgba(255,255,255,0.3)',
                      }}>
                        Целият код е създаден от AI (Claude Code и Gemini).
                        React 19 · Three.js r183 · TypeScript · Vite 7 · Zustand · GLSL
                      </div>
                    </div>
                  )}

                  {/* Contact links with icons */}
                  <div style={{
                    marginTop: 20, paddingTop: 16,
                    borderTop: '1px solid rgba(255,255,255,0.06)',
                  }}>
                    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                      <a href="https://www.facebook.com/svetlinkiMA" target="_blank" rel="noopener noreferrer"
                        style={{
                          display: 'flex', alignItems: 'center', gap: 8,
                          color: 'rgba(255,255,255,0.5)', textDecoration: 'none',
                          fontSize: 12, padding: '8px 14px', borderRadius: 8,
                          background: 'rgba(255,255,255,0.04)',
                          border: '1px solid rgba(255,255,255,0.06)',
                          transition: 'all 0.2s',
                        }}
                        onMouseEnter={e => { e.currentTarget.style.color = '#e8a840'; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.15)'; }}
                        onMouseLeave={e => { e.currentTarget.style.color = 'rgba(255,255,255,0.5)'; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.06)'; }}
                      >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                          <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
                        </svg>
                        Светлинки
                      </a>
                      <a href="https://www.facebook.com/profile.php?id=100076733018531" target="_blank" rel="noopener noreferrer"
                        style={{
                          display: 'flex', alignItems: 'center', gap: 8,
                          color: 'rgba(255,255,255,0.5)', textDecoration: 'none',
                          fontSize: 12, padding: '8px 14px', borderRadius: 8,
                          background: 'rgba(255,255,255,0.04)',
                          border: '1px solid rgba(255,255,255,0.06)',
                          transition: 'all 0.2s',
                        }}
                        onMouseEnter={e => { e.currentTarget.style.color = '#60a5fa'; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.15)'; }}
                        onMouseLeave={e => { e.currentTarget.style.color = 'rgba(255,255,255,0.5)'; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.06)'; }}
                      >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                          <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
                        </svg>
                        Кристиан Тимневски
                      </a>
                      <button
                        onClick={() => { setShowContactForm(f => !f); setContactStatus('idle'); }}
                        style={{
                          display: 'flex', alignItems: 'center', gap: 8,
                          color: showContactForm ? '#60a5fa' : 'rgba(255,255,255,0.5)',
                          fontSize: 12, padding: '8px 14px', borderRadius: 8,
                          background: showContactForm ? 'rgba(96,165,250,0.08)' : 'rgba(255,255,255,0.04)',
                          border: `1px solid ${showContactForm ? 'rgba(96,165,250,0.2)' : 'rgba(255,255,255,0.06)'}`,
                          cursor: 'pointer', fontFamily: "'Outfit', system-ui, sans-serif",
                          transition: 'all 0.2s',
                        }}
                      >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <rect x="2" y="4" width="20" height="16" rx="2" />
                          <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
                        </svg>
                        Бъгове и идеи
                      </button>
                    </div>

                  </div>


                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Contact form modal */}
          <AnimatePresence>
            {showContactForm && (
              <motion.div
                className="help-overlay-backdrop"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.25 }}
                onClick={() => setShowContactForm(false)}
                style={{ zIndex: 10001 }}
              >
                <motion.div
                  className="help-overlay-panel glass glass-glow"
                  initial={{ opacity: 0, y: 24, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 16, scale: 0.98 }}
                  transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                  onClick={e => e.stopPropagation()}
                  style={{ maxWidth: 480, width: '90%' }}
                >
                  {/* Header */}
                  <div className="help-header">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="rgba(96,165,250,0.8)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <rect x="2" y="4" width="20" height="16" rx="2" />
                        <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
                      </svg>
                      <span style={{ fontSize: 13, fontWeight: 700, letterSpacing: '0.08em', color: 'rgba(255,255,255,0.85)' }}>
                        БЪГОВЕ И ИДЕИ
                      </span>
                    </div>
                    <button className="help-close" onClick={() => setShowContactForm(false)} title="Затвори">
                      ✕
                    </button>
                  </div>

                  {contactStatus === 'sent' ? (
                    <div style={{
                      padding: '40px 32px', textAlign: 'center',
                    }}>
                      <div style={{ fontSize: 32, marginBottom: 12 }}>&#10003;</div>
                      <div style={{ fontSize: 15, fontWeight: 600, color: 'rgba(255,255,255,0.85)', marginBottom: 6 }}>
                        Съобщението е изпратено
                      </div>
                      <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.4)' }}>
                        Благодаря! Ще отговоря скоро.
                      </div>
                    </div>
                  ) : (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        setContactStatus('sending');
                        const form = e.currentTarget;
                        const fd = new FormData(form);
                        try {
                          const res = await fetch('https://formsubmit.co/ajax/kristiantimnevski@gmail.com', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                            body: JSON.stringify({
                              email: fd.get('email'),
                              _subject: fd.get('subject') || 'Галактически Навигатор — Обратна връзка',
                              message: fd.get('message'),
                            }),
                          });
                          if (res.ok) {
                            setContactStatus('sent');
                            form.reset();
                          } else {
                            setContactStatus('error');
                          }
                        } catch {
                          setContactStatus('error');
                        }
                      }}
                      style={{ padding: '4px 32px 28px', display: 'flex', flexDirection: 'column', gap: 14 }}
                    >
                      {/* Email */}
                      <div>
                        <label style={{ display: 'block', fontSize: 11, fontWeight: 600, letterSpacing: '0.08em', color: 'rgba(255,255,255,0.4)', marginBottom: 6 }}>
                          ИМЕЙЛ
                        </label>
                        <input
                          name="email"
                          type="email"
                          required
                          autoFocus
                          placeholder="name@example.com"
                          style={{
                            width: '100%', padding: '10px 14px', borderRadius: 8, fontSize: 13,
                            background: 'rgba(255,255,255,0.05)',
                            border: '1px solid rgba(255,255,255,0.1)',
                            color: '#fff', outline: 'none', boxSizing: 'border-box',
                            fontFamily: "'Outfit', system-ui, sans-serif",
                            transition: 'border-color 0.2s',
                          }}
                          onFocus={e => { e.currentTarget.style.borderColor = 'rgba(96,165,250,0.4)'; }}
                          onBlur={e => { e.currentTarget.style.borderColor = 'rgba(255,255,255,0.1)'; }}
                        />
                      </div>

                      {/* Subject */}
                      <div>
                        <label style={{ display: 'block', fontSize: 11, fontWeight: 600, letterSpacing: '0.08em', color: 'rgba(255,255,255,0.4)', marginBottom: 6 }}>
                          ТЕМА
                        </label>
                        <input
                          name="subject"
                          type="text"
                          placeholder="Бъг, идея, предложение…"
                          style={{
                            width: '100%', padding: '10px 14px', borderRadius: 8, fontSize: 13,
                            background: 'rgba(255,255,255,0.05)',
                            border: '1px solid rgba(255,255,255,0.1)',
                            color: '#fff', outline: 'none', boxSizing: 'border-box',
                            fontFamily: "'Outfit', system-ui, sans-serif",
                            transition: 'border-color 0.2s',
                          }}
                          onFocus={e => { e.currentTarget.style.borderColor = 'rgba(96,165,250,0.4)'; }}
                          onBlur={e => { e.currentTarget.style.borderColor = 'rgba(255,255,255,0.1)'; }}
                        />
                      </div>

                      {/* Message */}
                      <div>
                        <label style={{ display: 'block', fontSize: 11, fontWeight: 600, letterSpacing: '0.08em', color: 'rgba(255,255,255,0.4)', marginBottom: 6 }}>
                          СЪОБЩЕНИЕ
                        </label>
                        <textarea
                          name="message"
                          required
                          placeholder="Разкажи подробно…"
                          rows={5}
                          style={{
                            width: '100%', padding: '10px 14px', borderRadius: 8, fontSize: 13,
                            background: 'rgba(255,255,255,0.05)',
                            border: '1px solid rgba(255,255,255,0.1)',
                            color: '#fff', outline: 'none', resize: 'vertical', boxSizing: 'border-box',
                            fontFamily: "'Outfit', system-ui, sans-serif",
                            transition: 'border-color 0.2s',
                          }}
                          onFocus={e => { e.currentTarget.style.borderColor = 'rgba(96,165,250,0.4)'; }}
                          onBlur={e => { e.currentTarget.style.borderColor = 'rgba(255,255,255,0.1)'; }}
                        />
                      </div>

                      {/* Submit row */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 4 }}>
                        <button
                          type="submit"
                          disabled={contactStatus === 'sending'}
                          style={{
                            padding: '10px 28px', borderRadius: 8, fontSize: 13, fontWeight: 600,
                            background: 'rgba(96,165,250,0.18)',
                            border: '1px solid rgba(96,165,250,0.3)',
                            color: '#60a5fa', cursor: contactStatus === 'sending' ? 'wait' : 'pointer',
                            fontFamily: "'Outfit', system-ui, sans-serif",
                            letterSpacing: '0.04em',
                            transition: 'all 0.2s',
                            opacity: contactStatus === 'sending' ? 0.6 : 1,
                          }}
                        >
                          {contactStatus === 'sending' ? 'Изпращане…' : 'Изпрати'}
                        </button>
                        {contactStatus === 'error' && (
                          <span style={{ fontSize: 12, color: 'rgba(250,100,100,0.7)' }}>
                            Нещо се обърка — опитай пак
                          </span>
                        )}
                      </div>
                    </form>
                  )}
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
