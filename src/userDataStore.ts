import { createContext } from 'react';
import { User } from 'firebase/auth';
import { Task, Habit, DiaryEntry, ThemePalette } from './types';
import { DailyXpGoal } from './gamificationUtils';
import { Quote } from './quotes';

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'offline' | 'error';

export interface ToastState {
  id: number;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

export interface UserDataContextValue {
  user: User | null;
  authResolved: boolean;
  userName: string;
  setUserName: (name: string) => void;
  tasks: Task[];
  habits: Habit[];
  diaryEntries: DiaryEntry[];
  activityLog: Record<string, number>;
  bestStreak: number;
  streakFreezes: number;
  favoriteQuotes: Quote[];
  themePalette: ThemePalette;
  soundEnabled: boolean;
  dailyXpGoal: DailyXpGoal;
  syncStatus: SyncStatus;
  syncErrorMessage: string | null;
  lastSyncedAt: number | null;
  toast: ToastState | null;
  dismissToast: () => void;
  showToast: (message: string, actionLabel?: string, onAction?: () => void) => void;
  addTask: (title: string) => Promise<void>;
  toggleTask: (id: number) => Promise<void>;
  deleteTask: (id: number) => Promise<void>;
  addHabit: (title: string, category: string) => Promise<void>;
  editHabit: (id: number, title: string, category: string) => Promise<void>;
  toggleHabit: (id: number) => Promise<void>;
  deleteHabit: (id: number) => Promise<void>;
  seedStarterHabits: () => Promise<void>;
  addDiaryEntry: (text: string) => Promise<void>;
  editDiaryEntry: (id: number, text: string) => Promise<void>;
  deleteDiaryEntry: (id: number) => Promise<void>;
  toggleFavoriteQuote: (quote: Quote) => Promise<void>;
  updateThemePalette: (theme: ThemePalette) => Promise<void>;
  updateSoundEnabled: (enabled: boolean) => Promise<void>;
  updateDailyXpGoal: (goal: DailyXpGoal) => Promise<void>;
  updateDisplayName: (name: string) => Promise<void>;
  forceSyncNow: () => Promise<void>;
}

export const UserDataContext = createContext<UserDataContextValue | null>(null);

