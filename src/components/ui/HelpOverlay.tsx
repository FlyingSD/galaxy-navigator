import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { isMusicEnabled, setMusicEnabled, getUserSettings, setSetting } from '../../core/userSettings';
import { getGraphicsOverride, setGraphicsOverride, getDetectedTier, getHardwareInfo } from '../../core/gpuTier';
import { toggleAmbientMute, isAmbientMuted } from '../../core/ambientMusic';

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
  {
    title: 'ТВОИТЕ ДАННИ',
    icon: '◉',
    color: '#f472b6',
    items: [
      { keys: ['БРАУЗЪР'], label: 'Настройки и прогрес се пазят локално в браузъра ти' },
      { keys: ['⚠'], label: 'Изчистване на кеша или смяна на браузър ги изтрива' },
      { keys: ['ℹ'], label: 'Нищо не се изпраща към сървър. Всичко остава при теб.' },
    ],
  },
];

/* ── Kbd badge ── */

function Kbd({ children }: { children: string }) {
  return <span className="help-kbd">{children}</span>;
}

/* ── Settings tab content ── */

const GFX_PRESETS = [
  { value: null, label: 'АВТО' },
  { value: 1, label: 'НИСКО' },
  { value: 2, label: 'СРЕДНО' },
  { value: 3, label: 'ВИСОКО' },
] as const;

const FINE_TOGGLES = [
  { key: 'bloom' as const, label: 'Bloom', desc: 'Сияние около ярки обекти' },
  { key: 'postProcessing' as const, label: 'Пост-обработка', desc: 'Визуални ефекти' },
  { key: 'starLabels' as const, label: 'Имена на звезди', desc: 'Етикети в галактиката' },
  { key: 'constellationLines' as const, label: 'Съзвездия', desc: 'Линии между звездите' },
];

function SettingsTab() {
  const hw = getHardwareInfo();
  const [gfx, setGfx] = useState<number | null>(getGraphicsOverride);
  const [music, setMusic] = useState(isMusicEnabled);
  const [ambientMuted, setAmbientMuted] = useState(isAmbientMuted);
  // Force re-render when fine toggles change
  const [, setTick] = useState(0);

  const toggleStyle = (on: boolean) => ({
    width: 36, height: 18, borderRadius: 9, position: 'relative' as const,
    background: on ? 'rgba(62,218,224,0.3)' : 'rgba(255,255,255,0.08)',
    border: `1px solid ${on ? 'rgba(62,218,224,0.4)' : 'rgba(255,255,255,0.1)'}`,
    transition: 'all 0.3s ease', flexShrink: 0,
    boxShadow: on ? '0 0 8px rgba(62,218,224,0.15)' : 'none',
  });
  const knobStyle = (on: boolean) => ({
    width: 12, height: 12, borderRadius: 6,
    background: on ? '#3edae0' : 'rgba(255,255,255,0.25)',
    position: 'absolute' as const, top: 2, left: on ? 20 : 2,
    transition: 'all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)',
    boxShadow: on ? '0 0 4px rgba(62,218,224,0.5)' : 'none',
  });

  return (
    <div className="help-settings-tab">
      {/* GPU info */}
      <div style={{ padding: '0 0 16px', marginBottom: 16, borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
        <div style={{ fontSize: 10, fontWeight: 600, letterSpacing: '0.12em', color: 'rgba(255,255,255,0.3)', marginBottom: 10 }}>ХАРДУЕР</div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px 20px' }}>
          <div>
            <div style={{ fontSize: 9, color: 'rgba(255,255,255,0.25)', letterSpacing: '0.05em' }}>GPU</div>
            <div style={{ fontSize: 12, fontWeight: 500, color: 'rgba(255,255,255,0.75)', marginTop: 1 }}>{hw.gpu}</div>
          </div>
          <div>
            <div style={{ fontSize: 9, color: 'rgba(255,255,255,0.25)', letterSpacing: '0.05em' }}>ПРЕПОРЪКА</div>
            <div style={{ fontSize: 12, fontWeight: 600, color: '#fac329', marginTop: 1 }}>{hw.tierLabel}</div>
          </div>
          <div>
            <div style={{ fontSize: 9, color: 'rgba(255,255,255,0.25)', letterSpacing: '0.05em' }}>ДИСПЛЕЙ</div>
            <div style={{ fontSize: 12, fontWeight: 500, color: 'rgba(255,255,255,0.75)', marginTop: 1 }}>{hw.resolution} @{hw.dpr}x</div>
          </div>
          <div>
            <div style={{ fontSize: 9, color: 'rgba(255,255,255,0.25)', letterSpacing: '0.05em' }}>СИСТЕМА</div>
            <div style={{ fontSize: 12, fontWeight: 500, color: 'rgba(255,255,255,0.75)', marginTop: 1 }}>{hw.ram ? `${hw.ram}+ GB` : '—'}{hw.cores ? ` · ${hw.cores} ядра` : ''}</div>
          </div>
        </div>
        <div style={{ fontSize: 9, color: 'rgba(255,255,255,0.15)', marginTop: 8 }}>
          RAM стойността е приблизителна — браузърите ограничават достъпа до хардуерна информация.
        </div>
      </div>

      {/* Graphics presets */}
      <div style={{ fontSize: 10, fontWeight: 600, letterSpacing: '0.12em', color: 'rgba(255,255,255,0.3)', marginBottom: 10 }}>КАЧЕСТВО</div>
      <div style={{ display: 'flex', gap: 4, marginBottom: 14 }}>
        {GFX_PRESETS.map(opt => {
          const sel = gfx === opt.value;
          return (
            <button
              key={String(opt.value)}
              onClick={() => { setGfx(opt.value); setGraphicsOverride(opt.value); }}
              style={{
                flex: 1, padding: '8px 0', borderRadius: 4, cursor: 'pointer',
                fontFamily: "'Outfit', system-ui, sans-serif",
                fontSize: 10, fontWeight: 600, letterSpacing: '0.06em',
                background: sel ? 'rgba(255,255,255,0.1)' : 'rgba(255,255,255,0.03)',
                border: `1px solid ${sel ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.06)'}`,
                color: sel ? '#fff' : 'rgba(255,255,255,0.35)',
                transition: 'all 0.2s',
              }}
            >
              {opt.label}
              {opt.value === null && sel && (
                <span style={{ display: 'block', fontSize: 7, fontWeight: 500, color: '#fac329', marginTop: 1 }}>
                  НИВО {getDetectedTier()}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Fine toggles */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 2, marginBottom: 16 }}>
        {FINE_TOGGLES.map(item => {
          const on = getUserSettings()[item.key];
          return (
            <div
              key={item.key}
              onClick={() => { setSetting(item.key, !on); setTick(t => t + 1); }}
              style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                cursor: 'pointer', padding: '7px 12px', borderRadius: 4,
                background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.04)',
                transition: 'background 0.15s',
              }}
              onMouseEnter={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.05)'; }}
              onMouseLeave={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.02)'; }}
            >
              <div>
                <div style={{ fontSize: 12, fontWeight: 500, color: 'rgba(255,255,255,0.65)' }}>{item.label}</div>
                <div style={{ fontSize: 9, color: 'rgba(255,255,255,0.2)', marginTop: 1 }}>{item.desc}</div>
              </div>
              <div style={toggleStyle(on)}><div style={knobStyle(on)} /></div>
            </div>
          );
        })}
      </div>

      {/* Audio */}
      <div style={{ paddingTop: 16, borderTop: '1px solid rgba(255,255,255,0.06)' }}>
        <div style={{ fontSize: 10, fontWeight: 600, letterSpacing: '0.12em', color: 'rgba(255,255,255,0.3)', marginBottom: 10 }}>АУДИО</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <div
            onClick={() => { const v = !music; setMusic(v); setMusicEnabled(v); }}
            style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              cursor: 'pointer', padding: '7px 12px', borderRadius: 4,
              background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.04)',
              transition: 'background 0.15s',
            }}
            onMouseEnter={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.05)'; }}
            onMouseLeave={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.02)'; }}
          >
            <div>
              <div style={{ fontSize: 12, fontWeight: 500, color: 'rgba(255,255,255,0.65)' }}>Музика</div>
              <div style={{ fontSize: 9, color: 'rgba(255,255,255,0.2)', marginTop: 1 }}>Landing + ambient фонова музика</div>
            </div>
            <div style={toggleStyle(music)}><div style={knobStyle(music)} /></div>
          </div>
          <div
            onClick={() => { toggleAmbientMute(); setAmbientMuted(isAmbientMuted()); }}
            style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              cursor: 'pointer', padding: '7px 12px', borderRadius: 4,
              background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.04)',
              transition: 'background 0.15s',
            }}
            onMouseEnter={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.05)'; }}
            onMouseLeave={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.02)'; }}
          >
            <div>
              <div style={{ fontSize: 12, fontWeight: 500, color: 'rgba(255,255,255,0.65)' }}>Ambient звук</div>
              <div style={{ fontSize: 9, color: 'rgba(255,255,255,0.2)', marginTop: 1 }}>Фонова атмосфера в космоса</div>
            </div>
            <div style={toggleStyle(!ambientMuted)}><div style={knobStyle(!ambientMuted)} /></div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ── Main component ── */

type HelpTab = 'controls' | 'settings';

interface HelpOverlayProps {
  open: boolean;
  onClose: () => void;
}

export function HelpOverlay({ open, onClose }: HelpOverlayProps) {
  const [tab, setTab] = useState<HelpTab>('controls');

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
            {/* Header with tabs */}
            <div className="help-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 0 }}>
                <button
                  onClick={() => setTab('controls')}
                  style={{
                    background: 'none', border: 'none', cursor: 'pointer',
                    fontFamily: "'Outfit', system-ui, sans-serif",
                    fontSize: 13, fontWeight: 700, letterSpacing: '0.08em',
                    color: tab === 'controls' ? '#f0f0f5' : 'rgba(255,255,255,0.3)',
                    padding: '0 16px 0 0',
                    transition: 'color 0.2s',
                    borderBottom: tab === 'controls' ? '2px solid rgba(62,218,224,0.6)' : '2px solid transparent',
                    paddingBottom: 2,
                  }}
                >
                  УПРАВЛЕНИЕ
                </button>
                <button
                  onClick={() => setTab('settings')}
                  style={{
                    background: 'none', border: 'none', cursor: 'pointer',
                    fontFamily: "'Outfit', system-ui, sans-serif",
                    fontSize: 13, fontWeight: 700, letterSpacing: '0.08em',
                    color: tab === 'settings' ? '#f0f0f5' : 'rgba(255,255,255,0.3)',
                    padding: '0 16px',
                    transition: 'color 0.2s',
                    borderBottom: tab === 'settings' ? '2px solid rgba(62,218,224,0.6)' : '2px solid transparent',
                    paddingBottom: 2,
                  }}
                >
                  НАСТРОЙКИ
                </button>
              </div>
              <button className="help-close" onClick={onClose} title="Затвори (ESC)">
                ✕
              </button>
            </div>

            {/* Tab content */}
            {tab === 'controls' ? (
              <>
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

                <div className="help-footer">
                  Натисни <Kbd>?</Kbd> или <Kbd>ESC</Kbd> за да затвориш
                </div>
              </>
            ) : (
              <div style={{ padding: '20px 24px' }}>
                <SettingsTab />
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
