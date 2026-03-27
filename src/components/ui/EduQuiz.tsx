import { useState, useCallback, useEffect, useRef } from 'react';
import { useEngagementStore, type ViewedObjectType } from '../../stores/useEngagementStore';

// ─── Public types ──────────────────────────────────────────────

export interface QuizOption {
  label: string;
  text: string;
}

export interface QuizQuestion {
  sourceObject: string;
  sourceType: ViewedObjectType;
  context: string;
  question: string;
  options: QuizOption[];
  correctIndex: number;
  explanation: string;
}

interface EduQuizProps {
  /** Called when quiz needs a question — the generator produces one from engagement data */
  onGenerateQuestion: () => QuizQuestion | null;
}

/** Auto-dismiss delay for the notification pill (ms) */
const AUTO_DISMISS_MS = 12_000;

/** How often to check if notification should appear (ms) */
const CHECK_INTERVAL_MS = 10_000;

// ─── Component ─────────────────────────────────────────────────

export function EduQuiz({ onGenerateQuestion }: EduQuizProps) {
  const notificationVisible = useEngagementStore((s) => s.notificationVisible);
  const quizActive = useEngagementStore((s) => s.quizActive);

  const [question, setQuestion] = useState<QuizQuestion | null>(null);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [answered, setAnswered] = useState(false);
  const dismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ─── Periodic check: should we show a notification? ────────
  useEffect(() => {
    const check = () => {
      const store = useEngagementStore.getState();
      if (store.shouldShowNotification()) {
        store.showNotification();
      }
    };

    // Check on mount + interval
    check();
    const id = setInterval(check, CHECK_INTERVAL_MS);
    return () => clearInterval(id);
  }, []);

  // ─── Auto-dismiss notification after 12s ───────────────────
  useEffect(() => {
    if (!notificationVisible) {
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
      if (dismissTimerRef.current) {
        clearTimeout(dismissTimerRef.current);
      }
    };
  }, [notificationVisible]);

  // ─── Accept quiz: generate question ────────────────────────
  const handleAccept = useCallback(() => {
    const q = onGenerateQuestion();
    if (q) {
      setQuestion(q);
      setSelectedIndex(null);
      setAnswered(false);
      useEngagementStore.getState().acceptQuiz();
    }
  }, [onGenerateQuestion]);

  // ─── Answer ────────────────────────────────────────────────
  const handleAnswer = useCallback(
    (index: number) => {
      if (answered || !question) return;
      setSelectedIndex(index);
      setAnswered(true);

      const correct = index === question.correctIndex;
      useEngagementStore.getState().recordQuizAnswer(
        question.sourceObject,
        question.sourceType,
        correct,
      );
    },
    [answered, question],
  );

  // ─── Close / Next ──────────────────────────────────────────
  const handleClose = useCallback(() => {
    setQuestion(null);
    setAnswered(false);
    setSelectedIndex(null);
    useEngagementStore.getState().closeQuiz();
  }, []);

  const handleNext = useCallback(() => {
    const q = onGenerateQuestion();
    if (q) {
      setQuestion(q);
      setSelectedIndex(null);
      setAnswered(false);
    } else {
      handleClose();
    }
  }, [onGenerateQuestion, handleClose]);

  // ─── Dismiss notification ──────────────────────────────────
  const handleDismiss = useCallback(() => {
    useEngagementStore.getState().dismissNotification();
  }, []);

  // ═══ RENDER: Nothing ═══════════════════════════════════════
  if (!notificationVisible && !quizActive) return null;

  // ═══ RENDER: Notification pill ═════════════════════════════
  if (notificationVisible && !quizActive) {
    return (
      <div className="glass glass-glow hud-animate-in" style={{ padding: '10px 16px', maxWidth: 280 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ flex: 1 }}>
            <div className="hud-title" style={{ fontSize: 11, marginBottom: 3 }}>
              EDU QUIZ
            </div>
            <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.55)', lineHeight: 1.4 }}>
              Готово е предизвикателство базирано на откритията ти
            </div>
          </div>
          <button
            onClick={handleDismiss}
            style={{
              background: 'none',
              border: 'none',
              color: 'rgba(255,255,255,0.25)',
              fontSize: 14,
              cursor: 'pointer',
              padding: '0 2px',
              flexShrink: 0,
            }}
          >
            ✕
          </button>
        </div>
        <button
          className="fly-to-badge"
          onClick={handleAccept}
          style={{
            width: '100%',
            justifyContent: 'center',
            padding: '7px 12px',
            fontSize: 11,
            marginTop: 8,
            background: 'rgba(255,190,60,0.08)',
            borderColor: 'rgba(255,190,60,0.2)',
            color: 'rgba(255,190,60,0.85)',
          }}
        >
          ПРИЕМИ ПРЕДИЗВИКАТЕЛСТВОТО
        </button>
      </div>
    );
  }

  // ═══ RENDER: Active quiz ═══════════════════════════════════
  if (!question) return null;

  return (
    <div className="glass glass-glow hud-animate-in" style={{ width: 320, padding: '14px 18px' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
        <div className="hud-title" style={{ fontSize: 12 }}>
          EDUCATIONAL CHALLENGE
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className="hud-label" style={{ fontSize: 11 }}>
            {question.sourceType.toUpperCase()}
          </span>
          <button
            onClick={handleClose}
            style={{
              background: 'none',
              border: 'none',
              color: 'rgba(255,255,255,0.25)',
              fontSize: 13,
              cursor: 'pointer',
              padding: '0 2px',
            }}
          >
            ✕
          </button>
        </div>
      </div>

      {/* Question */}
      <div className="hud-body" style={{ marginBottom: 12 }}>
        {question.context} {question.question}
      </div>

      {/* Options */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {question.options.map((opt, i) => {
          const isSelected = selectedIndex === i;
          const isCorrect = i === question.correctIndex;

          let bg = 'rgba(255,255,255,0.04)';
          let border = 'rgba(255,255,255,0.08)';
          let textColor = 'rgba(255,255,255,0.7)';

          if (answered && isCorrect) {
            bg = 'rgba(80,220,140,0.12)';
            border = 'rgba(80,220,140,0.3)';
            textColor = 'rgba(80,220,140,0.95)';
          } else if (answered && isSelected && !isCorrect) {
            bg = 'rgba(255,100,100,0.12)';
            border = 'rgba(255,100,100,0.3)';
            textColor = 'rgba(255,100,100,0.95)';
          }

          return (
            <button
              key={opt.label}
              onClick={() => handleAnswer(i)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: '8px 12px',
                background: bg,
                border: `1px solid ${border}`,
                borderRadius: 4,
                color: textColor,
                fontSize: 12,
                cursor: !answered ? 'pointer' : 'default',
                transition: 'background 0.2s, border-color 0.2s',
                textAlign: 'left',
              }}
            >
              <span style={{ fontWeight: 700, fontSize: 11, opacity: 0.5, width: 16, flexShrink: 0 }}>
                {opt.label})
              </span>
              {opt.text}
            </button>
          );
        })}
      </div>

      {/* Result + explanation */}
      {answered && (
        <div style={{ marginTop: 10 }}>
          <div
            style={{
              fontSize: 11,
              fontWeight: 600,
              marginBottom: 6,
              color:
                selectedIndex === question.correctIndex
                  ? 'rgba(80,220,140,0.9)'
                  : 'rgba(255,100,100,0.9)',
            }}
          >
            {selectedIndex === question.correctIndex ? '✓ Правилно!' : '✗ Грешен отговор.'}
          </div>

          <div className="hud-body" style={{ fontSize: 11, color: 'rgba(255,255,255,0.55)' }}>
            {question.explanation}
          </div>

          <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
            <button
              className="fly-to-badge"
              onClick={handleNext}
              style={{ flex: 1, justifyContent: 'center', padding: '6px 10px', fontSize: 11 }}
            >
              СЛЕДВАЩ ВЪПРОС
            </button>
            <button
              className="fly-to-badge"
              onClick={handleClose}
              style={{
                flex: 1,
                justifyContent: 'center',
                padding: '6px 10px',
                fontSize: 11,
                background: 'rgba(255,255,255,0.04)',
                borderColor: 'rgba(255,255,255,0.1)',
                color: 'rgba(255,255,255,0.4)',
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
