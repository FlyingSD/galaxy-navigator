import { create } from 'zustand';

// ─── Types ─────────────────────────────────────────────────────

export type ViewedObjectType = 'star' | 'planet' | 'constellation' | 'system' | 'nebula' | 'moon';

export interface ViewedObject {
  id: string;
  type: ViewedObjectType;
  /** Display name (Bulgarian) */
  nameBg: string;
  /** When the user first started viewing */
  startedAt: number;
  /** Total accumulated viewing time (ms) */
  duration: number;
  /** Which info tabs/panels were opened */
  panelsOpened: Set<string>;
  /** Whether the user read a codex/info entry (spent >3s on info panel) */
  readInfo: boolean;
}

export interface QuizRecord {
  objectId: string;
  objectType: ViewedObjectType;
  correct: boolean;
  timestamp: number;
}

// ─── Thresholds ────────────────────────────────────────────────

/** Minimum viewing time (ms) before an object counts as "engaged" */
const MIN_VIEW_DURATION = 5_000;

/** How many engaged objects before first quiz notification */
const OBJECTS_FOR_FIRST_QUIZ = 5;

/** How many NEW engaged objects between quiz notifications (time-gated) */
const OBJECTS_BETWEEN_QUIZZES = 3;

/** Minimum time between quiz notifications (ms) — 10 minutes */
const MIN_TIME_BETWEEN_QUIZZES = 10 * 60_000;

/** Cooldown after dismiss (ms) — 5 minutes */
const DISMISS_COOLDOWN = 5 * 60_000;

/** Max consecutive dismisses before stopping notifications */
const MAX_CONSECUTIVE_DISMISSES = 3;

// ─── Store ─────────────────────────────────────────────────────

interface EngagementState {
  /** All viewed objects, keyed by id */
  viewed: Map<string, ViewedObject>;

  /** Objects that pass the engagement threshold (>5s or info read) */
  engaged: Set<string>;

  /** Quiz history */
  quizHistory: QuizRecord[];

  /** IDs of objects already used for quiz questions */
  quizzedObjects: Set<string>;

  // ─── Notification state ────────────────────────────────────
  /** Whether the quiz notification pill is visible */
  notificationVisible: boolean;

  /** Timestamp of last dismiss */
  lastDismissAt: number;

  /** Consecutive dismisses without taking a quiz */
  consecutiveDismisses: number;

  /** Number of engaged objects at last quiz/notification */
  engagedCountAtLastQuiz: number;

  /** Timestamp of last quiz completion */
  lastQuizAt: number;

  /** Whether the user is currently in the quiz */
  quizActive: boolean;

  // ─── Tracking actions (called from anywhere via getState()) ──

  /** Start tracking a view — call when user starts looking at an object */
  startViewing: (id: string, type: ViewedObjectType, nameBg: string) => void;

  /** Update viewing duration — call periodically or on stop */
  updateViewDuration: (id: string, additionalMs: number) => void;

  /** Stop tracking — call when user navigates away */
  stopViewing: (id: string) => void;

  /** Record that a panel/tab was opened for an object */
  recordPanelOpen: (id: string, panel: string) => void;

  /** Record that the user read info (spent time on info panel) */
  recordInfoRead: (id: string) => void;

  // ─── Quiz actions ──────────────────────────────────────────

  /** Check if conditions are met to show a quiz notification */
  shouldShowNotification: () => boolean;

  /** Show the notification pill */
  showNotification: () => void;

  /** Dismiss the notification (user ignored or clicked X) */
  dismissNotification: () => void;

  /** User accepted the quiz challenge */
  acceptQuiz: () => void;

  /** Record a quiz answer */
  recordQuizAnswer: (objectId: string, objectType: ViewedObjectType, correct: boolean) => void;

  /** Close the quiz */
  closeQuiz: () => void;

  /** Get objects eligible for quiz questions (engaged + not yet quizzed) */
  getQuizzableObjects: () => ViewedObject[];

  /** Force-show quiz — bypasses all thresholds (manual trigger, keyboard shortcut, button) */
  forceQuiz: () => void;
}

export const useEngagementStore = create<EngagementState>((set, get) => ({
  viewed: new Map(),
  engaged: new Set(),
  quizHistory: [],
  quizzedObjects: new Set(),

  notificationVisible: false,
  lastDismissAt: 0,
  consecutiveDismisses: 0,
  engagedCountAtLastQuiz: 0,
  lastQuizAt: 0,
  quizActive: false,

  // ─── Tracking ──────────────────────────────────────────────

  startViewing: (id, type, nameBg) => {
    const { viewed } = get();
    if (viewed.has(id)) return; // already tracking

    const obj: ViewedObject = {
      id,
      type,
      nameBg,
      startedAt: performance.now(),
      duration: 0,
      panelsOpened: new Set(),
      readInfo: false,
    };

    const next = new Map(viewed);
    next.set(id, obj);
    set({ viewed: next });
  },

  updateViewDuration: (id, additionalMs) => {
    const { viewed, engaged } = get();
    const obj = viewed.get(id);
    if (!obj) return;

    const updated = { ...obj, duration: obj.duration + additionalMs };
    const next = new Map(viewed);
    next.set(id, updated);

    // Check engagement threshold
    const newEngaged = new Set(engaged);
    if (updated.duration >= MIN_VIEW_DURATION && !engaged.has(id)) {
      newEngaged.add(id);
    }

    set({ viewed: next, engaged: newEngaged });
  },

  stopViewing: (id) => {
    const { viewed } = get();
    const obj = viewed.get(id);
    if (!obj) return;

    // Finalize duration
    const elapsed = performance.now() - obj.startedAt;
    const updated = { ...obj, duration: obj.duration + elapsed, startedAt: performance.now() };
    const next = new Map(viewed);
    next.set(id, updated);

    // Check engagement
    const { engaged } = get();
    const newEngaged = new Set(engaged);
    if (updated.duration >= MIN_VIEW_DURATION) {
      newEngaged.add(id);
    }

    set({ viewed: next, engaged: newEngaged });
  },

  recordPanelOpen: (id, panel) => {
    const { viewed, engaged } = get();
    const obj = viewed.get(id);
    if (!obj) return;

    const panels = new Set(obj.panelsOpened);
    panels.add(panel);

    const updated = { ...obj, panelsOpened: panels };
    const next = new Map(viewed);
    next.set(id, updated);

    // Opening a panel = instant engagement (user showed intent)
    const newEngaged = new Set(engaged);
    newEngaged.add(id);

    set({ viewed: next, engaged: newEngaged });
  },

  recordInfoRead: (id) => {
    const { viewed, engaged } = get();
    const obj = viewed.get(id);
    if (!obj) return;

    const updated = { ...obj, readInfo: true };
    const next = new Map(viewed);
    next.set(id, updated);

    // Reading info = instant engagement
    const newEngaged = new Set(engaged);
    newEngaged.add(id);

    set({ viewed: next, engaged: newEngaged });
  },

  // ─── Quiz notification logic ───────────────────────────────

  shouldShowNotification: () => {
    const state = get();

    // Already showing or quiz is active
    if (state.notificationVisible || state.quizActive) return false;

    // Too many dismisses in a row — stop bothering
    if (state.consecutiveDismisses >= MAX_CONSECUTIVE_DISMISSES) return false;

    // Cooldown after last dismiss
    if (state.lastDismissAt > 0 && performance.now() - state.lastDismissAt < DISMISS_COOLDOWN) {
      return false;
    }

    // Time gate: minimum time since last quiz
    if (state.lastQuizAt > 0 && performance.now() - state.lastQuizAt < MIN_TIME_BETWEEN_QUIZZES) {
      return false;
    }

    const engagedCount = state.engaged.size;

    // Not enough objects viewed yet
    if (engagedCount < OBJECTS_FOR_FIRST_QUIZ) return false;

    // Need N new engaged objects since last quiz
    if (engagedCount - state.engagedCountAtLastQuiz < OBJECTS_BETWEEN_QUIZZES) return false;

    // Need at least 1 unquizzed object
    const quizzable = state.getQuizzableObjects();
    if (quizzable.length === 0) return false;

    return true;
  },

  showNotification: () => {
    set({ notificationVisible: true });
  },

  dismissNotification: () => {
    set((s) => ({
      notificationVisible: false,
      lastDismissAt: performance.now(),
      consecutiveDismisses: s.consecutiveDismisses + 1,
    }));
  },

  acceptQuiz: () => {
    set((s) => ({
      notificationVisible: false,
      quizActive: true,
      consecutiveDismisses: 0,
      engagedCountAtLastQuiz: s.engaged.size,
    }));
  },

  recordQuizAnswer: (objectId, objectType, correct) => {
    set((s) => {
      const record: QuizRecord = {
        objectId,
        objectType,
        correct,
        timestamp: Date.now(),
      };

      const quizzed = new Set(s.quizzedObjects);
      quizzed.add(objectId);

      return {
        quizHistory: [...s.quizHistory, record],
        quizzedObjects: quizzed,
      };
    });
  },

  closeQuiz: () => {
    set({ quizActive: false, lastQuizAt: performance.now() });
  },

  forceQuiz: () => {
    set({
      notificationVisible: false,
      quizActive: true,
      consecutiveDismisses: 0,
    });
  },

  getQuizzableObjects: () => {
    const { viewed, engaged, quizzedObjects } = get();
    const result: ViewedObject[] = [];

    for (const id of engaged) {
      if (quizzedObjects.has(id)) continue;
      const obj = viewed.get(id);
      if (obj) result.push(obj);
    }

    // Prioritize: objects with more engagement (info read > panels > duration)
    result.sort((a, b) => {
      const scoreA = (a.readInfo ? 10 : 0) + a.panelsOpened.size * 3 + a.duration / 1000;
      const scoreB = (b.readInfo ? 10 : 0) + b.panelsOpened.size * 3 + b.duration / 1000;
      return scoreB - scoreA;
    });

    return result;
  },
}));
