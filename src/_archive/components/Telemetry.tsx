import { useEffect, useRef, useState } from 'react';
import { useAppStore } from '../stores/useAppStore';
import { cameraTelemetry } from '../core/galaxyRefs';

export function Telemetry() {
  const flyTarget = useAppStore((s) => s.flyTarget);
  const [fps, setFps] = useState(0);
  const [coords, setCoords] = useState({ x: 0, y: 0, z: 0, dist: 0 });

  const frameCountRef = useRef(0);
  const lastTimeRef = useRef(0);
  const rafIdRef = useRef(0);

  useEffect(() => {
    lastTimeRef.current = performance.now();
    const tick = () => {
      frameCountRef.current++;
      const now = performance.now();
      const elapsed = now - lastTimeRef.current;

      if (elapsed >= 500) {
        setFps(Math.round((frameCountRef.current * 1000) / elapsed));
        frameCountRef.current = 0;
        lastTimeRef.current = now;

        // Read telemetry at same interval (2x per second, no extra renders)
        setCoords({
          x: Math.round(cameraTelemetry.position.x),
          y: Math.round(cameraTelemetry.position.y),
          z: Math.round(cameraTelemetry.position.z),
          dist: Math.round(cameraTelemetry.distFromOrigin),
        });
      }

      rafIdRef.current = requestAnimationFrame(tick);
    };

    rafIdRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafIdRef.current);
  }, []);

  const status = flyTarget ? 'Полет' : 'Свободен';

  return (
    <div className="fixed bottom-4 left-4 z-20 bg-black/80 border border-blue-500/20 rounded-lg p-2.5 text-[10px] text-white/70 font-mono space-y-0.5 min-w-[160px] pointer-events-none">
      <div>
        Статус: <span className={flyTarget ? 'text-yellow-400' : 'text-green-400'}>{status}</span>
      </div>
      <div>
        FPS: <span className={fps < 30 ? 'text-red-400' : 'text-green-400'}>{fps}</span>
      </div>
      <div className="border-t border-white/10 mt-1 pt-1">
        X: <span className="text-blue-300">{coords.x}</span>{' '}
        Y: <span className="text-green-300">{coords.y}</span>{' '}
        Z: <span className="text-red-300">{coords.z}</span>
      </div>
      <div>
        Разст: <span className="text-amber-300">{coords.dist}</span> u
      </div>
    </div>
  );
}
