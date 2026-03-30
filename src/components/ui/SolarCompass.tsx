import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { worldOffset, cameraQuat } from '../../core/floatingOrigin';

/**
 * Solar Compass — half-ellipse arc at the top of the screen.
 *
 * Shows the direction to the Sun (origin) relative to the camera.
 * The Sun marker slides along the arc as the camera rotates.
 * When the Sun is directly ahead → marker is at center.
 * When 90° left/right → marker at the edges.
 * When behind → marker fades out at the edges.
 *
 * Pure rAF — zero React re-renders. Reads worldOffset + cameraQuat directly.
 */

// --- Scratch vectors (module-level, no allocations in rAF) ---
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3();
const _toSun = new THREE.Vector3();

// Arc geometry constants
const ARC_WIDTH_FULL = 320;
const ARC_WIDTH_COMPACT = 200;
const ARC_HEIGHT_FULL = 28;
const ARC_HEIGHT_COMPACT = 20;
const MARKER_SIZE = 10;
const TICK_COUNT = 9; // number of tick marks on the arc

interface SolarCompassProps {
  compact?: boolean;
}

export function SolarCompass({ compact = false }: SolarCompassProps) {
  const ARC_WIDTH = compact ? ARC_WIDTH_COMPACT : ARC_WIDTH_FULL;
  const ARC_HEIGHT = compact ? ARC_HEIGHT_COMPACT : ARC_HEIGHT_FULL;
  const svgRef = useRef<SVGSVGElement>(null);
  const markerRef = useRef<SVGGElement>(null);
  const labelRef = useRef<SVGTextElement>(null);
  const glowRef = useRef<SVGCircleElement>(null);

  useEffect(() => {
    let frameId: number;

    const update = () => {
      const marker = markerRef.current;
      const label = labelRef.current; // null in compact mode
      const glow = glowRef.current;

      if (!marker || !glow) {
        frameId = requestAnimationFrame(update);
        return;
      }

      // Camera basis vectors from quaternion
      _forward.set(0, 0, -1).applyQuaternion(cameraQuat);
      _right.set(1, 0, 0).applyQuaternion(cameraQuat);
      _up.set(0, 1, 0).applyQuaternion(cameraQuat);

      // Direction to Sun (origin) from camera position (worldOffset)
      _toSun.copy(worldOffset).negate().normalize();

      // Project onto camera's horizontal plane
      const dotRight = _toSun.dot(_right);
      const dotForward = _toSun.dot(_forward);

      // Angle: 0 = directly ahead, negative = left, positive = right
      const angle = Math.atan2(dotRight, dotForward); // -PI to PI

      // Map angle to position on arc (-1 to 1, where 0 = center)
      // Show full 180° field of view on the arc
      const normalized = angle / (Math.PI * 0.5); // -2 to 2, but we clamp
      const clamped = Math.max(-1, Math.min(1, normalized));

      // Is the Sun behind us? (dotForward < 0)
      const isBehind = dotForward < 0;
      const opacity = isBehind ? Math.max(0.15, 1 - Math.abs(normalized) * 0.3) : 1;

      // Position on the ellipse arc
      // t goes from 0 (left edge) to 1 (right edge)
      const t = (clamped + 1) / 2;
      const arcAngle = Math.PI * (1 - t); // PI (left) to 0 (right)
      const cx = ARC_WIDTH / 2; // center x
      const rx = ARC_WIDTH / 2 - MARKER_SIZE; // radius x
      const ry = ARC_HEIGHT; // radius y

      const markerX = cx + rx * Math.cos(arcAngle);
      const markerY = ARC_HEIGHT + 6 - ry * Math.sin(arcAngle);

      // Update marker position
      marker.setAttribute('transform', `translate(${markerX}, ${markerY})`);
      marker.style.opacity = String(opacity);

      // Glow intensity based on proximity (brighter when looking at Sun)
      const glowIntensity = isBehind ? 0.2 : 0.4 + dotForward * 0.6;
      glow.setAttribute('r', String(3 + glowIntensity * 4));
      glow.style.opacity = String(glowIntensity);

      // Distance to Sun in units (for label)
      const dist = worldOffset.length();
      // Show distance in relevant unit
      let distText: string;
      if (dist < 1) {
        distText = '☉ НАЧАЛО';
      } else if (dist < 200) {
        // Within 1 parsec — show in AU (1 unit ≈ 0.153 AU at PARSEC_TO_UNIT=200)
        const au = dist * (206265 / 200); // parsec=206265 AU, 200 units/pc
        if (au < 100) distText = `☉ ${au.toFixed(1)} AU`;
        else distText = `☉ ${(au / 1000).toFixed(1)}k AU`;
      } else {
        // Show in light years (1 parsec = 3.26156 ly, 200 units/pc)
        const ly = (dist / 200) * 3.26156;
        if (ly < 10) distText = `☉ ${ly.toFixed(1)} св.г.`;
        else if (ly < 1000) distText = `☉ ${Math.round(ly)} св.г.`;
        else distText = `☉ ${(ly / 1000).toFixed(1)}k св.г.`;
      }

      if (label) label.textContent = distText;

      frameId = requestAnimationFrame(update);
    };

    frameId = requestAnimationFrame(update);
    return () => cancelAnimationFrame(frameId);
  }, [ARC_WIDTH, ARC_HEIGHT]);

  // Build arc path (half ellipse, opening downward)
  const cx = ARC_WIDTH / 2;
  const rx = ARC_WIDTH / 2 - 4;
  const ry = ARC_HEIGHT;
  const arcY = ARC_HEIGHT + 6;
  // SVG arc from left to right
  const arcPath = `M ${cx - rx} ${arcY} A ${rx} ${ry} 0 0 1 ${cx + rx} ${arcY}`;

  // Tick positions (evenly spaced along the arc)
  const ticks: { x: number; y: number; major: boolean }[] = [];
  for (let i = 0; i < TICK_COUNT; i++) {
    const t = i / (TICK_COUNT - 1);
    const a = Math.PI * (1 - t);
    ticks.push({
      x: cx + rx * Math.cos(a),
      y: arcY - ry * Math.sin(a),
      major: i === Math.floor(TICK_COUNT / 2), // center tick is major
    });
  }

  return (
    <div
      style={{
        pointerEvents: 'none',
        userSelect: 'none',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
      }}
    >
      <svg
        ref={svgRef}
        width={ARC_WIDTH}
        height={ARC_HEIGHT + 24}
        viewBox={`0 0 ${ARC_WIDTH} ${ARC_HEIGHT + 24}`}
        style={{ overflow: 'visible' }}
      >
        {/* Arc line */}
        <path
          d={arcPath}
          fill="none"
          stroke="rgba(255,255,255,0.25)"
          strokeWidth={1.5}
        />

        {/* Tick marks */}
        {ticks.map((tick, i) => (
          <line
            key={i}
            x1={tick.x}
            y1={tick.y}
            x2={tick.x}
            y2={tick.y + (tick.major ? 6 : 3)}
            stroke={tick.major ? 'rgba(255,255,255,0.5)' : 'rgba(255,255,255,0.2)'}
            strokeWidth={tick.major ? 1.5 : 0.75}
          />
        ))}

        {/* Center mark — "forward" indicator */}
        <line
          x1={cx}
          y1={arcY + 6}
          x2={cx}
          y2={arcY + 12}
          stroke="rgba(255,255,255,0.4)"
          strokeWidth={1}
        />
        <polygon
          points={`${cx - 3},${arcY + 14} ${cx + 3},${arcY + 14} ${cx},${arcY + 10}`}
          fill="rgba(255,255,255,0.35)"
        />

        {/* Sun marker group — positioned by rAF */}
        <g ref={markerRef} transform={`translate(${cx}, ${arcY - ry})`}>
          {/* Glow */}
          <circle
            ref={glowRef}
            cx={0}
            cy={0}
            r={6}
            fill="rgba(255,200,60,0.3)"
            style={{ filter: 'blur(3px)' }}
          />
          {/* Sun dot — matches Sun shader color #FDB813 */}
          <circle
            cx={0}
            cy={0}
            r={3.5}
            fill="#FDB813"
            stroke="rgba(253,184,19,0.4)"
            strokeWidth={1}
          />
          {/* Sun rays (tiny lines) */}
          {[0, 60, 120, 180, 240, 300].map((deg) => {
            const rad = (deg * Math.PI) / 180;
            return (
              <line
                key={deg}
                x1={Math.cos(rad) * 5}
                y1={Math.sin(rad) * 5}
                x2={Math.cos(rad) * 7}
                y2={Math.sin(rad) * 7}
                stroke="rgba(255,210,80,0.4)"
                strokeWidth={0.5}
              />
            );
          })}
        </g>

        {/* Distance label — below center (hidden in compact mode) */}
        {!compact && (
          <text
            ref={labelRef}
            x={cx}
            y={arcY + 22}
            textAnchor="middle"
            fontSize={9}
            fontWeight={600}
            fontFamily="'JetBrains Mono',monospace"
            letterSpacing="0.06em"
            fill="rgba(255,255,255,0.55)"
          >
            ☉ —
          </text>
        )}
      </svg>
    </div>
  );
}
