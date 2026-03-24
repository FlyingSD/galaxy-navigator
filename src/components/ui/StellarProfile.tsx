import { useState, useCallback } from 'react';

type ProfileTab = 'data' | 'composition' | 'system';

interface StellarProfileProps {
  name?: string;
  specs?: {
    classification: string;
    distance: string;
    radius: string;
    luminosity: string;
  };
}

const DEMO_SPECS = {
  classification: 'K0 IIIa (Оранжев гигант)',
  distance: '228 LY',
  radius: '~42 R☉',
  luminosity: '~676 L☉',
};

const TAB_LABELS: Record<ProfileTab, string> = {
  data: 'ДАННИ',
  composition: 'СЪСТАВ',
  system: 'СИСТЕМА',
};

export function StellarProfile({ name = 'SCHEDAR', specs = DEMO_SPECS }: StellarProfileProps) {
  const [activeTab, setActiveTab] = useState<ProfileTab>('data');

  const handleTab = useCallback((tab: ProfileTab) => {
    setActiveTab(tab);
  }, []);

  return (
    <div className="glass glass-glow hud-animate-in" style={{ width: 320 }}>
      {/* Title */}
      <div style={{ padding: '14px 18px 10px' }}>
        <div className="hud-title" style={{ fontSize: 13 }}>
          STELLAR PROFILE: {name}
        </div>
      </div>

      {/* Specs grid */}
      <div style={{ padding: '0 18px 12px' }}>
        <div className="hud-label" style={{ marginBottom: 8 }}>SPECIFICATIONS:</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <SpecRow label="CLASSIFICATION" value={specs.classification} />
          <SpecRow label="DISTANCE" value={specs.distance} />
          <SpecRow label="RADIUS" value={specs.radius} />
          <SpecRow label="LUMINOSITY" value={specs.luminosity} />
        </div>
      </div>

      {/* Tabs */}
      <div
        style={{
          display: 'flex',
          borderTop: '1px solid rgba(255,255,255,0.06)',
        }}
      >
        {(['data', 'composition', 'system'] as ProfileTab[]).map((tab) => (
          <button
            key={tab}
            className={`hud-tab ${activeTab === tab ? 'hud-tab-active' : ''}`}
            onClick={() => handleTab(tab)}
            style={{ flex: 1, padding: '8px 12px', fontSize: 10 }}
          >
            {TAB_LABELS[tab]}
          </button>
        ))}
      </div>
    </div>
  );
}

function SpecRow({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
      <span className="hud-label" style={{ flexShrink: 0 }}>
        {label}:
      </span>
      <span className="hud-value" style={{ fontSize: 12, textAlign: 'right' }}>
        {value}
      </span>
    </div>
  );
}
