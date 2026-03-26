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

      {/* Breadcrumb */}
      <div
        style={{
          position: 'absolute',
          top: 14,
          left: 20,
          zIndex: 20,
          display: 'flex',
          gap: 6,
          alignItems: 'center',
          pointerEvents: 'auto',
        }}
      >
        {path.map((node, i) => {
          const c = col(i);
          return (
            <span
              key={node.id}
              style={{ display: 'flex', alignItems: 'center', gap: 6 }}
            >
              {i > 0 && (
                <span style={{ color: '#3a4455', fontSize: 14 }}>›</span>
              )}
              <span
                onClick={() => activateRing(i)}
                style={{
                  fontSize: 11,
                  fontWeight: 700,
                  letterSpacing: 1,
                  color: i === activeIdx ? c.accent : '#8b949e',
                  cursor: 'pointer',
                  padding: '6px 10px',
                  borderRadius: 6,
                  background:
                    i === activeIdx ? 'rgba(10,14,26,0.85)' : 'transparent',
                  border:
                    i === activeIdx
                      ? `1px solid ${c.accent}40`
                      : '1px solid transparent',
                  fontFamily: "'JetBrains Mono', monospace",
                }}
              >
                {node.label}
              </span>
            </span>
          );
        })}
      </div>
    </>
  );
}
