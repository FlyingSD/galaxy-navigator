import { useAppStore } from '../../stores/useAppStore';
import { useMinimapStore } from '../../stores/useMinimapStore';

/**
 * ESC Indicator — shows what ESC will do right now.
 * Matches the ESC priority hierarchy in CameraController.tsx:
 *   1. Preview open → dismiss preview
 *   2. Flight active → stop flight
 *   3. Planet selected → deselect
 *   4. Codex open → close codex
 *   5. Non-galaxy scene → back to galaxy
 *   6. Nothing → hidden
 */

interface EscState {
  text: string;
  urgent: boolean;
}

function useEscState(): EscState | null {
  const flyTarget = useAppStore((s) => s.flyTarget);
  const previewTarget = useAppStore((s) => s.previewTarget);
  const selectedPlanet = useAppStore((s) => s.selectedPlanet);
  const selectedExoplanet = useAppStore((s) => s.selectedExoplanet);
  const activeScene = useAppStore((s) => s.activeScene);
  const cameraTarget = useAppStore((s) => s.cameraTarget);
  const focusedConstellation = useAppStore((s) => s.focusedConstellation);
  const minimapVisible = useMinimapStore((s) => s.visible);
  const drillLevel = useMinimapStore((s) => s.drillLevel);
  // Priority order (matches CameraController ESC handler)
  if (minimapVisible && drillLevel !== 'overview') return { text: 'Затвори списък', urgent: false };
  if (minimapVisible) return { text: 'Затвори карта', urgent: false };
  if (previewTarget) return { text: 'Затвори preview', urgent: false };
  if (flyTarget) return { text: 'Спри полета', urgent: true };
  if (selectedPlanet || selectedExoplanet || cameraTarget) return { text: 'Деселектирай', urgent: false };
  if (focusedConstellation) return { text: 'Деселектирай съзвездие', urgent: false };
  if (activeScene.type === 'star-detail') return { text: 'Назад към Млечен път', urgent: false };
  if (activeScene.type === 'constellation-detail') return { text: 'Назад към Млечен път', urgent: false };
  if (activeScene.type === 'spacecraft-detail') return { text: 'Назад към система', urgent: false };
  return null;
}

export function EscIndicator() {
  const state = useEscState();

  if (!state) return null;

  return (
    <div
      style={{
        position: 'fixed',
        top: 14,
        right: 20,
        zIndex: 100,
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        pointerEvents: 'none',
        animation: state.urgent ? 'neon-pulse 2s ease-in-out infinite' : undefined,
      }}
    >
      <kbd
        style={{
          padding: '3px 7px',
          fontSize: 10,
          fontWeight: 600,
          fontFamily: "'JetBrains Mono', monospace",
          color: state.urgent ? '#e06055' : 'rgba(255,255,255,0.5)',
          background: state.urgent ? 'rgba(224,96,85,0.08)' : 'rgba(255,255,255,0.04)',
          border: `1px solid ${state.urgent ? 'rgba(224,96,85,0.2)' : 'rgba(255,255,255,0.08)'}`,
          borderRadius: 3,
          letterSpacing: '0.04em',
        }}
      >
        ESC
      </kbd>
      <span
        style={{
          fontSize: 11,
          fontWeight: 500,
          letterSpacing: '0.04em',
          fontFamily: "'JetBrains Mono', monospace",
          color: state.urgent ? '#e06055' : 'rgba(255,255,255,0.45)',
          textShadow: state.urgent ? '0 0 8px rgba(224,96,85,0.3)' : 'none',
          transition: 'color 0.3s, text-shadow 0.3s',
        }}
      >
        {state.text}
      </span>
    </div>
  );
}
