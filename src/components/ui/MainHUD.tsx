import { useState, useCallback, useEffect, useRef, type CSSProperties } from 'react';
import { AnimatePresence } from 'framer-motion';
import { HoverLabel, AnimatedDashedLine, ConnectorLine, RotatingCloseButton } from './HudAnimations';
import { usePanelStore, type SelectedObject } from '../../stores/usePanelStore';
import { PLANETS } from '../../data/planets';

export type Category = 'solar-system' | 'constellations' | 'deep-space' | 'missions';

interface CategoryDef { id: Category; label: string; icon: string; rgb: [number, number, number]; }

const CATEGORIES: CategoryDef[] = [
  { id: 'solar-system',   label: 'Слънчева система', icon: '☉', rgb: [62, 218, 224] },
  { id: 'constellations', label: 'Съзвездия',        icon: '⟡', rgb: [232, 168, 64] },
  { id: 'deep-space',     label: 'Дълбок космос',    icon: '✦', rgb: [224, 96, 85] },
  { id: 'missions',       label: 'Мисии',             icon: '△', rgb: [74, 222, 128] },
];

function catColorVars(rgb: [number, number, number]): CSSProperties {
  return { '--cat-r': String(rgb[0]), '--cat-g': String(rgb[1]), '--cat-b': String(rgb[2]), '--cat-color': `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})` } as CSSProperties;
}

function OrganicBeam() {
  const beamRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = beamRef.current;
    if (!el) return;
    let frameId: number;
    let position = -10;
    let speed = 0;
    let targetSpeed = 0;
    let opacity = 0;
    let nextRunAt = 0;
    let running = false;
    const tick = (now: number) => {
      if (!running) {
        if (now > nextRunAt) { running = true; position = -10; targetSpeed = 8 + Math.random() * 10; speed = targetSpeed; opacity = 0.4 + Math.random() * 0.4; }
      } else {
        speed += (targetSpeed - speed) * 0.02;
        position += speed * (1 / 60);
        let o = opacity;
        if (position < 5) o *= position / 5;
        else if (position > 85) o *= (100 - position) / 15;
        el.style.top = `${position}%`;
        el.style.opacity = String(Math.max(0, o));
        if (position > 110) { running = false; nextRunAt = now + 4000 + Math.random() * 8000; }
      }
      frameId = requestAnimationFrame(tick);
    };
    nextRunAt = performance.now() + 1000 + Math.random() * 2000;
    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, []);
  return <div ref={beamRef} style={{ position: 'absolute', top: '-10%', left: 0, width: '100%', height: '6%', opacity: 0, background: 'linear-gradient(to bottom, transparent 0%, rgba(255,255,255,0.35) 25%, rgba(255,255,255,0.85) 50%, rgba(255,255,255,0.35) 75%, transparent 100%)', filter: 'blur(0.5px)', willChange: 'top, opacity' }} />;
}

export function MainHUD() {
  const [open, setOpen] = useState(true);
  const [activeCategory, setActiveCategory] = useState<Category | null>(null);
  const [search, setSearch] = useState('');

  const handleToggle = useCallback(() => setOpen((v) => !v), []);
  const handleCategory = useCallback((id: Category) => { setActiveCategory((prev) => (prev === id ? null : id)); }, []);

  const handleItemDetail = useCallback((label: string, _type: SelectedObject['type'] = 'planet') => {
    const catDef = activeCategory ? CATEGORIES.find((c) => c.id === activeCategory) : null;
    const rgb = catDef?.rgb ?? [62, 218, 224] as [number, number, number];
    usePanelStore.getState().selectObject({ label, type: _type, rgb });
  }, [activeCategory]);

  const activeDef = activeCategory ? CATEGORIES.find((c) => c.id === activeCategory) : null;
  const colorVars = activeDef ? catColorVars(activeDef.rgb) : catColorVars([62, 218, 224]);

  if (!open) {
    return (
      <div style={{ position: 'absolute', top: 0, left: 0, bottom: 0, zIndex: 30, width: 46, display: 'flex', flexDirection: 'column', alignItems: 'center', paddingTop: 14, gap: 4, pointerEvents: 'auto', background: 'rgba(255, 255, 255, 0.04)', backdropFilter: 'blur(8px)', borderRight: '1px solid rgba(255, 255, 255, 0.06)' }}>
        <button onClick={handleToggle} style={{ width: 36, height: 36, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18, borderRadius: 3, background: 'none', border: 'none', color: '#888', cursor: 'pointer', transition: 'color 0.15s', marginBottom: 8 }} onMouseEnter={(e) => { e.currentTarget.style.color = '#ddd'; }} onMouseLeave={(e) => { e.currentTarget.style.color = '#888'; }} title="Отвори панел">☰</button>
        {CATEGORIES.map((cat) => {
          const isActive = activeCategory === cat.id;
          const r = cat.rgb[0], g = cat.rgb[1], b = cat.rgb[2];
          return <button key={cat.id} onClick={() => { setOpen(true); setActiveCategory(cat.id); }} style={{ width: 34, height: 34, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 15, borderRadius: 4, background: isActive ? `rgba(${r},${g},${b},0.1)` : 'none', border: 'none', color: isActive ? `rgb(${r},${g},${b})` : '#666', cursor: 'pointer', transition: 'all 0.2s', boxShadow: isActive ? `0 0 12px rgba(${r},${g},${b},0.2)` : 'none' }} onMouseEnter={(e) => { if (!isActive) e.currentTarget.style.color = '#aaa'; }} onMouseLeave={(e) => { if (!isActive) e.currentTarget.style.color = '#666'; }} title={cat.label}>{cat.icon}</button>;
        })}
      </div>
    );
  }

  return (
    <div className="hud-slide-left" style={{ ...colorVars, position: 'absolute', top: 0, left: 0, bottom: 0, width: '30vw', minWidth: 340, maxWidth: 560, zIndex: 30, display: 'flex', flexDirection: 'column', overflow: 'hidden', pointerEvents: 'auto', background: 'rgba(255, 255, 255, 0.07)', backdropFilter: 'blur(8px) saturate(1.2)', WebkitBackdropFilter: 'blur(8px) saturate(1.2)', border: '0.5px solid rgba(255, 255, 255, 0.06)', borderRadius: 3, color: '#e0e0e0', boxShadow: 'inset 0 0 30px rgba(0,0,0,0.15), 0 0 40px rgba(0,0,0,0.3), 0 8px 32px rgba(0,0,0,0.2)' }}>
      <div style={{ position: 'absolute', top: 0, right: 0, width: 2, height: '100%', zIndex: 3, pointerEvents: 'none', overflow: 'hidden', background: 'rgba(255,255,255,0.06)' }}><OrganicBeam /></div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '18px 20px 14px', flexShrink: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button onClick={handleToggle} style={{ background: 'none', border: 'none', color: '#888', fontSize: 20, cursor: 'pointer', padding: 0, lineHeight: 1, transition: 'color 0.15s' }} onMouseEnter={(e) => { e.currentTarget.style.color = '#ddd'; }} onMouseLeave={(e) => { e.currentTarget.style.color = '#888'; }} title="Затвори панел">☰</button>
          <span style={{ fontSize: 16, fontWeight: 700, letterSpacing: '0.1em', color: '#eee' }}>STELLAR ATLAS</span>
        </div>
        <RotatingCloseButton onClick={handleToggle} size={14} />
      </div>
      <div style={{ display: 'flex', gap: 6, padding: '0 16px 16px', flexShrink: 0 }}>
        {CATEGORIES.map((cat) => {
          const isActive = activeCategory === cat.id;
          const btnVars = catColorVars(cat.rgb);
          const r = cat.rgb[0], g = cat.rgb[1], b = cat.rgb[2];
          return <button key={cat.id} onClick={() => handleCategory(cat.id)} style={{ ...btnVars, flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '11px 6px', borderRadius: 5, cursor: 'pointer', transition: 'all 0.3s ease', fontSize: 13, fontWeight: 600, letterSpacing: '0.02em', textAlign: 'center', lineHeight: 1.3, border: isActive ? `1px solid rgba(${r},${g},${b},0.15)` : '1px solid rgba(255,255,255,0.02)', background: isActive ? `radial-gradient(ellipse at 50% 60%, rgba(${r},${g},${b},0.06) 0%, rgba(${r},${g},${b},0.12) 70%, rgba(${r},${g},${b},0.18) 100%)` : 'rgba(255,255,255,0.02)', color: isActive ? `rgb(${r},${g},${b})` : 'rgba(255,255,255,0.45)', boxShadow: isActive ? `inset 0 0 30px rgba(${r},${g},${b},0.25), inset 0 0 12px rgba(${r},${g},${b},0.18), inset 0 0 4px rgba(${r},${g},${b},0.1), 0 0 40px rgba(${r},${g},${b},0.35), 0 0 18px rgba(${r},${g},${b},0.25), 0 0 6px rgba(${r},${g},${b},0.4), 0 2px 8px rgba(0,0,0,0.3)` : 'inset 0 1px 2px rgba(0,0,0,0.15)', overflow: 'visible' }}>{cat.label}</button>;
        })}
      </div>
      <div style={{ padding: '0 16px 14px', position: 'relative', flexShrink: 0 }}>
        <span style={{ position: 'absolute', left: 30, top: 10, color: 'rgba(255,255,255,0.2)', fontSize: 14, pointerEvents: 'none' }}>⌕</span>
        <input type="text" placeholder="Търси навсякъде..." value={search} onChange={(e) => setSearch(e.target.value)} style={{ width: '100%', padding: '10px 14px 10px 38px', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 5, fontSize: 13, color: '#ddd', outline: 'none' }} />
      </div>
      <div style={{ padding: '0 16px', flexShrink: 0 }}>
        <AnimatedDashedLine color={activeDef ? `rgb(${activeDef.rgb[0]},${activeDef.rgb[1]},${activeDef.rgb[2]})` : 'white'} opacity={activeDef ? 0.3 : 0.1} speed={1.5} />
      </div>
      <div className="hud-scroll" style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', position: 'relative' }}>
        {!activeCategory && !search && <div style={{ padding: '48px 24px', textAlign: 'center', color: '#666', fontSize: 13 }}>Избери категория или потърси обект</div>}
        {activeCategory === 'solar-system' && activeDef && <SolarSystemContent search={search} onDetail={handleItemDetail} rgb={activeDef.rgb} />}
        {activeCategory === 'constellations' && <PlaceholderContent label="Съзвездия" description="88 съзвездия с техните звезди" />}
        {activeCategory === 'deep-space' && <PlaceholderContent label="Дълбок космос" description="Мъглявини, звездни купове, екзопланетни системи" />}
        {activeCategory === 'missions' && <PlaceholderContent label="Мисии" description="ISS, Voyager, JWST, Cassini и други" />}
      </div>
    </div>
  );
}

function SolarSystemContent({ search, onDetail, rgb }: { search: string; onDetail: (label: string) => void; rgb: [number, number, number] }) {
  const [selected, setSelected] = useState<string | null>(null);
  const hoverColor = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
  const connectorColor = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.4)`;
  const hoverBg = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.06)`;
  const q = search.toLowerCase();
  const filtered = search.length >= 2 ? PLANETS.filter((p) => p.nameBg.toLowerCase().includes(q) || p.name.toLowerCase().includes(q)) : PLANETS;
  const handleClick = useCallback((name: string) => { setSelected((prev) => (prev === name ? null : name)); }, []);

  return (
    <div style={{ padding: '12px 0' }}>
      {(!search || 'слънце'.includes(q) || 'sun'.includes(q)) && (
        <div style={{ padding: '4px 20px' }}>
          <HoverLabel text="☉  Слънце" color={hoverColor} onClick={() => onDetail('Слънце')} />
        </div>
      )}
      <div style={{ padding: '4px 20px 8px' }}><AnimatedDashedLine color={hoverColor} opacity={0.15} speed={2} /></div>
      <AnimatePresence>
        {filtered.map((planet) => {
          const isSelected = selected === planet.name;
          return (
            <div key={planet.name}>
              <button onClick={() => handleClick(planet.name)} onDoubleClick={() => onDetail(planet.nameBg)} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 20px', width: '100%', background: 'none', border: 'none', color: isSelected ? hoverColor : '#ddd', cursor: 'pointer', transition: 'background 0.2s, color 0.2s', fontSize: 14, textAlign: 'left' }}
                onMouseEnter={(e) => { e.currentTarget.style.background = hoverBg; if (!isSelected) e.currentTarget.style.color = hoverColor; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = 'none'; if (!isSelected) e.currentTarget.style.color = '#ddd'; }}>
                <span style={{ color: isSelected ? hoverColor : '#555', fontSize: 8 }}>●</span>
                <span style={{ flex: 0 }}>{planet.nameBg}</span>
                <ConnectorLine color={connectorColor} active={isSelected} />
                <span style={{ fontSize: 12, color: '#777', fontWeight: 400, flexShrink: 0 }}>{planet.info.diameter}</span>
                {planet.info.moons > 0 && <span style={{ fontSize: 11, color: '#555', marginLeft: 4, flexShrink: 0 }}>{planet.info.moons} 🌑</span>}
              </button>
            </div>
          );
        })}
      </AnimatePresence>
      <div style={{ padding: '12px 20px 4px' }}><AnimatedDashedLine color="white" opacity={0.08} speed={2} /></div>
      <div style={{ padding: '6px 20px', fontSize: 11, fontWeight: 500, color: '#555', letterSpacing: '0.06em' }}>ДЖУДЖЕСТИ ПЛАНЕТИ</div>
    </div>
  );
}

function PlaceholderContent({ label, description }: { label: string; description: string }) {
  return (
    <div style={{ padding: '40px 24px', textAlign: 'center' }}>
      <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--cat-color)', marginBottom: 10 }}>{label}</div>
      <div style={{ fontSize: 12, color: '#666' }}>{description}</div>
    </div>
  );
}
