import { useEffect, useRef } from 'react';
import { worldOffset } from '../../core/floatingOrigin';
import { octree, PARSEC_TO_UNIT, type StarPosition } from '../../core/starPositions';
import { UNITS_TO_LY } from '../../lib/scaleUtils';
import { BRIGHT_NAMES_BG } from '../../data/brightStars';
import { useAppStore } from '../../stores/useAppStore';
import { CONSTELLATION_NAMES_BG } from '../../data/constellationNames';

/**
 * Proximity radar — vertical strip showing nearby objects as glowing dots.
 * Closer = brighter + bigger. Logarithmic scale. Updates via rAF.
 * Sci-fi navigation feel: dots slide as you move through space.
 */

const QUERY_RADIUS = PARSEC_TO_UNIT * 150; // ~500 light years radius
const BAR_HEIGHT = 400; // px
const MAX_DOTS = 8;
// UNITS_TO_LY imported from scaleUtils

interface NearbyObject {
  name: string;
  distLy: number;
  brightness: number; // 0-1, based on magnitude + distance
  isSun: boolean;
}

export function ScaleIndicator() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const contextLabelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const contextLabel = contextLabelRef.current;
    if (!canvas || !contextLabel) return;

    canvas.width = 120;
    canvas.height = BAR_HEIGHT;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let frameId: number;
    let lastQuery = 0;
    let nearby: NearbyObject[] = [];

    const tick = (now: number) => {
      const cx = worldOffset.x;
      const cy = worldOffset.y;
      const cz = worldOffset.z;

      // Query every 300ms (octree query is fast but no need for 60fps)
      if (now - lastQuery > 300) {
        lastQuery = now;
        // Octree is built asynchronously — skip until ready
        if (!octree) return;
        // queryRadius returns OctreeNodes — extract star objects from leaf nodes
        const nodes = octree.queryRadius(cx, cy, cz, QUERY_RADIUS);
        const candidates: StarPosition[] = [];
        for (const node of nodes) {
          for (const obj of node.objects) {
            candidates.push(obj as unknown as StarPosition);
          }
        }

        // Distance from origin (Sun)
        const sunDist = Math.sqrt(cx * cx + cy * cy + cz * cz) * UNITS_TO_LY;

        const objects: NearbyObject[] = [];

        // Add Sun
        objects.push({
          name: 'Слънце',
          distLy: sunDist,
          brightness: Math.max(0.2, 1 - sunDist / 50),
          isSun: true,
        });

        // Add nearby stars (sorted by distance, take brightest)
        const starObjects: NearbyObject[] = [];
        for (const star of candidates) {
          const dx = star.x - cx, dy = star.y - cy, dz = star.z - cz;
          const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
          const distLy = dist * UNITS_TO_LY;
          if (distLy < 0.1) continue; // skip if on top of it

          const nameBg = star.hr ? BRIGHT_NAMES_BG[star.hr] : undefined;
          if (!nameBg) continue; // show ONLY named bright stars

          const name = nameBg ?? star.name ?? (star.hr ? `HR ${star.hr}` : star.hd ? `HD ${star.hd}` : '');
          const brightness = Math.max(0.15, Math.min(1, (6 - star.mag) / 6 * (1 - distLy / 500)));

          starObjects.push({ name, distLy, brightness, isSun: false });
        }

        starObjects.sort((a, b) => a.distLy - b.distLy);
        objects.push(...starObjects.slice(0, MAX_DOTS - 1));
        objects.sort((a, b) => b.distLy - a.distLy); // far first (top)

        nearby = objects;

        // Update context label
        const store = useAppStore.getState();
        const scene = store.activeScene;
        let label = 'МЛЕЧЕН ПЪТ';
        if (scene.type === 'star-detail' && store.viewingStar) {
          label = store.viewingStar.toUpperCase();
        } else if (store.focusedConstellation) {
          label = (CONSTELLATION_NAMES_BG[store.focusedConstellation] ?? store.focusedConstellation).toUpperCase();
        } else if (scene.type === 'constellation-detail' && store.viewingConstellation) {
          label = (CONSTELLATION_NAMES_BG[store.viewingConstellation] ?? store.viewingConstellation).toUpperCase();
        }
        contextLabel.textContent = label;
      }

      // ─── Draw ─────────────────────────────────────────────────
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const lineX = canvas.width - 12;

      // Vertical base line
      ctx.beginPath();
      ctx.moveTo(lineX, 10);
      ctx.lineTo(lineX, BAR_HEIGHT - 10);
      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // "YOU" marker in center
      const youY = BAR_HEIGHT / 2;
      ctx.beginPath();
      ctx.arc(lineX, youY, 5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(62, 218, 224, 1)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(lineX, youY, 9, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(62, 218, 224, 0.5)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Pulse glow on YOU
      const pulse = 0.15 + Math.sin(now * 0.003) * 0.1;
      ctx.beginPath();
      ctx.arc(lineX, youY, 12, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(62, 218, 224, ${pulse})`;
      ctx.lineWidth = 1;
      ctx.stroke();

      // Draw nearby objects
      if (nearby.length === 0) { frameId = requestAnimationFrame(tick); return; }

      const maxDist = Math.max(...nearby.map((o) => o.distLy), 1);

      for (let idx = 0; idx < nearby.length; idx++) {
        const obj = nearby[idx];
        // Logarithmic position: close objects near YOU (center), far objects toward top
        const logDist = Math.log10(obj.distLy + 1) / Math.log10(maxDist + 1);
        // Map: 0 (close) → youY (center), 1 (far) → 15 (top)
        const dotY = youY - logDist * (youY - 15);
        const clampedY = Math.max(12, Math.min(BAR_HEIGHT - 12, dotY));

        const dotR = 2.5 + obj.brightness * 3;
        const alpha = 0.4 + obj.brightness * 0.6;

        // Dot
        ctx.beginPath();
        ctx.arc(lineX, clampedY, dotR, 0, Math.PI * 2);
        ctx.fillStyle = obj.isSun
          ? `rgba(255, 200, 80, ${alpha})`
          : `rgba(255, 255, 255, ${alpha})`;
        ctx.fill();

        // Glow
        if (obj.brightness > 0.4) {
          ctx.beginPath();
          ctx.arc(lineX, clampedY, dotR + 3, 0, Math.PI * 2);
          ctx.strokeStyle = obj.isSun
            ? `rgba(255, 200, 80, ${alpha * 0.2})`
            : `rgba(255, 255, 255, ${alpha * 0.15})`;
          ctx.lineWidth = 1;
          ctx.stroke();
        }

        // Name label (only for bright / named objects)
        if (obj.brightness > 0.25 || obj.isSun) {
          ctx.font = `${obj.brightness > 0.5 ? 700 : 500} ${obj.isSun ? 11 : 10}px Inter, system-ui, sans-serif`;
          ctx.fillStyle = `rgba(255, 255, 255, ${0.4 + obj.brightness * 0.5})`;
          ctx.textAlign = 'right';
          ctx.fillText(obj.name, lineX - dotR - 8, clampedY + 3);

          // Distance
          const distStr = obj.distLy < 1
            ? `${(obj.distLy * 1000).toFixed(0)} AU`
            : `${obj.distLy.toFixed(1)} св.г.`;
          ctx.font = '400 8px Inter, system-ui, sans-serif';
          ctx.fillStyle = `rgba(255, 255, 255, ${0.25 + obj.brightness * 0.2})`;
          ctx.fillText(distStr, lineX - dotR - 8, clampedY + 14);
        }
      }

      frameId = requestAnimationFrame(tick);
    };

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, []);

  return (
    <div
      style={{
        position: 'absolute',
        right: 8,
        top: '50%',
        transform: 'translateY(-50%)',
        zIndex: 15,
        pointerEvents: 'none',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'flex-end',
      }}
    >
      {/* Context label */}
      <div
        ref={contextLabelRef}
        style={{
          fontSize: 11,
          fontWeight: 600,
          letterSpacing: '0.1em',
          color: 'rgba(255,255,255,0.3)',
          marginBottom: 4,
          textAlign: 'right',
        }}
      />
      <canvas ref={canvasRef} style={{ display: 'block' }} />
    </div>
  );
}
