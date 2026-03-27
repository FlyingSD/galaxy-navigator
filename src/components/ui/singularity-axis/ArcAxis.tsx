import { useState, useCallback } from 'react';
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

      {/* Back button + location label */}
      {path.length > 1 && (
        <div
          style={{
            position: 'absolute',
            bottom: 40,
            left: 12,
            zIndex: 20,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            pointerEvents: 'auto',
          }}
        >
          <button
            onClick={() => activateRing(activeIdx - 1)}
            style={{
              display: 'flex', alignItems: 'center', gap: 6,
              padding: '6px 12px', borderRadius: 8,
              background: 'rgba(10,14,26,0.85)',
              border: `1px solid ${col(activeIdx - 1).accent}40`,
              color: col(activeIdx - 1).accent,
              fontSize: 11, fontWeight: 600,
              cursor: 'pointer',
              fontFamily: "'JetBrains Mono', monospace",
              letterSpacing: 1,
              transition: 'all 0.2s',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.borderColor = `${col(activeIdx - 1).accent}80`;
              e.currentTarget.style.background = 'rgba(10,14,26,0.95)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.borderColor = `${col(activeIdx - 1).accent}40`;
              e.currentTarget.style.background = 'rgba(10,14,26,0.85)';
            }}
          >
            <span style={{ fontSize: 14 }}>←</span>
            {path[activeIdx - 1].label}
          </button>
        </div>
      )}
    </>
  );
}
