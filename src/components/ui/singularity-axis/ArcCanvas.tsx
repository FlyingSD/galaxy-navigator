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

    const W = 500;
    canvas.width = W;
    canvas.height = viewH;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, W, viewH);

    const cy = viewH / 2;

    const hex = (v: number) => Math.round(Math.min(255, v)).toString(16).padStart(2, '0');

    // ── Phase 1: Light spill — each arc emits light toward neighbors (additive) ──
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    path.forEach((_, depth) => {
      const distFromActive = Math.abs(depth - activeIdx);
      const R = config.baseRadius * Math.pow(config.shrinkFactor, distFromActive);
      const ringCx = -(R * 0.45);
      const c = col(depth);
      const intensity = depth === activeIdx ? 1 : Math.max(0.2, 0.5 - distFromActive * 0.12);
      const gap = R * (1 - config.shrinkFactor);
      const spillDist = gap * 0.9;
      const steps = 14;

      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        const fade = (1 - t) * (1 - t); // quadratic falloff
        const alpha = Math.round(12 * intensity * fade);
        if (alpha < 1) continue;

        // Outward (toward larger/active ring)
        ctx.beginPath();
        ctx.arc(ringCx, cy, R + spillDist * t, -config.maxAngle, config.maxAngle);
        ctx.strokeStyle = `${c.accent}${hex(alpha)}`;
        ctx.lineWidth = 3;
        ctx.stroke();

        // Inward (toward smaller/parent ring)
        const innerR = R - spillDist * t;
        if (innerR > 10) {
          ctx.beginPath();
          ctx.arc(ringCx, cy, innerR, -config.maxAngle, config.maxAngle);
          ctx.strokeStyle = `${c.accent}${hex(alpha)}`;
          ctx.lineWidth = 3;
          ctx.stroke();
        }
      }
    });
    ctx.restore();

    // ── Phase 2: Core arcs (back-to-front) ──
    const sorted = path.map((_, depth) => depth).sort((a, b) => {
      const da = Math.abs(a - activeIdx);
      const db = Math.abs(b - activeIdx);
      return db - da;
    });

    sorted.forEach((depth) => {
      const isActive = depth === activeIdx;
      const distFromActive = Math.abs(depth - activeIdx);
      const R = config.baseRadius * Math.pow(config.shrinkFactor, distFromActive);
      const cx = -(R * 0.45);
      const c = col(depth);
      const intensity = isActive ? 1 : Math.max(0.25, 0.6 - distFromActive * 0.15);

      // Tight glow around the line itself
      ctx.beginPath();
      ctx.arc(cx, cy, R, -config.maxAngle, config.maxAngle);
      ctx.strokeStyle = `${c.accent}${hex(16 * intensity)}`;
      ctx.lineWidth = 10 * intensity;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, R, -config.maxAngle, config.maxAngle);
      ctx.strokeStyle = `${c.accent}${hex(30 * intensity)}`;
      ctx.lineWidth = 4 * intensity;
      ctx.stroke();

      // Core line
      ctx.beginPath();
      ctx.arc(cx, cy, R, -config.maxAngle, config.maxAngle);
      ctx.strokeStyle = `${c.accent}${hex(160 * intensity)}`;
      ctx.lineWidth = isActive ? 2.5 : 1.5;
      ctx.stroke();

      if (isActive) {
        ctx.beginPath();
        ctx.arc(cx, cy, R, -config.maxAngle, config.maxAngle);
        ctx.strokeStyle = `${c.accent}cc`;
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      // Gear teeth (active only, also glowing)
      if (isActive) {
        const teethCount = 24;
        for (let t = 0; t <= teethCount; t++) {
          const angle = -config.maxAngle + (t / teethCount) * (config.maxAngle * 2);
          const ix = cx + R * Math.cos(angle);
          const iy = cy + R * Math.sin(angle);
          const ox = cx + (R + 8) * Math.cos(angle);
          const oy = cy + (R + 8) * Math.sin(angle);
          ctx.beginPath();
          ctx.moveTo(ix, iy);
          ctx.lineTo(ox, oy);
          ctx.strokeStyle = `${c.accent}25`;
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      }

      // Lens dot at θ=0
      if (isActive) {
        const lx = cx + R;
        const ly = cy;
        // Glow halo
        ctx.save();
        ctx.beginPath();
        ctx.arc(lx, ly, 8, 0, Math.PI * 2);
        ctx.shadowBlur = 16;
        ctx.shadowColor = c.accent;
        ctx.fillStyle = `${c.accent}30`;
        ctx.fill();
        ctx.restore();
        // Core dot
        ctx.beginPath();
        ctx.arc(lx, ly, 5, 0, Math.PI * 2);
        ctx.fillStyle = c.accent;
        ctx.fill();
        // Ring
        ctx.beginPath();
        ctx.arc(lx, ly, 11, 0, Math.PI * 2);
        ctx.strokeStyle = `${c.accent}40`;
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
        width: 500,
        height: viewH,
        zIndex: 2,
        pointerEvents: 'none',
      }}
    />
  );
}
