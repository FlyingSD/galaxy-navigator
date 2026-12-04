import { useState, useCallback, useRef, useEffect, useMemo } from 'react';
import { Canvas, useThree, type ThreeEvent } from '@react-three/fiber';
import { Line, Text, Billboard } from '@react-three/drei';
import * as THREE from 'three';
import { NotebookPen } from 'lucide-react';
import { usePanelStore } from '../../stores/usePanelStore';

// ── Types ─────────────────────────────────────────────────────────────────────

interface NoteNode {
  id: string;
  title: string;
  body: string;
  color: string;
  group: string;
  position: [number, number, number];
}

interface NoteLink {
  source: string;
  target: string;
}

interface GraphData {
  nodes: NoteNode[];
  links: NoteLink[];
}

// ── Constants ─────────────────────────────────────────────────────────────────

const GROUP_COLORS: Record<string, string> = {
  'идея': '#a855f7',
  'факт': '#3edae0',
  'въпрос': '#e8a840',
  'важно': '#e06055',
  'бележка': '#4ade80',
};

const DEFAULT_COLOR = '#8888aa';
const STORAGE_KEY = 'stellar-atlas:note-graph';

function colorForGroup(group: string): string {
  return GROUP_COLORS[group] ?? DEFAULT_COLOR;
}

// ── Module-level scratch objects (zero alloc in event handlers) ──────────────

const _plane = new THREE.Plane();
const _intersection = new THREE.Vector3();
const _offset = new THREE.Vector3();
const _mouse = new THREE.Vector2();
const _raycaster = new THREE.Raycaster();
const _camDir = new THREE.Vector3();
let _wasDragged = false;

// ── Shared geometries (created once, used by all nodes) ─────────────────────

const sphereGeo = new THREE.SphereGeometry(1, 24, 24);
const cardBorderGeo = new THREE.PlaneGeometry(5.4, 3.4);
const cardBgGeo = new THREE.PlaneGeometry(5, 3);
const ringGeo = new THREE.RingGeometry(1.5, 1.7, 32);

// ── Persistence ───────────────────────────────────────────────────────────────

function migrateNode(raw: Record<string, unknown>, index: number): NoteNode {
  const angle = (index / 8) * Math.PI * 2;
  const radius = 5 + Math.floor(index / 8) * 6;
  return {
    id: (raw.id as string) ?? `n${Date.now()}-${index}`,
    title: (raw.title as string) ?? (raw.label as string) ?? 'Нова бележка',
    body: (raw.body as string) ?? '',
    color: (raw.color as string) ?? DEFAULT_COLOR,
    group: (raw.group as string) ?? 'бележка',
    position: (raw.position as [number, number, number]) ?? [
      Math.cos(angle) * radius, Math.sin(angle) * radius, 0,
    ],
  };
}

function migrateLink(raw: Record<string, unknown>): NoteLink {
  const src = raw.source;
  const tgt = raw.target;
  return {
    source: typeof src === 'object' && src !== null ? (src as Record<string, string>).id : (src as string),
    target: typeof tgt === 'object' && tgt !== null ? (tgt as Record<string, string>).id : (tgt as string),
  };
}

function loadGraph(): GraphData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { nodes?: Record<string, unknown>[]; links?: Record<string, unknown>[] };
      return {
        nodes: (parsed.nodes ?? []).map(migrateNode),
        links: (parsed.links ?? []).map(migrateLink),
      };
    }
  } catch { /* ignore */ }
  return { nodes: [], links: [] };
}

function saveGraph(data: GraphData) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); } catch { /* ignore */ }
}

// ── Export / Import ───────────────────────────────────────────────────────────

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
  const lines = data.nodes.map((n) => {
    const body = n.body ? ` | ${n.body.slice(0, 80).replace(/\n/g, ' ')}` : '';
    return `[${n.group}] ${n.title}${body}`;
  });
  if (data.links.length > 0) {
    lines.push('', '--- Връзки ---');
    for (const l of data.links) {
      const s = data.nodes.find((n) => n.id === l.source);
      const t = data.nodes.find((n) => n.id === l.target);
      if (s && t) lines.push(`${s.title} ↔ ${t.title}`);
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
    for (const n of nodes) {
      lines.push(`### ${n.title}`);
      if (n.body) lines.push('', n.body);
      lines.push('');
    }
  }
  downloadFile(lines.join('\n'), 'бележки.md', 'text/markdown;charset=utf-8');
}

function importFile(onLoad: (filename: string, text: string) => void) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.txt,.md,.text';
  input.onchange = () => {
    const file = input.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => onLoad(file.name, reader.result as string);
    reader.readAsText(file);
  };
  input.click();
}

// ══════════════════════════════════════════════════════════════════════════════
// 3D Sub-components
// ══════════════════════════════════════════════════════════════════════════════

/** Single node — sphere or card depending on viewMode */
function NodeMesh({
  node, selected, linkFrom, viewMode, onClick,
}: {
  node: NoteNode;
  selected: boolean;
  linkFrom: boolean;
  viewMode: 'spheres' | 'notes';
  onClick: () => void;
}) {
  const [hovered, setHovered] = useState(false);

  // Sphere material (visible in sphere mode, invisible in notes mode)
  const mat = useMemo(() => {
    if (viewMode === 'notes') {
      return new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
    }
    const c = new THREE.Color(node.color);
    return new THREE.MeshStandardMaterial({
      color: c, emissive: c,
      emissiveIntensity: selected ? 0.6 : hovered ? 0.4 : 0.2,
      roughness: 0.4, metalness: 0.1,
      transparent: true, opacity: linkFrom ? 1 : 0.85,
    });
  }, [node.color, selected, hovered, linkFrom, viewMode]);

  useEffect(() => () => { mat.dispose(); }, [mat]);

  // Card materials (notes mode only)
  const borderMat = useMemo(() => {
    if (viewMode !== 'notes') return null;
    return new THREE.MeshBasicMaterial({
      color: node.color, transparent: true,
      opacity: selected ? 0.35 : hovered ? 0.2 : 0.1,
      side: THREE.DoubleSide,
    });
  }, [viewMode, node.color, selected, hovered]);

  const bgMat = useMemo(() => {
    if (viewMode !== 'notes') return null;
    return new THREE.MeshBasicMaterial({
      color: '#0a0614', transparent: true, opacity: 0.92, side: THREE.DoubleSide,
    });
  }, [viewMode]);

  useEffect(() => () => { borderMat?.dispose(); }, [borderMat]);
  useEffect(() => () => { bgMat?.dispose(); }, [bgMat]);

  // Selection ring material
  const ringMat = useMemo(() => {
    if (!selected && !linkFrom) return null;
    return new THREE.MeshBasicMaterial({
      color: linkFrom ? '#e8a840' : node.color,
      transparent: true, opacity: 0.5, side: THREE.DoubleSide,
    });
  }, [selected, linkFrom, node.color]);

  useEffect(() => () => { ringMat?.dispose(); }, [ringMat]);

  return (
    <group position={node.position}>
      {/* Interaction sphere */}
      <mesh
        geometry={sphereGeo}
        material={mat}
        onClick={(e) => { e.stopPropagation(); if (!_wasDragged) onClick(); }}
        onPointerOver={() => setHovered(true)}
        onPointerOut={() => setHovered(false)}
        scale={viewMode === 'notes' ? 2 : (selected ? 1.3 : hovered ? 1.15 : 1)}
      />

      {/* ── Sphere mode: label + ring ── */}
      {viewMode === 'spheres' && (
        <>
          <Billboard position={[0, 1.8, 0]}>
            <Text fontSize={0.6} color={node.color} anchorY="bottom"
              outlineWidth={0.03} outlineColor="#000000">
              {node.title}
            </Text>
          </Billboard>
          {ringMat && (
            <mesh rotation={[Math.PI / 2, 0, 0]} geometry={ringGeo} material={ringMat} />
          )}
        </>
      )}

      {/* ── Notes mode: card ── */}
      {viewMode === 'notes' && borderMat && bgMat && (
        <Billboard>
          <mesh position={[0, 0, -0.02]} geometry={cardBorderGeo} material={borderMat} />
          <mesh position={[0, 0, -0.01]} geometry={cardBgGeo} material={bgMat} />
          <Text position={[0, 0.6, 0]} fontSize={0.4} color={node.color}
            maxWidth={4.5} textAlign="center"
            overflowWrap="break-word"
            clipRect={[-2.5, -0.4, 2.5, 1.2]}>
            {node.title.length > 40 ? `${node.title.slice(0, 40)}...` : node.title}
          </Text>
          {node.body && (
            <Text position={[0, -0.2, 0]} fontSize={0.28} color="#888888"
              maxWidth={4.5} textAlign="center"
              overflowWrap="break-word"
              clipRect={[-2.5, -1.0, 2.5, 0.6]}>
              {node.body.length > 60 ? `${node.body.slice(0, 60)}...` : node.body}
            </Text>
          )}
          <Text position={[0, -1.1, 0]} fontSize={0.22} color={node.color}
            textAlign="center" fillOpacity={0.4}>
            {node.group}
          </Text>
        </Billboard>
      )}
    </group>
  );
}

/** Connection line between two nodes */
function ConnectionLine({ from, to, color }: {
  from: [number, number, number];
  to: [number, number, number];
  color: string;
}) {
  const points = useMemo(() => [from, to], [from, to]);
  return <Line points={points} color={color} lineWidth={1.5} transparent opacity={0.4} />;
}

// ── Graph Scene (R3F content) ────────────────────────────────────────────────

function GraphScene({
  graphData, viewMode, selectedId, linkFrom,
  onSelectNode, onUpdatePosition, cameraResetRef,
}: {
  graphData: GraphData;
  viewMode: 'spheres' | 'notes';
  selectedId: string | null;
  linkFrom: string | null;
  onSelectNode: (id: string) => void;
  onUpdatePosition: (id: string, pos: [number, number, number]) => void;
  cameraResetRef: React.RefObject<(() => void) | null>;
}) {
  const { camera, gl } = useThree();
  const cameraRef = useRef(camera);
  useEffect(() => { cameraRef.current = camera; }, [camera]);
  const dragging = useRef<{ nodeId: string; active: boolean }>({ nodeId: '', active: false });
  const pan = useRef({ active: false, x: 0, y: 0 });

  // Compute bounds from nodes (for pan clamping)
  const bounds = useMemo(() => {
    if (graphData.nodes.length === 0) return { minX: -50, maxX: 50, minY: -50, maxY: 50, cx: 0, cy: 0 };
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const n of graphData.nodes) {
      minX = Math.min(minX, n.position[0]); maxX = Math.max(maxX, n.position[0]);
      minY = Math.min(minY, n.position[1]); maxY = Math.max(maxY, n.position[1]);
    }
    const pad = 30;
    return {
      minX: minX - pad, maxX: maxX + pad,
      minY: minY - pad, maxY: maxY + pad,
      cx: (minX + maxX) / 2, cy: (minY + maxY) / 2,
    };
  }, [graphData.nodes]);

  // Store bounds in ref for event handlers
  const boundsRef = useRef(bounds);
  useEffect(() => { boundsRef.current = bounds; }, [bounds]);

  // Register camera reset ("fit all")
  useEffect(() => {
    cameraResetRef.current = () => {
      const b = boundsRef.current;
      cameraRef.current.position.set(b.cx, b.cy, 30);
    };
    return () => { cameraResetRef.current = null; };
  }, [cameraResetRef]);

  // Unified canvas event handlers: pan + node drag + zoom
  useEffect(() => {
    const canvas = gl.domElement;
    const cam = cameraRef.current;

    const clamp = () => {
      const b = boundsRef.current;
      cam.position.x = Math.max(b.minX, Math.min(b.maxX, cam.position.x));
      cam.position.y = Math.max(b.minY, Math.min(b.maxY, cam.position.y));
      cam.position.z = Math.max(5, Math.min(80, cam.position.z));
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      _wasDragged = false;
      if (!dragging.current.active) {
        pan.current = { active: true, x: e.clientX, y: e.clientY };
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (dragging.current.active) {
        const rect = canvas.getBoundingClientRect();
        _mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        _mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        _raycaster.setFromCamera(_mouse, cam);
        if (_raycaster.ray.intersectPlane(_plane, _intersection)) {
          _intersection.add(_offset);
          _wasDragged = true;
          onUpdatePosition(dragging.current.nodeId, [_intersection.x, _intersection.y, 0]);
        }
      } else if (pan.current.active) {
        const dx = e.clientX - pan.current.x;
        const dy = e.clientY - pan.current.y;
        pan.current.x = e.clientX;
        pan.current.y = e.clientY;
        const fovRad = ((cam as THREE.PerspectiveCamera).fov * Math.PI) / 180;
        const scale = (cam.position.z * 2 * Math.tan(fovRad / 2)) / canvas.clientHeight;
        cam.position.x -= dx * scale;
        cam.position.y += dy * scale;
        clamp();
        _wasDragged = true;
      }
    };

    const onPointerUp = () => {
      dragging.current.active = false;
      pan.current.active = false;
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const factor = 1 + e.deltaY * 0.002;
      cam.position.z = Math.max(5, Math.min(80, cam.position.z * factor));
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('wheel', onWheel);
    };
  }, [gl, onUpdatePosition]);

  // Node drag start (fired by R3F onPointerDown on group)
  const handlePointerDown = useCallback((nodeId: string, e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    _wasDragged = false;

    const node = graphData.nodes.find((n) => n.id === nodeId);
    if (!node) return;

    const cam = cameraRef.current;
    const nodePos = _intersection.set(...node.position);
    cam.getWorldDirection(_camDir);
    _plane.setFromNormalAndCoplanarPoint(_camDir, nodePos);

    if (_raycaster.ray.copy(e.ray).intersectPlane(_plane, _intersection)) {
      _offset.set(...node.position).sub(_intersection);
    }

    dragging.current = { nodeId, active: true };
  }, [graphData.nodes]);

  // Position map for links
  const posMap = useMemo(() => {
    const m = new Map<string, [number, number, number]>();
    for (const n of graphData.nodes) m.set(n.id, n.position);
    return m;
  }, [graphData.nodes]);

  return (
    <>
      <ambientLight intensity={0.5} />
      <pointLight position={[20, 20, 20]} intensity={0.7} />
      <pointLight position={[-10, -10, 10]} intensity={0.3} color="#a855f7" />

      {graphData.nodes.map((node) => (
        <group key={node.id} onPointerDown={(e: ThreeEvent<PointerEvent>) => handlePointerDown(node.id, e)}>
          <NodeMesh
            node={node}
            selected={selectedId === node.id}
            linkFrom={linkFrom === node.id}
            viewMode={viewMode}
            onClick={() => onSelectNode(node.id)}
          />
        </group>
      ))}

      {graphData.links.map((link, i) => {
        const from = posMap.get(link.source);
        const to = posMap.get(link.target);
        if (!from || !to) return null;
        const srcNode = graphData.nodes.find((n) => n.id === link.source);
        return <ConnectionLine key={`l-${i}`} from={from} to={to} color={srcNode?.color ?? '#888'} />;
      })}
    </>
  );
}

// ── Note Editor (DOM overlay inside panel) ──────────────────────────────────

function NoteEditorPanel({
  note, onSave, onClose, onDelete,
}: {
  note: NoteNode;
  onSave: (updated: NoteNode) => void;
  onClose: () => void;
  onDelete: (id: string) => void;
}) {
  const [title, setTitle] = useState(note.title === 'Нова бележка' ? '' : note.title);
  const [body, setBody] = useState(note.body);
  const [group, setGroup] = useState(note.group);
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => { bodyRef.current?.focus(); }, []);

  const handleSave = () => {
    onSave({
      ...note,
      title: title.trim() || 'Нова бележка',
      body,
      group,
      color: colorForGroup(group),
    });
    onClose();
  };

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      style={{
        position: 'absolute', right: 12, top: 12, bottom: 12, width: 260, zIndex: 20,
        display: 'flex', flexDirection: 'column',
        background: 'rgba(8, 6, 18, 0.95)',
        border: '1px solid rgba(255,255,255,0.12)',
        borderRadius: 10, overflow: 'hidden',
        boxShadow: '0 8px 32px rgba(0,0,0,0.5)',
      }}
    >
      {/* Header */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '8px 12px', borderBottom: '1px solid rgba(255,255,255,0.06)',
        background: 'rgba(255,255,255,0.03)',
      }}>
        <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', color: 'rgba(255,255,255,0.35)', fontFamily: "'JetBrains Mono', monospace" }}>
          РЕДАКТИРАНЕ
        </span>
        <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'rgba(255,255,255,0.4)', cursor: 'pointer', fontSize: 16, padding: '2px 6px' }}>
          ✕
        </button>
      </div>

      {/* Title */}
      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Заглавие..."
        onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') bodyRef.current?.focus(); }}
        style={{
          margin: '10px 12px 6px', padding: '8px 10px',
          background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)',
          borderRadius: 6, fontSize: 14, fontWeight: 600, color: colorForGroup(group),
          outline: 'none', fontFamily: "'Outfit', system-ui, sans-serif",
        }}
      />

      {/* Group */}
      <select
        value={group}
        onChange={(e) => setGroup(e.target.value)}
        onKeyDown={(e) => e.stopPropagation()}
        style={{
          margin: '0 12px 8px', padding: '6px 10px',
          background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)',
          borderRadius: 6, fontSize: 12, color: colorForGroup(group),
          fontFamily: "'JetBrains Mono', monospace", cursor: 'pointer', outline: 'none',
        }}
      >
        {Object.keys(GROUP_COLORS).map((g) => (
          <option key={g} value={g} style={{ background: '#1a1a2e', color: colorForGroup(g) }}>{g}</option>
        ))}
      </select>

      {/* Body */}
      <textarea
        ref={bodyRef}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        placeholder="Съдържание..."
        onKeyDown={(e) => e.stopPropagation()}
        style={{
          flex: 1, margin: '0 12px', padding: '10px',
          background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)',
          borderRadius: 6, fontSize: 13, color: '#d0d0d0', lineHeight: 1.6,
          outline: 'none', resize: 'none',
          fontFamily: "'Outfit', system-ui, sans-serif",
        }}
      />

      {/* Actions */}
      <div style={{ display: 'flex', gap: 8, padding: '10px 12px', borderTop: '1px solid rgba(255,255,255,0.06)' }}>
        <button onClick={handleSave} style={{
          flex: 1, padding: '8px', borderRadius: 6,
          border: '1px solid rgba(74,222,128,0.2)', background: 'rgba(74,222,128,0.08)',
          color: '#4ade80', fontSize: 12, fontWeight: 600, cursor: 'pointer',
          fontFamily: "'JetBrains Mono', monospace",
        }}>Запази</button>
        <button onClick={() => { onDelete(note.id); onClose(); }} style={{
          padding: '8px 12px', borderRadius: 6,
          border: '1px solid rgba(224,96,85,0.15)', background: 'rgba(224,96,85,0.06)',
          color: 'rgba(224,96,85,0.6)', fontSize: 12, cursor: 'pointer',
          fontFamily: "'JetBrains Mono', monospace",
        }}>Изтрий</button>
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// Main Component
// ══════════════════════════════════════════════════════════════════════════════

export function NoteGraph() {
  const panelState = usePanelStore((s) => s.panels.notegraph);
  const codexMinimized = usePanelStore((s) => s.panels.codex === 'minimized');
  const open = panelState === 'open';
  const minimized = panelState === 'minimized';
  const [hovered, setHovered] = useState(false);
  const [graphData, setGraphData] = useState<GraphData>(loadGraph);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'spheres' | 'notes'>('spheres');
  const [linkMode, setLinkMode] = useState(false);
  const [linkFrom, setLinkFrom] = useState<string | null>(null);
  const [showHelp, setShowHelp] = useState(false);

  // Panel drag + resize
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const posRef = useRef(pos);
  useEffect(() => { posRef.current = pos; }, [pos]);
  const [size, setSize] = useState({ w: 700, h: 500 });
  const sizeRef = useRef(size);
  useEffect(() => { sizeRef.current = size; }, [size]);

  const panelRef = useRef<HTMLDivElement>(null);

  // Save on change
  useEffect(() => { saveGraph(graphData); }, [graphData]);

  // Keyboard: block game controls inside panel
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      const inside = panelRef.current?.contains(e.target as Node);
      if (e.key === 'Escape' && inside) {
        e.stopPropagation();
        e.preventDefault();
        if (editingId) { setEditingId(null); return; }
        if (linkMode) { setLinkMode(false); setLinkFrom(null); return; }
        usePanelStore.getState().minimize('notegraph');
        return;
      }
      if (!inside) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') { e.stopPropagation(); return; }
      const blocked = ['Tab', 'Backspace', ' '];
      const isDigit = e.key >= '0' && e.key <= '9';
      if (blocked.includes(e.key) || isDigit || e.code === 'KeyM' || e.code === 'KeyH' || e.code === 'Backquote') {
        e.stopPropagation();
        e.preventDefault();
      }
    };
    window.addEventListener('keydown', handler, true);
    return () => window.removeEventListener('keydown', handler, true);
  }, [open, linkMode, editingId]);

  // ── Actions ──

  const handleOpen = useCallback(() => {
    setHovered(false);
    setPos({ x: 0, y: 0 });
    setSize({ w: 700, h: 500 });
    usePanelStore.getState().open('notegraph');
    setEditingId(null);
    setSelectedId(null);
    setLinkMode(false);
    setLinkFrom(null);
  }, []);

  const handleMinimize = useCallback(() => {
    usePanelStore.getState().minimize('notegraph');
  }, []);

  const handleClose = useCallback(() => {
    usePanelStore.getState().close('notegraph');
  }, []);

  const addNote = useCallback(() => {
    const count = graphData.nodes.length;
    const angle = (count / 8) * Math.PI * 2;
    const radius = 5 + Math.floor(count / 8) * 6;
    const id = `n${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const node: NoteNode = {
      id,
      title: 'Нова бележка',
      body: '',
      color: colorForGroup('бележка'),
      group: 'бележка',
      position: [Math.cos(angle) * radius, Math.sin(angle) * radius, 0],
    };
    setGraphData((prev) => ({ ...prev, nodes: [...prev.nodes, node] }));
    setEditingId(id);
    setSelectedId(id);
  }, [graphData.nodes.length]);

  const handleNodeSelect = useCallback((nodeId: string) => {
    if (linkMode) {
      if (!linkFrom) {
        setLinkFrom(nodeId);
      } else if (linkFrom !== nodeId) {
        // Toggle: connect if not linked, disconnect if linked
        setGraphData((prev) => {
          const idx = prev.links.findIndex(
            (l) => (l.source === linkFrom && l.target === nodeId)
              || (l.source === nodeId && l.target === linkFrom),
          );
          if (idx >= 0) {
            return { ...prev, links: prev.links.filter((_, i) => i !== idx) };
          }
          return { ...prev, links: [...prev.links, { source: linkFrom, target: nodeId }] };
        });
        setLinkFrom(null);
        setLinkMode(false);
      }
    } else {
      setSelectedId(nodeId);
      setEditingId(nodeId);
    }
  }, [linkMode, linkFrom]);

  const handleSaveNote = useCallback((updated: NoteNode) => {
    setGraphData((prev) => ({ ...prev, nodes: prev.nodes.map((n) => n.id === updated.id ? updated : n) }));
  }, []);

  const handleDeleteNote = useCallback((id: string) => {
    setGraphData((prev) => ({
      nodes: prev.nodes.filter((n) => n.id !== id),
      links: prev.links.filter((l) => l.source !== id && l.target !== id),
    }));
    if (editingId === id) setEditingId(null);
    if (selectedId === id) setSelectedId(null);
  }, [editingId, selectedId]);

  const handleUpdatePosition = useCallback((id: string, position: [number, number, number]) => {
    setGraphData((prev) => ({ ...prev, nodes: prev.nodes.map((n) => n.id === id ? { ...n, position } : n) }));
  }, []);

  // Ref to reset camera from outside GraphScene
  const cameraResetRef = useRef<(() => void) | null>(null);

  const fitAll = useCallback(() => {
    setSelectedId(null);
    setEditingId(null);
    cameraResetRef.current?.();
  }, []);

  const clearAll = useCallback(() => {
    setGraphData({ nodes: [], links: [] });
    setEditingId(null);
    setSelectedId(null);
  }, []);

  const handleImport = useCallback(() => {
    importFile((filename, text) => {
      if (!text.trim()) return;
      const title = filename.replace(/\.(txt|md|text)$/i, '');
      const count = graphData.nodes.length;
      const angle = (count / 8) * Math.PI * 2;
      const radius = 5 + Math.floor(count / 8) * 6;
      const id = `n${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const node: NoteNode = {
        id,
        title,
        body: text.trim(),
        color: colorForGroup('бележка'),
        group: 'бележка',
        position: [Math.cos(angle) * radius, Math.sin(angle) * radius, 0],
      };
      setGraphData((prev) => ({ ...prev, nodes: [...prev.nodes, node] }));
      setEditingId(id);
      setSelectedId(id);
    });
  }, [graphData.nodes.length]);

  const editingNote = editingId ? graphData.nodes.find((n) => n.id === editingId) ?? null : null;

  // ═══════════════════════════════════════════════════════════════════════════
  // RENDER: Button (closed)
  // ═══════════════════════════════════════════════════════════════════════════

  // Hidden — button top-left
  if (!open && !minimized) {
    return (
      <button
        onClick={handleOpen}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        style={{
          position: 'fixed', top: 62, left: 16, zIndex: 55, height: 40,
          display: 'flex', alignItems: 'center',
          gap: hovered ? 10 : 0,
          padding: hovered ? '0 16px 0 12px' : '0 10px',
          background: hovered ? 'rgba(10, 6, 20, 0.85)' : 'rgba(6, 4, 14, 0.6)',
          backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)',
          border: `1px solid ${hovered ? 'rgba(74, 222, 128, 0.4)' : 'rgba(74, 222, 128, 0.2)'}`,
          borderRadius: 20,
          color: hovered ? '#4ade80' : 'rgba(74, 222, 128, 0.6)',
          cursor: 'pointer',
          transition: 'all 0.35s cubic-bezier(0.16, 1, 0.3, 1)',
          pointerEvents: 'auto',
          boxShadow: hovered
            ? '0 0 12px rgba(74, 222, 128, 0.3), 0 0 30px rgba(74, 222, 128, 0.1)'
            : '0 0 8px rgba(74, 222, 128, 0.15)',
          overflow: 'hidden', whiteSpace: 'nowrap',
        }}
      >
        <NotebookPen size={18} strokeWidth={1.6} style={{ flexShrink: 0, transition: 'transform 0.35s', transform: hovered ? 'rotate(-8deg)' : 'rotate(0deg)' }} />
        <span style={{
          fontSize: 11, fontWeight: 600,
          fontFamily: "'JetBrains Mono', monospace",
          letterSpacing: '0.06em',
          opacity: hovered ? 1 : 0,
          maxWidth: hovered ? 200 : 0,
          transition: 'opacity 0.3s ease, max-width 0.35s cubic-bezier(0.16, 1, 0.3, 1)',
        }}>БЕЛЕЖНИК</span>
      </button>
    );
  }

  // Minimized — tab on right edge, stacked below codex
  if (minimized) {
    const slotIndex = codexMinimized ? 1 : 0;
    const topOffset = `calc(50% + ${slotIndex * 60}px)`;

    return (
      <div
        data-ui-panel="note-graph"
        onClick={handleOpen}
        style={{
          position: 'absolute', top: topOffset, right: 0,
          zIndex: 25, pointerEvents: 'auto', cursor: 'pointer',
          display: 'flex', alignItems: 'center', gap: 8,
          padding: '10px 14px 10px 16px',
          borderRadius: '8px 0 0 8px',
          background: 'rgba(6,10,18,0.9)',
          border: '1px solid rgba(74,222,128,0.25)',
          borderRight: 'none',
          boxShadow: '0 0 16px rgba(74,222,128,0.15)',
          backdropFilter: 'blur(12px)',
          transition: 'all 0.2s',
        }}
        onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'rgba(74,222,128,0.5)'; }}
        onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'rgba(74,222,128,0.25)'; }}
      >
        <div style={{ width: 3, height: 28, borderRadius: 2, background: '#4ade80', boxShadow: '0 0 8px rgba(74,222,128,0.4)' }} />
        <NotebookPen size={14} strokeWidth={1.6} color="#4ade80" />
        <div>
          <div style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.1em', color: 'rgba(255,255,255,0.4)', fontFamily: "'JetBrains Mono', monospace" }}>БЕЛЕЖНИК</div>
          <div style={{ fontSize: 12, fontWeight: 700, color: '#4ade80', fontFamily: "'Outfit', system-ui, sans-serif" }}>
            {graphData.nodes.length} бележки
          </div>
        </div>
      </div>
    );
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // RENDER: Panel (open)
  // ═══════════════════════════════════════════════════════════════════════════

  const btnS: React.CSSProperties = {
    padding: '5px 10px', borderRadius: 5, border: '1px solid rgba(255,255,255,0.1)',
    background: 'rgba(255,255,255,0.04)', color: 'rgba(255,255,255,0.5)', fontSize: 11,
    cursor: 'pointer', fontFamily: "'JetBrains Mono', monospace", transition: 'all 0.15s',
    whiteSpace: 'nowrap',
  };

  return (
    <div
      ref={panelRef}
      data-ui-panel="note-graph"
      tabIndex={-1}
      style={{
        position: 'fixed',
        left: `calc(50vw - ${size.w / 2}px + ${pos.x}px)`,
        top: `calc(50vh - ${size.h / 2}px + ${pos.y}px)`,
        zIndex: 195, width: size.w, height: size.h,
        display: 'flex', flexDirection: 'column',
        borderRadius: 12, overflow: 'hidden',
        border: '1px solid rgba(255, 255, 255, 0.18)',
        background: 'rgba(220, 225, 240, 0.08)',
        backdropFilter: 'blur(24px)', WebkitBackdropFilter: 'blur(24px)',
        boxShadow: '0 16px 60px rgba(0,0,0,0.4), inset 0 1px 0 rgba(255,255,255,0.12)',
        pointerEvents: 'auto', outline: 'none',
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
          background: 'rgba(255,255,255,0.03)', userSelect: 'none',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, fontWeight: 700, letterSpacing: '0.12em', color: 'rgba(255,255,255,0.35)', fontFamily: "'JetBrains Mono', monospace" }}>
          БЕЛЕЖНИК
          {linkMode && (
            <span style={{ color: '#e8a840', letterSpacing: '0.05em', fontSize: 11 }}>
              {linkFrom ? '← избери втори' : '← избери първи'}
            </span>
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <button onClick={() => setViewMode((v) => v === 'spheres' ? 'notes' : 'spheres')}
            style={{ ...btnS, border: 'none', background: 'transparent', fontSize: 16, padding: '2px 8px', color: 'rgba(255,255,255,0.4)' }}
            title={viewMode === 'spheres' ? 'Покажи бележки' : 'Покажи сфери'}>
            {viewMode === 'spheres' ? 'T' : '\u25CF'}
          </button>
          <button onClick={() => setShowHelp((v) => !v)}
            style={{ ...btnS, border: 'none', background: 'transparent', fontSize: 16, fontWeight: 700, padding: '2px 8px', color: 'rgba(255,255,255,0.4)' }}>
            ?
          </button>
          <button onClick={handleMinimize}
            style={{ ...btnS, border: 'none', background: 'transparent', fontSize: 14, padding: '2px 8px', color: 'rgba(255,255,255,0.4)' }}
            title="Минимизирай">
            —
          </button>
          <button onClick={handleClose}
            style={{ ...btnS, border: 'none', background: 'transparent', fontSize: 16, padding: '2px 8px', color: 'rgba(255,255,255,0.4)' }}
            title="Затвори">
            ✕
          </button>
        </div>
      </div>

      {/* ── Toolbar ── */}
      <div style={{
        display: 'flex', gap: 6, padding: '5px 12px', flexWrap: 'wrap',
        borderBottom: '1px solid rgba(255,255,255,0.04)',
        background: 'rgba(255,255,255,0.02)', alignItems: 'center',
      }}>
        <button onClick={addNote} style={{
          ...btnS, border: '1px solid rgba(74,222,128,0.2)',
          background: 'rgba(74,222,128,0.08)', color: '#4ade80', fontWeight: 600,
        }}>+ Нова</button>

        <button onClick={() => { setLinkMode((v) => !v); setLinkFrom(null); }} style={{
          ...btnS,
          border: `1px solid ${linkMode ? 'rgba(232,168,64,0.4)' : 'rgba(255,255,255,0.1)'}`,
          background: linkMode ? 'rgba(232,168,64,0.12)' : 'rgba(255,255,255,0.04)',
          color: linkMode ? '#e8a840' : 'rgba(255,255,255,0.4)', fontWeight: 600,
        }}>&#10231; Свържи</button>

        {graphData.nodes.length > 0 && (
          <button onClick={fitAll} style={btnS} title="Покажи всички бележки">&#8962;</button>
        )}

        <div style={{ flex: 1 }} />

        <span style={{ fontSize: 10, color: 'rgba(255,255,255,0.2)', fontFamily: "'JetBrains Mono', monospace" }}>
          {graphData.nodes.length} · {graphData.links.length}
        </span>

        <button onClick={() => exportTXT(graphData)} style={btnS} title="Запази .txt">&#8595; txt</button>
        <button onClick={() => exportMD(graphData)} style={btnS} title="Запази .md">&#8595; md</button>
        <button onClick={handleImport} style={btnS} title="Зареди файл като бележка">&#8593;</button>

        {graphData.nodes.length > 0 && (
          <button onClick={clearAll} style={{
            ...btnS, border: '1px solid rgba(224,96,85,0.15)',
            background: 'rgba(224,96,85,0.06)', color: 'rgba(224,96,85,0.5)',
          }} title="Изчисти">✕</button>
        )}
      </div>

      {/* ── 3D Canvas + Editor ── */}
      <div style={{ flex: 1, position: 'relative', overflow: 'hidden' }} onContextMenu={(e) => e.preventDefault()}>
        {/* Help overlay */}
        {showHelp && (
          <div onClick={() => setShowHelp(false)} style={{
            position: 'absolute', inset: 0, zIndex: 30,
            background: 'rgba(4, 6, 12, 0.9)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer',
          }}>
            <div style={{ maxWidth: 320, fontSize: 12, lineHeight: 1.8, color: 'rgba(255,255,255,0.6)', fontFamily: "'Outfit', system-ui, sans-serif" }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: '#4ade80', marginBottom: 12 }}>Как работи бележникът</div>
              <div><span style={{ color: '#4ade80' }}>+ Нова</span> — създай бележка, кликни за редактиране</div>
              <div><span style={{ color: '#e8a840' }}>&#10231; Свържи</span> — кликни две сфери (свързва/откача)</div>
              <div><span style={{ color: '#3edae0' }}>Влачене</span> — дръпни сфера на ново място</div>
              <div><span style={{ color: 'rgba(255,255,255,0.4)' }}>T/&#9679;</span> — превключи бележки / сфери</div>
              <div><span style={{ color: 'rgba(255,255,255,0.4)' }}>Scroll</span> — zoom · <span style={{ color: 'rgba(255,255,255,0.4)' }}>Drag фон</span> — въртене</div>
              <div style={{ marginTop: 12, fontSize: 11, color: '#e8a840', lineHeight: 1.6 }}>
                Бележките се пазят в браузъра. Ползвай &#8595; за backup!
              </div>
            </div>
          </div>
        )}

        {/* R3F Canvas — always mounted */}
        <Canvas
          camera={{ position: [0, 0, 30], fov: 50 }}
          dpr={[1, 1.5]}
          gl={{ antialias: true, alpha: true, powerPreference: 'low-power' }}
          style={{ background: 'transparent' }}
          onPointerMissed={() => {
            if (!linkMode) { setSelectedId(null); setEditingId(null); }
          }}
        >
          <GraphScene
            graphData={graphData}
            viewMode={viewMode}
            selectedId={selectedId}
            linkFrom={linkFrom}
            onSelectNode={handleNodeSelect}
            onUpdatePosition={handleUpdatePosition}
            cameraResetRef={cameraResetRef}
          />
        </Canvas>

        {/* Empty state overlay */}
        {graphData.nodes.length === 0 && (
          <div style={{
            position: 'absolute', inset: 0,
            display: 'flex', flexDirection: 'column', alignItems: 'center',
            justifyContent: 'center', pointerEvents: 'none',
          }}>
            <NotebookPen size={36} strokeWidth={1} style={{ marginBottom: 12, opacity: 0.15 }} color="#4ade80" />
            <div style={{ fontSize: 13, fontWeight: 600, color: 'rgba(255,255,255,0.25)', marginBottom: 6 }}>Бележник</div>
            <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.15)', textAlign: 'center', maxWidth: 280, lineHeight: 1.6 }}>
              Добави бележки и ги свързвай в невронна мрежа.
            </div>
          </div>
        )}

        {/* Note editor panel */}
        {editingNote && (
          <NoteEditorPanel
            key={editingNote.id}
            note={editingNote}
            onSave={handleSaveNote}
            onClose={() => setEditingId(null)}
            onDelete={handleDeleteNote}
          />
        )}
      </div>

      {/* ── Resize handle ── */}
      <div
        onMouseDown={(e) => {
          e.preventDefault();
          e.stopPropagation();
          const startX = e.clientX;
          const startY = e.clientY;
          const origW = sizeRef.current.w;
          const origH = sizeRef.current.h;
          document.body.style.cursor = 'nwse-resize';
          const onMove = (ev: MouseEvent) => {
            setSize({ w: Math.max(500, origW + (ev.clientX - startX)), h: Math.max(350, origH + (ev.clientY - startY)) });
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
          position: 'absolute', bottom: 0, right: 0,
          width: 22, height: 22, cursor: 'nwse-resize',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          color: 'rgba(255,255,255,0.15)', fontSize: 13, userSelect: 'none',
        }}
      >&#9698;</div>
    </div>
  );
}
