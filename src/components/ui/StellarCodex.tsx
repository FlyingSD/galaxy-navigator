import { useState, useCallback } from 'react';

type CodexTab = 'science' | 'mythology' | 'observation';
interface StellarCodexProps { title?: string; }

const DEMO_TITLE = 'ALPHA CASSIOPEIAE (SCHEDAR)';
const SCIENCE_CONTENT = {
  sections: [
    { heading: 'ПРЕХОДЪТ КЪМ ЧЕРВЕН ГИГАНТ:', text: 'Водородното гориво на Шедар е изчерпано, което води до текущата му класификация K0 IIIa — звезда от клона на гигантите.' },
    { heading: 'СРАВНЕНИЕ С НАШЕТО СЛЪНЦЕ:', comparison: { sun: { label: 'НАШЕТО СЛЪНЦЕ', size: 32 }, star: { label: 'ШЕДАР', size: 72, sublabel: '~42 R☉' } } },
    { heading: 'СВЕТИМОСТ И ТЕМПЕРАТУРА:', text: 'Шедар е с ~676 слънчеви светимости. Повърхностната му температура е ~4600 K.' },
    { heading: 'ВАРИАБИЛНОСТ:', text: 'Макар и стабилен, Шедар показва фини промени в звездната си величина.' },
  ],
};
const TAB_ICONS: Record<CodexTab, string> = { science: '⚛', mythology: '☆', observation: '◉' };
const TAB_LABELS: Record<CodexTab, string> = { science: 'НАУКА', mythology: 'МИТОЛОГИЯ', observation: 'НАБЛЮДЕНИЕ' };

export function StellarCodex({ title = DEMO_TITLE }: StellarCodexProps) {
  const [activeTab, setActiveTab] = useState<CodexTab>('science');
  const handleTab = useCallback((tab: CodexTab) => { setActiveTab(tab); }, []);

  return (
    <div className="hud-scroll" style={{ maxHeight: 'calc(100vh - 180px)', overflowY: 'auto' }}>
      <div style={{ padding: '12px 20px 0' }}>
        <div className="hud-subtitle" style={{ color: 'rgba(100,210,255,0.7)' }}>{title}</div>
      </div>
      <div style={{ display: 'flex', borderBottom: '1px solid rgba(255,255,255,0.06)', margin: '8px 20px 0' }}>
        {(['science', 'mythology', 'observation'] as CodexTab[]).map((tab) => (
          <button key={tab} className={`hud-tab ${activeTab === tab ? 'hud-tab-active' : ''}`} onClick={() => handleTab(tab)} style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
            <span style={{ fontSize: 12 }}>{TAB_ICONS[tab]}</span>[{TAB_LABELS[tab]}]
          </button>
        ))}
      </div>
      <div style={{ padding: '16px 20px 20px' }}>
        {activeTab === 'science' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            {SCIENCE_CONTENT.sections.map((section, i) => (
              <div key={i}>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#f0f0f5', marginBottom: 8, letterSpacing: '0.02em' }}>{section.heading}</div>
                {section.text && <div className="hud-body">{section.text}</div>}
                {section.comparison && (
                  <div className="glass-inner" style={{ padding: 16, display: 'flex', alignItems: 'flex-end', justifyContent: 'center', gap: 24 }}>
                    <div style={{ textAlign: 'center' }}><div style={{ width: section.comparison.sun.size, height: section.comparison.sun.size, borderRadius: '50%', background: 'radial-gradient(circle at 35% 35%, #ffe066, #ff9900)', margin: '0 auto 8px' }} /><div className="hud-label">{section.comparison.sun.label}</div></div>
                    <div style={{ textAlign: 'center' }}><div style={{ width: section.comparison.star.size, height: section.comparison.star.size, borderRadius: '50%', background: 'radial-gradient(circle at 35% 35%, #ffa040, #cc4400)', margin: '0 auto 8px' }} /><div className="hud-label">{section.comparison.star.label}</div><div className="accent-cyan" style={{ fontSize: 10, marginTop: 2 }}>{section.comparison.star.sublabel}</div></div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
        {activeTab === 'mythology' && <div className="hud-body" style={{ opacity: 0.5, fontStyle: 'italic', padding: '20px 0' }}>Митологично съдържание ще бъде заредено от stellarium-mythology.json</div>}
        {activeTab === 'observation' && <div className="hud-body" style={{ opacity: 0.5, fontStyle: 'italic', padding: '20px 0' }}>Данни за наблюдение: видимост, най-добро време, инструменти...</div>}
      </div>
    </div>
  );
}
