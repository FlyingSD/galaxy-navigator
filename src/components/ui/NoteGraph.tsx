import { useState, useCallback, useRef, useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { NotebookPen } from 'lucide-react';

// Lazy import — ForceGraph3D creates its own Three.js canvas, heavy bundle
const ForceGraph3DLazy = import('react-force-graph-3d');
let ForceGraph3D: Awaited<typeof ForceGraph3DLazy>['default'] | null = null;
void ForceGraph3DLazy.then((m) => { ForceGraph3D = m.default; });

// ── Types ───────────────────────────────────────────────────────────────────

interface NoteNode {
  id: string;
  label: string;
  color: string;
  group: string;
  x?: number;
  y?: number;
  z?: number;
}

interface NoteLink {
  source: string;
  target: string;
}

interface GraphData {
  nodes: NoteNode[];
  links: NoteLink[];
}

// ── Colors per group ────────────────────────────────────────────────────────

const GROUP_COLORS: Record<string, string> = {
  'идея': '#a855f7',
  'факт': '#3edae0',
  'въпрос': '#e8a840',
  'важно': '#e06055',
  'бележка': '#4ade80',
};

const DEFAULT_COLOR = '#8888aa';

function colorForGroup(group: string): string {
  return GROUP_COLORS[group] ?? DEFAULT_COLOR;
}

// ── Persistence (localStorage) ──────────────────────────────────────────────

const STORAGE_KEY = 'stellar-atlas:note-graph';

function loadGraph(): GraphData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw) as GraphData;
  } catch { /* ignore */ }
  return { nodes: [], links: [] };
}

function saveGraph(data: GraphData) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch { /* ignore */ }
}

// ── Export / Import helpers ──────────────────────────────────────────────────

function downloadFile(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function exportTXT(data: GraphData) {
  const lines = data.nodes.map((n) => `[${n.group}] ${n.label}`);
  if (data.links.length > 0) {
    lines.push('', '--- Връзки ---');
    for (const l of data.links) {
      const src = data.nodes.find((n) => n.id === l.source);
      const tgt = data.nodes.find((n) => n.id === l.target);
      if (src && tgt) lines.push(`${src.label} ↔ ${tgt.label}`);
    }
  }
  downloadFile(lines.join('\n'), 'бележки.txt', 'text/plain;charset=utf-8');
}

function exportMD(data: GraphData) {
  const lines = ['# Бележник', ''];
  const groups = new Map<string, NoteNode[]>();
  for (const n of data.nodes) {
    if (!groups.has(n.group)) groups.set(n.group, []);
    groups.get(n.group)!.push(n);
  }
  for (const [group, nodes] of groups) {
    lines.push(`## ${group.charAt(0).toUpperCase() + group.slice(1)}`, '');
    for (const n of nodes) lines.push(`- ${n.label}`);
    lines.push('');
  }
  if (data.links.length > 0) {
    lines.push('## Връзки', '');
    for (const l of data.links) {
      const src = data.nodes.find((n) => n.id === l.source);
      const tgt = data.nodes.find((n) => n.id === l.target);
      if (src && tgt) lines.push(`- ${src.label} ↔ ${tgt.label}`);
    }
  }
  downloadFile(lines.join('\n'), 'бележки.md', 'text/markdown;charset=utf-8');
}

function importFile(accept: string, onLoad: (text: string) => void) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = accept;
  input.onchange = () => {
    const file = input.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => onLoad(reader.result as string);
    reader.readAsText(file);
  };
  input.click();
}

function parseTxtToNodes(text: string): GraphData {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const nodes: NoteNode[] = [];
  for (const line of lines) {
    if (line.startsWith('---') || line.startsWith('#')) continue;
    // Parse [група] текст format
    const match = line.match(/^\[([^\]]+)\]\s*(.+)/);
    const group = match ? match[1] : 'бележка';
    const label = match ? match[2] : line.replace(/^-\s*/, '');
    if (!label) continue;
    nodes.push({
      id: `n${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label,
      color: colorForGroup(group),
      group,
    });
  }
  return { nodes, links: [] };
}

// ── Component ───────────────────────────────────────────────────────────────

export function NoteGraph() {
  const [open, setOpen] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [graphData, setGraphData] = useState<GraphData>(loadGraph);
  const [loaded, setLoaded] = useState(ForceGraph3D !== null);

  // New note input
  const [noteText, setNoteText] = useState('');
  const [noteGroup, setNoteGroup] = useState('бележка');
  const inputRef = useRef<HTMLInputElement>(null);

  // Help overlay + view mode + export menu
  const [showHelp, setShowHelp] = useState(false);
  const [viewMode, setViewMode] = useState<'text' | 'spheres'>('text');

  // Link mode: click two nodes to connect
  const [linkMode, setLinkMode] = useState(false);
  const [linkFrom, setLinkFrom] = useState<string | null>(null);

  // Drag + resize state
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const posRef = useRef(pos);
  useEffect(() => { posRef.current = pos; }, [pos]);

  const [size, setSize] = useState({ w: 640, h: 480 });
  const sizeRef = useRef(size);
  useEffect(() => { sizeRef.current = size; }, [size]);

  // Panel ref for keyboard
  const panelRef = useRef<HTMLDivElement>(null);

  // ForceGraph ref for d3Force
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const fgRef = useRef<any>(null);

  // Wait for lazy load
  useEffect(() => {
    if (!loaded) {
      void ForceGraph3DLazy.then(() => setLoaded(true));
    }
  }, [loaded]);

  // Save on change
  useEffect(() => {
    saveGraph(graphData);
  }, [graphData]);

  // Reduce charge force (less repulsion)
  useEffect(() => {
    if (fgRef.current) {
      fgRef.current.d3Force('charge')?.strength(-30);
      fgRef.current.d3Force('link')?.distance(40);
    }
  }, [graphData, loaded]);

  // Focus input when panel opens
  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 200);
  }, [open]);

  // Keyboard: block game controls inside panel
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      const insidePanel = panelRef.current?.contains(e.target as Node);
      if (e.key === 'Escape' && insidePanel) {
        e.stopPropagation();
        e.preventDefault();
        if (linkMode) { setLinkMode(false); setLinkFrom(null); }
        else setOpen(false);
        return;
      }
      if (!insidePanel) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
        e.stopPropagation();
        return;
      }
      const blockedKeys = ['Tab', 'Backspace', ' '];
      const isDigit = e.key >= '0' && e.key <= '9';
      const isGameKey = blockedKeys.includes(e.key) || isDigit
        || e.code === 'KeyM' || e.code === 'KeyH' || e.code === 'Backquote';
      if (isGameKey) { e.stopPropagation(); e.preventDefault(); }
    };
    window.addEventListener('keydown', handler, true);
    return () => window.removeEventListener('keydown', handler, true);
  }, [open, linkMode]);

  // ── Actions ──

  const toggle = useCallback(() => {
    setHovered(false);
    setPos({ x: 0, y: 0 });
    setSize({ w: 640, h: 480 });
    setOpen((v) => !v);
  }, []);

  const addNote = useCallback(() => {
    const text = noteText.trim();
    if (!text) return;
    const id = `n${Date.now()}`;
    const node: NoteNode = {
      id,
      label: text,
      color: colorForGroup(noteGroup),
      group: noteGroup,
    };
    setGraphData((prev) => ({
      nodes: [...prev.nodes, node],
      links: prev.links,
    }));
    setNoteText('');
    inputRef.current?.focus();
  }, [noteText, noteGroup]);

  const handleNodeClick = useCallback((node: NoteNode) => {
    if (!linkMode) return;
    if (!linkFrom) {
      setLinkFrom(node.id);
    } else if (linkFrom !== node.id) {
      setGraphData((prev) => {
        const exists = prev.links.some(
          (l) => (l.source === linkFrom && l.target === node.id)
            || (l.source === node.id && l.target === linkFrom),
        );
        if (exists) return prev;
        return {
          nodes: prev.nodes,
          links: [...prev.links, { source: linkFrom, target: node.id }],
        };
      });
      setLinkFrom(null);
      setLinkMode(false);
    }
  }, [linkMode, linkFrom]);

  const deleteNode = useCallback((nodeId: string) => {
    setGraphData((prev) => ({
      nodes: prev.nodes.filter((n) => n.id !== nodeId),
      links: prev.links.filter((l) => l.source !== nodeId && l.target !== nodeId),
    }));
  }, []);

  const clearAll = useCallback(() => {
    setGraphData({ nodes: [], links: [] });
  }, []);

  const handleImport = useCallback((format: 'txt' | 'md') => {
    importFile(format === 'txt' ? '.txt' : '.md', (text) => {
      const imported = parseTxtToNodes(text);
      if (imported.nodes.length === 0) return;
      setGraphData((prev) => ({
        nodes: [...prev.nodes, ...imported.nodes],
        links: prev.links,
      }));
    });
  }, []);

  // ── Graph config ──

  const graphWidth = useMemo(() => size.w - 2, [size.w]);
  const graphHeight = useMemo(() => size.h - 100, [size.h]); // minus drag bar + input bar

  // Create text sprite for each node
  const nodeThreeObject = useCallback((node: NoteNode) => {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d')!;
    const label = node.label.length > 24 ? node.label.slice(0, 22) + '\u2026' : node.label;
    const fontSize = 14;
    ctx.font = `600 ${fontSize}px 'Outfit', system-ui, sans-serif`;
    const textWidth = ctx.measureText(label).width;

    const padding = 10;
    const w = textWidth + padding * 2;
    const h = fontSize + padding * 1.6;
    canvas.width = w * 2;
    canvas.height = h * 2;
    ctx.scale(2, 2);

    ctx.fillStyle = node.color + '25';
    ctx.strokeStyle = node.color + '60';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(0, 0, w, h, h / 2);
    ctx.fill();
    ctx.stroke();

    ctx.font = `600 ${fontSize}px 'Outfit', system-ui, sans-serif`;
    ctx.fillStyle = node.color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, w / 2, h / 2);

    const texture = new THREE.CanvasTexture(canvas);
    texture.needsUpdate = true;
    const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false });
    const sprite = new THREE.Sprite(material);
    const aspect = h / w;
    const scale = Math.max(w / 2.5, 48);
    sprite.scale.set(scale, scale * aspect, 1);
    return sprite;
  }, []);

  // ── Resize handler (bottom-right corner) ──

  const onResizeStart = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startY = e.clientY;
    const origW = sizeRef.current.w;
    const origH = sizeRef.current.h;
    document.body.style.cursor = 'nwse-resize';

    const onMove = (ev: MouseEvent) => {
      setSize({
        w: Math.max(400, origW + (ev.clientX - startX)),
        h: Math.max(300, origH + (ev.clientY - startY)),
      });
    };
    const onUp = () => {
      document.body.style.cursor = '';
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }, []);

  // ════════════════════════════════════════════════════════════════════════════
  // RENDER: Button (closed)
  // ════════════════════════════════════════════════════════════════════════════

  if (!open) {
    return (
      <button
        onClick={toggle}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        style={{
          position: 'fixed',
          top: 62,
          left: 16,
          zIndex: 55,
          height: 40,
          display: 'flex',
          alignItems: 'center',
          gap: hovered ? 10 : 0,
          padding: hovered ? '0 16px 0 12px' : '0 10px',
          background: hovered ? 'rgba(10, 6, 20, 0.85)' : 'rgba(6, 4, 14, 0.6)',
          backdropFilter: 'blur(12px)',
          WebkitBackdropFilter: 'blur(12px)',
          border: `1px solid ${hovered ? 'rgba(74, 222, 128, 0.4)' : 'rgba(74, 222, 128, 0.2)'}`,
          borderRadius: 20,
          color: hovered ? '#4ade80' : 'rgba(74, 222, 128, 0.6)',
          cursor: 'pointer',
          transition: 'all 0.35s cubic-bezier(0.16, 1, 0.3, 1)',
          pointerEvents: 'auto',
          boxShadow: hovered
            ? '0 0 12px rgba(74, 222, 128, 0.3), 0 0 30px rgba(74, 222, 128, 0.1)'
            : '0 0 8px rgba(74, 222, 128, 0.15)',
          overflow: 'hidden',
          whiteSpace: 'nowrap',
        }}
      >
        <NotebookPen size={18} strokeWidth={1.6} style={{ flexShrink: 0, transition: 'transform 0.35s cubic-bezier(0.16, 1, 0.3, 1)', transform: hovered ? 'rotate(-8deg)' : 'rotate(0deg)' }} />
        <span style={{
          fontSize: 11, fontWeight: 600,
          fontFamily: "'JetBrains Mono', monospace",
          letterSpacing: '0.06em',
          opacity: hovered ? 1 : 0,
          maxWidth: hovered ? 200 : 0,
          transition: 'opacity 0.3s ease, max-width 0.35s cubic-bezier(0.16, 1, 0.3, 1)',
        }}>
          БЕЛЕЖНИК
        </span>
      </button>
    );
  }

  // ════════════════════════════════════════════════════════════════════════════
  // RENDER: Panel (open)
  // ════════════════════════════════════════════════════════════════════════════

  const btnStyle = {
    padding: '6px 12px', borderRadius: 5, border: '1px solid rgba(255,255,255,0.1)',
    background: 'rgba(255,255,255,0.04)', color: 'rgba(255,255,255,0.5)', fontSize: 12,
    cursor: 'pointer', fontFamily: "'JetBrains Mono', monospace" as const, transition: 'all 0.15s',
    whiteSpace: 'nowrap' as const,
  };

  return (
    <div
      ref={panelRef}
      data-ui-panel="note-graph"
      style={{
        position: 'fixed',
        left: `calc(50vw - ${size.w / 2}px + ${pos.x}px)`,
        top: `calc(50vh - ${size.h / 2}px + ${pos.y}px)`,
        zIndex: 195,
        width: size.w,
        height: size.h,
        display: 'flex',
        flexDirection: 'column',
        borderRadius: 12,
        overflow: 'hidden',
        border: '1px solid rgba(255, 255, 255, 0.18)',
        background: 'rgba(220, 225, 240, 0.08)',
        backdropFilter: 'blur(24px)',
        WebkitBackdropFilter: 'blur(24px)',
        boxShadow: '0 16px 60px rgba(0,0,0,0.4), inset 0 1px 0 rgba(255,255,255,0.12)',
        pointerEvents: 'auto',
      }}
    >
      {/* ── Drag bar ── */}
      <div
        onMouseDown={(e) => {
          if ((e.target as HTMLElement).closest('button')) return;
          const startX = e.clientX;
          const startY = e.clientY;
          const orig = { ...posRef.current };
          document.body.style.cursor = 'grabbing';
          const onMove = (ev: MouseEvent) => {
            setPos({ x: orig.x + (ev.clientX - startX), y: orig.y + (ev.clientY - startY) });
          };
          const onUp = () => {
            document.body.style.cursor = '';
            window.removeEventListener('mousemove', onMove);
            window.removeEventListener('mouseup', onUp);
          };
          window.addEventListener('mousemove', onMove);
          window.addEventListener('mouseup', onUp);
        }}
        style={{
          height: 32, flexShrink: 0,
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '0 12px', cursor: 'grab',
          borderBottom: '1px solid rgba(255,255,255,0.06)',
          background: 'rgba(255,255,255,0.03)',
          userSelect: 'none',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, fontWeight: 700, letterSpacing: '0.12em', color: 'rgba(255,255,255,0.35)', fontFamily: "'JetBrains Mono', monospace" }}>
          БЕЛЕЖНИК
          {linkMode && <span style={{ color: '#e8a840', letterSpacing: '0.05em' }}>
            {linkFrom ? '← избери втори' : '← избери първи'}
          </span>}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {/* View toggle */}
          <button
            onClick={() => setViewMode((v) => v === 'text' ? 'spheres' : 'text')}
            style={{ ...btnStyle, color: 'rgba(255,255,255,0.4)', border: 'none', background: 'transparent', fontSize: 18, lineHeight: 1, padding: '2px 8px' }}
            title={viewMode === 'text' ? 'Покажи топчета' : 'Покажи текст'}
          >{viewMode === 'text' ? '●' : 'T'}</button>
          {/* Help */}
          <button
            onClick={() => setShowHelp((v) => !v)}
            style={{ ...btnStyle, color: 'rgba(255,255,255,0.4)', border: 'none', background: 'transparent', fontSize: 18, fontWeight: 700, lineHeight: 1, padding: '2px 8px' }}
          >?</button>
          {/* Close */}
          <button
            onClick={toggle}
            style={{ ...btnStyle, color: 'rgba(255,255,255,0.4)', border: 'none', background: 'transparent', fontSize: 18, lineHeight: 1, padding: '2px 8px' }}
          >✕</button>
        </div>
      </div>

      {/* ── Export/Import bar — always visible ── */}
      <div style={{
        display: 'flex', gap: 6, padding: '6px 12px', flexWrap: 'wrap',
        borderBottom: '1px solid rgba(255,255,255,0.04)',
        background: 'rgba(255,255,255,0.02)',
        alignItems: 'center',
      }}>
        <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.3)', fontFamily: "'JetBrains Mono', monospace", fontWeight: 700, letterSpacing: '0.1em' }}>
          ЗАПАЗИ:
        </span>
        <button onClick={() => exportTXT(graphData)} style={btnStyle}>Текст (.txt)</button>
        <button onClick={() => exportMD(graphData)} style={btnStyle}>Markdown (.md)</button>
        <span style={{ fontSize: 9, color: 'rgba(255,255,255,0.2)', fontFamily: "'JetBrains Mono', monospace", fontWeight: 700, letterSpacing: '0.1em', marginLeft: 8 }}>
          ЗАРЕДИ:
        </span>
        <button onClick={() => handleImport('txt')} style={btnStyle}>от .txt</button>
        <button onClick={() => handleImport('md')} style={btnStyle}>от .md</button>
      </div>

      {/* ── Input bar ── */}
      <div style={{
        display: 'flex', gap: 6, padding: '8px 12px',
        borderBottom: '1px solid rgba(255,255,255,0.04)',
        alignItems: 'center',
      }}>
        <select
          value={noteGroup}
          onChange={(e) => setNoteGroup(e.target.value)}
          style={{
            background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)',
            borderRadius: 6, padding: '6px 10px', fontSize: 13, color: colorForGroup(noteGroup),
            fontFamily: "'JetBrains Mono', monospace", cursor: 'pointer', outline: 'none',
          }}
        >
          {Object.keys(GROUP_COLORS).map((g) => (
            <option key={g} value={g} style={{ background: '#1a1a2e', color: colorForGroup(g) }}>{g}</option>
          ))}
        </select>

        <input
          ref={inputRef}
          type="text"
          value={noteText}
          onChange={(e) => setNoteText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') addNote(); }}
          placeholder="Нова бележка..."
          style={{
            flex: 1, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)',
            borderRadius: 6, padding: '8px 12px', fontSize: 14, color: '#e0e0e0',
            outline: 'none', fontFamily: "'Outfit', system-ui, sans-serif",
            transition: 'border-color 0.2s',
          }}
          onFocus={(e) => { e.currentTarget.style.borderColor = 'rgba(74,222,128,0.3)'; }}
          onBlur={(e) => { e.currentTarget.style.borderColor = 'rgba(255,255,255,0.08)'; }}
        />

        <button
          onClick={addNote}
          style={{
            padding: '7px 14px', borderRadius: 6, border: '1px solid rgba(74,222,128,0.2)',
            background: 'rgba(74,222,128,0.08)', color: '#4ade80', fontSize: 13,
            fontWeight: 600, cursor: 'pointer', fontFamily: "'JetBrains Mono', monospace",
            transition: 'all 0.15s', whiteSpace: 'nowrap',
          }}
          onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(74,222,128,0.15)'; }}
          onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(74,222,128,0.08)'; }}
        >+ Добави</button>

        <button
          onClick={() => { setLinkMode((v) => !v); setLinkFrom(null); }}
          style={{
            padding: '7px 12px', borderRadius: 6,
            border: `1px solid ${linkMode ? 'rgba(232,168,64,0.4)' : 'rgba(255,255,255,0.1)'}`,
            background: linkMode ? 'rgba(232,168,64,0.12)' : 'rgba(255,255,255,0.04)',
            color: linkMode ? '#e8a840' : 'rgba(255,255,255,0.4)', fontSize: 14,
            fontWeight: 600, cursor: 'pointer', fontFamily: "'JetBrains Mono', monospace",
            transition: 'all 0.15s', whiteSpace: 'nowrap',
          }}
        >⟷</button>

        {graphData.nodes.length > 0 && (
          <button
            onClick={clearAll}
            style={{
              padding: '5px 8px', borderRadius: 6, border: '1px solid rgba(224,96,85,0.15)',
              background: 'rgba(224,96,85,0.06)', color: 'rgba(224,96,85,0.5)', fontSize: 10,
              cursor: 'pointer', fontFamily: "'JetBrains Mono', monospace", transition: 'all 0.15s',
            }}
            onMouseEnter={(e) => { e.currentTarget.style.color = '#e06055'; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(224,96,85,0.5)'; }}
            title="Изчисти всичко"
          >✕</button>
        )}
      </div>

      {/* ── 3D Graph ── */}
      <div style={{ flex: 1, position: 'relative', overflow: 'hidden' }}>
        {/* Help overlay */}
        {showHelp && (
          <div
            onClick={() => setShowHelp(false)}
            style={{
              position: 'absolute', inset: 0, zIndex: 10,
              background: 'rgba(4, 6, 12, 0.88)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <div style={{
              maxWidth: 320, fontSize: 12, lineHeight: 1.8,
              color: 'rgba(255,255,255,0.6)',
              fontFamily: "'Outfit', system-ui, sans-serif",
            }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: '#4ade80', marginBottom: 12 }}>Как работи бележникът</div>
              <div><span style={{ color: '#4ade80' }}>+ Добави</span> — нова бележка</div>
              <div><span style={{ color: '#e8a840' }}>⟷</span> — режим свързване: кликни два node-а</div>
              <div><span style={{ color: '#e06055' }}>Десен клик</span> — изтрий бележка</div>
              <div><span style={{ color: '#3edae0' }}>Влачене</span> — дръпни бележка на ново място</div>
              <div><span style={{ color: 'rgba(255,255,255,0.4)' }}>Scroll</span> — zoom in/out</div>
              <div><span style={{ color: 'rgba(255,255,255,0.4)' }}>↕</span> — запази или зареди бележки</div>
              <div><span style={{ color: 'rgba(255,255,255,0.4)' }}>●/T</span> — превключи топчета / текст</div>
              <div style={{ marginTop: 12, fontSize: 11, color: '#e8a840', lineHeight: 1.6 }}>
                ⚠ Бележките се пазят в браузъра. Ако изчистиш кеша — губиш ги.
                Използвай ↕ за да запазиш копие!
              </div>
            </div>
          </div>
        )}
        {loaded && ForceGraph3D && graphData.nodes.length > 0 ? (
          <ForceGraph3D
            ref={fgRef}
            graphData={graphData}
            width={graphWidth}
            height={Math.max(graphHeight, 100)}
            backgroundColor="rgba(0,0,0,0)"
            {...(viewMode === 'text' ? {
              nodeThreeObject: (node: NoteNode) => nodeThreeObject(node),
              nodeThreeObjectExtend: false,
            } : {
              nodeColor: (node: NoteNode) => linkMode && linkFrom === node.id ? '#ffffff' : node.color,
              nodeRelSize: 6,
              nodeOpacity: 0.9,
            })}
            nodeLabel={(node: NoteNode) => node.label}
            enableNodeDrag
            onNodeDragEnd={(node: NoteNode & { fx?: number; fy?: number; fz?: number }) => {
              node.fx = node.x;
              node.fy = node.y;
              node.fz = node.z;
            }}
            linkColor={() => 'rgba(255,255,255,0.12)'}
            linkWidth={1.5}
            linkOpacity={0.5}
            linkDirectionalParticles={2}
            linkDirectionalParticleWidth={1.5}
            linkDirectionalParticleSpeed={0.006}
            linkDirectionalParticleColor={() => 'rgba(255,255,255,0.3)'}
            onNodeClick={(node: NoteNode) => handleNodeClick(node)}
            onNodeRightClick={(node: NoteNode) => deleteNode(node.id)}
            enableNavigationControls
            showNavInfo={false}
          />
        ) : (
          <div style={{
            display: 'flex', flexDirection: 'column', alignItems: 'center',
            justifyContent: 'center', height: '100%', color: 'rgba(255,255,255,0.2)',
          }}>
            <NotebookPen size={36} strokeWidth={1} style={{ marginBottom: 12, opacity: 0.3 }} />
            <div style={{ fontSize: 13, fontWeight: 600, color: 'rgba(255,255,255,0.35)', marginBottom: 6 }}>
              Бележник
            </div>
            <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.2)', textAlign: 'center', maxWidth: 280, lineHeight: 1.6 }}>
              Добави бележки и ги свързвай в 3D мрежа.
            </div>
            <div style={{ fontSize: 10, color: '#e8a840', marginTop: 12, textAlign: 'center', maxWidth: 260, lineHeight: 1.5 }}>
              ⚠ Бележките се пазят в браузъра. Ако изчистиш кеша — губиш ги.
            </div>
          </div>
        )}
      </div>

      {/* ── Resize handle (bottom-right corner) ── */}
      <div
        onMouseDown={onResizeStart}
        style={{
          position: 'absolute', bottom: 0, right: 0,
          width: 22, height: 22, cursor: 'nwse-resize',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          color: 'rgba(255,255,255,0.2)', fontSize: 13, userSelect: 'none',
        }}
      >
        ◢
      </div>
    </div>
  );
}
