/**
 * useAxisPhysics — rAF physics loop for Singularity Axis.
 *
 * Handles: scroll velocity, magnetic viscosity near items, soft snap, drag.
 * All DOM updates happen in the onUpdate callback — no React re-renders.
 */
import { useRef, useEffect, useCallback } from 'react';

export interface AxisItem {
  id: string;
  y: number; // 0..1 normalized position on axis
}

export interface PhysicsState {
  lensPos: number;   // 0..1 display position (lerped)
  velocity: number;  // current velocity
}

interface PhysicsConfig {
  scrollSens?: number;
  maxVelocity?: number;
  friction?: number;
  lerpSpeed?: number;
  viscosityRange?: number;
  viscosityMin?: number;
  snapRange?: number;
  snapThreshold?: number;
}

const DEFAULTS: Required<PhysicsConfig> = {
  scrollSens: 0.0006,
  maxVelocity: 0.015,
  friction: 0.85,
  lerpSpeed: 0.12,
  viscosityRange: 0.025,
  viscosityMin: 0.25,
  snapRange: 0.04,
  snapThreshold: 0.003,
};

export function useAxisPhysics(
  items: AxisItem[],
  onUpdate: (state: PhysicsState) => void,
  config?: PhysicsConfig,
) {
  const cfg = { ...DEFAULTS, ...config };

  const targetPos = useRef(0.35); // start near Sun-ish area
  const displayPos = useRef(0.35);
  const velocity = useRef(0);
  const isDragging = useRef(false);
  const lastDragY = useRef(0);
  const rafId = useRef(0);
  const itemsRef = useRef(items);
  const onUpdateRef = useRef(onUpdate);
  const axisHeight = useRef(window.innerHeight - 60); // top + bottom margin

  // Keep refs current (in effect to satisfy ESLint react-hooks/refs)
  useEffect(() => { itemsRef.current = items; }, [items]);
  useEffect(() => { onUpdateRef.current = onUpdate; }, [onUpdate]);

  // ── rAF loop ──────────────────────────────────────────────────────────

  useEffect(() => {
    let lastTime = performance.now();

    function loop(now: number) {
      const dt = Math.min((now - lastTime) / 16.67, 3);
      lastTime = now;

      const its = itemsRef.current;

      if (!isDragging.current) {
        // Magnetic viscosity
        let viscosity = 1;
        for (const it of its) {
          const gap = Math.abs(it.y - targetPos.current);
          if (gap < cfg.viscosityRange) {
            viscosity = Math.min(viscosity, cfg.viscosityMin + (gap / cfg.viscosityRange) * (1 - cfg.viscosityMin));
          }
        }

        // Apply velocity
        targetPos.current += velocity.current * dt * viscosity;
        velocity.current *= Math.pow(cfg.friction, dt);

        // Soft snap when nearly stopped
        if (Math.abs(velocity.current) < cfg.snapThreshold) {
          let nearestDist = Infinity;
          let nearestY = targetPos.current;
          for (const it of its) {
            const d = Math.abs(it.y - targetPos.current);
            if (d < nearestDist && d < cfg.snapRange) {
              nearestDist = d;
              nearestY = it.y;
            }
          }
          if (nearestDist < cfg.snapRange) {
            targetPos.current += (nearestY - targetPos.current) * 0.04 * dt;
          }
        }
      }

      // Clamp
      targetPos.current = Math.max(0, Math.min(1, targetPos.current));

      // Smooth display
      displayPos.current += (targetPos.current - displayPos.current) * cfg.lerpSpeed * dt;

      // Callback
      onUpdateRef.current({
        lensPos: displayPos.current,
        velocity: velocity.current,
      });

      rafId.current = requestAnimationFrame(loop);
    }

    rafId.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId.current);
  }, [cfg.friction, cfg.lerpSpeed, cfg.snapRange, cfg.snapThreshold, cfg.viscosityMin, cfg.viscosityRange]);

  // ── Scroll handler ────────────────────────────────────────────────────

  const handleWheel = useCallback((e: WheelEvent) => {
    e.preventDefault();
    const norm = Math.sign(e.deltaY) * Math.min(Math.abs(e.deltaY), 100) / 100;

    // Viscosity for scroll too
    let visc = 1;
    for (const it of itemsRef.current) {
      const gap = Math.abs(it.y - targetPos.current);
      if (gap < cfg.viscosityRange) {
        visc = Math.min(visc, cfg.viscosityMin + (gap / cfg.viscosityRange) * (1 - cfg.viscosityMin));
      }
    }

    velocity.current += norm * cfg.scrollSens * visc;
    velocity.current = Math.max(-cfg.maxVelocity, Math.min(cfg.maxVelocity, velocity.current));
  }, [cfg.maxVelocity, cfg.scrollSens, cfg.viscosityMin, cfg.viscosityRange]);

  // ── Drag handlers ─────────────────────────────────────────────────────

  const handleDragStart = useCallback((clientY: number) => {
    isDragging.current = true;
    lastDragY.current = clientY;
    velocity.current = 0;
  }, []);

  const handleDragMove = useCallback((clientY: number) => {
    if (!isDragging.current) return;
    const dy = clientY - lastDragY.current;
    const h = axisHeight.current;
    targetPos.current = Math.max(0, Math.min(1, targetPos.current + dy / h));
    velocity.current = (dy / h) * 0.3;
    lastDragY.current = clientY;
  }, []);

  const handleDragEnd = useCallback(() => {
    if (!isDragging.current) return;
    isDragging.current = false;

    // Snap to nearest
    let nearestDist = Infinity;
    let nearestY = targetPos.current;
    for (const it of itemsRef.current) {
      const d = Math.abs(it.y - targetPos.current);
      if (d < nearestDist) { nearestDist = d; nearestY = it.y; }
    }
    if (nearestDist < cfg.snapRange) {
      targetPos.current = nearestY;
      velocity.current = 0;
    }
  }, [cfg.snapRange]);

  // ── Jump to position ──────────────────────────────────────────────────

  const jumpTo = useCallback((y: number) => {
    targetPos.current = y;
    velocity.current = 0;
  }, []);

  // ── Snap to next/prev ─────────────────────────────────────────────────

  const snapToNext = useCallback((dir: 1 | -1) => {
    const sorted = [...itemsRef.current].sort((a, b) => a.y - b.y);
    let closestIdx = 0;
    let closestDist = Infinity;
    sorted.forEach((it, i) => {
      const d = Math.abs(it.y - displayPos.current);
      if (d < closestDist) { closestDist = d; closestIdx = i; }
    });
    const nextIdx = Math.max(0, Math.min(sorted.length - 1, closestIdx + dir));
    targetPos.current = sorted[nextIdx].y;
    velocity.current = 0;
  }, []);

  // ── Resize ────────────────────────────────────────────────────────────

  useEffect(() => {
    const onResize = () => { axisHeight.current = window.innerHeight - 60; };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  return {
    handleWheel,
    handleDragStart,
    handleDragMove,
    handleDragEnd,
    jumpTo,
    snapToNext,
    getLensPos: () => displayPos.current,
    getVelocity: () => velocity.current,
  };
}
