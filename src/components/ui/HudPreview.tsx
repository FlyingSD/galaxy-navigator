/**
 * HUD Preview — standalone page to test all UI components together.
 * NOT connected to the app. Import this in main.tsx temporarily to preview:
 *
 *   import { HudPreview } from './components/ui/HudPreview';
 *   createRoot(document.getElementById('root')!).render(<HudPreview />);
 */
import { useCallback, useEffect } from 'react';
import './glass.css';
import { StellarAtlas } from './StellarAtlas';
import { LocationBreadcrumb } from './LocationBreadcrumb';
import { StellarCodex } from './StellarCodex';
import { StellarProfile } from './StellarProfile';
import { ScaleIndicator } from './ScaleIndicator';
import { OrbitalSimSpeed } from './OrbitalSimSpeed';
import { EduQuiz, type QuizQuestion } from './EduQuiz';
import { useEngagementStore } from '../../stores/useEngagementStore';

// Demo quiz question — in production the generator builds these from engagement data
const DEMO_QUESTION: QuizQuestion = {
  sourceObject: 'alpha-cas',
  sourceType: 'star',
  context: 'Класификацията на Шедар е K0 IIIa.',
  question: "Какво означава 'III' за класа на светимост?",
  options: [
    { label: 'A', text: 'Главна последователност' },
    { label: 'B', text: 'Ярък гигант' },
    { label: 'C', text: 'Гигант' },
    { label: 'D', text: 'Субгигант' },
  ],
  correctIndex: 2,
  explanation: 'III означава "Гигант" по системата за класификация на Йеркис (Morgan–Keenan).',
};

export function HudPreview() {
  // Simulate engagement data so the quiz notification appears
  useEffect(() => {
    const store = useEngagementStore.getState();
    // Fake 3 engaged objects
    store.startViewing('alpha-cas', 'star', 'Шедар');
    store.recordInfoRead('alpha-cas');
    store.startViewing('beta-cas', 'star', 'Каф');
    store.recordInfoRead('beta-cas');
    store.startViewing('jupiter', 'planet', 'Юпитер');
    store.recordInfoRead('jupiter');
  }, []);

  const handleGenerateQuestion = useCallback((): QuizQuestion | null => {
    return DEMO_QUESTION;
  }, []);

  return (
    <div
      style={{
        width: '100vw',
        height: '100vh',
        background: 'radial-gradient(ellipse at 40% 50%, #0c1025 0%, #020308 70%)',
        overflow: 'hidden',
        position: 'relative',
        fontFamily: "'Inter', 'Segoe UI', system-ui, sans-serif",
        color: '#e8e8ed',
      }}
    >
      {/* Fake starfield background dots */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          backgroundImage:
            'radial-gradient(1px 1px at 20% 30%, rgba(255,255,255,0.15), transparent), ' +
            'radial-gradient(1px 1px at 60% 20%, rgba(255,255,255,0.1), transparent), ' +
            'radial-gradient(1px 1px at 80% 60%, rgba(255,255,255,0.12), transparent), ' +
            'radial-gradient(1px 1px at 40% 80%, rgba(255,255,255,0.08), transparent), ' +
            'radial-gradient(2px 2px at 15% 70%, rgba(255,200,100,0.15), transparent)',
          pointerEvents: 'none',
        }}
      />

      {/* LEFT: Stellar Atlas */}
      <div style={{ position: 'absolute', top: 24, left: 24, zIndex: 10 }}>
        <StellarAtlas />
      </div>

      {/* TOP-LEFT: Location Breadcrumb */}
      <div style={{ position: 'absolute', top: 24, left: 420, zIndex: 10 }}>
        <LocationBreadcrumb />
      </div>

      {/* TOP-RIGHT: Stellar Codex */}
      <div style={{ position: 'absolute', top: 24, right: 60, zIndex: 10 }}>
        <StellarCodex />
      </div>

      {/* RIGHT: Scale Indicator */}
      <div style={{ position: 'absolute', top: 24, right: 16, zIndex: 10 }}>
        <ScaleIndicator />
      </div>

      {/* RIGHT-MID: Stellar Profile (alt layout, hidden by default) */}
      <div style={{ position: 'absolute', top: 200, right: 60, zIndex: 10, display: 'none' }}>
        <StellarProfile />
      </div>

      {/* BOTTOM: Orbital Sim Speed */}
      <div style={{ position: 'absolute', bottom: 24, left: '50%', transform: 'translateX(-50%)', zIndex: 10 }}>
        <OrbitalSimSpeed />
      </div>

      {/* BOTTOM-RIGHT: Edu Quiz (engagement-driven) */}
      <div style={{ position: 'absolute', bottom: 24, right: 24, zIndex: 10 }}>
        <EduQuiz onGenerateQuestion={handleGenerateQuestion} />
      </div>

      {/* CENTER: Fake star glow */}
      <div
        style={{
          position: 'absolute',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          width: 300,
          height: 300,
          borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(255,160,60,0.3) 0%, rgba(255,100,20,0.1) 40%, transparent 70%)',
          filter: 'blur(20px)',
          pointerEvents: 'none',
        }}
      />
    </div>
  );
}
