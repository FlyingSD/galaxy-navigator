import { useEffect, useRef, useMemo, useState, useCallback } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { octree, starDistanceLy, PARSEC_TO_UNIT, type StarPosition } from '../core/starPositions';
import { HR_TO_SYSTEM } from '../data/starSystems';
import hdToSystem from '../data/hdToSystem.json';
import { flyToTarget } from '../core/flyTo';
import { getOrCreateSoloSystem } from '../core/soloStarSystem';
import { dragState, DRAG_THRESHOLD, worldOffset, flightState } from '../core/floatingOrigin';
import { starHoverState } from '../core/starHoverState';
import { useAppStore } from '../stores/useAppStore';
import { isPointerOverGlobe } from '../stores/useMinimapStore';
import { usePanelStore } from '../stores/usePanelStore';
import { useEngagementStore } from '../stores/useEngagementStore';
import { BRIGHT_NAMES_BG } from '../data/brightStars';

const _hdToSystem = hdToSystem as Record<string, string>;

// Angular threshold for hover detection (~1.3 degrees)
const ANGULAR_THRESHOLD = 0.023;

// Minimum RENDERED point size to be interactive (must match shader formula).
// At DPR 0.5, need ~5 render pixels for star to be visually distinct.
// Stars below this are faint background dots → should not respond to hover.
const MIN_RENDERED_SIZE = 5.0;

// Shader constants (must match star.vert.glsl)
const SHADER_BASE = 40.0;
const SHADER_SENSITIVITY = 0.22;

/** Compute what gl_PointSize the shader would give for this star from camera position. */
function computeRenderedSize(star: StarPosition, cx: number, cy: number, cz: number): number {
  const rx = star.x - cx;
  const ry = star.y - cy;
  const rz = star.z - cz;
  const distPc = Math.sqrt(rx * rx + ry * ry + rz * rz) / PARSEC_TO_UNIT;
  if (distPc < 0.001) return 55; // on top of the star → max size
  const appMag = star.absMag + 5 * Math.log10(distPc) - 5;
  return SHADER_BASE * Math.pow(10, -SHADER_SENSITIVITY * appMag);
}

// ─── Connector geometry (randomized per selection) ──────────────
interface ConnectorPoint { x: number; y: number }

function generateConnector(): { offset: ConnectorPoint; points: ConnectorPoint[] } {
  // Restrict angle to right+down quadrants (30°–150°) so card never covers its own star
  const angle = (Math.PI / 6) + Math.random() * (Math.PI * 2 / 3);
  const dist = 110 + Math.random() * 50;
  const offset = { x: Math.cos(angle) * dist, y: Math.abs(Math.sin(angle)) * dist };
  const bendCount = 1 + Math.floor(Math.random() * 2);
  const points: ConnectorPoint[] = [];
  for (let i = 0; i < bendCount; i++) {
    const t = (i + 1) / (bendCount + 1);
    const perpAngle = angle + Math.PI / 2;
    const bendMag = 8 + Math.random() * 15;
    const bendDir = Math.random() > 0.5 ? 1 : -1;
    points.push({
      x: offset.x * t + Math.cos(perpAngle) * bendMag * bendDir,
      y: offset.y * t + Math.sin(perpAngle) * bendMag * bendDir,
    });
  }
  return { offset, points };
}

function buildConnectorPath(connector: { offset: ConnectorPoint; points: ConnectorPoint[] }): string {
  const starX = -connector.offset.x;
  const starY = -connector.offset.y;
  let d = `M ${starX} ${starY}`;
  for (const pt of connector.points) {
    d += ` L ${pt.x - connector.offset.x} ${pt.y - connector.offset.y}`;
  }
  d += ` L 90 50`;
  return d;
}

// ─── Selected star info ─────────────────────────────────────────
interface SelectedStarInfo {
  name: string;
  mag: string;
  dist: string;
  constellation: string;
  hint: string;
  pos: [number, number, number];
  connector: { offset: ConnectorPoint; points: ConnectorPoint[] };
}

// ─── Connector scanbeam ─────────────────────────────────────────
function ConnectorScanbeam({ pathD }: { pathD: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hiddenSvgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const svg = hiddenSvgRef.current;
    if (!canvas || !svg) return;
    const path = svg.querySelector('path') as SVGPathElement;
    if (!path) return;
    const totalLen = path.getTotalLength();
    let frameId: number;

    function getPoint(t: number) {
      const p = path.getPointAtLength(Math.max(0, Math.min(totalLen, t * totalLen)));
      return { x: p.x, y: p.y };
    }

    const bbox = path.getBBox();
    const pad = 15;
    canvas.width = bbox.width + pad * 2;
    canvas.height = bbox.height + pad * 2;
    canvas.style.left = `${bbox.x - pad}px`;
    canvas.style.top = `${bbox.y - pad}px`;
    const offX = -bbox.x + pad;
    const offY = -bbox.y + pad;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const STEPS = 50;

    interface Pulse { pos: number; speed: number; len: number; brightness: number; active: boolean; nextAt: number }
    const pulses: Pulse[] = Array.from({ length: 3 }, (_, i) => ({
      pos: 0, speed: 0, len: 0, brightness: 0, active: false, nextAt: performance.now() + i * 800 + Math.random() * 500,
    }));

    function resetPulse(p: Pulse) {
      p.pos = -0.05;
      p.speed = (0.15 + Math.random() * 0.2) / 60;
      p.len = 0.12 + Math.random() * 0.2;
      p.brightness = 0.4 + Math.random() * 0.5;
      p.active = true;
    }

    function drawPath() {
      ctx!.beginPath();
      for (let i = 0; i <= STEPS; i++) {
        const pt = getPoint(i / STEPS);
        if (i === 0) ctx!.moveTo(pt.x + offX, pt.y + offY);
        else ctx!.lineTo(pt.x + offX, pt.y + offY);
      }
    }

    const tick = (now: number) => {
      ctx!.clearRect(0, 0, canvas.width, canvas.height);
      drawPath();
      ctx!.strokeStyle = 'rgba(255,255,255,0.3)';
      ctx!.lineWidth = 3;
      ctx!.stroke();

      for (const pulse of pulses) {
        if (!pulse.active) { if (now > pulse.nextAt) resetPulse(pulse); continue; }
        pulse.pos += pulse.speed;
        if (pulse.pos > 1 + pulse.len) { pulse.active = false; pulse.nextAt = now + 500 + Math.random() * 2500; continue; }
        const start = Math.max(0, pulse.pos);
        const end = Math.min(1, pulse.pos + pulse.len);
        if (end <= start) continue;
        const segCount = 12;
        for (let i = 0; i < segCount; i++) {
          const t0 = start + (end - start) * (i / segCount);
          const t1 = start + (end - start) * ((i + 1) / segCount);
          const pt0 = getPoint(t0);
          const pt1 = getPoint(t1);
          const segCenter = (i + 0.5) / segCount;
          const fade = 1 - Math.abs(segCenter - 0.5) * 2;
          const fadeCurve = fade * fade;
          const pathT = (t0 + t1) / 2;
          let pathFade = 1;
          if (pathT < 0.08) pathFade = pathT / 0.08;
          else if (pathT > 0.92) pathFade = (1 - pathT) / 0.08;
          const o = pulse.brightness * fadeCurve * pathFade;
          ctx!.beginPath(); ctx!.moveTo(pt0.x + offX, pt0.y + offY); ctx!.lineTo(pt1.x + offX, pt1.y + offY);
          ctx!.strokeStyle = `rgba(255,255,255,${o * 0.25})`; ctx!.lineWidth = 8; ctx!.stroke();
          ctx!.beginPath(); ctx!.moveTo(pt0.x + offX, pt0.y + offY); ctx!.lineTo(pt1.x + offX, pt1.y + offY);
          ctx!.strokeStyle = `rgba(255,255,255,${o})`; ctx!.lineWidth = 2; ctx!.stroke();
        }
      }
      frameId = requestAnimationFrame(tick);
    };
    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [pathD]);

  return (
    <>
      <svg ref={hiddenSvgRef} style={{ position: 'absolute', width: 0, height: 0, overflow: 'visible', opacity: 0, pointerEvents: 'none' }}>
        <path d={pathD} fill="none" />
      </svg>
      <canvas ref={canvasRef} style={{ position: 'absolute', pointerEvents: 'none' }} />
    </>
  );
}

// Scratch vectors — zero allocations in event handlers / useFrame
const _ndc = new THREE.Vector2();
const _starDir = new THREE.Vector3();
const _skyPos = new THREE.Vector3();
const _raycaster = new THREE.Raycaster();

/**
 * Handles hover detection and click-to-fly for all 86K stars.
 * Uses Octree.queryRay for efficient spatial query (no full-scene raycast).
 * Renders a highlight sprite at the hovered star's position.
 */
export function StarInteraction() {
  const { camera, gl, size } = useThree();
  const hoveredRef = useRef<StarPosition | null>(null);
  const spriteRef = useRef<THREE.Sprite>(null);
  const pinSpriteRef = useRef<THREE.Sprite>(null);
  const frameSkip = useRef(0);
  const mouseRef = useRef({ x: 0, y: 0, moved: false });
  const prevSceneType = useRef<string | null>(null);
  const [selectedInfo, setSelectedInfo] = useState<SelectedStarInfo | null>(null);

  const handleMore = useCallback(() => {
    if (!selectedInfo) return;
    usePanelStore.getState().selectObject({ label: selectedInfo.name, type: 'star', rgb: [62, 218, 224] });
    const eng = useEngagementStore.getState();
    eng.startViewing(selectedInfo.name, 'star', selectedInfo.name);
    eng.recordInfoRead(selectedInfo.name);
  }, [selectedInfo]);

  // Hover sprite material
  const spriteMat = useMemo(() => {
    const tex = new THREE.TextureLoader().load('/textures/hoveredCircle.png');
    return new THREE.SpriteMaterial({
      map: tex,
      color: new THREE.Color('#88ccff'),
      blending: THREE.AdditiveBlending,
      depthTest: false,
      depthWrite: false,
      transparent: true,
    });
  }, []);

  // Pin sprite material — brighter
  const pinMat = useMemo(() => {
    const tex = new THREE.TextureLoader().load('/textures/hoveredCircle.png');
    return new THREE.SpriteMaterial({
      map: tex,
      color: new THREE.Color('#66eeff'),
      blending: THREE.AdditiveBlending,
      depthTest: false,
      depthWrite: false,
      transparent: true,
      opacity: 0.9,
    });
  }, []);

  // Dispose on unmount
  useEffect(() => {
    return () => {
      spriteMat.map?.dispose();
      spriteMat.dispose();
      pinMat.map?.dispose();
      pinMat.dispose();
    };
  }, [spriteMat, pinMat]);

  // Clear star selection when flight starts (prevents info card surviving scene swap)
  useEffect(() => {
    let frameId: number;
    const check = () => {
      if (flightState.active && (selectedInfo || starHoverState.selected)) {
        setSelectedInfo(null);
        starHoverState.selected = null;
        starHoverState.selectVersion++;
        starHoverState.version++;
      }
      frameId = requestAnimationFrame(check);
    };
    frameId = requestAnimationFrame(check);
    return () => cancelAnimationFrame(frameId);
  }, [selectedInfo]);

  // Track mouse + click/dblclick handlers
  useEffect(() => {
    const canvas = gl.domElement;

    const onPointerMove = (e: PointerEvent) => {
      if (isPointerOverGlobe(e.clientX, e.clientY)) {
        mouseRef.current.moved = false;
        return;
      }
      const rect = canvas.getBoundingClientRect();
      mouseRef.current.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      mouseRef.current.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      mouseRef.current.moved = true;
    };

    const flyToStar = (star: StarPosition) => {
      _skyPos.set(star.x, star.y, star.z);
      const starPos = _skyPos.clone();
      const offset = starPos.clone().normalize().multiplyScalar(-40);
      const systemId =
        (star.hr ? HR_TO_SYSTEM[star.hr] : undefined) ??
        (star.hd ? _hdToSystem[String(star.hd)] : undefined) ??
        getOrCreateSoloSystem(star);

      flyToTarget({
        position: starPos.clone().add(offset),
        lookAt: starPos,
        label: star.name ?? '',
        systemId,
        galaxyPosition: [star.x, star.y, star.z],
      });

      setSelectedInfo(null);
      starHoverState.selected = null;
      starHoverState.hovered = null;
      starHoverState.hoveredScreenX = 0;
      starHoverState.hoveredScreenY = 0;
      hoveredRef.current = null;
      starHoverState.active = false;
      starHoverState.star = null;
      starHoverState.version++;
      document.body.style.cursor = 'default';
    };

    // Single click = select/deselect star (pin)
    const onPointerUp = (e: PointerEvent) => {
      if (e.button !== 0) return;
      if (dragState.distance > DRAG_THRESHOLD) return;

      if (hoveredRef.current) {
        const star = hoveredRef.current;
        starHoverState.selected = star;
        starHoverState.selectedScreenX = starHoverState.screenX;
        starHoverState.selectedScreenY = starHoverState.screenY;
        starHoverState.selectVersion++;
        starHoverState.version++;

        const distLy = starDistanceLy(star);
        const hasExo = (star.hr ? HR_TO_SYSTEM[star.hr] != null : false) ||
          (star.hd ? _hdToSystem[String(star.hd)] != null : false);
        const starName = (star.hr && BRIGHT_NAMES_BG[star.hr]) ? BRIGHT_NAMES_BG[star.hr] : star.name ?? (star.hr ? `HR ${star.hr}` : star.hd ? `HD ${star.hd}` : 'Звезда');
        setSelectedInfo({
          name: starName,
          mag: `m${star.mag.toFixed(1)}`,
          dist: distLy < 100 ? `${distLy.toFixed(1)} св.г.` : `${Math.round(distLy)} св.г.`,
          constellation: star.constellation ?? '',
          hint: hasExo && star.hasExoplanets ? 'Има екзопланети' : '',
          pos: [star.x, star.y, star.z],
          connector: generateConnector(),
        });
        useEngagementStore.getState().startViewing(starName, 'star', starName);
      } else if (starHoverState.selected) {
        starHoverState.selected = null;
        starHoverState.selectVersion++;
        starHoverState.version++;
        setSelectedInfo(null);
      }
    };

    // Double click = fly to selected/hovered star
    const onDblClick = (e: MouseEvent) => {
      if (e.button !== 0) return;
      const star = starHoverState.selected ?? hoveredRef.current;
      if (star) flyToStar(star);
    };

    // ESC = deselect
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && starHoverState.selected) {
        starHoverState.selected = null;
        starHoverState.version++;
        setSelectedInfo(null);
      }
    };

    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('dblclick', onDblClick);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('dblclick', onDblClick);
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.cursor = 'default';
      starHoverState.active = false;
      starHoverState.star = null;
      starHoverState.selected = null;
      starHoverState.hovered = null;
      starHoverState.hoveredScreenX = 0;
      starHoverState.hoveredScreenY = 0;
      starHoverState.version++;
    };
  }, [gl]);

  // Throttled hover detection — every 3rd frame, only when mouse moved
  useFrame(() => {
    frameSkip.current++;
    if (frameSkip.current < 3) return;
    frameSkip.current = 0;

    // Disable hover during flight — stars flicker chaotically at warp speed
    // Must check BEFORE mouseRef.moved gate so sprites get hidden even without mouse movement
    if (flightState.intensity > 0) {
      if (hoveredRef.current || starHoverState.hovered) {
        hoveredRef.current = null;
        starHoverState.hovered = null;
        starHoverState.hoveredScreenX = 0;
        starHoverState.hoveredScreenY = 0;
        starHoverState.active = false;
        starHoverState.star = null;
        starHoverState.version++;
        document.body.style.cursor = 'default';
        if (spriteRef.current) spriteRef.current.visible = false;
      }
      return;
    }

    if (!mouseRef.current.moved) return;
    mouseRef.current.moved = false;

    // Active in galaxy AND star-detail views (enables star-to-star hops)
    const { activeScene } = useAppStore.getState();
    if (activeScene.type === 'constellation-detail') {
      if (hoveredRef.current || starHoverState.hovered) {
        hoveredRef.current = null;
        starHoverState.hovered = null;
        starHoverState.hoveredScreenX = 0;
        starHoverState.hoveredScreenY = 0;
        starHoverState.active = false;
        starHoverState.star = null;
        starHoverState.version++;
        document.body.style.cursor = 'default';
        if (spriteRef.current) spriteRef.current.visible = false;
      }
      return;
    }

    // Get ray direction from camera through mouse position
    _ndc.set(mouseRef.current.x, mouseRef.current.y);
    _raycaster.setFromCamera(_ndc, camera);
    const dir = _raycaster.ray.direction;

    // Camera galaxy position = worldOffset (floating origin)
    const cx = worldOffset.x;
    const cy = worldOffset.y;
    const cz = worldOffset.z;

    // Query octree for candidate stars along the ray FROM camera position
    // Octree is built asynchronously — skip hover until ready
    if (!octree) return;
    const candidates = octree.queryRay(cx, cy, cz, dir.x, dir.y, dir.z, ANGULAR_THRESHOLD);

    // Find closest star by angular distance from camera
    let bestStar: StarPosition | null = null;
    let bestDot = -1;

    for (let i = 0; i < candidates.length; i++) {
      const star = candidates[i] as StarPosition;

      // Only interact with stars bright enough to see from current camera position
      if (computeRenderedSize(star, cx, cy, cz) < MIN_RENDERED_SIZE) continue;

      // Direction from camera to star
      const rx = star.x - cx;
      const ry = star.y - cy;
      const rz = star.z - cz;
      const len = Math.sqrt(rx * rx + ry * ry + rz * rz);
      if (len < 0.001) continue;
      const invLen = 1 / len;
      _starDir.set(rx * invLen, ry * invLen, rz * invLen);
      const dot = _starDir.dot(dir);

      // Prefer brighter stars when multiple are close
      const magBoost = 1 + Math.max(0, 4 - star.mag) * 0.001;
      const weighted = dot * magBoost;

      if (weighted > bestDot) {
        bestDot = weighted;
        bestStar = star;
      }
    }

    // Update hover state
    if (bestStar !== hoveredRef.current) {
      hoveredRef.current = bestStar;
      starHoverState.hovered = bestStar;
      starHoverState.version++;
    }

    // ─── HOVER SPRITE — follows bestStar ───
    // In star-detail, smaller threshold so nearby stars stay hoverable
    const hideThreshold = activeScene.type === 'star-detail'
      ? PARSEC_TO_UNIT * 0.025
      : PARSEC_TO_UNIT * 0.3;

    if (bestStar && spriteRef.current) {
      const d = Math.sqrt(
        (bestStar.x - cx) * (bestStar.x - cx) +
          (bestStar.y - cy) * (bestStar.y - cy) +
          (bestStar.z - cz) * (bestStar.z - cz),
      );
      if (d < hideThreshold) {
        spriteRef.current.visible = false;
      } else {
        spriteRef.current.position.set(bestStar.x, bestStar.y, bestStar.z);
        spriteRef.current.visible = true;
        const distScale = Math.min(8, Math.max(0.1, d / (PARSEC_TO_UNIT * 4)));
        const s = Math.max(5, bestStar.size * 3) * distScale;
        spriteRef.current.scale.set(s, s, 1);
      }
    } else if (spriteRef.current) {
      spriteRef.current.visible = false;
    }

    // ─── PIN SPRITE — locked on selected star ───
    if (starHoverState.selected && pinSpriteRef.current) {
      const sel = starHoverState.selected;
      const d = Math.sqrt(
        (sel.x - cx) * (sel.x - cx) + (sel.y - cy) * (sel.y - cy) + (sel.z - cz) * (sel.z - cz),
      );
      // Hide pin in star-detail (already inside the system) or during flight, or when close
      if (d < hideThreshold || activeScene.type === 'star-detail' || flightState.active) {
        pinSpriteRef.current.visible = false;
      } else {
        pinSpriteRef.current.position.set(sel.x, sel.y, sel.z);
        pinSpriteRef.current.visible = true;
        const distScale = Math.min(8, Math.max(0.1, d / (PARSEC_TO_UNIT * 4)));
        const s = Math.max(5, sel.size * 3) * distScale;
        pinSpriteRef.current.scale.set(s, s, 1);
      }
    } else if (pinSpriteRef.current) {
      pinSpriteRef.current.visible = false;
    }

    // ─── Update starHoverState for tooltip ───
    const displayStar = bestStar ?? starHoverState.selected;
    if (displayStar) {
      starHoverState.active = true;
      starHoverState.star = displayStar;
      document.body.style.cursor = bestStar ? 'pointer' : 'default';
    } else {
      starHoverState.active = false;
      starHoverState.star = null;
      document.body.style.cursor = 'default';
    }

    // Update screen coordinates for tooltip
    if (displayStar) {
      _skyPos.set(displayStar.x - cx, displayStar.y - cy, displayStar.z - cz);
      _skyPos.project(camera);
      starHoverState.screenX = (_skyPos.x * 0.5 + 0.5) * size.width;
      starHoverState.screenY = (-_skyPos.y * 0.5 + 0.5) * size.height;
    }

    // Hovered screen coords (independent from selected)
    if (bestStar) {
      _skyPos.set(bestStar.x - cx, bestStar.y - cy, bestStar.z - cz);
      _skyPos.project(camera);
      starHoverState.hoveredScreenX = (_skyPos.x * 0.5 + 0.5) * size.width;
      starHoverState.hoveredScreenY = (-_skyPos.y * 0.5 + 0.5) * size.height;
    }
  });

  // Per-frame visibility management — runs EVERY frame, not gated by mouse movement.
  // Ensures sprites are hidden when they shouldn't be visible (star-detail, flight, etc.)
  useFrame(() => {
    const { activeScene } = useAppStore.getState();
    const inStarDetail = activeScene.type === 'star-detail';
    const inFlight = flightState.active || flightState.intensity > 0;

    // Hide the galaxy-scale hover/pin sprites while in star-detail or mid-flight
    // (they're positioned via galaxy coordinates — would flicker at warp speeds).
    if (spriteRef.current && (inStarDetail || inFlight)) {
      spriteRef.current.visible = false;
    }
    if (pinSpriteRef.current && (inStarDetail || inFlight)) {
      pinSpriteRef.current.visible = false;
    }

    // Clear lingering galaxy-scene selection ONCE when transitioning INTO star-detail
    // (if we ran this every frame, the user could never select a background star
    // inside a star-detail scene — click would set state, next frame would wipe it).
    const prevType = prevSceneType.current;
    prevSceneType.current = activeScene.type;
    if (
      inStarDetail &&
      prevType !== 'star-detail' &&
      (selectedInfo || starHoverState.selected)
    ) {
      setSelectedInfo(null);
      starHoverState.selected = null;
      starHoverState.selectVersion++;
      starHoverState.version++;
      hoveredRef.current = null;
      starHoverState.hovered = null;
      starHoverState.active = false;
      starHoverState.star = null;
    }
  });

  // Subtle pulse animation for both sprites
  useFrame(({ clock }) => {
    const pulse = 1 + Math.sin(clock.elapsedTime * 3) * 0.15;
    const prevPulse = 1 + Math.sin((clock.elapsedTime - 1 / 60) * 3) * 0.15;
    if (spriteRef.current?.visible) {
      const s = (spriteRef.current.scale.x * pulse) / prevPulse;
      spriteRef.current.scale.set(s, s, 1);
    }
    if (pinSpriteRef.current?.visible) {
      const s = (pinSpriteRef.current.scale.x * pulse) / prevPulse;
      pinSpriteRef.current.scale.set(s, s, 1);
    }
  });

  return (
    <>
      <sprite ref={spriteRef} material={spriteMat} visible={false} renderOrder={10} />
      <sprite ref={pinSpriteRef} material={pinMat} visible={false} renderOrder={11} />

      {selectedInfo && (
        <Html
          position={selectedInfo.pos}
          center={false}
          style={{
            pointerEvents: 'none',
            transform: `translate(${selectedInfo.connector.offset.x}px, ${selectedInfo.connector.offset.y}px)`,
          }}
          zIndexRange={[50, 0]}
        >
          <ConnectorScanbeam pathD={buildConnectorPath(selectedInfo.connector)} />
          <div
            style={{
              /* Holographic — no box, gradient fade edges */
              background: 'radial-gradient(ellipse at 50% 40%, rgba(8,12,20,0.75) 0%, rgba(8,12,20,0.40) 65%, rgba(8,12,20,0.0) 100%)',
              backdropFilter: 'blur(12px)',
              WebkitBackdropFilter: 'blur(12px)',
              border: 'none',
              borderRadius: 0,
              padding: '14px 18px',
              color: '#e0e0e0',
              whiteSpace: 'nowrap',
              fontSize: 13,
              pointerEvents: 'auto',
              minWidth: 210,
            }}
          >
            {/* Title: ── NAME ── */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
              <div style={{ flex: 1, height: 1, background: 'linear-gradient(to right, transparent, rgba(62,218,224,0.15))' }} />
              <span style={{ fontWeight: 700, fontSize: 15, color: '#3edae0', fontFamily: "'JetBrains Mono', monospace", textShadow: '0 0 8px rgba(62,218,224,0.3)' }}>
                {selectedInfo.name}
              </span>
              <div style={{ flex: 1, height: 1, background: 'linear-gradient(to left, transparent, rgba(62,218,224,0.15))' }} />
            </div>
            {/* Stats as readout rows */}
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 0' }}>
              <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.40)', fontFamily: "'JetBrains Mono', monospace", textTransform: 'uppercase' }}>МАГНИТУД</span>
              <span style={{ fontSize: 13, color: 'rgba(255,255,255,0.90)', fontFamily: "'JetBrains Mono', monospace", fontWeight: 600 }}>{selectedInfo.mag}</span>
            </div>
            <div style={{ height: 1, background: 'linear-gradient(to right, rgba(62,218,224,0.06), transparent)', margin: '1px 0' }} />
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 0' }}>
              <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.40)', fontFamily: "'JetBrains Mono', monospace", textTransform: 'uppercase' }}>РАЗСТОЯНИЕ</span>
              <span style={{ fontSize: 13, color: 'rgba(255,255,255,0.90)', fontFamily: "'JetBrains Mono', monospace", fontWeight: 600 }}>{selectedInfo.dist}</span>
            </div>
            {selectedInfo.constellation && (
              <>
                <div style={{ height: 1, background: 'linear-gradient(to right, rgba(62,218,224,0.06), transparent)', margin: '1px 0' }} />
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 0' }}>
                  <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.40)', fontFamily: "'JetBrains Mono', monospace", textTransform: 'uppercase' }}>СЪЗВЕЗДИЕ</span>
                  <span style={{ fontSize: 13, color: 'rgba(255,255,255,0.90)', fontFamily: "'JetBrains Mono', monospace", fontWeight: 600 }}>{selectedInfo.constellation}</span>
                </div>
              </>
            )}
            {selectedInfo.hint && (
              <div style={{ color: 'rgba(62, 218, 224, 0.7)', fontSize: 11, marginTop: 6, fontFamily: "'JetBrains Mono', monospace", letterSpacing: '0.04em' }}>{selectedInfo.hint}</div>
            )}
            {/* Separator + КОДЕКС glow link */}
            <div style={{ height: 1, background: 'linear-gradient(to right, rgba(62,218,224,0.08), transparent)', margin: '8px 0 6px' }} />
            <div style={{ textAlign: 'center' }}>
              <span
                onClick={handleMore}
                style={{
                  fontSize: 11, fontWeight: 600, letterSpacing: '0.08em',
                  color: '#3edae0', cursor: 'pointer',
                  fontFamily: "'JetBrains Mono', monospace",
                  textShadow: '0 0 6px rgba(62,218,224,0.4)',
                  transition: 'text-shadow 0.2s',
                }}
                onMouseEnter={(e) => { e.currentTarget.style.textShadow = '0 0 12px rgba(62,218,224,0.7)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.textShadow = '0 0 6px rgba(62,218,224,0.4)'; }}
              >
                КОДЕКС →
              </span>
            </div>
          </div>
        </Html>
      )}
    </>
  );
}
