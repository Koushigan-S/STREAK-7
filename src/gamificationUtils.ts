import { Habit, Task, DiaryEntry } from './types';
import { HABIT_CATEGORIES, getIsoDateStr, formatShortDate, formatLongDate } from './appUtils';

export type DailyXpGoal = 30 | 50 | 100;

const XP_GOAL_STORAGE_KEY = 'streak7_daily_xp_goal';

export const getDailyXpGoal = (): DailyXpGoal => {
  try {
    const raw = Number(localStorage.getItem(XP_GOAL_STORAGE_KEY));
    if (raw === 30 || raw === 50 || raw === 100) return raw;
    return 50;
  } catch {
    return 50;
  }
};

export const setDailyXpGoal = (goal: DailyXpGoal): void => {
  try {
    localStorage.setItem(XP_GOAL_STORAGE_KEY, String(goal));
  } catch {
    // Ignore storage errors
  }
};

export const calculateDailyXp = (
  habits: Habit[],
  tasks: Task[],
  diaryEntries: DiaryEntry[]
): number => {
  const habitXp = habits.filter((h) => h.completed).length * 15;
  const taskXp = tasks.filter((t) => t.completed).length * 10;
  const todayLong = formatLongDate(new Date());
  const todayDiaryCount = diaryEntries.filter((e) => e.date === todayLong).length;
  const diaryXp = Math.min(todayDiaryCount, 2) * 20;
  return habitXp + taskXp + diaryXp;
};

export interface WeekDayStatus {
  label: string;
  isoDate: string;
  isToday: boolean;
  isFuture: boolean;
  isCompleted: boolean;
  count: number;
}

export const getCurrentWeekStrip = (
  activityLog: Record<string, number>,
  todayCompletedCount: number
): WeekDayStatus[] => {
  const now = new Date();
  const todayIso = getIsoDateStr(now);
  const dayOfWeek = (now.getDay() + 6) % 7; // Monday = 0, Sunday = 6
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - dayOfWeek);
  const labels = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

  return labels.map((label, idx) => {
    const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + idx);
    const iso = getIsoDateStr(d);
    const shortKey = formatShortDate(d);
    const logged = activityLog[iso] ?? activityLog[shortKey] ?? 0;
    const isToday = iso === todayIso;
    const count = isToday ? Math.max(logged, todayCompletedCount) : logged;
    const isFuture = idx > dayOfWeek;
    return {
      label,
      isoDate: iso,
      isToday,
      isFuture,
      isCompleted: count > 0,
      count,
    };
  });
};

export interface AchievementBadge {
  id: string;
  title: string;
  description: string;
  progress: number;
  target: number;
  unlocked: boolean;
  icon: 'flame' | 'trophy' | 'book' | 'compass' | 'check' | 'shield';
}

export const computeAchievementBadges = (
  habits: Habit[],
  tasks: Task[],
  diaryEntries: DiaryEntry[],
  bestStreak: number,
  streakFreezes: number
): AchievementBadge[] => {
  const maxCurrentStreak = habits.length > 0 ? Math.max(0, ...habits.map((h) => h.streak || 0)) : 0;
  const effectiveBest = Math.max(bestStreak, maxCurrentStreak);
  const completedCategories = new Set(
    habits.filter((h) => h.completed).map((h) => h.category)
  ).size;
  const completedTasksCount = tasks.filter((t) => t.completed).length;

  return [
    {
      id: 'igniter-7',
      title: '7-Day Igniter',
      description: 'Reach a 7-day habit streak',
      progress: Math.min(effectiveBest, 7),
      target: 7,
      unlocked: effectiveBest >= 7,
      icon: 'flame',
    },
    {
      id: 'legend-21',
      title: 'Habit Architect',
      description: 'Reach a 21-day best streak',
      progress: Math.min(effectiveBest, 21),
      target: 21,
      unlocked: effectiveBest >= 21,
      icon: 'trophy',
    },
    {
      id: 'reflective-mind',
      title: 'Reflective Mind',
      description: 'Write 5 diary reflections',
      progress: Math.min(diaryEntries.length, 5),
      target: 5,
      unlocked: diaryEntries.length >= 5,
      icon: 'book',
    },
    {
      id: 'balanced-builder',
      title: 'Balanced Builder',
      description: 'Complete habits across 3+ categories today',
      progress: Math.min(completedCategories, 3),
      target: 3,
      unlocked: completedCategories >= 3,
      icon: 'compass',
    },
    {
      id: 'task-crusher',
      title: 'Task Crusher',
      description: 'Complete 3 tasks in a single day',
      progress: Math.min(completedTasksCount, 3),
      target: 3,
      unlocked: completedTasksCount >= 3,
      icon: 'check',
    },
    {
      id: 'freeze-guardian',
      title: 'Freeze Guardian',
      description: 'Hold at least 1 Streak Freeze',
      progress: Math.min(streakFreezes, 1),
      target: 1,
      unlocked: streakFreezes >= 1,
      icon: 'shield',
    },
  ];
};

export const getTotalCategoriesCount = (): number => HABIT_CATEGORIES.length;
