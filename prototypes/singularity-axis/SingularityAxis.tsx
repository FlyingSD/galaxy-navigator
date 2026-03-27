import { useState, useRef, useCallback, useEffect } from 'react';
import type { AxisNode, AxisCallbacks, ArcConfig } from './types';
import { ARC_DEFAULTS, col } from './arc-config';
import { ArcCanvas } from './ArcCanvas';
import { ArcRing } from './ArcRing';

interface SingularityAxisProps {
  /** Root of the navigation tree. Map your celestial store to AxisNode. */
  root: AxisNode;
  /** Callbacks to sync with 3D scene, Globe, Codex */
  callbacks?: AxisCallbacks;
  /** Override arc geometry */
  config?: ArcConfig;
  /** Additional CSS class on the root overlay div */
  className?: string;
}

export function SingularityAxis({
  root,
  callbacks = {},
  config = ARC_DEFAULTS,
  className,
}: SingularityAxisProps) {
  const [path, setPath] = useState<AxisNode[]>([root]);
  const [activeIdx, setActiveIdx] = useState(0);
  const [selectedNode, setSelectedNode] = useState<AxisNode | null>(null);
  const [viewH, setViewH] = useState(600);
  const containerRef = useRef<HTMLDivElement>(null);

  // Re-root if root prop changes
  useEffect(() => {
    setPath([root]);
    setActiveIdx(0);
    setSelectedNode(null);
  }, [root]);

  // Measure height
  useEffect(() => {
    const measure = () => {
      if (containerRef.current) setViewH(containerRef.current.clientHeight);
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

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
    <div
      ref={containerRef}
      className={className}
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 10,
        overflow: 'hidden',
        pointerEvents: 'none', // pass-through to 3D scene by default
        fontFamily: "'Inter', 'Segoe UI', system-ui, sans-serif",
        color: '#e0e6f0',
      }}
    >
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
                }}
              >
                {node.label}
              </span>
            </span>
          );
        })}
      </div>
    </div>
  );
}
