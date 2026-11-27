import { Habit, Task } from './types';

export const HABIT_CATEGORIES = ['Study', 'Work', 'Health', 'Challenges', 'Others'] as const;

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

/**
 * Resets daily tasks when the calendar day changes.
 */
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
 * Resets habit daily completion flags when the day rolls over and resets streaks
 * for habits that were not completed yesterday.
 */
export const rolloverDailyHabits = (
  habits: Habit[],
  lastResetDate: string | null | undefined,
  todayIso: string = getIsoDateStr(),
  yesterdayIso: string = getYesterdayIsoDateStr()
): { habits: Habit[]; didReset: boolean } => {
  if (!lastResetDate || lastResetDate === todayIso) {
    return { habits, didReset: !lastResetDate };
  }

  const updated = habits.map((habit) => {
    const completedDate = habit.lastCompletedDate || (habit.completed ? lastResetDate : undefined);
    const keptStreak = completedDate === todayIso || completedDate === yesterdayIso;
    const bestStreak = Math.max(habit.bestStreak || 0, habit.streak || 0);

    return {
      ...habit,
      completed: completedDate === todayIso,
      streak: keptStreak ? habit.streak : 0,
      bestStreak,
      lastCompletedDate: completedDate,
      prevLastCompletedDate: undefined,
    };
  });

  return { habits: updated, didReset: true };
};

export const computeBestStreak = (habits: Habit[], storedBest: number = 0): number => {
  if (habits.length === 0) return storedBest;
  const maxFromHabits = Math.max(
    ...habits.map((h) => Math.max(h.streak || 0, h.bestStreak || 0))
  );
  return Math.max(storedBest, maxFromHabits);
};

export const formatDiaryTitle = (text: string, maxLength: number = 28): string => {
  const trimmed = text.trim();
  return trimmed.length > maxLength ? `${trimmed.slice(0, maxLength)}...` : trimmed;
};

