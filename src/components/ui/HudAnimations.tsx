import { motion } from 'framer-motion';
import { X } from 'lucide-react';

interface ScanningLineProps { height?: number | string; color?: string; duration?: number; }

export function ScanningLine({ height = '100%', color = 'white', duration = 2 }: ScanningLineProps) {
  return (
    <div style={{ position: 'relative', overflow: 'hidden', width: 2, height, background: 'rgba(255,255,255,0.08)' }}>
      <motion.div
        animate={{ top: ['-3%', '103%'], opacity: [0.5, 0.7, 0.8, 0.7, 0.5] }}
        transition={{ duration, repeat: Infinity, ease: 'easeInOut' }}
        style={{ position: 'absolute', width: '100%', height: '6%', background: `linear-gradient(to bottom, transparent 0%, ${color}66 25%, ${color} 50%, ${color}66 75%, transparent 100%)`, filter: 'blur(0.5px)' }}
      />
    </div>
  );
}

interface AnimatedDashedLineProps { width?: number | string; color?: string; opacity?: number; speed?: number; }

export function AnimatedDashedLine({ width = '100%', color = 'white', opacity = 0.2, speed = 1 }: AnimatedDashedLineProps) {
  return (
    <svg width={width} height="2" style={{ overflow: 'visible', display: 'block' }}>
      <line x1="0" y1="1" x2="100%" y2="1" stroke={color} strokeWidth="1" strokeDasharray="4, 4" opacity={opacity}>
        <animate attributeName="stroke-dashoffset" from="0" to="8" dur={`${speed}s`} repeatCount="indefinite" />
      </line>
    </svg>
  );
}

interface HoverLabelProps { text: string; color?: string; onClick?: () => void; }

export function HoverLabel({ text, color = 'white', onClick }: HoverLabelProps) {
  return (
    <motion.button
      onClick={onClick}
      style={{ background: 'none', border: 'none', padding: '8px 0', cursor: 'pointer', fontSize: 14, fontWeight: 300, letterSpacing: '0.15em', textTransform: 'uppercase' as const, color: 'rgba(255,255,255,0.45)', transition: 'color 0.3s, letter-spacing 0.3s, filter 0.3s', textAlign: 'left' as const, width: '100%' }}
      whileHover={{ color, letterSpacing: '0.25em', filter: `drop-shadow(0 0 8px ${color})` }}
    >
      {text}
    </motion.button>
  );
}

interface RotatingCloseButtonProps { onClick?: () => void; size?: number; }

export function RotatingCloseButton({ onClick, size = 16 }: RotatingCloseButtonProps) {
  return (
    <motion.button
      onClick={onClick}
      style={{ padding: 6, border: '1px solid rgba(255,255,255,0.1)', borderRadius: '50%', background: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'rgba(255,255,255,0.35)' }}
      whileHover={{ rotate: 90, backgroundColor: 'rgba(255,255,255,0.1)', borderColor: 'rgba(255,255,255,0.4)', color: '#fff' }}
      transition={{ type: 'tween', duration: 0.05 }}
    >
      <X size={size} />
    </motion.button>
  );
}

interface ConnectorLineProps { color?: string; active?: boolean; }

export function ConnectorLine({ color = 'rgba(62, 218, 224, 0.3)', active = false }: ConnectorLineProps) {
  if (!active) return null;
  return (
    <motion.div
      initial={{ scaleX: 0, opacity: 0 }}
      animate={{ scaleX: 1, opacity: 1 }}
      exit={{ scaleX: 0, opacity: 0 }}
      transition={{ duration: 0.4, ease: 'easeOut' }}
      style={{ height: 1, flex: 1, transformOrigin: 'left', position: 'relative', overflow: 'visible' }}
    >
      <svg width="100%" height="2" style={{ overflow: 'visible', display: 'block' }}>
        <line x1="0" y1="1" x2="100%" y2="1" stroke={color} strokeWidth="1" strokeDasharray="4, 4">
          <animate attributeName="stroke-dashoffset" from="0" to="8" dur="1s" repeatCount="indefinite" />
        </line>
      </svg>
    </motion.div>
  );
}
