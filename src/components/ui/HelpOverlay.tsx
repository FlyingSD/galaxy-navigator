import { useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

/* ── Shortcut data ── */

interface Shortcut {
  keys: string[];
  label: string;
}

interface ShortcutGroup {
  title: string;
  icon: string;
  color: string;
  items: Shortcut[];
}

const GROUPS: ShortcutGroup[] = [
  {
    title: 'КАМЕРА',
    icon: '⟲',
    color: '#3edae0',
    items: [
      { keys: ['ВЛАЧИ'], label: 'Завърти камерата' },
      { keys: ['SCROLL'], label: 'Напред / назад' },
      { keys: ['W', 'A', 'S', 'D'], label: 'Движение (напред, ляво, назад, дясно)' },
      { keys: ['Q', 'E'], label: 'Наклон наляво / надясно' },
      { keys: ['SPACE'], label: 'Нагоре' },
      { keys: ['SHIFT'], label: 'Надолу' },
    ],
  },
  {
    title: 'НАВИГАЦИЯ',
    icon: '◈',
    color: '#e8a840',
    items: [
      { keys: ['1', '–', '8'], label: 'Телепорт до планета (1 = Меркурий … 8 = Нептун)' },
      { keys: ['0', 'H'], label: 'Лети до Слънцето' },
      { keys: ['TAB'], label: 'Отвори / затвори навигатора' },
      { keys: ['M'], label: 'Холографска карта' },
      { keys: ['BACKSPACE'], label: 'Назад към Слънчевата система' },
    ],
  },
  {
    title: 'ВЗАИМОДЕЙСТВИЕ',
    icon: '◎',
    color: '#a78bfa',
    items: [
      { keys: ['КЛИК'], label: 'Избери обект — показва информация' },
      { keys: ['2× КЛИК'], label: 'Полет до обект' },
      { keys: ['ESC'], label: 'Стъпка назад (затваря последното действие)' },
      { keys: ['?'], label: 'Тази помощна страница' },
    ],
  },
  {
    title: 'ГАЛЕРИЯ',
    icon: '⊞',
    color: '#4ade80',
    items: [
      { keys: ['←', '→'], label: 'Предишно / следващо изображение' },
      { keys: ['ESC'], label: 'Затвори галерията' },
    ],
  },
];

/* ── Kbd badge ── */

function Kbd({ children }: { children: string }) {
  return <span className="help-kbd">{children}</span>;
}

/* ── Component ── */

interface HelpOverlayProps {
  open: boolean;
  onClose: () => void;
}

export function HelpOverlay({ open, onClose }: HelpOverlayProps) {

  // ESC / ? to close
  const handleKey = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === '?' || (e.key === '/' && e.shiftKey)) {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    },
    [onClose],
  );

  useEffect(() => {
    if (!open) return;
    window.addEventListener('keydown', handleKey, { capture: true });
    return () => window.removeEventListener('keydown', handleKey, { capture: true });
  }, [open, handleKey]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="help-overlay-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          onClick={onClose}
        >
          <motion.div
            className="help-overlay-panel glass glass-glow"
            initial={{ opacity: 0, y: 24, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="help-header">
              <div className="help-title-row">
                <span className="help-icon">?</span>
                <h2 className="help-title">УПРАВЛЕНИЕ</h2>
              </div>
              <button className="help-close" onClick={onClose} title="Затвори (ESC)">
                ✕
              </button>
            </div>

            {/* Groups grid */}
            <div className="help-grid">
              {GROUPS.map((group) => (
                <div key={group.title} className="help-group">
                  <div className="help-group-header" style={{ color: group.color }}>
                    <span className="help-group-icon">{group.icon}</span>
                    <span className="help-group-title">{group.title}</span>
                  </div>
                  <div className="help-items">
                    {group.items.map((item, i) => (
                      <div key={i} className="help-row">
                        <span className="help-keys">
                          {item.keys.map((k, j) => (
                            <span key={j}>
                              {j > 0 && k !== '–' && item.keys[j - 1] !== '–' && (
                                <span className="help-keys-sep"> + </span>
                              )}
                              {k === '–' ? (
                                <span className="help-keys-sep"> – </span>
                              ) : (
                                <Kbd>{k}</Kbd>
                              )}
                            </span>
                          ))}
                        </span>
                        <span className="help-label">{item.label}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {/* Footer hint */}
            <div className="help-footer">
              Натисни <Kbd>?</Kbd> или <Kbd>ESC</Kbd> за да затвориш
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
