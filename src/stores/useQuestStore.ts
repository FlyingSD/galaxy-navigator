import { create } from 'zustand';
import { generateQuest, type Quest } from '../core/questGenerator';
import { useEngagementStore, type ViewedObjectType } from './useEngagementStore';

// ─── Timing ────────────────────────────────────────────────────

/** Minimum time between any notification (quest or quiz) — 3 minutes */
const MIN_NOTIFICATION_GAP = 3 * 60_000;

/** Time after quiz before offering a quest — 2 minutes */
const POST_QUIZ_COOLDOWN = 2 * 60_000;

/** How often to check if a quest should be offered (ms) */
export const QUEST_CHECK_INTERVAL = 12_000;

/** Auto-dismiss quest notification after this time (ms) */
export const QUEST_AUTO_DISMISS = 20_000;

/** Max consecutive quest dismisses before pausing */
const MAX_QUEST_DISMISSES = 2;

/** Cooldown after quest dismisses — 15 minutes */
const QUEST_DISMISS_COOLDOWN = 15 * 60_000;

/** Minimum engaged objects before first quest */
const MIN_ENGAGED_FOR_QUEST = 3;

// ─── Store ─────────────────────────────────────────────────────

interface QuestState {
  /** Currently active quest (null = no quest) */
  activeQuest: Quest | null;

  /** Whether notification pill is visible */
  questNotificationVisible: boolean;

  /** Completed quest count (session) */
  completedCount: number;

  /** Types of recent quests (last 3) for variety */
  recentTypes: ViewedObjectType[];

  /** Consecutive dismisses */
  consecutiveDismisses: number;

  /** Timestamp of last dismiss */
  lastDismissAt: number;

  /** Timestamp of last quest notification shown */
  lastNotificationAt: number;

  /** Timestamp of last quest completion */
  lastCompletedAt: number;

  // ─── Actions ───────────────────────────────────────────────

  /** Check if conditions are met to show a quest */
  shouldShowQuest: () => boolean;

  /** Generate and show a quest notification */
  showQuestNotification: () => void;

  /** Dismiss the notification */
  dismissQuest: () => void;

  /** Complete the active quest */
  completeQuest: () => void;

  /** Check if active quest target has been read (auto-complete) */
  checkQuestCompletion: () => boolean;
}

export const useQuestStore = create<QuestState>((set, get) => ({
  activeQuest: null,
  questNotificationVisible: false,
  completedCount: 0,
  recentTypes: [],
  consecutiveDismisses: 0,
  lastDismissAt: 0,
  lastNotificationAt: 0,
  lastCompletedAt: 0,

  shouldShowQuest: () => {
    const state = get();
    const eng = useEngagementStore.getState();

    // Already showing quest or quiz is active
    if (state.questNotificationVisible || state.activeQuest) return false;
    if (eng.notificationVisible || eng.quizActive) return false;

    // Too many dismisses
    if (state.consecutiveDismisses >= MAX_QUEST_DISMISSES) {
      if (performance.now() - state.lastDismissAt < QUEST_DISMISS_COOLDOWN) return false;
      // Reset after cooldown
    }

    // Not enough engaged objects yet
    if (eng.engaged.size < MIN_ENGAGED_FOR_QUEST) return false;

    // Gap since last notification (quest or quiz)
    const now = performance.now();
    if (state.lastNotificationAt > 0 && now - state.lastNotificationAt < MIN_NOTIFICATION_GAP) {
      return false;
    }

    // Cooldown after quiz
    if (eng.lastQuizAt > 0 && now - eng.lastQuizAt < POST_QUIZ_COOLDOWN) {
      return false;
    }

    // Check there are unread objects
    const readIds = getReadIds();
    const catalog = generateQuest(readIds, state.recentTypes);
    // We're just checking — don't actually use the generated quest here
    return catalog != null;
  },

  showQuestNotification: () => {
    const state = get();
    const readIds = getReadIds();
    const quest = generateQuest(readIds, state.recentTypes);
    if (!quest) return;

    set({
      activeQuest: quest,
      questNotificationVisible: true,
      lastNotificationAt: performance.now(),
    });
  },

  dismissQuest: () => {
    set((s) => ({
      activeQuest: null,
      questNotificationVisible: false,
      consecutiveDismisses: s.consecutiveDismisses + 1,
      lastDismissAt: performance.now(),
    }));
  },

  completeQuest: () => {
    const { activeQuest, recentTypes } = get();
    if (!activeQuest) return;

    const updatedTypes = [...recentTypes, activeQuest.target.type].slice(-3);

    set({
      activeQuest: null,
      questNotificationVisible: false,
      completedCount: get().completedCount + 1,
      recentTypes: updatedTypes,
      consecutiveDismisses: 0,
      lastCompletedAt: performance.now(),
    });
  },

  checkQuestCompletion: () => {
    const { activeQuest } = get();
    if (!activeQuest) return false;

    const viewed = useEngagementStore.getState().viewed;
    const obj = viewed.get(activeQuest.target.id);
    if (obj?.readInfo) {
      get().completeQuest();
      return true;
    }
    return false;
  },
}));

// ─── Helper ───────────────────────────────────────────────────

function getReadIds(): Set<string> {
  const { viewed } = useEngagementStore.getState();
  const ids = new Set<string>();
  for (const [id, obj] of viewed) {
    if (obj.readInfo) ids.add(id);
  }
  return ids;
}
