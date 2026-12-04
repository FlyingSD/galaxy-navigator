import { useShallow } from 'zustand/shallow';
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

// Combined selector — single subscription instead of 9 separate ones
const escSelector = (s: ReturnType<typeof useAppStore.getState>) => ({
  flyTarget: s.flyTarget,
  previewTarget: s.previewTarget,
  selectedPlanet: s.selectedPlanet,
  selectedExoplanet: s.selectedExoplanet,
  activeScene: s.activeScene,
  cameraTarget: s.cameraTarget,
  focusedConstellation: s.focusedConstellation,
});

const minimapSelector = (s: ReturnType<typeof useMinimapStore.getState>) => ({
  visible: s.visible,
  drillDepth: s.drillPath.length,
});

function useEscState(): EscState | null {
  const { flyTarget, previewTarget, selectedPlanet, selectedExoplanet,
    activeScene, cameraTarget, focusedConstellation } = useAppStore(useShallow(escSelector));
  const { visible: minimapVisible, drillDepth } = useMinimapStore(useShallow(minimapSelector));

  // Priority order (matches CameraController ESC handler)
  if (minimapVisible && drillDepth > 1) return { text: 'Назад', urgent: false };
  if (minimapVisible) return { text: 'Затвори карта', urgent: false };
  if (previewTarget) return { text: 'Затвори preview', urgent: false };
  if (flyTarget) return { text: 'Спри полета', urgent: true };
  if (selectedPlanet || selectedExoplanet || cameraTarget) return { text: 'Деселектирай', urgent: false };
  if (focusedConstellation) return { text: 'Деселектирай съзвездие', urgent: false };
  if (activeScene.type === 'star-detail') return { text: 'Назад към Слънчева система', urgent: false };
  if (activeScene.type === 'constellation-detail') return { text: 'Назад към Слънчева система', urgent: false };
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
        top: 4,
        right: 20,
        zIndex: 200,
        display: 'flex',
        alignItems: 'center',
        gap: 5,
        pointerEvents: 'none',
        animation: state.urgent ? 'neon-pulse 2s ease-in-out infinite' : undefined,
      }}
    >
      <kbd
        style={{
          padding: '2px 5px',
          fontSize: 9,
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
          fontSize: 9,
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
