import { useState, useEffect, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

/* ── Flavor text that rotates while loading ── */
const LOADING_MESSAGES = [
  'Картографиране на звездни системи…',
  'Калибриране на телескопа…',
  'Изчисляване на орбити…',
  'Сканиране на Млечния път…',
  'Подготовка на навигацията…',
  'Синхронизиране с NASA данни…',
  'Разгъване на слънчевите панели…',
];

const READY_MESSAGE = 'Вселената те очаква.';

/* ── Space facts shown at bottom ── */
const SPACE_FACTS = [
  'Светлината от Слънцето пътува 8 минути до Земята.',
  'Юпитер има 95 потвърдени луни.',
  'Една година на Меркурий е по-кратка от два негови дни.',
  'Пръстените на Сатурн се простират на 282,000 км, но са дебели само 10 м.',
  'На Венера денят е по-дълъг от годината.',
  'Олимп на Марс е най-високият вулкан в Слънчевата система — 21 км.',
  'Вятърът на Нептун достига 2,100 км/ч.',
  'Земята е единствената планета, кръстена не на гръцки или римски бог.',
  'Млечният път съдържа над 200 милиарда звезди.',
  'Една чаена лъжичка неутронна звезда тежи 6 милиарда тона.',
];

/* ── Control hints ── */
const HINTS = [
  { icon: '⟲', keys: 'ВЛАЧИ', label: 'Завърти камерата' },
  { icon: '⇕', keys: 'SCROLL', label: 'Приближи / отдалечи' },
  { icon: '◎', keys: 'КЛИК', label: 'Избери обект' },
  { icon: '⎋', keys: 'ESC', label: 'Стъпка назад' },
] as const;

interface LandingPageProps {
  onEnter: () => void;
  sceneReady: boolean;
}

export function LandingPage({ onEnter, sceneReady }: LandingPageProps) {
  const [exiting, setExiting] = useState(false);
  const [msgIndex, setMsgIndex] = useState(0);
  const [factIndex] = useState(() => Math.floor(Math.random() * SPACE_FACTS.length));
  const [showReady, setShowReady] = useState(false);

  // Rotate loading messages every 2s
  useEffect(() => {
    if (sceneReady) return;
    const interval = setInterval(() => {
      setMsgIndex((i) => (i + 1) % LOADING_MESSAGES.length);
    }, 2000);
    return () => clearInterval(interval);
  }, [sceneReady]);

  // Delay "ready" state slightly for dramatic effect
  useEffect(() => {
    if (!sceneReady) return;
    const t = setTimeout(() => setShowReady(true), 1800);
    return () => clearTimeout(t);
  }, [sceneReady]);

  const fact = useMemo(() => SPACE_FACTS[factIndex], [factIndex]);

  const handleEnter = useCallback(() => {
    if (!showReady || exiting) return;
    setExiting(true);
  }, [showReady, exiting]);

  // Keyboard: Enter/Space to launch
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

  const loadingText = showReady ? READY_MESSAGE : LOADING_MESSAGES[msgIndex];

  return (
    <AnimatePresence onExitComplete={onEnter}>
      {!exiting && (
        <motion.div
          className="landing-fullscreen"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 1.05 }}
          transition={{ duration: 1, ease: [0.4, 0, 0.2, 1] }}
        >
          {/* ── Background: Milky Way image with slow drift ── */}
          <div className="landing-bg">
            <motion.img
              src="/textures/cosmos/milkyway_4k.jpg"
              alt=""
              className="landing-bg-img"
              draggable={false}
              initial={{ scale: 1.15, opacity: 0 }}
              animate={{ scale: 1.05, opacity: 0.5 }}
              transition={{ duration: 4, ease: [0.16, 1, 0.3, 1] }}
            />
            <div className="landing-bg-overlay" />
          </div>

          {/* ── Scan line sweep ── */}
          <div className="landing-scanline" />

          {/* ── Planet decoration — Earth with GPU-accelerated rotation ── */}
          <motion.div
            className="landing-planet"
            initial={{ x: 120, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            transition={{ duration: 2.5, delay: 0.8, ease: [0.16, 1, 0.3, 1] }}
          >
            <div className="landing-planet-clip">
              <div className="landing-planet-texture" />
            </div>
            <div className="landing-planet-atmosphere" />
            <div className="landing-planet-glow" />
          </motion.div>

          {/* ── Content ── */}
          <div className="landing-content">
            {/* Status indicator */}
            <motion.div
              className="landing-status"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3, duration: 0.6 }}
            >
              <span className={`landing-dot ${showReady ? 'landing-dot-ready' : ''}`} />
              <span className="landing-status-text">
                {showReady ? 'СИСТЕМА ГОТОВА' : 'ИНИЦИАЛИЗАЦИЯ'}
              </span>
            </motion.div>

            {/* Title — staggered letter reveal */}
            <motion.h1
              className="landing-title"
              initial={{ opacity: 0, y: 30, filter: 'blur(10px)' }}
              animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
              transition={{ delay: 0.5, duration: 1.2, ease: [0.16, 1, 0.3, 1] }}
            >
              <span className="landing-title-line">ГАЛАКТИЧЕСКИ</span>
              <span className="landing-title-line landing-title-accent">НАВИГАТОР</span>
            </motion.h1>

            <motion.p
              className="landing-subtitle"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 1.0, duration: 0.8 }}
            >
              Интерактивен атлас на Вселената
            </motion.p>

            {/* Hints — staggered slide-in */}
            <div className="landing-hints">
              {HINTS.map((hint, i) => (
                <motion.div
                  key={hint.keys}
                  className="landing-hint"
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 1.2 + i * 0.12, duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
                >
                  <span className="landing-hint-icon">{hint.icon}</span>
                  <span className="landing-hint-keys">{hint.keys}</span>
                  <span className="landing-hint-label">{hint.label}</span>
                </motion.div>
              ))}
            </div>

            {/* Launch button */}
            <motion.div
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 1.8, duration: 0.7 }}
              style={{ marginTop: 36 }}
            >
              <motion.button
                className={`landing-launch ${showReady ? 'landing-launch-ready' : ''}`}
                onClick={handleEnter}
                disabled={!showReady}
                animate={showReady ? { scale: [1, 1.03, 1] } : {}}
                transition={showReady ? { duration: 0.5, ease: 'easeOut' } : {}}
              >
                <span className="landing-launch-text">
                  {showReady ? 'ЗАПОЧНИ ИЗСЛЕДВАНЕТО' : 'ЗАРЕЖДАНЕ…'}
                </span>
                {showReady && (
                  <motion.span
                    className="landing-launch-arrow"
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.4 }}
                  >
                    →
                  </motion.span>
                )}
              </motion.button>
            </motion.div>
          </div>

          {/* ── Bottom bar: loading status + fact ── */}
          <motion.div
            className="landing-bottom"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 1.5, duration: 0.8 }}
          >
            {/* Progress bar */}
            <div className="landing-progress-track">
              <motion.div
                className={`landing-progress-bar ${showReady ? 'landing-progress-done' : ''}`}
                initial={{ scaleX: 0 }}
                animate={{ scaleX: showReady ? 1 : 0.75 }}
                transition={
                  showReady
                    ? { duration: 1.2, ease: [0.16, 1, 0.3, 1] }
                    : { duration: 12, ease: [0.1, 0.4, 0.2, 1] }
                }
              />
            </div>

            {/* Loading message — animated swap */}
            <AnimatePresence mode="wait">
              <motion.p
                key={loadingText}
                className="landing-loading-text"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.25 }}
              >
                {loadingText}
              </motion.p>
            </AnimatePresence>

            {/* Space fact */}
            <motion.p
              className="landing-fact"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 2.2, duration: 1 }}
            >
              <span className="landing-fact-label">ЗНАЕХТЕ ЛИ?</span> {fact}
            </motion.p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
