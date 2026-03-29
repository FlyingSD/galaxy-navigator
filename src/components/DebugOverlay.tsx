import { useEffect, useRef, useState } from 'react';
import { useAppStore } from '../stores/useAppStore';
import { worldOffset, cameraQuat, flightState } from '../core/floatingOrigin';
import { eventLog } from '../core/debugLog';

export function DebugOverlay() {
  const [visible, setVisible] = useState(false);
  const [tick, setTick] = useState(0);

  // FPS counter
  const fpsRef = useRef(0);
  const frameCount = useRef(0);
  const lastFpsTime = useRef(performance.now());

  // Toggle with ~ (Backquote) — skip when typing in input fields
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Backquote') {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        e.preventDefault();
        setVisible((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Refresh loop — update every 200ms for readability (not every frame)
  useEffect(() => {
    if (!visible) return;
    const id = setInterval(() => setTick((t) => t + 1), 200);
    return () => clearInterval(id);
  }, [visible]);

  // FPS via rAF
  useEffect(() => {
    let rafId = 0;
    const loop = () => {
      frameCount.current++;
      const now = performance.now();
      if (now - lastFpsTime.current >= 1000) {
        fpsRef.current = Math.round((frameCount.current * 1000) / (now - lastFpsTime.current));
        frameCount.current = 0;
        lastFpsTime.current = now;
      }
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, []);

  if (!visible) return null;

  // Suppress unused variable — tick drives re-renders
  void tick;

  // Read current state
  const store = useAppStore.getState();
  const pos = worldOffset;
  const fps = fpsRef.current;
  const intensity = flightState.intensity;

  // Scene label
  const sceneLabel =
    store.activeScene.type === 'star-detail'
      ? `star-detail (${store.activeScene.systemId})`
      : 'galaxy';

  // Selection
  const selection = store.selectedPlanet?.name ?? store.viewingStar ?? 'none';
  const cameraTarget = store.cameraTarget
    ? `${store.cameraTarget.radius.toFixed(1)}r @ (${store.cameraTarget.position.x.toFixed(1)}, ${store.cameraTarget.position.y.toFixed(1)}, ${store.cameraTarget.position.z.toFixed(1)})`
    : 'none';

  // Distance from origin
  const dist = pos.length();

  // Fly target info
  const flyInfo = store.flyTarget
    ? `→ ${store.flyTarget.label ?? store.flyTarget.systemId ?? 'target'} (${store.flyTarget.isApproach ? 'approach' : 'depart'})`
    : 'none';

  // Quaternion as euler for readability
  const q = cameraQuat;
  const sinr = 2 * (q.w * q.x + q.y * q.z);
  const cosr = 1 - 2 * (q.x * q.x + q.y * q.y);
  const pitch = Math.round((Math.atan2(sinr, cosr) * 180) / Math.PI);
  const sinp = 2 * (q.w * q.y - q.z * q.x);
  const yaw = Math.round((Math.asin(Math.max(-1, Math.min(1, sinp))) * 180) / Math.PI);
  const siny = 2 * (q.w * q.z + q.x * q.y);
  const cosy = 1 - 2 * (q.y * q.y + q.z * q.z);
  const roll = Math.round((Math.atan2(siny, cosy) * 180) / Math.PI);

  return (
    <div className="fixed top-12 right-4 z-50 bg-black/90 border border-cyan-500/30 rounded-lg p-3 text-[10px] font-mono text-white/80 min-w-[280px] max-h-[90vh] overflow-y-auto pointer-events-none select-none">
      {/* Header */}
      <div className="text-cyan-400 font-bold text-[11px] mb-2 border-b border-cyan-500/20 pb-1">
        DEBUG <span className="text-white/30 font-normal ml-2">~ toggle</span>
      </div>

      {/* Live Data */}
      <div className="space-y-0.5">
        <Row
          label="FPS"
          value={fps}
          color={fps < 30 ? '#f87171' : fps < 55 ? '#fbbf24' : '#4ade80'}
        />
        <Divider label="CAMERA" />
        <Row label="pos" value={`${pos.x.toFixed(1)}, ${pos.y.toFixed(1)}, ${pos.z.toFixed(1)}`} />
        <Row label="rot°" value={`P${pitch} Y${yaw} R${roll}`} />
        <Row label="dist" value={`${dist.toFixed(1)} u`} hint="от origin" />
        <Divider label="SCENE" />
        <Row label="scene" value={sceneLabel} />
        <Row label="select" value={selection} />
        <Row label="follow" value={cameraTarget} />
        <Row label="flyTo" value={flyInfo} />
        <Divider label="WARP" />
        <Bar label="intensity" value={intensity} />
        <Row
          label="constellation"
          value={store.focusedConstellation ?? store.viewingConstellation ?? 'none'}
        />
      </div>

      {/* Event Log */}
      <div className="mt-2 border-t border-cyan-500/20 pt-1">
        <div className="text-cyan-400/60 text-[9px] mb-1">EVENT LOG</div>
        {eventLog.length === 0 ? (
          <div className="text-white/20">no events yet</div>
        ) : (
          [...eventLog].reverse().map((e, i) => (
            <div key={i} className="text-white/50 leading-tight">
              <span className="text-cyan-400/40">{e.time.toFixed(1)}s</span> {e.event}
            </div>
          ))
        )}
      </div>

      {/* Legend */}
      <div className="mt-2 border-t border-white/10 pt-1 text-white/20 text-[9px] leading-relaxed">
        pos = worldOffset (камера позиция)
        <br />
        rot° = Pitch Yaw Roll
        <br />
        dist = разстояние от (0,0,0)
        <br />
        intensity = warp particles 0→1
        <br />
        follow = setCameraTarget (планета)
        <br />
        approach = забавяне, depart = ускорение
      </div>
    </div>
  );
}

// --- Small UI helpers ---

function Row({
  label,
  value,
  color,
  hint,
}: {
  label: string;
  value: string | number;
  color?: string;
  hint?: string;
}) {
  return (
    <div className="flex justify-between gap-2">
      <span className="text-white/40">{label}</span>
      <span className="text-right truncate max-w-[180px]" style={color ? { color } : undefined}>
        {value}
        {hint && <span className="text-white/20 ml-1">{hint}</span>}
      </span>
    </div>
  );
}

function Divider({ label }: { label: string }) {
  return (
    <div className="text-cyan-400/40 text-[9px] mt-1.5 mb-0.5 border-t border-white/5 pt-1">
      {label}
    </div>
  );
}

function Bar({ label, value }: { label: string; value: number }) {
  const pct = Math.round(value * 100);
  return (
    <div className="flex items-center gap-2">
      <span className="text-white/40 w-14 shrink-0">{label}</span>
      <div className="flex-1 h-1.5 bg-white/10 rounded overflow-hidden">
        <div
          className="h-full bg-cyan-400 rounded transition-all duration-200"
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="text-white/50 w-8 text-right">{pct}%</span>
    </div>
  );
}
