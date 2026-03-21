import { motion } from 'framer-motion';
import { AnimatedDashedLine } from './HudAnimations';

/**
 * Reusable overlay submenu for MainHUD categories.
 * Replaces the list when an item is selected. Back button returns to list.
 */

export interface OverlayRow {
  label: string;
  detail?: string;
  action?: () => void;
}

interface ItemOverlayProps {
  title: string;
  rows: OverlayRow[];
  onBack: () => void;
  onMore: () => void;
  rgb: [number, number, number];
}

export function ItemOverlay({ title, rows, onBack, onMore, rgb }: ItemOverlayProps) {
  const accent = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
  const accentBg = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.06)`;
  const accentBorder = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.15)`;
  const btnBg = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.08)`;

  return (
    <motion.div
      initial={{ x: '-30%', opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ x: '-30%', opacity: 0 }}
      transition={{ type: 'spring', stiffness: 400, damping: 35 }}
      style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden', padding: '4px 0' }}
    >
      {/* Back */}
      <button
        onClick={onBack}
        style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '16px 20px', width: '100%', background: 'none', border: 'none', borderBottom: `1px solid ${accentBorder}`, color: accent, cursor: 'pointer', fontSize: 15, fontWeight: 600, textAlign: 'left', transition: 'background 0.2s' }}
        onMouseEnter={(e) => { e.currentTarget.style.background = accentBg; }}
        onMouseLeave={(e) => { e.currentTarget.style.background = 'none'; }}
      >
        <span style={{ fontSize: 16 }}>←</span>
        <span>{title}</span>
      </button>

      {/* Rows */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '8px 0' }}>
        {rows.map((row) => (
          <button
            key={row.label}
            onClick={row.action}
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 20px', width: '100%', background: 'none', border: 'none', color: '#ddd', cursor: row.action ? 'pointer' : 'default', transition: 'background 0.2s, color 0.2s', fontSize: 14, textAlign: 'left' }}
            onMouseEnter={(e) => { e.currentTarget.style.background = accentBg; e.currentTarget.style.color = accent; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = 'none'; e.currentTarget.style.color = '#ddd'; }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: 3, minWidth: 0, flex: 1 }}>
              <span style={{ fontWeight: 500 }}>{row.label}</span>
              {row.detail && <span style={{ fontSize: 11, color: '#666', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{row.detail}</span>}
            </div>
            {row.action && <span style={{ color: '#555', fontSize: 13, flexShrink: 0, marginLeft: 8 }}>→</span>}
          </button>
        ))}
      </div>

      {/* Separator + More button */}
      <div style={{ padding: '0 20px' }}><AnimatedDashedLine color={accent} opacity={0.2} speed={1.5} /></div>
      <button
        onClick={onMore}
        style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '16px 20px', margin: '12px 16px 16px', background: btnBg, border: `1px solid ${accentBorder}`, borderRadius: 6, color: accent, cursor: 'pointer', fontSize: 13, fontWeight: 700, letterSpacing: '0.05em', transition: 'all 0.2s' }}
        onMouseEnter={(e) => { e.currentTarget.style.background = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.14)`; e.currentTarget.style.boxShadow = `0 0 20px rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.2)`; }}
        onMouseLeave={(e) => { e.currentTarget.style.background = btnBg; e.currentTarget.style.boxShadow = 'none'; }}
      >
        <span>ПОВЕЧЕ →</span>
      </button>
    </motion.div>
  );
}
