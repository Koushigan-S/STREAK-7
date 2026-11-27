import { createContext } from 'react';
import { User } from 'firebase/auth';
import { Task, Habit, DiaryEntry } from './types';
import { Quote } from './quotes';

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
}

export const UserDataContext = createContext<UserDataContextValue | null>(null);

