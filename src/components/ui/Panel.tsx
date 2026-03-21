import { useCallback, type ReactNode } from 'react';
import { usePanelStore, PANEL_CONFIG, type PanelId } from '../../stores/usePanelStore';

interface PanelProps {
  id: PanelId;
  children: ReactNode;
  width?: number;
  className?: string;
  noHeader?: boolean;
}

export function Panel({ id, children, width, className = '', noHeader = false }: PanelProps) {
  const panelState = usePanelStore((s) => s.panels[id]);
  const zStack = usePanelStore((s) => s.zStack);
  const config = PANEL_CONFIG[id];
  const zIndex = 20 + zStack.indexOf(id);

  const handleOpen = useCallback(() => usePanelStore.getState().open(id), [id]);
  const handleMinimize = useCallback(() => usePanelStore.getState().minimize(id), [id]);
  const handleClose = useCallback(() => usePanelStore.getState().close(id), [id]);
  const handleMouseDown = useCallback(() => usePanelStore.getState().bringToFront(id), [id]);

  if (panelState === 'hidden') return null;

  const isMinimized = panelState === 'minimized';
  const positionClass = `panel-${config.position}`;
  const stateClass = isMinimized ? 'panel-minimized' : '';

  return (
    <div
      className={`panel-container ${positionClass} ${stateClass}`}
      style={{ zIndex, ...(width && !isMinimized ? { width } : {}) }}
      onMouseDown={handleMouseDown}
    >
      <div className={`glass glass-glow ${className}`}>
        {!noHeader && (
          <div className="panel-header">
            <span className="hud-title" style={{ fontSize: 11, letterSpacing: '0.1em' }} onClick={isMinimized ? handleOpen : undefined}>
              {config.title}
            </span>
            <div style={{ display: 'flex', gap: 2 }}>
              {isMinimized ? (
                <button className="panel-header-btn" onClick={handleOpen} title="Отвори">＋</button>
              ) : (
                <>
                  <button className="panel-header-btn" onClick={handleMinimize} title="Минимизирай">─</button>
                  <button className="panel-header-btn" onClick={handleClose} title="Затвори">✕</button>
                </>
              )}
            </div>
          </div>
        )}
        {!isMinimized && <div>{children}</div>}
      </div>
    </div>
  );
}
