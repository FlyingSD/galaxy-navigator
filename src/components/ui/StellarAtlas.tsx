import { useState, useCallback } from 'react';

interface TreeLeaf { label: string; icon?: string; }
interface TreeSection { label: string; icon?: string; defaultOpen?: boolean; children: TreeLeaf[]; }
interface StellarAtlasProps { onItemSelect?: (label: string) => void; }

const TREE_DATA: TreeSection[] = [
  { label: 'ГАЛАКТИЧЕСКИ СТРУКТУРИ', icon: '◎', children: [{ label: 'Ядро на Млечния път', icon: '◉' }, { label: 'Спирални ръкави', icon: '◎' }] },
  { label: 'СЪЗВЕЗДИЯ', icon: '⟡', defaultOpen: true, children: [{ label: 'Касиопея', icon: '⟡' }, { label: 'Орион', icon: '⟡' }, { label: 'Голяма мечка', icon: '⟡' }, { label: 'Лебед', icon: '⟡' }, { label: 'Скорпион', icon: '⟡' }] },
  { label: 'СЛЪНЧЕВА СИСТЕМА', icon: '●', defaultOpen: true, children: [{ label: 'Слънце', icon: '☉' }, { label: 'Планети', icon: '◌' }] },
  { label: 'ДЪЛБОК КОСМОС', icon: '☁', children: [{ label: 'Мъглявини', icon: '☁' }, { label: 'Звездни купове', icon: '⚛' }] },
  { label: 'МИСИИ', icon: '⊞', children: [{ label: 'ISS', icon: '⊞' }, { label: 'Voyager 1', icon: '⟐' }, { label: 'JWST', icon: '⟐' }] },
];

const CONSTELLATION_STARS: Record<string, { name: string; designation: string }[]> = {
  Касиопея: [{ name: 'Шедар', designation: 'Alpha Cas' }, { name: 'Каф', designation: 'Beta Cas' }, { name: 'Нави', designation: 'Gamma Cas' }],
  Орион: [{ name: 'Бетелгейзе', designation: 'Alpha Ori' }, { name: 'Ригел', designation: 'Beta Ori' }, { name: 'Белатрикс', designation: 'Gamma Ori' }],
};

export function StellarAtlas({ onItemSelect }: StellarAtlasProps) {
  const [search, setSearch] = useState('');
  const [openSections, setOpenSections] = useState<Set<string>>(() => new Set(TREE_DATA.filter((s) => s.defaultOpen).map((s) => s.label)));
  const [selectedItem, setSelectedItem] = useState<string | null>(null);

  const toggleSection = useCallback((label: string) => { setOpenSections((prev) => { const next = new Set(prev); if (next.has(label)) next.delete(label); else next.add(label); return next; }); }, []);
  const handleSelect = useCallback((label: string) => { setSelectedItem((prev) => (prev === label ? null : label)); }, []);
  const handleDetailClick = useCallback((label: string) => { onItemSelect?.(label); }, [onItemSelect]);

  const filteredTree = search.length >= 2 ? TREE_DATA.map((section) => ({ ...section, children: section.children.filter((c) => c.label.toLowerCase().includes(search.toLowerCase())) })).filter((s) => s.children.length > 0) : TREE_DATA;

  return (
    <div>
      <div style={{ padding: '0 16px 10px', position: 'relative' }}>
        <span style={{ position: 'absolute', left: 28, top: 8, color: 'rgba(255,255,255,0.25)', fontSize: 13, pointerEvents: 'none' }}>⌕</span>
        <input className="hud-search" type="text" placeholder="Търси в 85,000+ обекта..." value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      <div style={{ borderTop: '1px dashed rgba(255, 255, 255, 0.12)', margin: '0 16px 6px' }} />
      <div style={{ padding: '0 8px 12px' }}>
        {filteredTree.map((section) => {
          const isOpen = openSections.has(section.label);
          return (
            <div key={section.label} style={{ marginBottom: 2 }}>
              <div className="tree-section" onClick={() => toggleSection(section.label)} style={{ padding: '8px 8px', display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ color: 'rgba(255,255,255,0.3)', fontSize: 11, width: 24, textAlign: 'center', fontFamily: 'monospace' }}>{isOpen ? '[−]' : '[+]'}</span>
                {section.icon && <span style={{ fontSize: 12, opacity: 0.5 }}>{section.icon}</span>}
                <span>{section.label}</span>
              </div>
              {isOpen && (
                <div>
                  {section.children.map((child) => {
                    const isSelected = selectedItem === child.label;
                    const stars = CONSTELLATION_STARS[child.label];
                    return (
                      <div key={child.label}>
                        <div className={`tree-item ${isSelected ? 'tree-item-selected' : ''}`} onClick={() => handleSelect(child.label)} onDoubleClick={() => handleDetailClick(child.label)} style={{ display: 'flex', alignItems: 'center', gap: 8, paddingLeft: 36 }}>
                          {child.icon && <span style={{ fontSize: 11, opacity: 0.45, width: 16, textAlign: 'center' }}>{child.icon}</span>}
                          <span style={{ flex: 1 }}>{child.label}</span>
                        </div>
                        {isSelected && stars && (
                          <div style={{ paddingLeft: 52 }}>
                            {stars.map((star) => (
                              <div key={star.designation} className="tree-child" style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 0' }}>
                                <span style={{ color: 'rgba(255,255,255,0.2)', fontSize: 10 }}>·</span>
                                <span style={{ flex: 1, cursor: 'pointer' }} onClick={() => handleDetailClick(`${star.designation} (${star.name})`)}>{star.designation} ({star.name})</span>
                                <button className="fly-to-badge" style={{ marginLeft: 'auto', flexShrink: 0 }}>↗ FLY TO</button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div style={{ padding: '8px 16px 16px', borderTop: '1px solid rgba(255, 255, 255, 0.06)', marginTop: 'auto' }}>
        <button className="fly-to-badge" style={{ width: '100%', justifyContent: 'center', padding: '8px 12px', fontSize: 10, marginBottom: 6 }}>◉ EXOPLANET SYSTEMS (NASA TAP)</button>
        <button className="fly-to-badge" style={{ width: '100%', justifyContent: 'center', padding: '8px 12px', fontSize: 10, background: 'rgba(255,190,60,0.08)', borderColor: 'rgba(255,190,60,0.2)', color: 'rgba(255,190,60,0.85)' }}>◉ ACHIEVEMENT TOUR</button>
      </div>
    </div>
  );
}
