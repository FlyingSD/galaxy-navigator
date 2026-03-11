import { useEffect, useRef, useState } from 'react';
import { useAppStore } from '../stores/useAppStore';

export function Telemetry() {
  const flyTarget = useAppStore((s) => s.flyTarget);
  const [fps, setFps] = useState(0);

  const frameCountRef = useRef(0);
  const lastTimeRef = useRef(0);
  const rafIdRef = useRef(0);

  useEffect(() => {
    lastTimeRef.current = performance.now();
    const tick = () => {
      frameCountRef.current++;
      const now = performance.now();
      const elapsed = now - lastTimeRef.current;

      if (elapsed >= 1000) {
        setFps(Math.round((frameCountRef.current * 1000) / elapsed));
        frameCountRef.current = 0;
        lastTimeRef.current = now;
      }

      rafIdRef.current = requestAnimationFrame(tick);
    };

    rafIdRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafIdRef.current);
  }, []);

  const status = flyTarget ? 'Полет' : 'Свободен';

  return (
    <div className="fixed bottom-4 left-4 z-20 bg-black/80 border border-blue-500/20 rounded-lg p-2.5 text-[10px] text-white/70 font-mono space-y-1 min-w-[120px] pointer-events-none">
      <div>
        Статус: <span className={flyTarget ? 'text-yellow-400' : 'text-green-400'}>{status}</span>
      </div>
      <div>
        FPS: <span className={fps < 30 ? 'text-red-400' : 'text-green-400'}>{fps}</span>
      </div>
    </div>
  );
}
