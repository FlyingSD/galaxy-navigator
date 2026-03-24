/**
 * Captain's Log — Force-directed graph of visited objects + notes.
 * Smart nodes (planets, stars, constellations) auto-connect by type.
 * Dumb nodes (free text notes) attach to the object you were viewing.
 *
 * Prototype — hardcoded demo data for testing.
 */

import { useState, useCallback, useRef, useEffect } from 'react';
import ForceGraph2D from 'react-force-graph-2d';

// ── Node types with colors ──
const TYPE_COLORS: Record<string, string> = {
  star: '#ffd54f',
  planet: '#42a5f5',
  moon: '#9e9e9e',
  constellation: '#ce93d8',
  system: '#66bb6a',
  note: '#ffffff',
};

const TYPE_LABELS: Record<string, string> = {
  star: 'Звезда',
  planet: 'Планета',
  moon: 'Луна',
  constellation: 'Съзвездие',
  system: 'Система',
  note: 'Бележка',
};

// ── Demo data — simulates a student's journey ──
const DEMO_NODES = [
  { id: 'sun', name: 'Слънце', type: 'star', val: 8 },
  { id: 'jupiter', name: 'Юпитер', type: 'planet', val: 6 },
  { id: 'saturn', name: 'Сатурн', type: 'planet', val: 5 },
  { id: 'europa', name: 'Европа', type: 'moon', val: 3 },
  { id: 'io', name: 'Йо', type: 'moon', val: 3 },
  { id: 'titan', name: 'Титан', type: 'moon', val: 3 },
  { id: 'orion', name: 'Орион', type: 'constellation', val: 5 },
  { id: 'trappist', name: 'TRAPPIST-1', type: 'system', val: 5 },
  { id: 'trappist-e', name: 'TRAPPIST-1e', type: 'planet', val: 4 },
  { id: 'note-1', name: 'Европа може да има океан под леда!', type: 'note', val: 2 },
  { id: 'note-2', name: 'TRAPPIST-1e е в обитаемата зона', type: 'note', val: 2 },
  { id: 'note-3', name: 'Голямото червено петно е буря стара 400 г.', type: 'note', val: 2 },
];

const DEMO_LINKS = [
  // Parent relationships
  { source: 'europa', target: 'jupiter', type: 'parent' },
  { source: 'io', target: 'jupiter', type: 'parent' },
  { source: 'titan', target: 'saturn', type: 'parent' },
  { source: 'jupiter', target: 'sun', type: 'parent' },
  { source: 'saturn', target: 'sun', type: 'parent' },
  { source: 'trappist-e', target: 'trappist', type: 'parent' },
  // Visit path (chronological)
  { source: 'sun', target: 'jupiter', type: 'visit' },
  { source: 'jupiter', target: 'saturn', type: 'visit' },
  { source: 'saturn', target: 'orion', type: 'visit' },
  { source: 'orion', target: 'trappist', type: 'visit' },
  // Notes attached to objects
  { source: 'note-1', target: 'europa', type: 'note' },
  { source: 'note-2', target: 'trappist-e', type: 'note' },
  { source: 'note-3', target: 'jupiter', type: 'note' },
];

interface GraphNode {
  id: string;
  name: string;
  type: string;
  val: number;
  x?: number;
  y?: number;
}

interface GraphLink {
  source: string | GraphNode;
  target: string | GraphNode;
  type: string;
}

export function CaptainsLog() {
  const [graphData, setGraphData] = useState<{ nodes: GraphNode[]; links: GraphLink[] }>({
    nodes: [...DEMO_NODES],
    links: [...DEMO_LINKS],
  });
  const [noteText, setNoteText] = useState('');
  const [selectedNode, setSelectedNode] = useState<GraphNode | null>(null);
  const graphRef = useRef<any>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [dimensions, setDimensions] = useState({ width: 600, height: 400 });

  // Resize observer
  useEffect(() => {
    if (!containerRef.current) return;
    const obs = new ResizeObserver(([entry]) => {
      setDimensions({
        width: entry.contentRect.width,
        height: entry.contentRect.height,
      });
    });
    obs.observe(containerRef.current);
    return () => obs.disconnect();
  }, []);

  // Fit view on mount
  useEffect(() => {
    if (graphRef.current) {
      setTimeout(() => graphRef.current.zoomToFit(400, 40), 500);
    }
  }, []);

  // Add note
  const handleAddNote = useCallback(() => {
    if (!noteText.trim()) return;

    const noteId = `note-${Date.now()}`;
    const newNode: GraphNode = {
      id: noteId,
      name: noteText.trim(),
      type: 'note',
      val: 2,
    };

    const newLinks: GraphLink[] = [];
    if (selectedNode && selectedNode.type !== 'note') {
      newLinks.push({ source: noteId, target: selectedNode.id, type: 'note' });
    }

    setGraphData((prev) => ({
      nodes: [...prev.nodes, newNode],
      links: [...prev.links, ...newLinks],
    }));
    setNoteText('');
  }, [noteText, selectedNode]);

  // Custom node rendering
  const paintNode = useCallback((node: any, ctx: CanvasRenderingContext2D) => {
    const r = Math.sqrt(node.val || 1) * 4;
    const color = TYPE_COLORS[node.type] || '#fff';

    // Glow
    ctx.beginPath();
    ctx.arc(node.x, node.y, r + 3, 0, 2 * Math.PI);
    ctx.fillStyle = color + '22';
    ctx.fill();

    // Circle
    ctx.beginPath();
    ctx.arc(node.x, node.y, r, 0, 2 * Math.PI);
    ctx.fillStyle = node.type === 'note' ? '#1a1a2e' : color + '40';
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = node.type === 'note' ? 1 : 2;
    ctx.stroke();

    // Label
    const label = node.name.length > 25 ? node.name.slice(0, 22) + '...' : node.name;
    ctx.font = node.type === 'note' ? '3px Inter, sans-serif' : '4px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = node.type === 'note' ? '#ccc' : color;
    ctx.fillText(label, node.x, node.y + r + 6);
  }, []);

  // Link styling
  const linkColor = useCallback((link: any) => {
    if (link.type === 'visit') return 'rgba(62, 218, 224, 0.3)';
    if (link.type === 'note') return 'rgba(255, 255, 255, 0.15)';
    return 'rgba(255, 255, 255, 0.25)';
  }, []);

  const linkWidth = useCallback((link: any) => {
    if (link.type === 'visit') return 2;
    if (link.type === 'note') return 0.5;
    return 1;
  }, []);

  const linkDash = useCallback((link: any) => {
    if (link.type === 'visit') return [4, 2];
    if (link.type === 'note') return [2, 2];
    return null;
  }, []);

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        background: 'rgba(10, 12, 18, 0.85)',
        borderRadius: 8,
        border: '1px solid rgba(255,255,255,0.1)',
        backdropFilter: 'blur(20px)',
        overflow: 'hidden',
      }}
    >
      {/* Header */}
      <div
        style={{
          padding: '12px 16px',
          borderBottom: '1px solid rgba(255,255,255,0.08)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <div>
          <div style={{ fontSize: 9, fontWeight: 700, letterSpacing: '0.15em', color: 'rgba(255,255,255,0.3)', textTransform: 'uppercase' }}>
            Капитански дневник
          </div>
          <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.5)', marginTop: 2 }}>
            {graphData.nodes.length} обекта · {graphData.links.length} връзки
          </div>
        </div>
        {/* Legend */}
        <div style={{ display: 'flex', gap: 8 }}>
          {Object.entries(TYPE_COLORS).map(([type, color]) => (
            <div key={type} style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
              <div style={{ width: 6, height: 6, borderRadius: '50%', background: color }} />
              <span style={{ fontSize: 9, color: 'rgba(255,255,255,0.4)' }}>{TYPE_LABELS[type]}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Graph */}
      <div ref={containerRef} style={{ flex: 1, position: 'relative' }}>
        <ForceGraph2D
          ref={graphRef}
          width={dimensions.width}
          height={dimensions.height}
          graphData={graphData}
          backgroundColor="rgba(0,0,0,0)"
          nodeCanvasObject={paintNode}
          nodePointerAreaPaint={(node: any, color: string, ctx: CanvasRenderingContext2D) => {
            const r = Math.sqrt(node.val || 1) * 4 + 4;
            ctx.beginPath();
            ctx.arc(node.x, node.y, r, 0, 2 * Math.PI);
            ctx.fillStyle = color;
            ctx.fill();
          }}
          linkColor={linkColor}
          linkWidth={linkWidth}
          linkLineDash={linkDash}
          linkDirectionalParticles={(link: any) => (link.type === 'visit' ? 2 : 0)}
          linkDirectionalParticleWidth={2}
          linkDirectionalParticleColor={() => '#3edae0'}
          linkDirectionalParticleSpeed={0.005}
          onNodeClick={(node: any) => setSelectedNode(node)}
          onBackgroundClick={() => setSelectedNode(null)}
          enableNodeDrag={true}
          cooldownTicks={100}
          d3AlphaDecay={0.02}
          d3VelocityDecay={0.3}
        />
      </div>

      {/* Note input + selected info */}
      <div
        style={{
          padding: '10px 16px',
          borderTop: '1px solid rgba(255,255,255,0.08)',
          display: 'flex',
          gap: 8,
          alignItems: 'center',
        }}
      >
        {selectedNode && (
          <div
            style={{
              fontSize: 10,
              color: TYPE_COLORS[selectedNode.type],
              background: TYPE_COLORS[selectedNode.type] + '15',
              border: `1px solid ${TYPE_COLORS[selectedNode.type]}30`,
              borderRadius: 4,
              padding: '3px 8px',
              whiteSpace: 'nowrap',
            }}
          >
            📌 {selectedNode.name}
          </div>
        )}
        <input
          type="text"
          value={noteText}
          onChange={(e) => setNoteText(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleAddNote()}
          placeholder={selectedNode ? `Бележка за ${selectedNode.name}...` : 'Свободна бележка...'}
          style={{
            flex: 1,
            background: 'rgba(255,255,255,0.05)',
            border: '1px solid rgba(255,255,255,0.1)',
            borderRadius: 6,
            padding: '6px 10px',
            fontSize: 11,
            color: '#e0e0e0',
            outline: 'none',
          }}
        />
        <button
          onClick={handleAddNote}
          disabled={!noteText.trim()}
          style={{
            background: noteText.trim() ? 'rgba(62, 218, 224, 0.15)' : 'rgba(255,255,255,0.03)',
            border: `1px solid ${noteText.trim() ? 'rgba(62, 218, 224, 0.3)' : 'rgba(255,255,255,0.08)'}`,
            borderRadius: 6,
            padding: '6px 12px',
            fontSize: 10,
            fontWeight: 700,
            color: noteText.trim() ? '#3edae0' : 'rgba(255,255,255,0.3)',
            cursor: noteText.trim() ? 'pointer' : 'default',
            letterSpacing: '0.05em',
          }}
        >
          + ДОБАВИ
        </button>
      </div>
    </div>
  );
}
