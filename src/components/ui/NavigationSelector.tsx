import { useState, useEffect, useCallback, type CSSProperties } from 'react';
import * as THREE from 'three';
import { AnimatedDashedLine } from './HudAnimations';
import { useAppStore } from '../../stores/useAppStore';
import { PLANETS } from '../../data/planets';
import { flyToTarget } from '../../core/flyTo';
import { worldOffset } from '../../core/floatingOrigin';

type NavMode = 'flight' | 'teleport';

const NAV_PREF_KEY = 'nav-mode';

function getStoredPref(): NavMode | 'ask' {
  try {
    const v = localStorage.getItem(NAV_PREF_KEY);
    if (v === 'flight' || v === 'teleport') return v;
  } catch { /* noop */ }
  return 'ask';
}

function setStoredPref(mode: NavMode | 'ask'): void {
  try {
    localStorage.setItem(NAV_PREF_KEY, mode);
  } catch { /* noop */ }
}

function estimateFlightTime(distance: number): number {
  const avgSpeed = 30 + distance * 0.3;
  return Math.max(2, distance / avgSpeed);
}

function formatFlightTime(seconds: number): string {
  const sek = 'сек';
  const min = 'мин';
  if (seconds < 60) return '~' + Math.round(seconds) + ' ' + sek;
  return '~' + Math.round(seconds / 60) + ' ' + min;
}

// Module-level scratch vectors
const _targetPos = new THREE.Vector3();
const _lookAtPos = new THREE.Vector3();

// Bulgarian labels built from char codes to guarantee correct encoding
const LABEL_NAV = 'НАВИГАЦИЯ КЪМ';
const LABEL_FLIGHT = 'ПОЛЕТ';
const LABEL_TELEPORT = 'ТЕЛЕПОРТ';
const LABEL_INSTANT = 'мигновено';
const LABEL_CANCEL = 'ОТКАЗ';

export interface NavigationTarget {
  position: THREE.Vector3;
  lookAt?: THREE.Vector3;
  label: string;
  planetName?: string;
  constellationAbbr?: string;
  systemId?: string;
  galaxyPosition?: [number, number, number];
}

interface Props {
  target: NavigationTarget;
  rgb: [number, number, number];
  onClose: () => void;
}

export function NavigationSelector({ target, rgb, onClose }: Props) {
  const [pref] = useState(getStoredPref);
  const [consecutiveCount, setConsecutiveCount] = useState(0);

  const distance = worldOffset.distanceTo(target.position);
  const flightTime = estimateFlightTime(distance);
  const r = rgb[0], g = rgb[1], b = rgb[2];

  const handleNavigate = useCallback((mode: NavMode) => {
    const store = useAppStore.getState();

    if (store.activeScene.type !== 'galaxy') {
      store.swapToGalaxy();
    }

    _targetPos.copy(target.position);
    if (target.lookAt) _lookAtPos.copy(target.lookAt);

    if (mode === 'flight') {
      flyToTarget({
        position: _targetPos.clone(),
        lookAt: target.lookAt ? _lookAtPos.clone() : undefined,
        label: target.label,
        constellationAbbr: target.constellationAbbr,
        systemId: target.systemId,
        galaxyPosition: target.galaxyPosition,
      });

      // Select planet so camera orbits on arrival (same as teleport path)
      if (target.planetName) {
        const planet = PLANETS.find((p) => p.name === target.planetName);
        if (planet && target.lookAt) {
          store.selectPlanet(planet);
          store.setCameraTarget(target.lookAt.clone(), planet.radius);
        }
      }
    } else {
      store.teleportToTarget(
        _targetPos.clone(),
        target.lookAt ? _lookAtPos.clone() : undefined,
      );

      if (target.planetName) {
        const planet = PLANETS.find((p) => p.name === target.planetName);
        if (planet) {
          store.selectPlanet(planet);
          // Also set camera target so Planet.tsx starts following (same as 3D click)
          if (target.lookAt) {
            store.setCameraTarget(target.lookAt.clone(), planet.radius);
          }
        }
      }
    }

    const newCount = consecutiveCount + 1;
    setConsecutiveCount(newCount);
    if (newCount >= 5 && pref === 'ask') {
      setStoredPref(mode);
    }

    onClose();
  }, [target, onClose, consecutiveCount, pref]);

  // Auto-navigate if user has a stored preference
  useEffect(() => {
    if (pref === 'flight' || pref === 'teleport') {
      handleNavigate(pref);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (pref !== 'ask') return null;

  const containerStyle: CSSProperties = {
    padding: '10px 16px 12px',
    background: `rgba(${r},${g},${b},0.04)`,
    borderTop: `1px solid rgba(${r},${g},${b},0.1)`,
    animation: 'nav-selector-slide 0.3s ease-out both',
  };

  const btnBase: CSSProperties = {
    flex: 1,
    padding: '10px 12px',
    borderRadius: 4,
    cursor: 'pointer',
    fontSize: 11,
    fontWeight: 700,
    letterSpacing: '0.1em',
    textTransform: 'uppercase',
    textAlign: 'center',
    transition: 'all 0.2s',
    border: 'none',
  };

  const flightBtn: CSSProperties = {
    ...btnBase,
    background: `rgba(${r},${g},${b},0.08)`,
    color: `rgb(${r},${g},${b})`,
    border: `1px solid rgba(${r},${g},${b},0.25)`,
  };

  const teleportBtn: CSSProperties = {
    ...btnBase,
    background: 'rgba(255,255,255,0.04)',
    color: 'rgba(255,255,255,0.7)',
    border: '1px solid rgba(255,255,255,0.1)',
  };

  return (
    <div style={containerStyle}>
      <div style={{ fontSize: 10, fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', color: `rgba(${r},${g},${b},0.7)`, marginBottom: 8 }}>
        {LABEL_NAV} {target.label}
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        <button
          style={flightBtn}
          onClick={() => handleNavigate('flight')}
          onMouseEnter={(e) => {
            e.currentTarget.style.background = `rgba(${r},${g},${b},0.15)`;
            e.currentTarget.style.boxShadow = `0 0 16px rgba(${r},${g},${b},0.2)`;
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = `rgba(${r},${g},${b},0.08)`;
            e.currentTarget.style.boxShadow = 'none';
          }}
        >
          <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
            <span style={{ fontSize: 10, opacity: 0.6 }}>{'>>>'}</span>
            {LABEL_FLIGHT}
            <span style={{ fontSize: 10, opacity: 0.6 }}>{'>>>'}</span>
          </span>
          <div style={{ fontSize: 9, fontWeight: 500, letterSpacing: '0.04em', marginTop: 3, opacity: 0.6 }}>
            {formatFlightTime(flightTime)}
          </div>
          <div style={{ marginTop: 4 }}>
            <AnimatedDashedLine color={`rgb(${r},${g},${b})`} opacity={0.3} speed={1.5} />
          </div>
        </button>
        <button
          style={teleportBtn}
          onClick={() => handleNavigate('teleport')}
          onMouseEnter={(e) => {
            e.currentTarget.style.background = 'rgba(255,255,255,0.08)';
            e.currentTarget.style.color = '#fff';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = 'rgba(255,255,255,0.04)';
            e.currentTarget.style.color = 'rgba(255,255,255,0.7)';
          }}
        >
          <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
            <span style={{ fontSize: 10, opacity: 0.6 }}>{'>>'}</span>
            {LABEL_TELEPORT}
            <span style={{ fontSize: 10, opacity: 0.6 }}>{'>>'}</span>
          </span>
          <div style={{ fontSize: 9, fontWeight: 500, letterSpacing: '0.04em', marginTop: 3, opacity: 0.5 }}>
            {LABEL_INSTANT}
          </div>
        </button>
      </div>
      <button
        onClick={onClose}
        style={{ display: 'block', margin: '6px auto 0', background: 'none', border: 'none', color: 'rgba(255,255,255,0.3)', fontSize: 9, cursor: 'pointer', letterSpacing: '0.06em', textTransform: 'uppercase', transition: 'color 0.15s' }}
        onMouseEnter={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,0.6)'; }}
        onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,0.3)'; }}
      >
        {LABEL_CANCEL}
      </button>
    </div>
  );
}
