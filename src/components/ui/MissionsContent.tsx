import { useState, useCallback, useEffect, useMemo } from 'react';
import { AnimatePresence } from 'framer-motion';
import { AnimatedDashedLine, ConnectorLine } from './HudAnimations';
import { ItemOverlay, type OverlayRow } from './ItemOverlay';
import { getCosmicObjectsByCategory, type EducationalEntry } from '../../data/contentAccess';

// ── Types ──

export interface Mission {
  id: string;
  name: string;
  nameBg: string;
  agency: string;
  year: number;
  status: 'active' | 'completed' | 'planned';
  target: string;
  description: string;
  hasModel?: boolean;
}

interface MissionsContentProps {
  search: string;
  onDetail: (label: string, type?: 'planet' | 'star' | 'constellation' | 'mission' | 'dso' | 'sun') => void;
  rgb: [number, number, number];
}

// ── Agency badge colors ──

const AGENCY_COLORS: Record<string, { bg: string; fg: string }> = {
  NASA:  { bg: 'rgba(60, 130, 246, 0.18)',  fg: '#6ba8ff' },
  ESA:   { bg: 'rgba(45, 190, 180, 0.18)',  fg: '#55ccbb' },
  JAXA:  { bg: 'rgba(220, 70, 70, 0.18)',   fg: '#e07070' },
  CNSA:  { bg: 'rgba(220, 180, 50, 0.18)',  fg: '#ddb844' },
  ISRO:  { bg: 'rgba(240, 140, 40, 0.18)',  fg: '#ee9944' },
  Роскосмос: { bg: 'rgba(140, 120, 220, 0.18)', fg: '#aa99dd' },
};

const DEFAULT_AGENCY_COLOR = { bg: 'rgba(160, 160, 160, 0.15)', fg: '#999' };

// ── Status config ──

const STATUS_SECTIONS: { key: Mission['status']; label: string }[] = [
  { key: 'active',    label: 'АКТИВНИ МИСИИ' },
  { key: 'completed', label: 'ЗАВЪРШЕНИ' },
  { key: 'planned',   label: 'ПЛАНИРАНИ' },
];

// ── Spacecraft id → MISSIONS lookup (for enriching cosmic-objects entries) ──
// Handles id differences: 'voyager-1' → 'voyager', 'james-webb' → 'jwst'
const COSMIC_ID_TO_MISSION_ID: Record<string, string> = {
  'voyager-1': 'voyager',
  'james-webb': 'jwst',
};

// ── Mission data (~30 key missions) ──
// hasModel is true when a matching GLB exists in public/models/spacecraft/

export const MISSIONS: Mission[] = [
  // ── Active ──
  { id: 'iss',              name: 'ISS',                     nameBg: 'МКС',                   agency: 'NASA',  year: 1998, status: 'active',    target: 'Земна орбита',    description: 'Международна космическа станция — обитаем лабораторен комплекс на 408 км орбита.', hasModel: true },
  { id: 'jwst',             name: 'JWST',                    nameBg: 'Джеймс Уеб',            agency: 'NASA',  year: 2021, status: 'active',    target: 'Точка L2',        description: 'Най-мощният космически телескоп — наблюдава Вселената в инфрачервен спектър.', hasModel: true },
  { id: 'perseverance',     name: 'Perseverance',            nameBg: 'Пърсивиърънс',          agency: 'NASA',  year: 2020, status: 'active',    target: 'Марс',            description: 'Марсоход в кратера Jezero — търси следи от древен живот.', hasModel: true },
  { id: 'ingenuity',        name: 'Ingenuity',               nameBg: 'Инджинюити',            agency: 'NASA',  year: 2021, status: 'active',    target: 'Марс',            description: 'Първият хеликоптер на друга планета — извърши 72 полета над Марс.', hasModel: true },
  { id: 'juno',             name: 'Juno',                    nameBg: 'Джуно',                 agency: 'NASA',  year: 2011, status: 'active',    target: 'Юпитер',          description: 'Сонда в орбита около Юпитер — изследва атмосферата и магнитното поле.', hasModel: true },
  { id: 'parker-solar-probe', name: 'Parker Solar Probe',    nameBg: 'Паркър',                agency: 'NASA',  year: 2018, status: 'active',    target: 'Слънце',          description: 'Най-близо до Слънцето — 6.2 млн км, изследва слънчевия вятър.', hasModel: true },
  { id: 'osiris-rex',       name: 'OSIRIS-REx',              nameBg: 'ОСИРИС-Рекс',           agency: 'NASA',  year: 2016, status: 'active',    target: 'Астероид Бену',   description: 'Донесе проби от астероида Бену на Земята през 2023 г.', hasModel: true },
  { id: 'hubble',           name: 'Hubble',                  nameBg: 'Хъбъл',                 agency: 'NASA',  year: 1990, status: 'active',    target: 'Земна орбита',    description: 'Легендарният космически телескоп — 34+ години наблюдения на Вселената.', hasModel: true },
  { id: 'tess',             name: 'TESS',                    nameBg: 'ТЕСС',                  agency: 'NASA',  year: 2018, status: 'active',    target: 'Земна орбита',    description: 'Лов на екзопланети чрез транзитен метод — над 400 потвърдени открития.', hasModel: true },
  { id: 'maven',            name: 'MAVEN',                   nameBg: 'МЕЙВЪН',                agency: 'NASA',  year: 2013, status: 'active',    target: 'Марс',            description: 'Изследва горната атмосфера на Марс и загубата на вода.', hasModel: true },
  { id: 'mro',              name: 'Mars Reconnaissance Orbiter', nameBg: 'MRO',               agency: 'NASA',  year: 2005, status: 'active',    target: 'Марс',            description: 'Орбитален апарат с камера HiRISE — снимки на Марс с резолюция 30 см.', hasModel: true },
  { id: 'soho',             name: 'SOHO',                    nameBg: 'СОХО',                  agency: 'ESA',   year: 1995, status: 'active',    target: 'Слънце',          description: 'Слънчева обсерватория в точка L1 — следи слънчевата активност 29+ години.', hasModel: true },
  { id: 'new-horizons',     name: 'New Horizons',            nameBg: 'Ню Хорайзънс',          agency: 'NASA',  year: 2006, status: 'active',    target: 'Пояс на Куипер', description: 'Прелетя покрай Плутон (2015) и Аракот (2019) — сега в пояса на Куипер.', hasModel: true },
  { id: 'stereo',           name: 'STEREO',                  nameBg: 'СТЕРЕО',                agency: 'NASA',  year: 2006, status: 'active',    target: 'Слънце',          description: 'Стереоскопично наблюдение на Слънцето от две точки в орбита.', hasModel: true },

  // ── Completed ──
  { id: 'voyager',          name: 'Voyager 1',               nameBg: 'Вояджър 1',             agency: 'NASA',  year: 1977, status: 'completed', target: 'Междузвезден',    description: 'Най-далечният човешки обект — навлезе в междузвездното пространство.', hasModel: true },
  { id: 'cassini',          name: 'Cassini-Huygens',         nameBg: 'Касини-Хюйгенс',       agency: 'NASA',  year: 1997, status: 'completed', target: 'Сатурн',          description: '13 години в орбита около Сатурн — откри океани на Енцелад.', hasModel: true },
  { id: 'galileo',          name: 'Galileo',                 nameBg: 'Галилео',               agency: 'NASA',  year: 1989, status: 'completed', target: 'Юпитер',          description: 'Първата сонда в орбита около Юпитер — откри океан под ледената кора на Европа.', hasModel: true },
  { id: 'insight',          name: 'InSight',                 nameBg: 'ИнСайт',                agency: 'NASA',  year: 2018, status: 'completed', target: 'Марс',            description: 'Сеизмометър на Марс — регистрира над 1300 марсотресения.', hasModel: true },
  { id: 'opportunity',      name: 'Opportunity',             nameBg: 'Опортюнити',            agency: 'NASA',  year: 2003, status: 'completed', target: 'Марс',            description: 'Марсоход с 15-годишна мисия — изминал 45 км по повърхността.', hasModel: true },
  { id: 'kepler',           name: 'Kepler',                  nameBg: 'Кеплер',                agency: 'NASA',  year: 2009, status: 'completed', target: 'Дълбок космос',   description: 'Откри над 2600 потвърдени екзопланети чрез транзитния метод.', hasModel: true },
  { id: 'dawn',             name: 'Dawn',                    nameBg: 'Доун',                  agency: 'NASA',  year: 2007, status: 'completed', target: 'Веста и Церера',  description: 'Първата мисия в орбита около два различни обекта в астероидния пояс.', hasModel: true },
  { id: 'messenger',        name: 'MESSENGER',               nameBg: 'МЕСИНДЖЪР',             agency: 'NASA',  year: 2004, status: 'completed', target: 'Меркурий',        description: 'Първата сонда в орбита около Меркурий — картографира цялата повърхност.', hasModel: true },
  { id: 'rosetta',          name: 'Rosetta',                 nameBg: 'Розета',                agency: 'ESA',   year: 2004, status: 'completed', target: 'Комета 67P',      description: 'Първото кацане на комета — сондата Philae кацна на 67P/Чурюмов-Герасименко.', hasModel: true },
  { id: 'spitzer',          name: 'Spitzer',                 nameBg: 'Спицър',                agency: 'NASA',  year: 2003, status: 'completed', target: 'Дълбок космос',   description: 'Инфрачервен телескоп — разкри скрити структури в мъглявини и галактики.', hasModel: true },
  { id: 'stardust',         name: 'Stardust',                nameBg: 'Стардъст',              agency: 'NASA',  year: 1999, status: 'completed', target: 'Комета Wild 2',   description: 'Първата мисия, донесла проби от кометен прах на Земята.', hasModel: true },
  { id: 'pioneer-10',       name: 'Pioneer 10',              nameBg: 'Пионер 10',             agency: 'NASA',  year: 1972, status: 'completed', target: 'Юпитер',          description: 'Първият апарат, преминал през астероидния пояс и достигнал Юпитер.', hasModel: true },
  { id: 'magellan',         name: 'Magellan',                nameBg: 'Магелан',               agency: 'NASA',  year: 1989, status: 'completed', target: 'Венера',          description: 'Радарно картографиране на 98% от повърхността на Венера.', hasModel: true },
  { id: 'viking-lander',    name: 'Viking 1',                nameBg: 'Викинг 1',              agency: 'NASA',  year: 1975, status: 'completed', target: 'Марс',            description: 'Първото успешно кацане на Марс — търсеше следи от живот.', hasModel: true },
  { id: 'skylab',           name: 'Skylab',                  nameBg: 'Скайлаб',               agency: 'NASA',  year: 1973, status: 'completed', target: 'Земна орбита',    description: 'Първата американска космическа станция — 171 дни обитаване.', hasModel: true },

  // ── Planned ──
  { id: 'europa-clipper',   name: 'Europa Clipper',          nameBg: 'Европа Клипър',         agency: 'NASA',  year: 2024, status: 'planned',   target: 'Юпитер (Европа)', description: 'Ще изследва ледения океан на Европа — търси условия за живот.', hasModel: false },
  { id: 'roman',            name: 'Nancy Grace Roman',       nameBg: 'Нанси Грейс Роман',     agency: 'NASA',  year: 2027, status: 'planned',   target: 'Дълбок космос',   description: 'Широкоъгълен инфрачервен телескоп — ще изследва тъмната енергия.', hasModel: true },
  { id: 'dragonfly',        name: 'Dragonfly',               nameBg: 'Драгънфлай',            agency: 'NASA',  year: 2028, status: 'planned',   target: 'Сатурн (Титан)',  description: 'Дрон-ротокрафт за Титан — ще лети над метанови езера и дюни.', hasModel: false },
];

// ── Component ──

type MissionsTab = 'missions' | 'spacecraft';

export function MissionsContent({ search, onDetail, rgb }: MissionsContentProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<MissionsTab>('missions');
  const [spacecraft, setSpacecraft] = useState<Record<string, EducationalEntry>>({});
  const [selectedSpacecraft, setSelectedSpacecraft] = useState<{ id: string; entry: EducationalEntry } | null>(null);

  const hoverColor = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
  const hoverBg = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.06)`;
  const connectorColor = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.4)`;

  const q = search.toLowerCase();

  useEffect(() => {
    void getCosmicObjectsByCategory('spacecraft').then(setSpacecraft);
  }, []);

  const filtered = useMemo(() => {
    if (search.length < 2) return MISSIONS;
    return MISSIONS.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.nameBg.toLowerCase().includes(q) ||
        m.target.toLowerCase().includes(q) ||
        m.agency.toLowerCase().includes(q),
    );
  }, [search, q]);

  const grouped = useMemo(() => {
    const map = new Map<Mission['status'], Mission[]>();
    for (const section of STATUS_SECTIONS) {
      map.set(section.key, []);
    }
    for (const m of filtered) {
      map.get(m.status)?.push(m);
    }
    return map;
  }, [filtered]);

  // Build a map from cosmic-objects spacecraft id → MISSIONS entry for enrichment
  const missionById = useMemo(() => {
    const map = new Map<string, Mission>();
    for (const m of MISSIONS) map.set(m.id, m);
    return map;
  }, []);

  const getMissionForSpacecraft = useCallback((cosmicId: string): Mission | undefined => {
    const missionId = COSMIC_ID_TO_MISSION_ID[cosmicId] ?? cosmicId;
    return missionById.get(missionId);
  }, [missionById]);

  const filteredSpacecraft = useMemo(() => {
    const entries = Object.entries(spacecraft);
    if (q.length < 2) return entries;
    return entries.filter(([id, e]) =>
      id.toLowerCase().includes(q) ||
      (e.id ?? '').toLowerCase().includes(q) ||
      (e.intro ?? '').toLowerCase().includes(q),
    );
  }, [spacecraft, q]);

  const [selectedMission, setSelectedMission] = useState<Mission | null>(null);
  const handleClick = useCallback((mission: Mission) => setSelectedMission(mission), []);
  const handleBack = useCallback(() => {
    setSelectedMission(null);
    setSelectedSpacecraft(null);
  }, []);

  // Overlay for selected mission
  if (selectedMission) {
    const rows: OverlayRow[] = [
      { label: 'Агенция', detail: selectedMission.agency },
      { label: 'Година', detail: String(selectedMission.year) },
      { label: 'Цел', detail: selectedMission.target },
      { label: 'Статус', detail: selectedMission.status === 'active' ? 'Активна' : selectedMission.status === 'planned' ? 'Планирана' : 'Завършена' },
      { label: 'Описание', detail: selectedMission.description },
      ...(selectedMission.hasModel ? [{ label: '3D модел', detail: 'Наличен' }] : []),
    ];
    return (
      <AnimatePresence mode="wait">
        <ItemOverlay
          key={selectedMission.id}
          title={selectedMission.nameBg}
          rows={rows}
          onBack={handleBack}
          onMore={() => onDetail(selectedMission.name, 'mission')}
          rgb={rgb}
        />
      </AnimatePresence>
    );
  }

  // Overlay for selected spacecraft from cosmic-objects
  if (selectedSpacecraft) {
    const { id, entry } = selectedSpacecraft;
    const mission = getMissionForSpacecraft(id);
    const rows: OverlayRow[] = [
      ...(mission ? [
        { label: 'Агенция', detail: mission.agency },
        { label: 'Година', detail: String(mission.year) },
        { label: 'Цел', detail: mission.target },
        { label: 'Статус', detail: mission.status === 'active' ? 'Активна' : mission.status === 'planned' ? 'Планирана' : 'Завършена' },
        ...(mission.hasModel ? [{ label: '3D модел', detail: 'Наличен' }] : []),
      ] : []),
      { label: 'Описание', detail: entry.intro ?? entry.description ?? 'Няма данни' },
    ];
    return (
      <AnimatePresence mode="wait">
        <ItemOverlay
          key={id}
          title={mission?.nameBg ?? entry.id ?? id}
          rows={rows}
          onBack={handleBack}
          onMore={() => onDetail(mission?.name ?? entry.id ?? id, 'mission')}
          rgb={rgb}
        />
      </AnimatePresence>
    );
  }

  const TABS: { id: MissionsTab; label: string }[] = [
    { id: 'missions', label: `Мисии (${MISSIONS.length})` },
    { id: 'spacecraft', label: `Архив (${Object.keys(spacecraft).length})` },
  ];

  return (
    <div>
      {/* Tab bar */}
      <div style={{ display: 'flex', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
        {TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button key={tab.id} onClick={() => setActiveTab(tab.id)}
              style={{ flex: '0 0 auto', padding: '8px 16px', background: 'none', border: 'none', borderBottom: isActive ? `2px solid ${hoverColor}` : '2px solid transparent', color: isActive ? hoverColor : 'rgba(255,255,255,0.4)', fontSize: 11, fontWeight: 600, letterSpacing: '0.04em', cursor: 'pointer', whiteSpace: 'nowrap' as const, transition: 'color 0.15s' }}
              onMouseEnter={(e) => { if (!isActive) e.currentTarget.style.color = 'rgba(255,255,255,0.7)'; }}
              onMouseLeave={(e) => { if (!isActive) e.currentTarget.style.color = 'rgba(255,255,255,0.4)'; }}
            >{tab.label}</button>
          );
        })}
      </div>

      {/* Missions tab */}
      {activeTab === 'missions' && (
        <div style={{ padding: '12px 0' }}>
          {STATUS_SECTIONS.map((section) => {
            const missions = grouped.get(section.key);
            if (!missions || missions.length === 0) return null;

            return (
              <div key={section.key}>
                <div style={{ padding: '6px 20px', fontSize: 11, fontWeight: 500, color: '#555', letterSpacing: '0.06em' }}>
                  {section.label}
                </div>
                <div style={{ padding: '2px 20px 8px' }}>
                  <AnimatedDashedLine color={hoverColor} opacity={0.15} speed={2} />
                </div>
                {missions.map((mission) => {
                  const isHovered = hoveredId === mission.id;
                  const agencyColor = AGENCY_COLORS[mission.agency] ?? DEFAULT_AGENCY_COLOR;

                  return (
                    <button
                      key={mission.id}
                      onClick={() => handleClick(mission)}
                      onMouseEnter={() => setHoveredId(mission.id)}
                      onMouseLeave={() => setHoveredId(null)}
                      style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 20px', width: '100%', background: isHovered ? hoverBg : 'none', border: 'none', color: isHovered ? hoverColor : '#ddd', cursor: 'pointer', transition: 'background 0.2s, color 0.2s', fontSize: 13, textAlign: 'left' as const }}
                    >
                      <span style={{ color: isHovered ? hoverColor : (mission.status === 'active' ? '#4ade80' : mission.status === 'planned' ? '#facc15' : '#666'), fontSize: 7, flexShrink: 0 }}>●</span>
                      <span style={{ flexShrink: 0, fontWeight: 500 }}>{mission.nameBg}</span>
                      <span style={{ fontSize: 9, padding: '1px 5px', borderRadius: 3, background: agencyColor.bg, color: agencyColor.fg, fontWeight: 600, letterSpacing: '0.03em', flexShrink: 0, lineHeight: '14px' }}>{mission.agency}</span>
                      {mission.hasModel && (
                        <span style={{ fontSize: 8, padding: '1px 4px', borderRadius: 3, background: 'rgba(168, 130, 255, 0.15)', color: '#b898ff', fontWeight: 700, letterSpacing: '0.04em', flexShrink: 0, lineHeight: '13px' }}>3D</span>
                      )}
                      <ConnectorLine color={connectorColor} active={isHovered} />
                      {!isHovered && <span style={{ flex: 1 }} />}
                      <span style={{ fontSize: 11, color: isHovered ? hoverColor : '#666', flexShrink: 0, fontWeight: 400, transition: 'color 0.2s' }}>{mission.year}</span>
                      <span style={{ fontSize: 11, color: isHovered ? `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.7)` : '#555', flexShrink: 0, fontWeight: 400, maxWidth: 100, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' as const, transition: 'color 0.2s' }}>{mission.target}</span>
                    </button>
                  );
                })}
                <div style={{ height: 8 }} />
              </div>
            );
          })}
          {filtered.length === 0 && (
            <div style={{ padding: '40px 24px', textAlign: 'center', color: '#555', fontSize: 12 }}>
              Няма намерени мисии за &ldquo;{search}&rdquo;
            </div>
          )}
        </div>
      )}

      {/* Spacecraft archive tab */}
      {activeTab === 'spacecraft' && (
        <div style={{ padding: '8px 0' }}>
          <div style={{ padding: '6px 20px', fontSize: 11, fontWeight: 500, color: '#555', letterSpacing: '0.06em' }}>
            ИСТОРИЧЕСКИ АПАРАТИ
          </div>
          <div style={{ padding: '2px 20px 8px' }}>
            <AnimatedDashedLine color={hoverColor} opacity={0.15} speed={2} />
          </div>
          {filteredSpacecraft.length === 0 && Object.keys(spacecraft).length === 0 && (
            <div style={{ padding: '40px 24px', textAlign: 'center', color: '#666', fontSize: 13 }}>Зареждане...</div>
          )}
          {filteredSpacecraft.length === 0 && Object.keys(spacecraft).length > 0 && (
            <div style={{ padding: '40px 24px', textAlign: 'center', color: '#555', fontSize: 12 }}>Няма намерени апарати</div>
          )}
          {filteredSpacecraft.map(([id, entry]) => {
            const mission = getMissionForSpacecraft(id);
            const isHovered = hoveredId === id;
            const displayName = mission?.nameBg ?? entry.id ?? id;
            const agencyColor = mission ? (AGENCY_COLORS[mission.agency] ?? DEFAULT_AGENCY_COLOR) : null;
            return (
              <button key={id} onClick={() => setSelectedSpacecraft({ id, entry })}
                onMouseEnter={() => setHoveredId(id)}
                onMouseLeave={() => setHoveredId(null)}
                style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 20px', width: '100%', background: isHovered ? hoverBg : 'none', border: 'none', color: isHovered ? hoverColor : '#ddd', cursor: 'pointer', transition: 'background 0.2s, color 0.2s', fontSize: 13, textAlign: 'left' as const }}
              >
                <span style={{ color: '#666', fontSize: 7, flexShrink: 0 }}>●</span>
                <span style={{ flexShrink: 0, fontWeight: 500 }}>{displayName}</span>
                {agencyColor && (
                  <span style={{ fontSize: 9, padding: '1px 5px', borderRadius: 3, background: agencyColor.bg, color: agencyColor.fg, fontWeight: 600, letterSpacing: '0.03em', flexShrink: 0, lineHeight: '14px' }}>{mission!.agency}</span>
                )}
                {mission?.hasModel && (
                  <span style={{ fontSize: 8, padding: '1px 4px', borderRadius: 3, background: 'rgba(168,130,255,0.15)', color: '#b898ff', fontWeight: 700, letterSpacing: '0.04em', flexShrink: 0, lineHeight: '13px' }}>3D</span>
                )}
                <ConnectorLine color={connectorColor} active={isHovered} />
                {!isHovered && <span style={{ flex: 1 }} />}
                {mission && (
                  <span style={{ fontSize: 11, color: isHovered ? `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0.7)` : '#555', flexShrink: 0, fontWeight: 400, transition: 'color 0.2s' }}>{mission.year}</span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
