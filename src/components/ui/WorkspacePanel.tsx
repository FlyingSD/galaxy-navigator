import { useState, useCallback, useMemo, useRef } from 'react';
import { usePanelStore } from '../../stores/usePanelStore';
import { useAppStore } from '../../stores/useAppStore';
import { flyToTarget } from '../../core/flyTo';
import { PLANETS, SUN_DATA, type PlanetData, type MoonData } from '../../data/planets';
import { NEBULAE } from '../../data/nebulae';
import { MISSIONS, type Mission } from './MissionsContent';
import { CONSTELLATION_NAMES_BG } from '../../data/constellationNames';
import { STAR_SYSTEMS } from '../../data/starSystems';
import { BRIGHT_NAMES_BG } from '../../data/brightStars';
import { planetPositions } from '../../core/planetPositions';
import * as THREE from 'three';

// ── Constants ───────────────────────────────────────────────────────────────

const AU_KM = 149_597_870.7;
const LY_KM = 9_460_730_472_580.8;
const PARSEC_KM = 3.0857e13;
const C_KM_S = 299_792.458;
const M_EARTH_KG = 5.972e24;
const M_SUN_KG = 1.989e30;
const M_JUPITER_KG = 1.898e27;

// ── Converter types ─────────────────────────────────────────────────────────

type ConverterType = 'distance' | 'mass' | 'temperature' | 'time' | 'speed';

interface UnitDef {
  id: string;
  /** Short label for results list */
  label: string;
  /** Human-readable name for dropdown */
  dropdownLabel: string;
  /** Conversion factor TO base unit (km for distance, kg for mass, etc.) */
  toBase: number;
}

const DISTANCE_UNITS: UnitDef[] = [
  { id: 'km', label: 'километри', dropdownLabel: 'километри (км)', toBase: 1 },
  { id: 'au', label: 'астр. единици', dropdownLabel: 'астрономически единици (Земя–Слънце)', toBase: AU_KM },
  { id: 'ly', label: 'светлинни години', dropdownLabel: 'светлинни години', toBase: LY_KM },
  { id: 'pc', label: 'парсека', dropdownLabel: 'парсека (3.26 св.г.)', toBase: PARSEC_KM },
  { id: 'lmin', label: 'светлинни минути', dropdownLabel: 'светлинни минути', toBase: C_KM_S * 60 },
  { id: 'lsec', label: 'светлинни секунди', dropdownLabel: 'светлинни секунди', toBase: C_KM_S },
];

const MASS_UNITS: UnitDef[] = [
  { id: 'kg', label: 'килограма', dropdownLabel: 'килограми (kg)', toBase: 1 },
  { id: 'mearth', label: 'Земни маси', dropdownLabel: 'Земни маси (колко пъти по-тежко от Земята)', toBase: M_EARTH_KG },
  { id: 'msun', label: 'Слънчеви маси', dropdownLabel: 'Слънчеви маси (колко пъти по-тежко от Слънцето)', toBase: M_SUN_KG },
  { id: 'mjup', label: 'Юпитерови маси', dropdownLabel: 'Юпитерови маси (колко пъти по-тежко от Юпитер)', toBase: M_JUPITER_KG },
];

const TEMP_UNITS: UnitDef[] = [
  { id: 'c', label: '°C', dropdownLabel: 'Целзий (°C) — ежедневна скала', toBase: 1 },
  { id: 'k', label: 'Келвин', dropdownLabel: 'Келвин (K) — научна скала, 0 = абсолютна нула', toBase: 1 },
  { id: 'f', label: '°F', dropdownLabel: 'Фаренхайт (°F) — ползва се в САЩ', toBase: 1 },
];

const TIME_UNITS: UnitDef[] = [
  { id: 'sec', label: 'секунди', dropdownLabel: 'секунди', toBase: 1 },
  { id: 'hr', label: 'часа', dropdownLabel: 'часове', toBase: 3600 },
  { id: 'day', label: 'дни', dropdownLabel: 'дни (земни)', toBase: 86400 },
  { id: 'yr', label: 'години', dropdownLabel: 'години (земни)', toBase: 365.25 * 86400 },
];

const SPEED_UNITS: UnitDef[] = [
  { id: 'kms', label: 'км/с', dropdownLabel: 'километри в секунда', toBase: 1 },
  { id: 'kmh', label: 'км/ч', dropdownLabel: 'километри в час (като кола)', toBase: 1 / 3600 },
  { id: 'pctc', label: '% от скоростта на светлината', dropdownLabel: '% от скоростта на светлината', toBase: C_KM_S / 100 },
];

// ── Human-scale comparisons ─────────────────────────────────────────────────

const EARTH_CIRCUMFERENCE_KM = 40_075;
const EARTH_MOON_KM = 384_400;
const EARTH_SUN_KM = AU_KM;
const SOUND_SPEED_KMS = 0.343;
const BULLET_SPEED_KMS = 1.0;

function humanDistanceComparison(km: number): string[] {
  const abs = Math.abs(km);
  const results: string[] = [];
  if (abs < 1) return results;

  if (abs < 500_000) {
    const earthTrips = abs / EARTH_CIRCUMFERENCE_KM;
    if (earthTrips >= 0.01) results.push(`${earthTrips < 1 ? earthTrips.toFixed(2) : Math.round(earthTrips).toLocaleString('bg-BG')}× обиколки на Земята`);
  }
  if (abs >= 100_000 && abs < 2e9) {
    const moonTrips = abs / EARTH_MOON_KM;
    results.push(`${moonTrips < 1 ? moonTrips.toFixed(2) : Math.round(moonTrips).toLocaleString('bg-BG')}× разстоянието до Луната`);
  }
  if (abs >= 1e8) {
    const sunTrips = abs / EARTH_SUN_KM;
    if (sunTrips < 1) results.push(`${(sunTrips * 100).toFixed(1)}% от разстоянието до Слънцето`);
    else if (sunTrips < 1000) results.push(`${sunTrips.toFixed(1)}× разстоянието до Слънцето`);
  }
  // Light travel time
  const lightSec = abs / C_KM_S;
  if (lightSec < 60) results.push(`светлината пътува толкова за ${lightSec.toFixed(1)} секунди`);
  else if (lightSec < 3600) results.push(`светлината пътува толкова за ${(lightSec / 60).toFixed(1)} минути`);
  else if (lightSec < 86400 * 365) results.push(`светлината пътува толкова за ${(lightSec / 3600).toFixed(1)} часа`);
  else results.push(`светлината пътува толкова за ${(lightSec / (86400 * 365.25)).toFixed(2)} години`);

  return results;
}

function humanMassComparison(kg: number): string[] {
  const results: string[] = [];
  if (kg <= 0) return results;

  const elephants = kg / 5000;
  if (elephants >= 1 && elephants < 1e12) {
    results.push(`${elephants < 10 ? elephants.toFixed(1) : Math.round(elephants).toLocaleString('bg-BG')} слона`);
  }
  const moons = kg / (7.342e22);
  if (moons >= 0.01 && moons < 1e6) {
    results.push(`${moons < 1 ? moons.toFixed(3) : moons.toFixed(1)} Луни`);
  }
  return results;
}

function humanTempComparison(celsius: number): string[] {
  const results: string[] = [];
  if (celsius < -200) results.push('по-студено от течен азот (−196°C)');
  else if (celsius < -40) results.push('по-студено от Антарктида');
  else if (celsius < 0) results.push('под нулата — водата замръзва');
  else if (celsius < 40) results.push('обичайна температура на Земята');
  else if (celsius < 100) results.push('горещо, но водата все още не кипи');
  else if (celsius < 1000) results.push(`водата кипи при 100°C — това е ${(celsius / 100).toFixed(1)}× по-горещо`);
  else if (celsius < 6000) results.push('по-горещо от лава (700–1200°C)');
  else results.push('по-горещо от повърхността на Слънцето (5,500°C)');
  return results;
}

function humanSpeedComparison(kms: number): string[] {
  const results: string[] = [];
  if (kms <= 0) return results;

  const soundX = kms / SOUND_SPEED_KMS;
  if (soundX >= 0.1 && soundX < 1e8) {
    results.push(`${soundX < 10 ? soundX.toFixed(1) : Math.round(soundX).toLocaleString('bg-BG')}× скоростта на звука`);
  }
  const bulletX = kms / BULLET_SPEED_KMS;
  if (bulletX >= 1 && bulletX < 1e6) {
    results.push(`${Math.round(bulletX).toLocaleString('bg-BG')}× по-бързо от куршум`);
  }
  const pctLight = (kms / C_KM_S) * 100;
  if (pctLight >= 0.001) {
    results.push(`${pctLight < 1 ? pctLight.toFixed(3) : pctLight.toFixed(1)}% от скоростта на светлината`);
  }
  return results;
}

function humanTimeComparison(seconds: number): string[] {
  const results: string[] = [];
  if (seconds <= 0) return results;

  const hours = seconds / 3600;
  const days = seconds / 86400;
  const years = seconds / (365.25 * 86400);

  if (years >= 1) {
    const lifetimes = years / 80;
    if (lifetimes >= 0.1) results.push(`${lifetimes < 1 ? lifetimes.toFixed(1) : Math.round(lifetimes).toLocaleString('bg-BG')} човешки живота`);
  }
  if (hours >= 1 && hours < 50000) {
    const schoolHours = hours / 0.75; // 45-min class
    results.push(`${Math.round(schoolHours).toLocaleString('bg-BG')} учебни часа`);
  }
  if (days >= 1 && days < 3650) {
    results.push(`${Math.round(days)} дни = ${(days / 7).toFixed(1)} седмици`);
  }
  return results;
}

function getHumanComparisons(value: number, fromUnit: UnitDef, converterType: ConverterType): string[] {
  const baseValue = converterType === 'temperature'
    ? (fromUnit.id === 'c' ? value : fromUnit.id === 'k' ? value - 273.15 : (value - 32) * 5 / 9)
    : value * fromUnit.toBase;

  switch (converterType) {
    case 'distance': return humanDistanceComparison(baseValue);
    case 'mass': return humanMassComparison(baseValue);
    case 'temperature': return humanTempComparison(baseValue);
    case 'speed': return humanSpeedComparison(baseValue);
    case 'time': return humanTimeComparison(baseValue);
    default: return [];
  }
}

// ── Converter definitions ───────────────────────────────────────────────────

const CONVERTER_DEFS: { type: ConverterType; label: string; icon: string; units: UnitDef[]; explanation: string; tips: string[] }[] = [
  {
    type: 'distance', label: 'Разстояния', icon: '📏', units: DISTANCE_UNITS,
    explanation: 'Преобразувай разстояния между различни мерни единици. В космоса километрите са прекалено малки — затова астрономите използват по-големи единици.',
    tips: [
      '1 астрономическа единица (AU) = разстоянието от Земята до Слънцето',
      '1 светлинна година = разстоянието, което светлината изминава за 1 година',
      'Светлината лети с ~300,000 км в секунда',
    ],
  },
  {
    type: 'mass', label: 'Маса', icon: '⚖', units: MASS_UNITS,
    explanation: 'Сравни масата на космически обекти. Вместо милиарди килограми, учените казват "колко пъти по-тежко от Земята".',
    tips: [
      'Земята тежи 5,972,000,000,000,000,000,000,000 кг — затова казваме "1 Земна маса"',
      'Юпитер = 318 Земни маси',
      'Слънцето = 333,000 Земни маси',
    ],
  },
  {
    type: 'temperature', label: 'Температура', icon: '🌡', units: TEMP_UNITS,
    explanation: 'Преобразувай между температурни скали. В науката се ползва Келвин — при 0 K спира всяко движение на атомите.',
    tips: [
      'Водата замръзва при 0°C = 273 K = 32°F',
      'Водата кипи при 100°C = 373 K = 212°F',
      'Абсолютна нула = −273.15°C — най-студеното възможно',
    ],
  },
  {
    type: 'time', label: 'Време', icon: '⏱', units: TIME_UNITS,
    explanation: 'Преобразувай времеви единици. В космоса разстоянията са толкова големи, че пътуването отнема години, дори със скоростта на светлината.',
    tips: [
      'Светлината от Слънцето стига до нас за ~8 минути',
      'Една година на Юпитер = 12 земни години',
      'Вояджър 1 лети от 1977 г. и все още не е стигнал до най-близката звезда',
    ],
  },
  {
    type: 'speed', label: 'Скорост', icon: '⚡', units: SPEED_UNITS,
    explanation: 'Сравни скорости. Скоростта на светлината (c) е максималната скорост във Вселената — нищо не може да я надмине.',
    tips: [
      'Скоростта на звука = 1,235 км/ч (Мах 1)',
      'Земята обикаля Слънцето с ~30 км/с (108,000 км/ч)',
      'Скоростта на светлината = 1,080,000,000 км/ч',
    ],
  },
];

// ── Conversion logic ────────────────────────────────────────────────────────

function convertTemp(value: number, from: string, to: string): number {
  // Normalize to Celsius first
  let c: number;
  if (from === 'c') c = value;
  else if (from === 'k') c = value - 273.15;
  else c = (value - 32) * 5 / 9; // F

  if (to === 'c') return c;
  if (to === 'k') return c + 273.15;
  return c * 9 / 5 + 32; // F
}

function convertValue(value: number, fromUnit: UnitDef, toUnit: UnitDef, converterType: ConverterType): number {
  if (converterType === 'temperature') return convertTemp(value, fromUnit.id, toUnit.id);
  const baseValue = value * fromUnit.toBase;
  return baseValue / toUnit.toBase;
}

function formatSci(n: number): string {
  if (n === 0) return '0';
  const abs = Math.abs(n);
  if (abs >= 1e15 || (abs < 0.001 && abs > 0)) {
    const exp = Math.floor(Math.log10(abs));
    const mantissa = n / Math.pow(10, exp);
    const superscripts: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻' };
    const supExp = String(exp).split('').map(c => superscripts[c] ?? c).join('');
    return `${mantissa.toFixed(3)} × 10${supExp}`;
  }
  if (abs >= 1_000_000) return n.toLocaleString('bg-BG', { maximumFractionDigits: 0 });
  if (abs >= 1) return n.toLocaleString('bg-BG', { maximumFractionDigits: 4 });
  return n.toPrecision(4);
}

// ── Tree node types ─────────────────────────────────────────────────────────

interface DataField {
  label: string;
  value: string;
  /** Clickable → fill converter */
  convertible?: { value: number; unit: string; converter: ConverterType };
}

interface TreeNode {
  id: string;
  label: string;
  icon?: string;
  fields?: DataField[];
  children?: TreeNode[];
  flyable?: boolean;
  onFly?: () => void;
  onSelect?: () => void;
}

// ── Build tree from data ────────────────────────────────────────────────────

function buildMoonNode(moon: MoonData, planetName: string): TreeNode {
  return {
    id: `moon-${planetName}-${moon.name}`,
    label: moon.nameBg,
    icon: '●',
    fields: [
      { label: 'R', value: `${moon.radiusKm.toLocaleString('bg-BG')} km`, convertible: { value: moon.radiusKm, unit: 'km', converter: 'distance' } },
      { label: 'орбита', value: `${moon.orbitRadiusKm.toLocaleString('bg-BG')} km`, convertible: { value: moon.orbitRadiusKm, unit: 'km', converter: 'distance' } },
      { label: 'T', value: `${moon.orbitalPeriodDays} d`, convertible: { value: moon.orbitalPeriodDays * 86400, unit: 'sec', converter: 'time' } },
    ],
  };
}

function buildPlanetNode(planet: PlanetData): TreeNode {
  const planetIcons: Record<string, string> = {
    Mercury: '☿', Venus: '♀', Earth: '🜨', Mars: '♂',
    Jupiter: '♃', Saturn: '♄', Uranus: '⛢', Neptune: '♆',
  };

  return {
    id: `planet-${planet.name}`,
    label: planet.nameBg,
    icon: planetIcons[planet.name] ?? '○',
    flyable: true,
    onFly: () => {
      const store = useAppStore.getState();
      const realPos = planetPositions.get(planet.name);
      if (realPos) {
        const pos = new THREE.Vector3(realPos.x, planet.radius * 2.5, realPos.z + planet.radius * 4);
        store.selectPlanet(planet);
        flyToTarget({ position: pos, lookAt: realPos.clone(), label: planet.nameBg });
      }
    },
    onSelect: () => {
      usePanelStore.getState().selectObject({ label: planet.nameBg, type: 'planet', rgb: [62, 218, 224] });
    },
    fields: [
      { label: 'a', value: `${planet.semiMajorAxisAU} AU`, convertible: { value: planet.semiMajorAxisAU, unit: 'au', converter: 'distance' } },
      { label: 'R', value: `${planet.radiusKm.toLocaleString('bg-BG')} km`, convertible: { value: planet.radiusKm, unit: 'km', converter: 'distance' } },
      { label: 'T_орб', value: `${planet.orbitalPeriodDays.toLocaleString('bg-BG')} d`, convertible: { value: planet.orbitalPeriodDays * 86400, unit: 'sec', converter: 'time' } },
      { label: 'T_рот', value: `${planet.rotationPeriodHours} h`, convertible: { value: planet.rotationPeriodHours * 3600, unit: 'sec', converter: 'time' } },
      { label: 'e', value: planet.eccentricity.toFixed(4) },
      { label: 'i', value: `${planet.inclinationDeg.toFixed(2)}°` },
    ],
    children: planet.moons.length > 0 ? planet.moons.map(m => buildMoonNode(m, planet.name)) : undefined,
  };
}

function buildTree(): TreeNode[] {
  // Constellation entries (all 88)
  const constellationEntries: TreeNode[] = Object.entries(CONSTELLATION_NAMES_BG)
    .filter(([abbr]) => !/[12]$/.test(abbr))
    .sort(([, a], [, b]) => a.localeCompare(b, 'bg'))
    .map(([abbr, nameBg]) => ({
      id: `const-${abbr}`,
      label: nameBg,
      icon: '⋆',
      onSelect: () => {
        usePanelStore.getState().selectObject({ label: nameBg, type: 'constellation', rgb: [232, 168, 64] });
      },
    }));

  // Nebulae
  const nebulaNodes: TreeNode[] = NEBULAE.map(neb => ({
    id: `neb-${neb.id}`,
    label: neb.nameBg,
    icon: '◎',
    fields: [
      { label: 'каталог', value: neb.catalog },
      { label: 'd', value: `${neb.distancePc.toLocaleString('bg-BG')} pc`, convertible: { value: neb.distancePc, unit: 'pc', converter: 'distance' } },
      { label: 'тип', value: neb.type },
    ],
    onSelect: () => {
      usePanelStore.getState().selectObject({ label: neb.nameBg, type: 'dso', rgb: [224, 96, 85] });
    },
  }));

  // Missions
  const missionsByStatus = (status: Mission['status'], label: string): TreeNode => ({
    id: `missions-${status}`,
    label,
    icon: status === 'active' ? '●' : status === 'completed' ? '✓' : '◌',
    children: MISSIONS.filter(m => m.status === status).map(m => ({
      id: `mission-${m.id}`,
      label: m.nameBg,
      icon: '▸',
      fields: [
        { label: 'агенция', value: m.agency },
        { label: 'година', value: String(m.year) },
        { label: 'цел', value: m.target },
      ],
      onSelect: () => {
        usePanelStore.getState().selectObject({ label: m.nameBg, type: 'mission', rgb: [74, 222, 128] });
      },
    })),
  });

  return [
    {
      id: 'solar-system',
      label: 'Слънчева система',
      icon: '☉',
      children: [
        {
          id: 'sun',
          label: SUN_DATA.nameBg,
          icon: '☀',
          fields: [
            { label: 'R', value: `${SUN_DATA.radiusKm.toLocaleString('bg-BG')} km`, convertible: { value: SUN_DATA.radiusKm, unit: 'km', converter: 'distance' } },
          ],
          onSelect: () => {
            usePanelStore.getState().selectObject({ label: SUN_DATA.nameBg, type: 'sun', rgb: [62, 218, 224] });
          },
        },
        ...PLANETS.map(buildPlanetNode),
      ],
    },
    {
      id: 'constellations',
      label: `Съзвездия (${constellationEntries.length})`,
      icon: '⟡',
      children: constellationEntries,
    },
    {
      id: 'deep-space',
      label: 'Дълбок космос',
      icon: '✦',
      children: nebulaNodes,
    },
    {
      id: 'missions',
      label: 'Мисии',
      icon: '△',
      children: [
        missionsByStatus('active', `Активни (${MISSIONS.filter(m => m.status === 'active').length})`),
        missionsByStatus('completed', `Завършени (${MISSIONS.filter(m => m.status === 'completed').length})`),
        missionsByStatus('planned', `Планирани (${MISSIONS.filter(m => m.status === 'planned').length})`),
      ],
    },
  ];
}

// ── Tree node component ─────────────────────────────────────────────────────

function TreeNodeRow({ node, depth, expanded, onToggle, onFillConverter, highlightedNode }: {
  node: TreeNode;
  depth: number;
  expanded: Set<string>;
  onToggle: (id: string) => void;
  onFillConverter: (conv: { value: number; unit: string; converter: ConverterType }) => void;
  highlightedNode: string | null;
}) {
  const hasChildren = node.children && node.children.length > 0;
  const isExpanded = expanded.has(node.id);
  const isHighlighted = highlightedNode === node.id;
  const indent = depth * 20;

  return (
    <>
      {/* Node row */}
      <div
        data-tree-id={node.id}
        style={{
          display: 'flex', alignItems: 'center', gap: 6,
          padding: '4px 8px 4px 0',
          paddingLeft: indent + 8,
          background: isHighlighted ? 'rgba(62,218,224,0.12)' : undefined,
          borderLeft: isHighlighted ? '3px solid rgba(62,218,224,0.6)' : '3px solid transparent',
          cursor: hasChildren || node.onSelect ? 'pointer' : 'default',
          borderRadius: 3,
          transition: 'background 0.3s, border-color 0.3s',
        }}
        onClick={() => {
          if (hasChildren) onToggle(node.id);
          else node.onSelect?.();
        }}
        onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.04)'; }}
        onMouseLeave={(e) => { e.currentTarget.style.background = 'none'; }}
      >
        {/* Expand arrow */}
        <span style={{
          width: 14, fontSize: 10, color: 'rgba(255,255,255,0.3)',
          transform: isExpanded ? 'rotate(90deg)' : 'none',
          transition: 'transform 0.15s',
          visibility: hasChildren ? 'visible' : 'hidden',
          flexShrink: 0,
        }}>▶</span>

        {/* Icon */}
        {node.icon && (
          <span style={{ fontSize: 13, width: 18, textAlign: 'center', flexShrink: 0, opacity: 0.7 }}>
            {node.icon}
          </span>
        )}

        {/* Label */}
        <span
          style={{
            flex: 1, fontSize: 13, fontWeight: hasChildren && depth === 0 ? 600 : 400,
            color: depth === 0 ? '#eee' : '#ccc',
            cursor: node.onSelect ? 'pointer' : 'inherit',
          }}
          onClick={(e) => {
            if (node.onSelect && hasChildren) {
              e.stopPropagation();
              node.onSelect();
            }
          }}
        >{node.label}</span>

        {/* Fly button */}
        {node.flyable && node.onFly && (
          <button
            onClick={(e) => { e.stopPropagation(); node.onFly!(); usePanelStore.getState().minimize('atlas'); }}
            style={{
              background: 'rgba(62,218,224,0.1)',
              border: '1px solid rgba(62,218,224,0.2)',
              borderRadius: 3,
              color: 'rgba(62,218,224,0.8)',
              fontSize: 10, fontWeight: 700,
              padding: '2px 8px',
              cursor: 'pointer',
              fontFamily: "'JetBrains Mono', monospace",
              letterSpacing: '0.08em',
              transition: 'all 0.15s',
              flexShrink: 0,
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = 'rgba(62,218,224,0.2)';
              e.currentTarget.style.color = '#3edae0';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'rgba(62,218,224,0.1)';
              e.currentTarget.style.color = 'rgba(62,218,224,0.8)';
            }}
            title="Лети до обекта"
          >→ ЛЕТИ</button>
        )}
      </div>

      {/* Data fields (inline, compact) */}
      {node.fields && (isExpanded || !hasChildren) && (
        <div style={{
          paddingLeft: indent + 42,
          display: 'flex', flexWrap: 'wrap', gap: '2px 12px',
          paddingBottom: 2,
        }}>
          {node.fields.map((f) => (
            <span
              key={f.label}
              style={{
                fontSize: 11, color: 'rgba(255,255,255,0.4)',
                fontFamily: "'JetBrains Mono', monospace",
                cursor: f.convertible ? 'pointer' : 'default',
              }}
              onClick={() => f.convertible && onFillConverter(f.convertible)}
              onMouseEnter={(e) => { if (f.convertible) e.currentTarget.style.color = 'rgba(62,218,224,0.8)'; }}
              onMouseLeave={(e) => { if (f.convertible) e.currentTarget.style.color = 'rgba(255,255,255,0.4)'; }}
              title={f.convertible ? 'Кликни за конвертиране' : undefined}
            >
              <span style={{ color: 'rgba(255,255,255,0.25)' }}>{f.label}</span>{' '}
              {f.value}
            </span>
          ))}
        </div>
      )}

      {/* Children */}
      {hasChildren && isExpanded && node.children!.map((child) => (
        <TreeNodeRow
          key={child.id}
          node={child}
          depth={depth + 1}
          expanded={expanded}
          onToggle={onToggle}
          onFillConverter={onFillConverter}
          highlightedNode={highlightedNode}
        />
      ))}
    </>
  );
}

// ── Human-readable number formatting ────────────────────────────────────────

function formatHumanBg(n: number): string {
  const abs = Math.abs(n);
  if (abs === 0) return '0';
  const sign = n < 0 ? '−' : '';

  if (abs >= 1e12) return `${sign}${(abs / 1e12).toFixed(2)} трилиона`;
  if (abs >= 1e9) return `${sign}${(abs / 1e9).toFixed(2)} милиарда`;
  if (abs >= 1e6) return `${sign}${(abs / 1e6).toFixed(2)} милиона`;
  if (abs >= 10_000) return `${sign}${Math.round(abs).toLocaleString('bg-BG')}`;
  if (abs >= 1) return `${sign}${abs.toLocaleString('bg-BG', { maximumFractionDigits: 4 })}`;
  if (abs >= 0.001) return `${sign}${abs.toFixed(4)}`;
  return `${sign}${abs.toPrecision(3)}`;
}

// ── Converter styles ────────────────────────────────────────────────────────

const inputStyle: React.CSSProperties = {
  flex: 1, background: 'rgba(255,255,255,0.06)',
  border: '1px solid rgba(255,255,255,0.1)',
  borderRadius: 4, padding: '10px 12px',
  color: '#eee', fontSize: 16,
  fontFamily: "'JetBrains Mono', monospace",
  outline: 'none', minWidth: 0,
};

const selectStyle: React.CSSProperties = {
  background: 'rgba(255,255,255,0.06)',
  border: '1px solid rgba(255,255,255,0.1)',
  borderRadius: 4, padding: '10px 8px',
  color: '#eee', fontSize: 12,
  fontFamily: "'Outfit', system-ui, sans-serif",
  cursor: 'pointer', outline: 'none',
  flex: '0 0 auto', maxWidth: '55%',
};

const optionStyle: React.CSSProperties = { background: '#0a0c12', color: '#eee' };

// ── Converter component (two-panel swap) ────────────────────────────────────

function ConverterWidget({ def, fromValue, fromUnit, toUnit, onFromValueChange, onToValueChange, onFromUnitChange, onToUnitChange, onSwap }: {
  def: typeof CONVERTER_DEFS[number];
  fromValue: string;
  fromUnit: string;
  toUnit: string;
  onFromValueChange: (v: string) => void;
  onToValueChange: (v: string) => void;
  onFromUnitChange: (u: string) => void;
  onToUnitChange: (u: string) => void;
  onSwap: () => void;
}) {
  const from = def.units.find(u => u.id === fromUnit) ?? def.units[0];
  const to = def.units.find(u => u.id === toUnit) ?? def.units[1];
  const numFrom = parseFloat(fromValue);
  const isValid = !isNaN(numFrom) && fromValue.trim() !== '';
  const result = isValid ? convertValue(numFrom, from, to, def.type) : 0;
  const resultStr = isValid ? formatSci(result) : '';
  const humanResult = isValid ? formatHumanBg(result) : '';
  const comparisons = isValid ? getHumanComparisons(numFrom, from, def.type) : [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
      {/* Explanation */}
      <div style={{
        fontSize: 12, color: 'rgba(255,255,255,0.5)', marginBottom: 12,
        lineHeight: 1.55, fontFamily: "'Outfit', system-ui, sans-serif",
      }}>
        {def.explanation}
      </div>

      {/* FROM panel */}
      <div style={{
        background: 'rgba(255,255,255,0.03)',
        border: '1px solid rgba(255,255,255,0.08)',
        borderRadius: 6, padding: '10px 12px',
      }}>
        <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.3)', marginBottom: 6, fontWeight: 600, letterSpacing: '0.06em', fontFamily: "'JetBrains Mono', monospace" }}>ОТ</div>
        <div style={{ display: 'flex', gap: 8 }}>
          <input
            type="text" inputMode="decimal"
            value={fromValue}
            onChange={(e) => onFromValueChange(e.target.value)}
            placeholder="1"
            style={inputStyle}
            onFocus={(e) => { e.currentTarget.style.borderColor = 'rgba(62,218,224,0.4)'; }}
            onBlur={(e) => { e.currentTarget.style.borderColor = 'rgba(255,255,255,0.1)'; }}
          />
          <select value={fromUnit} onChange={(e) => onFromUnitChange(e.target.value)} style={selectStyle}>
            {def.units.map(u => <option key={u.id} value={u.id} style={optionStyle}>{u.dropdownLabel}</option>)}
          </select>
        </div>
      </div>

      {/* SWAP button */}
      <div style={{ display: 'flex', justifyContent: 'center', margin: '4px 0' }}>
        <button
          onClick={onSwap}
          style={{
            width: 36, height: 36, borderRadius: '50%',
            background: 'rgba(62,218,224,0.08)',
            border: '1px solid rgba(62,218,224,0.2)',
            color: 'rgba(62,218,224,0.7)',
            fontSize: 16, cursor: 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            transition: 'all 0.2s',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.background = 'rgba(62,218,224,0.15)';
            e.currentTarget.style.transform = 'rotate(180deg)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = 'rgba(62,218,224,0.08)';
            e.currentTarget.style.transform = 'none';
          }}
          title="Размени единиците"
        >⇅</button>
      </div>

      {/* TO panel */}
      <div style={{
        background: 'rgba(255,255,255,0.03)',
        border: '1px solid rgba(255,255,255,0.08)',
        borderRadius: 6, padding: '10px 12px',
      }}>
        <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.3)', marginBottom: 6, fontWeight: 600, letterSpacing: '0.06em', fontFamily: "'JetBrains Mono', monospace" }}>КЪМ</div>
        <div style={{ display: 'flex', gap: 8 }}>
          <input
            type="text" inputMode="decimal"
            value={resultStr}
            onChange={(e) => onToValueChange(e.target.value)}
            placeholder="—"
            style={{ ...inputStyle, fontSize: 18, fontWeight: 600, color: '#3edae0' }}
            onFocus={(e) => { e.currentTarget.style.borderColor = 'rgba(62,218,224,0.4)'; }}
            onBlur={(e) => { e.currentTarget.style.borderColor = 'rgba(255,255,255,0.1)'; }}
          />
          <select value={toUnit} onChange={(e) => onToUnitChange(e.target.value)} style={selectStyle}>
            {def.units.map(u => <option key={u.id} value={u.id} style={optionStyle}>{u.dropdownLabel}</option>)}
          </select>
        </div>

        {/* Human readable */}
        {isValid && humanResult !== resultStr && (
          <div style={{
            marginTop: 6, fontSize: 13, color: 'rgba(255,255,255,0.5)',
            fontFamily: "'Outfit', system-ui, sans-serif",
          }}>
            ≈ {humanResult} {to.label}
          </div>
        )}
      </div>

      {/* Comparisons */}
      {comparisons.length > 0 && (
        <div style={{
          background: 'rgba(62,218,224,0.04)',
          border: '1px solid rgba(62,218,224,0.1)',
          borderRadius: 6, padding: '10px 12px',
          marginTop: 10,
        }}>
          <div style={{ fontSize: 11, color: 'rgba(62,218,224,0.6)', marginBottom: 4, fontWeight: 600, fontFamily: "'Outfit', system-ui, sans-serif" }}>
            За сравнение:
          </div>
          {comparisons.map((c, i) => (
            <div key={i} style={{ fontSize: 12, color: 'rgba(255,255,255,0.6)', fontFamily: "'Outfit', system-ui, sans-serif", lineHeight: 1.7 }}>
              {c}
            </div>
          ))}
        </div>
      )}

      {/* Tips */}
      <details open={!isValid} style={{ fontSize: 11, color: 'rgba(255,255,255,0.3)', marginTop: 10 }}>
        <summary style={{ cursor: 'pointer', fontFamily: "'Outfit', system-ui, sans-serif", fontWeight: 500, color: 'rgba(255,255,255,0.35)' }}>
          Полезно за знаене
        </summary>
        <div style={{ paddingTop: 6, display: 'flex', flexDirection: 'column', gap: 4 }}>
          {def.tips.map((tip, i) => (
            <div key={i} style={{ fontSize: 12, color: 'rgba(255,255,255,0.45)', fontFamily: "'Outfit', system-ui, sans-serif", lineHeight: 1.5, paddingLeft: 8, borderLeft: '2px solid rgba(255,255,255,0.06)' }}>
              {tip}
            </div>
          ))}
        </div>
      </details>
    </div>
  );
}

// ── Autocomplete Search ─────────────────────────────────────────────────────

interface SearchEntry {
  label: string;
  /** Secondary text (type, catalog, etc.) */
  detail: string;
  icon: string;
  /** Category color */
  color: string;
  /** Tree node ID to expand + highlight */
  treeId?: string;
  /** Auto-fill converter with this value */
  convertible?: { value: number; unit: string; converter: ConverterType };
}

function buildSearchIndex(): SearchEntry[] {
  const entries: SearchEntry[] = [];

  // Sun
  entries.push({
    label: SUN_DATA.nameBg, detail: 'Звезда', icon: '☀', color: '#3edae0',
    treeId: 'sun',
    convertible: { value: SUN_DATA.radiusKm, unit: 'km', converter: 'distance' },
  });

  // Planets + moons
  for (const planet of PLANETS) {
    entries.push({
      label: planet.nameBg, detail: planet.info.type, icon: '●', color: '#3edae0',
      treeId: `planet-${planet.name}`,
      convertible: { value: planet.semiMajorAxisAU, unit: 'au', converter: 'distance' },
    });
    for (const moon of planet.moons) {
      entries.push({
        label: moon.nameBg, detail: `Луна на ${planet.nameBg}`, icon: '○', color: '#3edae0',
        treeId: `moon-${planet.name}-${moon.name}`,
        convertible: { value: moon.orbitRadiusKm, unit: 'km', converter: 'distance' },
      });
    }
  }

  // Constellations
  for (const [abbr, nameBg] of Object.entries(CONSTELLATION_NAMES_BG)) {
    if (/[12]$/.test(abbr)) continue;
    entries.push({
      label: nameBg, detail: 'Съзвездие', icon: '⋆', color: '#e8a840',
      treeId: `const-${abbr}`,
    });
  }

  // Nebulae
  for (const neb of NEBULAE) {
    entries.push({
      label: neb.nameBg, detail: neb.catalog, icon: '◎', color: '#e06055',
      treeId: `neb-${neb.id}`,
      convertible: { value: neb.distancePc, unit: 'pc', converter: 'distance' },
    });
  }

  // Missions
  for (const m of MISSIONS) {
    entries.push({
      label: m.nameBg, detail: `${m.agency} · ${m.target}`, icon: '▸', color: '#4ade80',
      treeId: `mission-${m.id}`,
    });
  }

  // Star systems
  for (const sys of Object.values(STAR_SYSTEMS)) {
    entries.push({
      label: sys.nameBg, detail: `${sys.distanceLy.toFixed(1)} св.г.`, icon: '✦', color: '#3edae0',
      convertible: { value: sys.distance, unit: 'pc', converter: 'distance' },
    });
  }

  // Bright stars
  for (const [, nameBg] of Object.entries(BRIGHT_NAMES_BG)) {
    if (entries.some(e => e.label === nameBg)) continue;
    entries.push({
      label: nameBg, detail: 'Ярка звезда', icon: '★', color: '#3edae0',
    });
  }

  return entries;
}

function AutocompleteSearch({ onSelect }: {
  onSelect: (entry: SearchEntry) => void;
}) {
  const index = useMemo(() => buildSearchIndex(), []);
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const results = useMemo(() => {
    if (!query.trim()) return [];
    const q = query.toLowerCase();
    return index
      .filter(e => e.label.toLowerCase().includes(q) || e.detail.toLowerCase().includes(q))
      .slice(0, 8);
  }, [query, index]);

  const handleSelect = useCallback((entry: SearchEntry) => {
    onSelect(entry);
    setQuery('');
    inputRef.current?.blur();
  }, [onSelect]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIdx(i => Math.min(i + 1, results.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIdx(i => Math.max(i - 1, 0));
    } else if (e.key === 'Enter' && results[selectedIdx]) {
      e.preventDefault();
      handleSelect(results[selectedIdx]);
    } else if (e.key === 'Escape') {
      setQuery('');
      inputRef.current?.blur();
    }
  }, [results, selectedIdx, handleSelect]);

  const showDropdown = focused && results.length > 0;

  return (
    <div style={{ position: 'relative' }}>
      <input
        ref={inputRef}
        type="text"
        value={query}
        onChange={(e) => { setQuery(e.target.value); setSelectedIdx(0); }}
        onFocus={() => setFocused(true)}
        onBlur={() => setTimeout(() => setFocused(false), 150)}
        onKeyDown={handleKeyDown}
        placeholder="Търси планета, звезда, мисия..."
        style={{
          background: 'rgba(255,255,255,0.05)',
          border: '1px solid rgba(255,255,255,0.08)',
          borderRadius: 4, padding: '6px 12px',
          color: '#ddd', fontSize: 13, width: 280,
          fontFamily: "'Outfit', system-ui, sans-serif",
          outline: 'none',
        }}
      />

      {/* Dropdown results */}
      {showDropdown && (
        <div style={{
          position: 'absolute', top: '100%', left: 0, right: 0,
          marginTop: 4,
          background: 'rgba(10,12,18,0.98)',
          border: '1px solid rgba(255,255,255,0.1)',
          borderRadius: 6,
          boxShadow: '0 8px 32px rgba(0,0,0,0.6)',
          zIndex: 100,
          overflow: 'hidden',
        }}>
          {results.map((entry, i) => (
            <div
              key={`${entry.label}-${entry.detail}`}
              onClick={() => handleSelect(entry)}
              style={{
                display: 'flex', alignItems: 'center', gap: 10,
                padding: '8px 14px',
                cursor: 'pointer',
                background: i === selectedIdx ? 'rgba(62,218,224,0.08)' : 'none',
                borderBottom: i < results.length - 1 ? '1px solid rgba(255,255,255,0.04)' : 'none',
                transition: 'background 0.1s',
              }}
              onMouseEnter={() => setSelectedIdx(i)}
            >
              <span style={{ fontSize: 14, width: 20, textAlign: 'center', color: entry.color, opacity: 0.7 }}>
                {entry.icon}
              </span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, color: '#eee', fontWeight: 500 }}>{entry.label}</div>
                <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.35)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{entry.detail}</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Main WorkspacePanel ─────────────────────────────────────────────────────

export function WorkspacePanel() {
  const atlasState = usePanelStore((s) => s.panels.atlas);

  // Tree state
  const tree = useMemo(() => buildTree(), []);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(['solar-system']));

  const handleToggle = useCallback((id: string) => {
    setExpanded(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  // Converter state — two-panel (from/to) per converter type
  interface ConverterState { fromValue: string; fromUnit: string; toUnit: string }
  const [converterValues, setConverterValues] = useState<Record<ConverterType, ConverterState>>({
    distance: { fromValue: '1', fromUnit: 'au', toUnit: 'km' },
    mass: { fromValue: '1', fromUnit: 'mearth', toUnit: 'kg' },
    temperature: { fromValue: '0', fromUnit: 'c', toUnit: 'k' },
    time: { fromValue: '1', fromUnit: 'yr', toUnit: 'day' },
    speed: { fromValue: '299792.458', fromUnit: 'kms', toUnit: 'kmh' },
  });

  const [activeConverter, setActiveConverter] = useState<ConverterType>('distance');

  const updateConverter = useCallback((type: ConverterType, patch: Partial<ConverterState>) => {
    setConverterValues(prev => ({ ...prev, [type]: { ...prev[type], ...patch } }));
  }, []);

  // Bidirectional: typing in "to" field → reverse-calculate "from"
  const handleToValueChange = useCallback((type: ConverterType, toValueStr: string) => {
    const def = CONVERTER_DEFS.find(d => d.type === type)!;
    const state = converterValues[type];
    const toNum = parseFloat(toValueStr);
    if (isNaN(toNum)) { updateConverter(type, { fromValue: toValueStr }); return; }
    const toUnit = def.units.find(u => u.id === state.toUnit) ?? def.units[1];
    const fromUnit = def.units.find(u => u.id === state.fromUnit) ?? def.units[0];
    const reversed = convertValue(toNum, toUnit, fromUnit, type);
    updateConverter(type, { fromValue: String(reversed) });
  }, [converterValues, updateConverter]);

  const handleSwap = useCallback((type: ConverterType) => {
    setConverterValues(prev => {
      const s = prev[type];
      // Compute current result to use as new fromValue
      const def = CONVERTER_DEFS.find(d => d.type === type)!;
      const from = def.units.find(u => u.id === s.fromUnit) ?? def.units[0];
      const to = def.units.find(u => u.id === s.toUnit) ?? def.units[1];
      const numFrom = parseFloat(s.fromValue);
      const newFromValue = !isNaN(numFrom) ? String(convertValue(numFrom, from, to, type)) : s.fromValue;
      return { ...prev, [type]: { fromValue: newFromValue, fromUnit: s.toUnit, toUnit: s.fromUnit } };
    });
  }, []);

  // Fill converter from tree click
  const handleFillConverter = useCallback((conv: { value: number; unit: string; converter: ConverterType }) => {
    setActiveConverter(conv.converter);
    updateConverter(conv.converter, { fromValue: String(conv.value), fromUnit: conv.unit });
  }, [updateConverter]);

  // Highlighted node from search
  const [highlightedNode, setHighlightedNode] = useState<string | null>(null);

  // Search select → expand tree + highlight + fill converter
  const handleSearchSelect = useCallback((entry: SearchEntry) => {
    // 1. Expand tree path
    if (entry.treeId) {
      setExpanded(prev => {
        const next = new Set(prev);
        const id = entry.treeId!;
        if (id.startsWith('planet-') || id === 'sun') next.add('solar-system');
        if (id.startsWith('moon-')) {
          next.add('solar-system');
          const parts = id.split('-');
          if (parts.length >= 2) next.add(`planet-${parts[1]}`);
        }
        if (id.startsWith('const-')) next.add('constellations');
        if (id.startsWith('neb-')) next.add('deep-space');
        if (id.startsWith('mission-')) {
          next.add('missions');
          next.add('missions-active');
          next.add('missions-completed');
          next.add('missions-planned');
        }
        return next;
      });
      // 2. Highlight
      setHighlightedNode(entry.treeId);
      // Clear highlight after 3s
      setTimeout(() => setHighlightedNode(null), 3000);
      // 3. Scroll to element
      setTimeout(() => {
        const el = document.querySelector(`[data-tree-id="${entry.treeId}"]`);
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 50);
    }
    // 4. Fill converter
    if (entry.convertible) {
      setActiveConverter(entry.convertible.converter);
      updateConverter(entry.convertible.converter, {
        fromValue: String(entry.convertible.value),
        fromUnit: entry.convertible.unit,
      });
    }
  }, [updateConverter]);

  // Don't render when atlas is not open
  if (atlasState !== 'open') return null;

  return (
    <div
      data-ui-panel="navigator"
      style={{
        position: 'absolute',
        top: 0, left: 0, right: 0, bottom: 0,
        zIndex: 40,
        display: 'flex',
        flexDirection: 'column',
        pointerEvents: 'auto',
        color: '#e0e0e0',
        background: 'rgba(6,10,18,0.95)',
        backdropFilter: 'blur(24px)',
        fontFamily: "'Outfit', system-ui, sans-serif",
        borderBottom: '1px solid rgba(62,218,224,0.12)',
        boxShadow: '0 8px 40px rgba(0,0,0,0.6)',
      }}
    >
      {/* ── Header ── */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '12px 20px 10px',
        borderBottom: '1px solid rgba(255,255,255,0.06)',
        flexShrink: 0,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{
            fontSize: 11, fontWeight: 700, letterSpacing: '0.12em',
            textTransform: 'uppercase', color: 'rgba(255,255,255,0.45)',
            fontFamily: "'JetBrains Mono', monospace",
          }}>РАБОТЕН ПЛОТ</span>

          {/* Autocomplete search */}
          <AutocompleteSearch onSelect={handleSearchSelect} />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{
            fontSize: 10, color: 'rgba(255,255,255,0.2)',
            fontFamily: "'JetBrains Mono', monospace",
          }}>TAB за затваряне</span>
          <button
            onClick={() => usePanelStore.getState().minimize('atlas')}
            style={{
              background: 'none', border: 'none', color: 'rgba(255,255,255,0.35)',
              fontSize: 18, cursor: 'pointer', padding: '0 4px',
              transition: 'color 0.15s', lineHeight: 1,
            }}
            onMouseEnter={(e) => { e.currentTarget.style.color = '#fff'; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,0.35)'; }}
            title="Затвори"
          >×</button>
        </div>
      </div>

      {/* ── Body: Tree + Converters ── */}
      <div style={{
        flex: 1,
        display: 'flex',
        overflow: 'hidden',
      }}>
        {/* Left: Tree */}
        <div className="hud-scroll" style={{
          flex: 1,
          overflowY: 'auto',
          padding: '8px 4px',
          borderRight: '1px solid rgba(255,255,255,0.06)',
        }}>
          {tree.map((node) => (
            <TreeNodeRow
              key={node.id}
              node={node}
              depth={0}
              expanded={expanded}
              onToggle={handleToggle}
              onFillConverter={handleFillConverter}
              highlightedNode={highlightedNode}
            />
          ))}
        </div>

        {/* Right: Converters (40% width) */}
        <div style={{
          flex: '0 0 40%',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}>
          {/* Converter tabs */}
          <div style={{
            display: 'flex', gap: 0,
            borderBottom: '1px solid rgba(255,255,255,0.06)',
            flexShrink: 0,
          }}>
            {CONVERTER_DEFS.map(def => (
              <button
                key={def.type}
                onClick={() => setActiveConverter(def.type)}
                style={{
                  flex: 1, padding: '8px 4px',
                  background: activeConverter === def.type ? 'rgba(255,255,255,0.04)' : 'none',
                  border: 'none',
                  borderBottom: activeConverter === def.type ? '2px solid rgba(62,218,224,0.6)' : '2px solid transparent',
                  color: activeConverter === def.type ? '#eee' : 'rgba(255,255,255,0.35)',
                  fontSize: 11, cursor: 'pointer',
                  fontFamily: "'JetBrains Mono', monospace",
                  transition: 'all 0.15s',
                }}
                title={def.label}
              >
                {def.icon}
              </button>
            ))}
          </div>

          {/* Active converter */}
          <div className="hud-scroll" style={{ flex: 1, overflowY: 'auto', padding: '8px 10px' }}>
            {CONVERTER_DEFS.filter(d => d.type === activeConverter).map(def => {
              const cv = converterValues[def.type];
              return (
                <ConverterWidget
                  key={def.type}
                  def={def}
                  fromValue={cv.fromValue}
                  fromUnit={cv.fromUnit}
                  toUnit={cv.toUnit}
                  onFromValueChange={(v: string) => updateConverter(def.type, { fromValue: v })}
                  onToValueChange={(v: string) => handleToValueChange(def.type, v)}
                  onFromUnitChange={(u: string) => updateConverter(def.type, { fromUnit: u })}
                  onToUnitChange={(u: string) => updateConverter(def.type, { toUnit: u })}
                  onSwap={() => handleSwap(def.type)}
                />
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
