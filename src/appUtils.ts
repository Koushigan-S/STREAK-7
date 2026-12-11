import { Habit, Task, DiaryEntry } from './types';

export const HABIT_CATEGORIES = ['Study', 'Work', 'Health', 'Challenges', 'Others'] as const;
export const MAX_STREAK_FREEZES = 3;

const USER_STORAGE_KEYS = [
  'streak7_tasks',
  'streak7_habits',
  'streak7_diaryEntries',
  'streak7_activityLog',
  'streak7_bestStreak',
  'streak7_streakFreezes',
  'streak7_favoriteQuotes',
  'streak7_lastTaskResetDate',
  'streak7_lastHabitResetDate',
  'streak7_synced_uid',
  'streak7_theme_palette',
  'streak7_sound_enabled',
  'streak7_daily_xp_goal',
] as const;

export const clearAllUserStorage = (): void => {
  try {
    for (const key of USER_STORAGE_KEYS) {
      localStorage.removeItem(key);
    }
  } catch (err) {
    console.error('Failed to clear user storage:', err);
  }
};

export const readStorage = <T>(key: string, fallback: T): T => {
  try {
    const saved = localStorage.getItem(key);
    return saved ? (JSON.parse(saved) as T) : fallback;
  } catch {
    return fallback;
  }
};

export const writeStorage = (key: string, value: unknown): void => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.error(`LocalStorage write error for "${key}":`, err);
  }
};

export const getIsoDateStr = (d: Date = new Date()): string => {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const getYesterdayIsoDateStr = (today: Date = new Date()): string => {
  const d = new Date(today);
  d.setDate(d.getDate() - 1);
  return getIsoDateStr(d);
};

export const formatShortDate = (d: Date = new Date()): string => {
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};

export const formatLongDate = (d: Date = new Date()): string => {
  return d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
};

export const isLeapYear = (year: number): boolean => {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
};

export const getDaysInYear = (year: number): number => (isLeapYear(year) ? 366 : 365);

export const rolloverDailyTasks = (
  tasks: Task[],
  lastResetDate: string | null | undefined,
  todayIso: string = getIsoDateStr()
): { tasks: Task[]; didReset: boolean } => {
  if (lastResetDate && lastResetDate !== todayIso) {
    return { tasks: [], didReset: true };
  }
  return { tasks, didReset: !lastResetDate };
};

/**
 * Resets habit daily completion flags when the day rolls over.
 * If any habit with an active streak missed yesterday and the user has a Streak Freeze,
 * one freeze is consumed to preserve those streaks for the missed day.
 */
export const rolloverDailyHabits = (
  habits: Habit[],
  lastResetDate: string | null | undefined,
  streakFreezes: number = 1,
  todayIso: string = getIsoDateStr(),
  yesterdayIso: string = getYesterdayIsoDateStr()
): { habits: Habit[]; didReset: boolean; streakFreezes: number; freezeUsed: boolean } => {
  if (!lastResetDate || lastResetDate === todayIso) {
    return { habits, didReset: !lastResetDate, streakFreezes, freezeUsed: false };
  }

  const missedOnlyOneDay = lastResetDate === yesterdayIso;
  const hasStreakAtRisk = habits.some((habit) => {
    const completedDate = habit.lastCompletedDate || (habit.completed ? lastResetDate : undefined);
    return (habit.streak || 0) > 0 && completedDate !== todayIso && completedDate !== yesterdayIso;
  });

  const canUseFreeze = missedOnlyOneDay && hasStreakAtRisk && streakFreezes > 0;
  const remainingFreezes = canUseFreeze ? streakFreezes - 1 : streakFreezes;

  const updated = habits.map((habit) => {
    const completedDate = habit.lastCompletedDate || (habit.completed ? lastResetDate : undefined);
    const keptNaturally = completedDate === todayIso || completedDate === yesterdayIso;
    const keptWithFreeze = canUseFreeze && (habit.streak || 0) > 0;
    const keptStreak = keptNaturally || keptWithFreeze;
    const bestStreak = Math.max(habit.bestStreak || 0, habit.streak || 0);
    const nextCompletedDate = keptWithFreeze && !keptNaturally ? yesterdayIso : completedDate;

    const { prevLastCompletedDate: _prev, lastCompletedDate: _last, ...rest } = habit;
    void _prev;
    void _last;

    return {
      ...rest,
      completed: completedDate === todayIso,
      streak: keptStreak ? habit.streak : 0,
      bestStreak,
      ...(nextCompletedDate ? { lastCompletedDate: nextCompletedDate } : {}),
    };
  });

  return {
    habits: updated,
    didReset: true,
    streakFreezes: remainingFreezes,
    freezeUsed: canUseFreeze,
  };
};

export const computeBestStreak = (habits: Habit[], storedBest: number = 0): number => {
  if (habits.length === 0) return storedBest;
  const maxFromHabits = Math.max(
    ...habits.map((h) => Math.max(h.streak || 0, h.bestStreak || 0))
  );
  return Math.max(storedBest, maxFromHabits);
};

export const mergeUniqueById = <T extends { id: number }>(primary: T[], secondary: T[]): T[] => {
  const seen = new Set(primary.map((item) => item.id));
  const merged = [...primary];
  for (const item of secondary) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      merged.push(item);
    }
  }
  return merged;
};

export const formatDiaryTitle = (text: string, maxLength: number = 28): string => {
  const trimmed = text.trim();
  return trimmed.length > maxLength ? `${trimmed.slice(0, maxLength)}...` : trimmed;
};

export const getStreakMilestoneLabel = (streak: number): string | null => {
  if (streak >= 30 && streak % 30 === 0) return `${streak}d Legend`;
  if (streak >= 7 && streak % 7 === 0) return `${streak}d Streak 7`;
  return null;
};

export const exportDiaryToMarkdown = (entries: DiaryEntry[]): string => {
  const header = `# Streak 7 Diary Export\nExported on ${formatLongDate()}\n\n---\n\n`;
  const body = entries
    .map((entry) => `## ${entry.date} — ${entry.title}\n\n${entry.snippet}\n`)
    .join('\n---\n\n');
  return header + body;
};

export const createStarterHabits = (): Habit[] => {
  const base = Date.now();
  return [
    { id: base + 1, title: 'Drink 2L Water', streak: 0, bestStreak: 0, category: 'Health', completed: false, isActive: true },
    { id: base + 2, title: 'Deep Focus 30 Mins', streak: 0, bestStreak: 0, category: 'Work', completed: false, isActive: true },
    { id: base + 3, title: 'Read 15 Pages', streak: 0, bestStreak: 0, category: 'Study', completed: false, isActive: true },
  ];
};
