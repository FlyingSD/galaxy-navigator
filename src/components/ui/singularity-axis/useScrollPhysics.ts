import { useState, useRef, useCallback, useEffect } from 'react';
import type { ArcConfig } from './types';
import { ARC_DEFAULTS } from './arc-config';

interface ScrollPhysics {
  pos: number;
  focusedIdx: number;
  push: (delta: number) => void;
  jumpTo: (idx: number) => void;
}

export function useScrollPhysics(
  itemCount: number,
  config: ArcConfig = ARC_DEFAULTS,
): ScrollPhysics {
  const offset = useRef(0);
  const vel = useRef(0);
  const raf = useRef<number | null>(null);
  const [pos, setPos] = useState(0);

  const clamp = useCallback(
    (v: number) => {
      if (itemCount <= 1) return 0;
      return Math.max(-0.3, Math.min(v, itemCount - 0.7));
    },
    [itemCount],
  );

  // Tick stored in ref — updated via effect to avoid "access before declared"
  const tickRef = useRef<() => void>(() => undefined);

  useEffect(() => {
    tickRef.current = () => {
      let v = vel.current;
      let p = offset.current;

      if (Math.abs(v) > 0.03) {
        v *= config.friction;
        p += v;
        p = clamp(p);
      } else {
        v = 0;
        const target = Math.round(p);
        const diff = target - p;
        if (Math.abs(diff) > 0.004) {
          p += diff * config.snapK;
        } else {
          p = target;
        }
      }

      vel.current = v;
      offset.current = p;
      setPos(p);

      if (Math.abs(v) > 0.002 || Math.abs(Math.round(p) - p) > 0.004) {
        raf.current = requestAnimationFrame(() => tickRef.current());
      }
    };
  }, [clamp, config.friction, config.snapK]);

  const scheduleTick = useCallback(() => {
    if (raf.current) cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(() => tickRef.current());
  }, []);

  const push = useCallback(
    (delta: number) => {
      vel.current += delta * config.wheelSens;
      offset.current += delta * config.wheelSens;
      offset.current = clamp(offset.current);
      setPos(offset.current);
      scheduleTick();
    },
    [clamp, config.wheelSens, scheduleTick],
  );

  const jumpTo = useCallback((idx: number) => {
    vel.current = 0;
    offset.current = idx;
    setPos(idx);
  }, []);

  useEffect(() => {
    return () => {
      if (raf.current) cancelAnimationFrame(raf.current);
    };
  }, []);

  return { pos, focusedIdx: Math.round(pos), push, jumpTo };
}
