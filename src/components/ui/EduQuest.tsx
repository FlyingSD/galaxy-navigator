import { useState, useEffect, useCallback, useRef } from 'react';
import { useQuestStore, QUEST_CHECK_INTERVAL, QUEST_AUTO_DISMISS } from '../../stores/useQuestStore';
import { usePanelStore, type SelectedObject } from '../../stores/usePanelStore';
import type { ViewedObjectType } from '../../stores/useEngagementStore';

// ─── Type → Codex mapping (same as EduQuiz) ────────────────────

const TYPE_RGB: Record<string, [number, number, number]> = {
  planet: [62, 218, 224],
  star: [232, 168, 64],
  system: [232, 168, 64],
  constellation: [232, 168, 64],
  moon: [62, 218, 224],
  nebula: [224, 96, 85],
};

const TYPE_TO_PANEL: Record<string, SelectedObject['type']> = {
  planet: 'planet',
  star: 'star',
  system: 'star',
  constellation: 'constellation',
  moon: 'moon',
  nebula: 'dso',
};

function openCodexForTarget(_id: string, type: ViewedObjectType, nameBg: string): void {
  const panelType = TYPE_TO_PANEL[type] ?? 'star';
  const rgb = TYPE_RGB[type] ?? [60, 220, 255];
  usePanelStore.getState().selectObject({ label: nameBg, type: panelType, rgb });
}

// ─── Accent colors — cyan to distinguish from quiz (amber) ─────

const CR = 60, CG = 220, CB = 255;

// Visual states
type QuestVisual = 'hidden' | 'notification' | 'active' | 'completing' | 'complete';

// ─── Component ──────────────────────────────────────────────────

export function EduQuest() {
  const activeQuest = useQuestStore((s) => s.activeQuest);
  const notificationVisible = useQuestStore((s) => s.questNotificationVisible);
  const completedCount = useQuestStore((s) => s.completedCount);

  const [visual, setVisual] = useState<QuestVisual>('hidden');
  const [completedTitle, setCompletedTitle] = useState('');
  const dismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const completionCheckRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // ─── Derive effective visual ──────────────────────────────
  const effectiveVisual: QuestVisual = (() => {
    if (visual === 'completing' || visual === 'complete') return visual;
    if (visual === 'active' && activeQuest) return 'active';
    if (notificationVisible && activeQuest) return 'notification';
    return 'hidden';
  })();

  // ─── Periodic check: should we show a quest? ──────────────
  useEffect(() => {
    const check = () => {
      const store = useQuestStore.getState();
      if (store.shouldShowQuest()) {
        store.showQuestNotification();
      }
    };
    check();
    const id = setInterval(check, QUEST_CHECK_INTERVAL);
    return () => clearInterval(id);
  }, []);

  // ─── Auto-dismiss notification ────────────────────────────
  useEffect(() => {
    if (effectiveVisual !== 'notification') {
      if (dismissTimerRef.current) {
        clearTimeout(dismissTimerRef.current);
        dismissTimerRef.current = null;
      }
      return;
    }
    dismissTimerRef.current = setTimeout(() => {
      // Don't dismiss — minimize to active tracker instead
      setVisual('active');
      useQuestStore.setState({ questNotificationVisible: false });
    }, QUEST_AUTO_DISMISS);
    return () => {
      if (dismissTimerRef.current) clearTimeout(dismissTimerRef.current);
    };
  }, [effectiveVisual]);

  // ─── Poll for quest completion (when active) ──────────────
  useEffect(() => {
    if (effectiveVisual !== 'active' && effectiveVisual !== 'notification') {
      if (completionCheckRef.current) {
        clearInterval(completionCheckRef.current);
        completionCheckRef.current = null;
      }
      return;
    }
    const poll = () => {
      const completed = useQuestStore.getState().checkQuestCompletion();
      if (completed) {
        setCompletedTitle(activeQuest?.target.nameBg ?? '');
        setVisual('completing');
        setTimeout(() => setVisual('complete'), 50);
        setTimeout(() => setVisual('hidden'), 3500);
      }
    };
    completionCheckRef.current = setInterval(poll, 2000);
    return () => {
      if (completionCheckRef.current) clearInterval(completionCheckRef.current);
    };
  }, [effectiveVisual, activeQuest]);

  // ─── Accept notification → active tracker ─────────────────
  const handleAccept = useCallback(() => {
    if (!activeQuest) return;
    setVisual('active');
    useQuestStore.setState({ questNotificationVisible: false });
    openCodexForTarget(activeQuest.target.id, activeQuest.target.type, activeQuest.target.nameBg);
  }, [activeQuest]);

  // ─── Dismiss notification ─────────────────────────────────
  const handleDismiss = useCallback(() => {
    useQuestStore.getState().dismissQuest();
    setVisual('hidden');
  }, []);

  // ─── Click active tracker → open Codex ────────────────────
  const handleTrackerClick = useCallback(() => {
    if (!activeQuest) return;
    openCodexForTarget(activeQuest.target.id, activeQuest.target.type, activeQuest.target.nameBg);
  }, [activeQuest]);

  // ═══ RENDER: Nothing ══════════════════════════════════════
  if (effectiveVisual === 'hidden') return null;

  // ═══ RENDER: Completion toast — center, fades out ═════════
  if (effectiveVisual === 'completing' || effectiveVisual === 'complete') {
    return (
      <div
        data-ui-panel="quest"
        style={{
          position: 'fixed',
          bottom: 120,
          left: '50%',
          transform: effectiveVisual === 'completing'
            ? 'translateX(-50%) scale(0.8)'
            : 'translateX(-50%) scale(1)',
          zIndex: 50,
          pointerEvents: 'none',
          opacity: effectiveVisual === 'completing' ? 0 : 1,
          transition: 'all 0.5s cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      >
        <div
          className="glass"
          style={{
            padding: '14px 28px',
            border: `1px solid rgba(${CR},${CG},${CB},0.25)`,
            borderRadius: 10,
            textAlign: 'center',
            boxShadow: `0 0 30px rgba(${CR},${CG},${CB},0.15)`,
          }}
        >
          <div style={{
            fontSize: 18, marginBottom: 4,
            color: `rgba(${CR},${CG},${CB},0.9)`,
          }}>
            ✦
          </div>
          <div style={{
            fontSize: 13, fontWeight: 600,
            color: `rgba(${CR},${CG},${CB},0.9)`,
            fontFamily: "'Outfit', system-ui, sans-serif",
            marginBottom: 2,
          }}>
            Мисия завършена!
          </div>
          <div style={{
            fontSize: 11, color: 'rgba(255,255,255,0.5)',
            fontFamily: "'Outfit', system-ui, sans-serif",
          }}>
            {completedTitle} — Завършени: {completedCount}
          </div>
        </div>
      </div>
    );
  }

  // ═══ RENDER: Active tracker — top-right, small ════════════
  if (effectiveVisual === 'active' && activeQuest) {
    return (
      <div
        data-ui-panel="quest"
        onClick={handleTrackerClick}
        style={{
          position: 'fixed',
          top: 60,
          right: 12,
          zIndex: 24,
          pointerEvents: 'auto',
          cursor: 'pointer',
          animation: 'quest-fade-in 0.4s ease-out forwards',
        }}
      >
        <div
          className="glass"
          style={{
            padding: '8px 14px',
            border: `1px solid rgba(${CR},${CG},${CB},0.15)`,
            borderRadius: 8,
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            maxWidth: 220,
            transition: 'border-color 0.2s',
          }}
          onMouseEnter={(e) => { e.currentTarget.style.borderColor = `rgba(${CR},${CG},${CB},0.35)`; }}
          onMouseLeave={(e) => { e.currentTarget.style.borderColor = `rgba(${CR},${CG},${CB},0.15)`; }}
        >
          <div style={{
            width: 3, height: 24, borderRadius: 2,
            background: `rgb(${CR},${CG},${CB})`,
            boxShadow: `0 0 6px rgba(${CR},${CG},${CB},0.4)`,
            animation: 'quest-pulse 3s ease-in-out infinite',
            flexShrink: 0,
          }} />
          <div style={{ minWidth: 0 }}>
            <div style={{
              fontSize: 10, fontWeight: 600, letterSpacing: '0.1em',
              color: `rgba(${CR},${CG},${CB},0.6)`,
              fontFamily: "'JetBrains Mono', monospace",
            }}>
              МИСИЯ
            </div>
            <div style={{
              fontSize: 11, fontWeight: 600,
              color: 'rgba(255,255,255,0.7)',
              fontFamily: "'Outfit', system-ui, sans-serif",
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}>
              {activeQuest.target.nameBg}
            </div>
          </div>
          <button
            onClick={(e) => { e.stopPropagation(); handleDismiss(); }}
            style={{
              background: 'none', border: 'none',
              color: 'rgba(255,255,255,0.15)', fontSize: 11,
              cursor: 'pointer', padding: '0 2px', flexShrink: 0,
            }}
            title="Откажи мисия"
          >
            ✕
          </button>
        </div>
      </div>
    );
  }

  // ═══ RENDER: Notification — slide-up from bottom center ═══
  if (effectiveVisual === 'notification' && activeQuest) {
    return (
      <div
        data-ui-panel="quest"
        style={{
          position: 'fixed',
          bottom: 80,
          left: '50%',
          transform: 'translateX(-50%)',
          zIndex: 50,
          pointerEvents: 'auto',
          animation: 'quest-slide-up 0.6s cubic-bezier(0.16, 1, 0.3, 1) forwards',
        }}
      >
        <div
          className="glass"
          style={{
            padding: '12px 18px',
            maxWidth: 320,
            border: `1px solid rgba(${CR},${CG},${CB},0.2)`,
            borderRadius: 10,
            cursor: 'pointer',
            boxShadow: `0 0 20px rgba(${CR},${CG},${CB},0.08)`,
          }}
          onClick={handleAccept}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
            <span style={{
              fontSize: 14,
              color: `rgba(${CR},${CG},${CB},0.9)`,
              animation: 'quest-pulse 2s ease-in-out infinite',
            }}>
              ◈
            </span>
            <span style={{
              fontSize: 11, fontWeight: 600, letterSpacing: '0.08em',
              color: `rgba(${CR},${CG},${CB},0.85)`,
              fontFamily: "'Outfit', system-ui, sans-serif",
            }}>
              НОВА МИСИЯ
            </span>
            <button
              onClick={(e) => { e.stopPropagation(); handleDismiss(); }}
              style={{
                marginLeft: 'auto', background: 'none', border: 'none',
                color: 'rgba(255,255,255,0.2)', fontSize: 12, cursor: 'pointer',
                padding: '0 2px',
              }}
            >
              ✕
            </button>
          </div>
          <div style={{
            fontSize: 13, fontWeight: 500,
            color: 'rgba(255,255,255,0.8)',
            lineHeight: 1.5,
            fontFamily: "'Outfit', system-ui, sans-serif",
            marginBottom: 4,
          }}>
            {activeQuest.title}
          </div>
          <div style={{
            fontSize: 11, color: 'rgba(255,255,255,0.4)',
            fontFamily: "'Outfit', system-ui, sans-serif",
          }}>
            {activeQuest.description}
          </div>
        </div>
      </div>
    );
  }

  return null;
}
