import { useRef, useEffect } from 'react';
import type { AxisNode, ArcConfig } from './types';
import { ARC_DEFAULTS, col } from './arc-config';

interface ArcCanvasProps {
  viewH: number;
  path: AxisNode[];
  activeIdx: number;
  config?: ArcConfig;
}

export function ArcCanvas({
  viewH,
  path,
  activeIdx,
  config = ARC_DEFAULTS,
}: ArcCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const W = 400;
    canvas.width = W;
    canvas.height = viewH;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, W, viewH);

    const cy = viewH / 2;

    path.forEach((_, depth) => {
      const isActive = depth === activeIdx;
      const distFromActive = Math.abs(depth - activeIdx);
      const R = config.baseRadius * Math.pow(config.shrinkFactor, distFromActive);
      const cx = -(R * 0.82);
      const c = col(depth);

      // Arc segment
      ctx.beginPath();
      ctx.arc(cx, cy, R, -config.maxAngle, config.maxAngle);
      ctx.strokeStyle = isActive ? `${c.accent}60` : `${c.accent}20`;
      ctx.lineWidth = isActive ? 2.5 : 1.5;
      ctx.stroke();

      // Gear teeth
      if (isActive) {
        const teethCount = 24;
        for (let t = 0; t <= teethCount; t++) {
          const angle =
            -config.maxAngle + (t / teethCount) * (config.maxAngle * 2);
          const ix = cx + R * Math.cos(angle);
          const iy = cy + R * Math.sin(angle);
          const ox = cx + (R + 8) * Math.cos(angle);
          const oy = cy + (R + 8) * Math.sin(angle);
          ctx.beginPath();
          ctx.moveTo(ix, iy);
          ctx.lineTo(ox, oy);
          ctx.strokeStyle = `${c.accent}30`;
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      }

      // Lens dot at θ=0 (3 o'clock)
      if (isActive) {
        const lx = cx + R;
        const ly = cy;
        ctx.beginPath();
        ctx.arc(lx, ly, 6, 0, Math.PI * 2);
        ctx.fillStyle = c.accent;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(lx, ly, 12, 0, Math.PI * 2);
        ctx.strokeStyle = `${c.accent}50`;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    });
  }, [viewH, path, activeIdx, config]);

  return (
    <canvas
      ref={canvasRef}
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        width: 400,
        height: viewH,
        zIndex: 2,
        pointerEvents: 'none',
      }}
    />
  );
}
