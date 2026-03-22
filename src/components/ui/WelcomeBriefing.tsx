import { useState, useEffect, useCallback, useRef } from 'react';

const STORAGE_KEY = 'galaxy-briefing-seen';

/** Minimum time (ms) the splash stays visible so the scene can load behind it */
const MIN_DISPLAY_MS = 2200;

/* ── Hint data ── */
const HINTS = [
  {
    icon: '⟲',
    keys: 'ВЛАЧИ',
    label: 'Завърти камерата',
    detail: 'Хвани и влачи за да огледаш космоса',
  },
  {
    icon: '⇕',
    keys: 'SCROLL',
    label: 'Приближи / отдалечи',
    detail: 'Колелцето на мишката управлява zoom',
  },
  {
    icon: '◎',
    keys: 'КЛИК',
    label: 'Избери обект',
    detail: 'Кликни на планета или звезда за инфо',
  },
  {
    icon: '⎋',
    keys: 'ESC',
    label: 'Стъпка назад',
    detail: 'Винаги те връща в предишния изглед',
  },
] as const;

/* ── Keyboard shortcut hints ── */
const SHORTCUTS = [
  { keys: '1-8', label: 'Планети' },
  { keys: '0 / H', label: 'Слънце' },
  { keys: 'W A S D', label: 'Свободен полет' },
] as const;

interface WelcomeBriefingProps {
  onDismiss: () => void;
}

export function WelcomeBriefing({ onDismiss }: WelcomeBriefingProps) {
  const [phase, setPhase] = useState<'entering' | 'visible' | 'exiting' | 'done'>('entering');
  const mountTime = useRef(Date.now());

  // Entrance animation
  useEffect(() => {
    const t = requestAnimationFrame(() => setPhase('visible'));
    return () => cancelAnimationFrame(t);
  }, []);

  const handleDismiss = useCallback(() => {
    if (phase === 'exiting' || phase === 'done') return;

    // Ensure minimum display time so scene loads behind
    const elapsed = Date.now() - mountTime.current;
    const remaining = Math.max(0, MIN_DISPLAY_MS - elapsed);

    const exit = () => {
      setPhase('exiting');
      localStorage.setItem(STORAGE_KEY, '1');
      setTimeout(() => {
        setPhase('done');
        onDismiss();
      }, 900); // match CSS exit animation
    };

    if (remaining > 0) {
      setTimeout(exit, remaining);
    } else {
      exit();
    }
  }, [onDismiss, phase]);

  // ESC or Enter or Space dismisses
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        e.stopPropagation();
        handleDismiss();
      }
    };
    window.addEventListener('keydown', handler, { capture: true });
    return () => window.removeEventListener('keydown', handler, { capture: true });
  }, [handleDismiss]);

  if (phase === 'done') return null;

  const isVisible = phase === 'visible';
  const isExiting = phase === 'exiting';

  return (
    <div
      className={`briefing-fullscreen ${isVisible ? 'briefing-fs-visible' : ''} ${isExiting ? 'briefing-fs-exit' : ''}`}
      onClick={handleDismiss}
    >
      {/* Animated star particles in background */}
      <div className="briefing-stars" />
      <div className="briefing-stars briefing-stars-2" />

      {/* Scanline overlay */}
      <div className="briefing-scanlines" />

      {/* Centered content */}
      <div
        className={`briefing-card ${isVisible ? 'briefing-card-visible' : ''} ${isExiting ? 'briefing-card-exit' : ''}`}
        onClick={(e) => e.stopPropagation()}
        style={{ cursor: 'default' }}
      >
        {/* Top accent line */}
        <div className="briefing-accent-line" />

        {/* Header */}
        <div className="briefing-header">
          <div className="briefing-status">
            <span className="briefing-dot" />
            <span className="briefing-status-text">СИСТЕМА АКТИВНА</span>
          </div>
          <h1 className="briefing-title">ГАЛАКТИЧЕСКИ НАВИГАТОР</h1>
          <p className="briefing-subtitle">
            Интерактивен атлас на Вселената — от Млечния път до повърхността на планетите
          </p>
        </div>

        {/* Divider */}
        <div className="briefing-divider">
          <span className="briefing-divider-label">УПРАВЛЕНИЕ</span>
        </div>

        {/* Hints grid */}
        <div className="briefing-hints">
          {HINTS.map((hint, i) => (
            <div
              key={hint.keys}
              className={`briefing-hint ${isVisible ? 'briefing-hint-visible' : ''}`}
              style={{ animationDelay: `${0.3 + i * 0.1}s` }}
            >
              <div className="briefing-hint-icon">{hint.icon}</div>
              <div className="briefing-hint-content">
                <div className="briefing-hint-keys">{hint.keys}</div>
                <div className="briefing-hint-label">{hint.label}</div>
                <div className="briefing-hint-detail">{hint.detail}</div>
              </div>
            </div>
          ))}
        </div>

        {/* Keyboard shortcuts */}
        <div className="briefing-divider">
          <span className="briefing-divider-label">БЪРЗИ КЛАВИШИ</span>
        </div>

        <div className="briefing-shortcuts">
          {SHORTCUTS.map((s) => (
            <div key={s.keys} className="briefing-shortcut">
              <kbd className="briefing-kbd">{s.keys}</kbd>
              <span className="briefing-shortcut-label">{s.label}</span>
            </div>
          ))}
        </div>

        {/* Launch button */}
        <button
          className="briefing-launch"
          onClick={handleDismiss}
        >
          <span className="briefing-launch-text">ЗАПОЧНИ ИЗСЛЕДВАНЕТО</span>
          <span className="briefing-launch-arrow">→</span>
        </button>

        {/* Footer hint */}
        <div className="briefing-footer">
          Натисни <kbd className="briefing-kbd-inline">?</kbd> по всяко време за помощ
        </div>
      </div>

      {/* Loading indicator at bottom */}
      <div className={`briefing-loading ${isVisible ? 'briefing-loading-visible' : ''}`}>
        <div className="briefing-loading-bar" />
        <span className="briefing-loading-text">Зареждане на Вселената...</span>
      </div>
    </div>
  );
}

/* ── Static helper ── */
WelcomeBriefing.hasBeenSeen = (): boolean => {
  try {
    return localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
};

WelcomeBriefing.reset = (): void => {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
};
