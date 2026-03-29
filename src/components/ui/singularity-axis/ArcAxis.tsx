import { useState, useCallback, useEffect } from 'react';
import type { AxisNode, AxisCallbacks, ArcConfig } from './types';
import { ARC_DEFAULTS, col } from './arc-config';
import { ArcCanvas } from './ArcCanvas';
import { ArcRing } from './ArcRing';

interface ArcAxisProps {
  /** Root of the navigation tree. */
  root: AxisNode;
  /** Callbacks to sync with 3D scene, Globe, Codex */
  callbacks?: AxisCallbacks;
  /** Override arc geometry */
  config?: ArcConfig;
  /** Container height (passed from parent) */
  viewH: number;
}

/**
 * Pure arc-ring navigator. Parent should pass key={root.id}
 * to force remount when the root tree changes.
 */
export function ArcAxis({
  root,
  callbacks = {},
  config = ARC_DEFAULTS,
  viewH,
}: ArcAxisProps) {
  const [path, setPath] = useState<AxisNode[]>([root]);
  const [activeIdx, setActiveIdx] = useState(0);
  const [selectedNode, setSelectedNode] = useState<AxisNode | null>(null);

  // Sync path root when tree rebuilds (e.g., exoplanet async injection)
  useEffect(() => {
    setPath((prev) => {
      if (prev[0] === root) return prev;
      // Replace root, keep drill depth if children still match
      const newPath: AxisNode[] = [root];
      for (let i = 1; i < prev.length; i++) {
        const parent = newPath[i - 1];
        const match = parent.children?.find((c) => c.id === prev[i].id);
        if (!match) break;
        newPath.push(match);
      }
      return newPath;
    });
  }, [root]);

  const drill = useCallback((node: AxisNode) => {
    if (!node.children || node.children.length === 0) return;
    setPath((prev) => {
      const idx = prev.findIndex((n) => n.id === node.id);
      if (idx >= 0) return prev.slice(0, idx + 1);
      return [...prev, node];
    });
    setActiveIdx((prev) => prev + 1);
    setSelectedNode(null);
  }, []);

  const activateRing = useCallback((depthIdx: number) => {
    setActiveIdx(depthIdx);
    setPath((prev) => prev.slice(0, depthIdx + 1));
    setSelectedNode(null);
  }, []);

  return (
    <>
      {/* Canvas arcs — no pointer events */}
      <ArcCanvas
        viewH={viewH}
        path={path}
        activeIdx={activeIdx}
        config={config}
      />

      {/* Concentric ArcRings */}
      {path.map((node, depth) => {
        const distFromActive = Math.abs(depth - activeIdx);
        const R =
          config.baseRadius * Math.pow(config.shrinkFactor, distFromActive);
        return (
          <div key={`${node.id}-${depth}`} style={{ pointerEvents: 'auto' }}>
            <ArcRing
              node={node}
              depth={depth}
              isActive={depth === activeIdx}
              distFromActive={distFromActive}
              radius={R}
              viewH={viewH}
              selectedId={selectedNode?.id}
              config={config}
              callbacks={callbacks}
              onActivate={activateRing}
              onInternalSelect={setSelectedNode}
              onInternalDrill={drill}
            />
          </div>
        );
      })}

      {/* Back arc — SVG arc matching innermost ring's curvature */}
      {path.length > 1 && (() => {
        // Back arc fills the entire space inside the innermost ring
        const backR = config.baseRadius * Math.pow(config.shrinkFactor, activeIdx);
        const backCx = -(backR * 0.45);
        const cy = viewH / 2;
        // Angle where arc crosses x=0
        const edgeAngle = Math.acos(Math.min(1, -backCx / backR));
        // Arc intersection points with left screen edge
        const topY = cy - backR * Math.sin(edgeAngle);
        const botY = cy + backR * Math.sin(edgeAngle);
        // Rightmost point at θ=0
        const rightX = backCx + backR;
        const parentDepth = activeIdx - 1;
        const c = col(parentDepth);
        // SVG path: left edge top → arc → left edge bottom → close
        const d = [
          `M 0 ${topY}`,
          `A ${backR} ${backR} 0 0 1 ${rightX} ${cy}`,
          `A ${backR} ${backR} 0 0 1 0 ${botY}`,
          'Z',
        ].join(' ');
        return (
          <svg
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              width: rightX + 4,
              height: viewH,
              zIndex: 3,
              overflow: 'visible',
              pointerEvents: 'none',
            }}
          >
            <path
              d={d}
              fill={`${c.accent}0c`}
              stroke={`${c.accent}35`}
              strokeWidth={1.5}
              style={{ cursor: 'pointer', pointerEvents: 'auto', transition: 'fill 0.3s, stroke 0.3s' }}
              onClick={() => activateRing(parentDepth)}
              onMouseEnter={(e) => {
                e.currentTarget.setAttribute('fill', `${c.accent}1a`);
                e.currentTarget.setAttribute('stroke', `${c.accent}55`);
              }}
              onMouseLeave={(e) => {
                e.currentTarget.setAttribute('fill', `${c.accent}0c`);
                e.currentTarget.setAttribute('stroke', `${c.accent}35`);
              }}
            >
              <title>{path[parentDepth].label}</title>
            </path>
            {/* Chevron arrow — centered in the arc shape */}
            <text
              x={rightX * 0.38}
              y={cy}
              textAnchor="middle"
              dominantBaseline="central"
              fill={c.accent}
              opacity={0.7}
              fontSize={48}
              fontWeight={200}
              fontFamily="system-ui, sans-serif"
              style={{ pointerEvents: 'none' }}
            >
              ‹
            </text>
          </svg>
        );
      })()}
    </>
  );
}
