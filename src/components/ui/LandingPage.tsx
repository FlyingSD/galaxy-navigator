import { useState, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { GalaxyMenuCanvas } from './GalaxyMenuCanvas';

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

interface LandingPageProps {
  onEnter: () => void;
  sceneReady: boolean;
}

export function LandingPage({ onEnter, sceneReady }: LandingPageProps) {
  const [exiting, setExiting] = useState(false);
  const [showReady, setShowReady] = useState(false);
  const starsRef = useRef<HTMLDivElement>(null);
  const mouseRef = useRef({ x: 0, y: 0, cx: 0, cy: 0 });

  useEffect(() => {
    if (!sceneReady) return;
    const t = setTimeout(() => setShowReady(true), 300);
    return () => clearTimeout(t);
  }, [sceneReady]);

  const handleEnter = useCallback(() => {
    if (!showReady || exiting) return;
    setExiting(true);
  }, [showReady, exiting]);

  // Keyboard: Enter/Space
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        e.stopPropagation();
        handleEnter();
      }
    };
    window.addEventListener('keydown', handler, { capture: true });
    return () => window.removeEventListener('keydown', handler, { capture: true });
  }, [handleEnter]);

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
    <AnimatePresence onExitComplete={onEnter}>
      {!exiting && (
        <motion.div
          className="landing-fullscreen"
          initial={{ opacity: 0 }}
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
              transition={{ delay: 0.5, duration: 1.2, ease: [0.16, 1, 0.3, 1] }}
              style={{ lineHeight: 1.1, marginBottom: 4 }}
            >
              <span className="landing-title-line">ГАЛАКТИЧЕСКИ</span>
              <span className="landing-title-line landing-title-accent">НАВИГАТОР</span>
            </motion.h1>

            <motion.p
              className="landing-subtitle"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 1.0, duration: 0.8 }}
              style={{ marginBottom: 36 }}
            >
              Интерактивен атлас на Вселената
            </motion.p>

            {/* Menu items */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 1.4, duration: 0.7 }}
              style={{ display: 'flex', flexDirection: 'column', gap: 0, pointerEvents: 'auto' }}
            >
              <button
                className="landing-menu-item landing-menu-primary"
                onClick={handleEnter}
                disabled={!showReady}
              >
                {showReady ? 'Започни изследването' : 'Зареждане…'}
              </button>
              <button className="landing-menu-item" disabled>Продължи</button>
              <button className="landing-menu-item" disabled>Управление</button>
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
