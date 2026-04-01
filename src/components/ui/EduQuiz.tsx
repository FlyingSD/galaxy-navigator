import { useState, useCallback, useEffect, useRef } from 'react';
import { useEngagementStore, type ViewedObjectType } from '../../stores/useEngagementStore';
import { usePanelStore, type SelectedObject } from '../../stores/usePanelStore';

// ─── Type → Codex mapping ──────────────────────────────────────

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

function openCodexForQuestion(q: QuizQuestion): void {
  const panelType = TYPE_TO_PANEL[q.sourceType] ?? 'star';
  const rgb = TYPE_RGB[q.sourceType] ?? [232, 168, 64];
  usePanelStore.getState().selectObject({ label: q.sourceLabel, type: panelType, rgb });
}

// ─── Public types ──────────────────────────────────────────────

export interface QuizOption {
  label: string;
  text: string;
}

export interface QuizQuestion {
  sourceObject: string;
  /** Bulgarian label for Codex routing — must match what selectObject expects */
  sourceLabel: string;
  sourceType: ViewedObjectType;
  context: string;
  question: string;
  options: QuizOption[];
  correctIndex: number;
  explanation: string;
}

interface EduQuizProps {
  onGenerateBatch: (count: number) => QuizQuestion[];
}

/** Auto-dismiss notification after this time (ms) */
const AUTO_DISMISS_MS = 25_000;

/** How often to check engagement thresholds (ms) */
const CHECK_INTERVAL_MS = 10_000;

/** Questions per batch */
const BATCH_SIZE = 4;

// Visual states: hidden → notification → expanded → minimized
type QuizVisual = 'hidden' | 'notification' | 'expanding' | 'expanded' | 'minimized';

// ─── Component ─────────────────────────────────────────────────

export function EduQuiz({ onGenerateBatch }: EduQuizProps) {
  const notificationVisible = useEngagementStore((s) => s.notificationVisible);
  const quizActive = useEngagementStore((s) => s.quizActive);
  const [visual, setVisual] = useState<QuizVisual>('hidden');
  const [question, setQuestion] = useState<QuizQuestion | null>(null);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [answered, setAnswered] = useState(false);
  const [showResult, setShowResult] = useState(false);
  const [sessionCorrect, setSessionCorrect] = useState(0);
  const [sessionTotal, setSessionTotal] = useState(0);
  // Batch state
  const [batch, setBatch] = useState<QuizQuestion[]>([]);
  const [batchIndex, setBatchIndex] = useState(0);
  const dismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ─── Compute effective visual: store state + local minimized ──
  // Don't track visual for notification/hidden — derive from store
  // Only local state: 'minimized', 'expanding', 'expanded'
  const effectiveVisual: QuizVisual = (() => {
    // Local states take priority
    if (visual === 'minimized' || visual === 'expanding' || visual === 'expanded') return visual;
    // Store-driven states
    if (notificationVisible && !quizActive) return 'notification';
    return 'hidden';
  })();

  // ─── Periodic engagement check ───────────────────────────────
  useEffect(() => {
    const check = () => {
      const store = useEngagementStore.getState();
      if (store.shouldShowNotification()) {
        store.showNotification();
      }
    };
    check();
    const id = setInterval(check, CHECK_INTERVAL_MS);
    return () => clearInterval(id);
  }, []);

  // ─── Auto-dismiss notification ───────────────────────────────
  useEffect(() => {
    if (effectiveVisual !== 'notification') {
      if (dismissTimerRef.current) {
        clearTimeout(dismissTimerRef.current);
        dismissTimerRef.current = null;
      }
      return;
    }
    dismissTimerRef.current = setTimeout(() => {
      useEngagementStore.getState().dismissNotification();
    }, AUTO_DISMISS_MS);
    return () => {
      if (dismissTimerRef.current) clearTimeout(dismissTimerRef.current);
    };
  }, [effectiveVisual]);

  // ─── Accept: generate batch → show first question ──────────────
  const handleAccept = useCallback(() => {
    const questions = onGenerateBatch(BATCH_SIZE);
    if (questions.length === 0) return;
    setBatch(questions);
    setBatchIndex(0);
    setQuestion(questions[0]);
    setSelectedIndex(null);
    setAnswered(false);
    setSessionCorrect(0);
    setSessionTotal(0);
    useEngagementStore.getState().acceptQuiz();
    openCodexForQuestion(questions[0]);
    setVisual('expanding');
    setTimeout(() => setVisual('expanded'), 50);
  }, [onGenerateBatch]);

  // ─── Answer ──────────────────────────────────────────────────
  const handleAnswer = useCallback(
    (index: number) => {
      if (answered || !question) return;
      setSelectedIndex(index);
      setAnswered(true);
      const correct = index === question.correctIndex;
      setSessionTotal(t => t + 1);
      if (correct) setSessionCorrect(c => c + 1);
      useEngagementStore.getState().recordQuizAnswer(
        question.sourceObject, question.sourceType, correct,
      );
    },
    [answered, question],
  );

  // ─── Close (dismiss completely) ──────────────────────────────
  const handleClose = useCallback(() => {
    setQuestion(null);
    setBatch([]);
    setBatchIndex(0);
    setAnswered(false);
    setSelectedIndex(null);
    setShowResult(false);
    setSessionCorrect(0);
    setSessionTotal(0);
    useEngagementStore.getState().closeQuiz();
    setVisual('hidden');
  }, []);

  // ─── Minimize → small indicator under codex ──────────────────
  const handleMinimize = useCallback(() => {
    setVisual('minimized');
  }, []);

  // ─── Restore from minimized ──────────────────────────────────
  const handleRestore = useCallback(() => {
    if (question) {
      setVisual('expanded');
      openCodexForQuestion(question);
    } else {
      // Re-generate batch if none exists
      const questions = onGenerateBatch(BATCH_SIZE);
      if (questions.length > 0) {
        setBatch(questions);
        setBatchIndex(0);
        setQuestion(questions[0]);
        setSelectedIndex(null);
        setAnswered(false);
        openCodexForQuestion(questions[0]);
        setVisual('expanding');
        setTimeout(() => setVisual('expanded'), 50);
      }
    }
  }, [question, onGenerateBatch]);

  // ─── Next question in batch (or show result) ───────────────
  const handleNext = useCallback(() => {
    const nextIdx = batchIndex + 1;
    if (nextIdx < batch.length) {
      setBatchIndex(nextIdx);
      const q = batch[nextIdx];
      setQuestion(q);
      setSelectedIndex(null);
      setAnswered(false);
      openCodexForQuestion(q);
    } else {
      setShowResult(true);
    }
  }, [batch, batchIndex]);

  // ─── Dismiss notification ────────────────────────────────────
  const handleDismissNotification = useCallback(() => {
    useEngagementStore.getState().dismissNotification();
    setVisual('hidden');
  }, []);

  // ═══ RENDER: Nothing ═════════════════════════════════════════
  if (effectiveVisual === 'hidden') return null;

  // ═══ RENDER: Minimized — matches Codex minimized style ═══════
  if (effectiveVisual === 'minimized') {
    const qr = 255; const qg = 190; const qb = 60; // quiz accent: amber
    return (
      <div
        data-ui-panel="quiz"
        onClick={handleRestore}
        style={{
          position: 'absolute',
          top: 'calc(50% + 30px)',
          right: 0,
          transform: 'translateY(-50%)',
          zIndex: 24, pointerEvents: 'auto', cursor: 'pointer',
          display: 'flex', alignItems: 'center', gap: 8,
          padding: '10px 14px 10px 16px',
          borderRadius: '8px 0 0 8px',
          background: 'rgba(6,10,18,0.9)',
          border: `1px solid rgba(${qr},${qg},${qb},0.25)`,
          borderRight: 'none',
          boxShadow: `0 0 16px rgba(${qr},${qg},${qb},0.15)`,
          backdropFilter: 'blur(12px)',
          transition: 'all 0.3s cubic-bezier(0.16, 1, 0.3, 1)',
        }}
        onMouseEnter={(e) => { e.currentTarget.style.borderColor = `rgba(${qr},${qg},${qb},0.5)`; }}
        onMouseLeave={(e) => { e.currentTarget.style.borderColor = `rgba(${qr},${qg},${qb},0.25)`; }}
      >
        <div style={{
          width: 3, height: 28, borderRadius: 2,
          background: `rgb(${qr},${qg},${qb})`,
          boxShadow: `0 0 8px rgba(${qr},${qg},${qb},0.4)`,
          animation: 'quiz-pulse 3s ease-in-out infinite',
        }} />
        <div>
          <div style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.1em', color: 'rgba(255,255,255,0.4)', fontFamily: "'JetBrains Mono', monospace" }}>QUIZ</div>
          <div style={{ fontSize: 12, fontWeight: 700, color: `rgb(${qr},${qg},${qb})`, fontFamily: "'Outfit', system-ui, sans-serif", whiteSpace: 'nowrap' }}>
            {question ? 'Въпрос чака' : 'Отвори'}
          </div>
        </div>
        <button
          onClick={(e) => { e.stopPropagation(); handleClose(); }}
          style={{
            marginLeft: 4, background: 'none', border: 'none',
            color: 'rgba(255,255,255,0.2)', fontSize: 12, cursor: 'pointer',
            padding: '0 2px',
          }}
          title="Затвори quiz"
        >
          ✕
        </button>
      </div>
    );
  }

  // ═══ RENDER: Notification — slide-in pill from right ═════════
  if (effectiveVisual === 'notification') {
    return (
      <div
        data-ui-panel="quiz"
        className="quiz-notification"
        style={{
          position: 'fixed',
          right: 8,
          bottom: 80,
          zIndex: 50,
          pointerEvents: 'auto',
          animation: 'quiz-slide-in 0.6s cubic-bezier(0.16, 1, 0.3, 1) forwards',
        }}
      >
        <div
          className="glass"
          style={{
            padding: '10px 14px', maxWidth: 240,
            border: '1px solid rgba(255,190,60,0.15)',
            borderRadius: 8,
            cursor: 'pointer',
          }}
          onClick={handleAccept}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
            <span style={{
              fontSize: 14, color: 'rgba(255,190,60,0.9)',
              animation: 'quiz-pulse 2s ease-in-out infinite',
            }}>
              ◈
            </span>
            <span style={{
              fontSize: 11, fontWeight: 600, letterSpacing: '0.08em',
              color: 'rgba(255,190,60,0.85)',
              fontFamily: "'Outfit', system-ui, sans-serif",
            }}>
              ВХОДЯЩ СИГНАЛ
            </span>
            <button
              onClick={(e) => { e.stopPropagation(); handleDismissNotification(); }}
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
            fontSize: 11, color: 'rgba(255,255,255,0.5)', lineHeight: 1.5,
            fontFamily: "'Outfit', system-ui, sans-serif",
          }}>
            Готово е предизвикателство на базата на откритията ти
          </div>
        </div>
      </div>
    );
  }

  // ═══ RENDER: Result screen — session complete ═════════════════
  if (showResult) {
    const pct = sessionTotal > 0 ? Math.round((sessionCorrect / sessionTotal) * 100) : 0;
    const message = pct === 100 ? 'Перфектен навигатор!'
      : pct >= 80 ? 'Отличен резултат, капитане!'
      : pct >= 60 ? 'Добра работа, продължавай!'
      : pct >= 40 ? 'Добро начало, изследвай повече!'
      : 'Не се отказвай, космосът чака!';

    return (
      <div
        data-ui-panel="quiz"
        className="glass glass-glow"
        style={{
          position: 'fixed', top: '50%', left: '50%',
          transform: 'translate(-50%, -50%)',
          width: 340, padding: '28px 32px', zIndex: 26,
          pointerEvents: 'auto', textAlign: 'center',
          border: '1px solid rgba(255,190,60,0.15)',
          borderRadius: 12,
        }}
      >
        <div style={{ fontSize: 32, marginBottom: 12 }}>
          {pct >= 80 ? '✦' : pct >= 40 ? '◈' : '○'}
        </div>
        <div style={{
          fontSize: 16, fontWeight: 600, color: 'rgba(255,190,60,0.9)',
          marginBottom: 8, fontFamily: "'Outfit', system-ui, sans-serif",
        }}>
          {message}
        </div>
        <div style={{
          fontSize: 28, fontWeight: 700, color: '#f0f2f8',
          marginBottom: 4, fontFamily: "'Outfit', system-ui, sans-serif",
        }}>
          {sessionCorrect}/{sessionTotal}
        </div>
        <div style={{
          fontSize: 12, color: 'rgba(255,255,255,0.4)',
          marginBottom: 20, fontFamily: "'Outfit', system-ui, sans-serif",
        }}>
          правилни отговора
        </div>
        <button
          onClick={handleClose}
          style={{
            padding: '10px 28px', fontSize: 12, fontWeight: 600,
            letterSpacing: '0.06em',
            background: 'rgba(255,190,60,0.08)',
            border: '1px solid rgba(255,190,60,0.2)',
            borderRadius: 8, color: 'rgba(255,190,60,0.85)',
            cursor: 'pointer', fontFamily: "'Outfit', system-ui, sans-serif",
          }}
        >
          ЗАТВОРИ
        </button>
      </div>
    );
  }

  // ═══ RENDER: Expanding + Expanded — quiz panel ════════════════
  if (!question) return null;

  const isExpanding = effectiveVisual === 'expanding';

  return (
      <div
        data-ui-panel="quiz"
        className="glass glass-glow"
        style={{
          position: 'fixed',
          top: '50%', left: '50%',
          transform: isExpanding
            ? 'translate(-50%, -50%) scale(0.01)'
            : 'translate(-50%, -50%) scale(1)',
          width: 380, maxWidth: '90vw',
          maxHeight: '80vh', overflowY: 'auto',
          padding: '20px 24px',
          zIndex: 26,
          pointerEvents: 'auto',
          transformOrigin: 'center center',
          opacity: isExpanding ? 0 : 1,
          transition: 'transform 0.5s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.3s ease',
          border: '1px solid rgba(255,190,60,0.12)',
          borderRadius: 12,
        }}
      >
        {/* Header */}
        <div style={{
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          marginBottom: 14, paddingBottom: 10,
          borderBottom: '1px solid rgba(255,255,255,0.06)',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 16, color: 'rgba(255,190,60,0.9)' }}>◈</span>
            <span style={{
              fontSize: 12, fontWeight: 600, letterSpacing: '0.08em',
              color: 'rgba(255,190,60,0.85)',
              fontFamily: "'Outfit', system-ui, sans-serif",
            }}>
              КОМУНИКАЦИОНЕН КАНАЛ
            </span>
          </div>
          <div style={{ display: 'flex', gap: 4 }}>
            <button
              onClick={handleMinimize}
              title="Минимизирай"
              style={{
                background: 'none', border: '1px solid rgba(255,255,255,0.08)',
                borderRadius: 4, width: 24, height: 24,
                color: 'rgba(255,255,255,0.35)', cursor: 'pointer',
                fontSize: 11, display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}
            >
              ─
            </button>
            <button
              onClick={handleClose}
              title="Затвори"
              style={{
                background: 'none', border: '1px solid rgba(255,255,255,0.08)',
                borderRadius: 4, width: 24, height: 24,
                color: 'rgba(255,255,255,0.35)', cursor: 'pointer',
                fontSize: 12, display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}
            >
              ✕
            </button>
          </div>
        </div>

        {/* Progress indicator */}
        {batch.length > 1 && (
          <div style={{
            fontSize: 11, color: 'rgba(255,190,60,0.6)', marginBottom: 8,
            fontFamily: "'JetBrains Mono', monospace", letterSpacing: '0.05em',
          }}>
            ВЪПРОС {batchIndex + 1} / {batch.length}
          </div>
        )}

        {/* Context */}
        <div style={{
          fontSize: 12, color: 'rgba(255,255,255,0.45)', lineHeight: 1.6,
          marginBottom: 10, fontStyle: 'italic',
          fontFamily: "'Outfit', system-ui, sans-serif",
        }}>
          {question.context}
        </div>

        {/* Question */}
        <div style={{
          fontSize: 14, fontWeight: 500, color: 'rgba(255,255,255,0.85)',
          lineHeight: 1.6, marginBottom: 16,
          fontFamily: "'Outfit', system-ui, sans-serif",
        }}>
          {question.question}
        </div>

        {/* Hint */}
        {!answered && (
          <div style={{
            fontSize: 11, color: 'rgba(255,190,60,0.5)', fontStyle: 'italic',
            marginBottom: 12, fontFamily: "'Outfit', system-ui, sans-serif",
          }}>
            Потърси в Кодекса
          </div>
        )}

        {/* Options */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {question.options.map((opt, i) => {
            const isSelected = selectedIndex === i;
            const isCorrect = i === question.correctIndex;

            let bg = 'rgba(255,255,255,0.03)';
            let border = 'rgba(255,255,255,0.06)';
            let textColor = 'rgba(255,255,255,0.7)';

            if (answered && isCorrect) {
              bg = 'rgba(80,220,140,0.1)';
              border = 'rgba(80,220,140,0.3)';
              textColor = 'rgba(80,220,140,0.95)';
            } else if (answered && isSelected && !isCorrect) {
              bg = 'rgba(255,100,100,0.1)';
              border = 'rgba(255,100,100,0.3)';
              textColor = 'rgba(255,100,100,0.95)';
            }

            return (
              <button
                key={opt.label}
                onClick={() => handleAnswer(i)}
                style={{
                  display: 'flex', alignItems: 'center', gap: 12,
                  padding: '10px 14px', background: bg,
                  border: `1px solid ${border}`, borderRadius: 6,
                  color: textColor, fontSize: 13,
                  cursor: !answered ? 'pointer' : 'default',
                  transition: 'all 0.2s', textAlign: 'left',
                  fontFamily: "'Outfit', system-ui, sans-serif",
                }}
              >
                <span style={{
                  fontWeight: 700, fontSize: 12, opacity: 0.4,
                  width: 18, flexShrink: 0,
                }}>
                  {opt.label}
                </span>
                {opt.text}
              </button>
            );
          })}
        </div>

        {/* Result + explanation */}
        {answered && (
          <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid rgba(255,255,255,0.06)' }}>
            <div style={{
              fontSize: 12, fontWeight: 600, marginBottom: 8,
              color: selectedIndex === question.correctIndex
                ? 'rgba(80,220,140,0.9)' : 'rgba(255,100,100,0.9)',
              fontFamily: "'Outfit', system-ui, sans-serif",
            }}>
              {selectedIndex === question.correctIndex ? '✓ Правилно!' : '✗ Грешен отговор'}
            </div>

            <div style={{
              fontSize: 12, color: 'rgba(255,255,255,0.5)', lineHeight: 1.6,
              marginBottom: 14,
              fontFamily: "'Outfit', system-ui, sans-serif",
            }}>
              {question.explanation}
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              <button
                onClick={handleNext}
                style={{
                  flex: 1, padding: '8px 14px', fontSize: 11,
                  fontWeight: 600, letterSpacing: '0.06em',
                  background: 'rgba(255,190,60,0.08)',
                  border: '1px solid rgba(255,190,60,0.2)',
                  borderRadius: 6, color: 'rgba(255,190,60,0.85)',
                  cursor: 'pointer', fontFamily: "'Outfit', system-ui, sans-serif",
                  transition: 'all 0.2s',
                }}
              >
                СЛЕДВАЩ ВЪПРОС
              </button>
              <button
                onClick={handleClose}
                style={{
                  flex: 1, padding: '8px 14px', fontSize: 11,
                  fontWeight: 600, letterSpacing: '0.06em',
                  background: 'rgba(255,255,255,0.03)',
                  border: '1px solid rgba(255,255,255,0.08)',
                  borderRadius: 6, color: 'rgba(255,255,255,0.4)',
                  cursor: 'pointer', fontFamily: "'Outfit', system-ui, sans-serif",
                  transition: 'all 0.2s',
                }}
              >
                ЗАТВОРИ
              </button>
            </div>
          </div>
        )}
      </div>
  );
}
