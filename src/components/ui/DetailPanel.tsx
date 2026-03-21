import { usePanelStore } from '../../stores/usePanelStore';
import { StellarCodex } from './StellarCodex';
import { RotatingCloseButton } from './HudAnimations';

export function DetailPanel() {
  const selectedObject = usePanelStore((s) => s.selectedObject);
  const codexState = usePanelStore((s) => s.panels.codex);
  if (!selectedObject || codexState === 'hidden') return null;
  const { label, rgb } = selectedObject;
  const accentColor = `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
  const handleClose = () => { usePanelStore.getState().selectObject(null); };

  return (
    <div className="hud-slide-right" style={{ position: 'absolute', top: 0, right: 0, bottom: 0, width: '30vw', minWidth: 340, maxWidth: 560, zIndex: 25, display: 'flex', flexDirection: 'column', overflow: 'hidden', pointerEvents: 'auto', background: 'rgba(255, 255, 255, 0.07)', backdropFilter: 'blur(8px) saturate(1.2)', WebkitBackdropFilter: 'blur(8px) saturate(1.2)', border: '0.5px solid rgba(255, 255, 255, 0.06)', borderRadius: 3, color: '#e0e0e0', boxShadow: 'inset 0 0 30px rgba(0,0,0,0.15), 0 0 40px rgba(0,0,0,0.3), 0 8px 32px rgba(0,0,0,0.2)' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 20px 12px', flexShrink: 0, borderBottom: '1px solid rgba(255, 255, 255, 0.06)' }}>
        <div>
          <div style={{ fontSize: 10, fontWeight: 500, letterSpacing: '0.1em', color: '#666', marginBottom: 4 }}>STELLAR CODEX</div>
          <div style={{ fontSize: 14, fontWeight: 700, letterSpacing: '0.06em', color: accentColor }}>{label}</div>
        </div>
        <RotatingCloseButton onClick={handleClose} size={14} />
      </div>
      <div className="hud-scroll" style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden' }}>
        <StellarCodex title={label} />
      </div>
    </div>
  );
}
