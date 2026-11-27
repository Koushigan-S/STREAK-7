import { FC, ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User, onAuthStateChanged } from 'firebase/auth';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { auth, db } from './firebase';
import { Task, Habit, DiaryEntry } from './types';
import { Quote } from './quotes';
import { UserDataContext, ToastState } from './userDataStore';
import {
  MAX_STREAK_FREEZES,
  readStorage,
  writeStorage,
  getIsoDateStr,
  getYesterdayIsoDateStr,
  formatShortDate,
  formatLongDate,
  rolloverDailyTasks,
  rolloverDailyHabits,
  computeBestStreak,
  formatDiaryTitle,
  getStreakMilestoneLabel,
  createStarterHabits,
} from './appUtils';

export const UserDataProvider: FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authResolved, setAuthResolved] = useState<boolean>(false);
  const [userName, setUserName] = useState<string>('');

  const [streakFreezes, setStreakFreezes] = useState<number>(() =>
    readStorage<number>('streak7_streakFreezes', 1)
  );
  const [tasks, setTasks] = useState<Task[]>(() => {
    const saved = readStorage<Task[]>('streak7_tasks', []);
    const lastReset = localStorage.getItem('streak7_lastTaskResetDate');
    const { tasks: rolled, didReset } = rolloverDailyTasks(saved, lastReset);
    if (didReset) {
      writeStorage('streak7_tasks', rolled);
      localStorage.setItem('streak7_lastTaskResetDate', getIsoDateStr());
    }
    return rolled;
  });
  const [habits, setHabits] = useState<Habit[]>(() => {
    const saved = readStorage<Habit[]>('streak7_habits', []);
    const lastReset = localStorage.getItem('streak7_lastHabitResetDate');
    const savedFreezes = readStorage<number>('streak7_streakFreezes', 1);
    const { habits: rolled, didReset, streakFreezes: nextFreezes } = rolloverDailyHabits(
      saved,
      lastReset,
      savedFreezes
    );
    if (didReset) {
      writeStorage('streak7_habits', rolled);
      writeStorage('streak7_streakFreezes', nextFreezes);
      localStorage.setItem('streak7_lastHabitResetDate', getIsoDateStr());
    }
    return rolled;
  });
  const [diaryEntries, setDiaryEntries] = useState<DiaryEntry[]>(() =>
    readStorage<DiaryEntry[]>('streak7_diaryEntries', [])
  );
  const [activityLog, setActivityLog] = useState<Record<string, number>>(() =>
    readStorage<Record<string, number>>('streak7_activityLog', {})
  );
  const [storedBestStreak, setStoredBestStreak] = useState<number>(() =>
    readStorage<number>('streak7_bestStreak', 0)
  );
  const [favoriteQuotes, setFavoriteQuotes] = useState<Quote[]>(() =>
    readStorage<Quote[]>('streak7_favoriteQuotes', [])
  );

  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast(null);
  }, []);

  const showToast = useCallback(
    (message: string, actionLabel?: string, onAction?: () => void) => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      setToast({ id: Date.now(), message, actionLabel, onAction });
      toastTimerRef.current = setTimeout(() => {
        setToast(null);
      }, 5000);
    },
    []
  );

  const syncPatchToFirestore = useCallback(async (patch: Record<string, unknown>) => {
    if (!auth.currentUser) return;
    try {
      await setDoc(doc(db, 'users', auth.currentUser.uid), patch, { merge: true });
    } catch (err) {
      console.error('Firestore sync error:', err);
    }
  }, []);

  // Auth + real-time Firestore snapshot listener
  useEffect(() => {
    let unsubscribeSnapshot: (() => void) | null = null;

    const unsubscribeAuth = onAuthStateChanged(auth, (currentUser) => {
      if (unsubscribeSnapshot) {
        unsubscribeSnapshot();
        unsubscribeSnapshot = null;
      }

      setUser(currentUser);
      if (currentUser) {
        setUserName(currentUser.displayName || currentUser.email?.split('@')[0] || 'Streak Builder');

        const userDocRef = doc(db, 'users', currentUser.uid);
        unsubscribeSnapshot = onSnapshot(
          userDocRef,
          (snap) => {
            if (!snap.exists()) return;
            const data = snap.data();
            const currentToday = getIsoDateStr();
            const patch: Record<string, unknown> = {};

            const remoteFreezes =
              typeof data.streakFreezes === 'number' ? data.streakFreezes : readStorage<number>('streak7_streakFreezes', 1);

            if (data.tasks !== undefined) {
              const taskRollover = rolloverDailyTasks(data.tasks as Task[], data.lastTaskResetDate, currentToday);
              setTasks(taskRollover.tasks);
              writeStorage('streak7_tasks', taskRollover.tasks);
              localStorage.setItem('streak7_lastTaskResetDate', currentToday);
              if (taskRollover.didReset) {
                patch.tasks = taskRollover.tasks;
                patch.lastTaskResetDate = currentToday;
              }
            }

            if (data.habits !== undefined) {
              const habitRollover = rolloverDailyHabits(
                data.habits as Habit[],
                data.lastHabitResetDate,
                remoteFreezes,
                currentToday
              );
              setHabits(habitRollover.habits);
              setStreakFreezes(habitRollover.streakFreezes);
              writeStorage('streak7_habits', habitRollover.habits);
              writeStorage('streak7_streakFreezes', habitRollover.streakFreezes);
              localStorage.setItem('streak7_lastHabitResetDate', currentToday);
              if (habitRollover.didReset) {
                patch.habits = habitRollover.habits;
                patch.lastHabitResetDate = currentToday;
                patch.streakFreezes = habitRollover.streakFreezes;
                if (habitRollover.freezeUsed) {
                  showToast('Streak Freeze used! Your active habit streaks were protected.');
                }
              }
            } else if (typeof data.streakFreezes === 'number') {
              setStreakFreezes(data.streakFreezes);
              writeStorage('streak7_streakFreezes', data.streakFreezes);
            }

            if (data.diaryEntries !== undefined) {
              setDiaryEntries(data.diaryEntries as DiaryEntry[]);
              writeStorage('streak7_diaryEntries', data.diaryEntries);
            }

            if (data.activityLog !== undefined) {
              setActivityLog(data.activityLog as Record<string, number>);
              writeStorage('streak7_activityLog', data.activityLog);
            }

            if (typeof data.bestStreak === 'number') {
              setStoredBestStreak(data.bestStreak);
              writeStorage('streak7_bestStreak', data.bestStreak);
            }

            if (Array.isArray(data.favoriteQuotes)) {
              setFavoriteQuotes(data.favoriteQuotes as Quote[]);
              writeStorage('streak7_favoriteQuotes', data.favoriteQuotes);
            }

            if (Object.keys(patch).length > 0) {
              setDoc(userDocRef, patch, { merge: true }).catch((err) => {
                console.error('Firestore rollover patch error:', err);
              });
            }
          },
          (err) => {
            console.error('Firestore snapshot listener error:', err);
          }
        );
      } else {
        setUserName('');
      }
      setAuthResolved(true);
    });

    return () => {
      if (unsubscribeSnapshot) unsubscribeSnapshot();
      unsubscribeAuth();
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, [showToast]);

  // Midnight automatic rollover timer
  useEffect(() => {
    let midnightTimer: ReturnType<typeof setTimeout>;

    const scheduleMidnight = () => {
      const now = new Date();
      const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0);
      const msUntilMidnight = nextMidnight.getTime() - now.getTime();

      midnightTimer = setTimeout(() => {
        const newTodayStr = getIsoDateStr();
        const currentHabits = readStorage<Habit[]>('streak7_habits', []);
        const currentFreezes = readStorage<number>('streak7_streakFreezes', 1);
        const habitRollover = rolloverDailyHabits(
          currentHabits,
          localStorage.getItem('streak7_lastHabitResetDate'),
          currentFreezes,
          newTodayStr
        );

        setTasks([]);
        setHabits(habitRollover.habits);
        setStreakFreezes(habitRollover.streakFreezes);
        writeStorage('streak7_tasks', []);
        writeStorage('streak7_habits', habitRollover.habits);
        writeStorage('streak7_streakFreezes', habitRollover.streakFreezes);
        localStorage.setItem('streak7_lastTaskResetDate', newTodayStr);
        localStorage.setItem('streak7_lastHabitResetDate', newTodayStr);

        syncPatchToFirestore({
          tasks: [],
          lastTaskResetDate: newTodayStr,
          habits: habitRollover.habits,
          lastHabitResetDate: newTodayStr,
          streakFreezes: habitRollover.streakFreezes,
        });

        scheduleMidnight();
      }, msUntilMidnight);
    };

    scheduleMidnight();
    return () => clearTimeout(midnightTimer);
  }, [syncPatchToFirestore]);

  const bestStreak = useMemo(
    () => computeBestStreak(habits, storedBestStreak),
    [habits, storedBestStreak]
  );

  const addTask = useCallback(
    async (title: string) => {
      const trimmed = title.trim();
      if (!trimmed) return;
      const todayStr = getIsoDateStr();
      const newTask: Task = { id: Date.now(), title: trimmed, completed: false, isRed: true };
      const updated = [...tasks, newTask];
      setTasks(updated);
      writeStorage('streak7_tasks', updated);
      localStorage.setItem('streak7_lastTaskResetDate', todayStr);
      await syncPatchToFirestore({ tasks: updated, lastTaskResetDate: todayStr });
    },
    [tasks, syncPatchToFirestore]
  );

  const toggleTask = useCallback(
    async (id: number) => {
      const todayIso = getIsoDateStr();
      let wasCompleted = false;
      const updatedTasks = tasks.map((t) => {
        if (t.id === id) {
          wasCompleted = !t.completed;
          return { ...t, completed: wasCompleted };
        }
        return t;
      });

      const currentCount = activityLog[todayIso] || 0;
      const newCount = wasCompleted ? currentCount + 1 : Math.max(0, currentCount - 1);
      const updatedLog = { ...activityLog, [todayIso]: newCount };

      setTasks(updatedTasks);
      setActivityLog(updatedLog);
      writeStorage('streak7_tasks', updatedTasks);
      writeStorage('streak7_activityLog', updatedLog);
      localStorage.setItem('streak7_lastTaskResetDate', todayIso);

      await syncPatchToFirestore({
        tasks: updatedTasks,
        lastTaskResetDate: todayIso,
        activityLog: updatedLog,
      });
    },
    [tasks, activityLog, syncPatchToFirestore]
  );

  const deleteTask = useCallback(
    async (id: number) => {
      const removed = tasks.find((t) => t.id === id);
      if (!removed) return;
      const todayStr = getIsoDateStr();
      const updated = tasks.filter((t) => t.id !== id);
      setTasks(updated);
      writeStorage('streak7_tasks', updated);
      localStorage.setItem('streak7_lastTaskResetDate', todayStr);
      await syncPatchToFirestore({ tasks: updated, lastTaskResetDate: todayStr });

      showToast(`Deleted "${removed.title}"`, 'Undo', async () => {
        const current = readStorage<Task[]>('streak7_tasks', []);
        const restored = [...current, removed];
        setTasks(restored);
        writeStorage('streak7_tasks', restored);
        dismissToast();
        await syncPatchToFirestore({ tasks: restored, lastTaskResetDate: todayStr });
      });
    },
    [tasks, syncPatchToFirestore, showToast, dismissToast]
  );

  const saveHabitsState = useCallback(
    async (
      updatedHabits: Habit[],
      updatedLog: Record<string, number> = activityLog,
      updatedFreezes: number = streakFreezes
    ) => {
      const todayIso = getIsoDateStr();
      const nextBest = computeBestStreak(updatedHabits, storedBestStreak);

      setHabits(updatedHabits);
      setActivityLog(updatedLog);
      setStreakFreezes(updatedFreezes);
      setStoredBestStreak(nextBest);

      writeStorage('streak7_habits', updatedHabits);
      writeStorage('streak7_activityLog', updatedLog);
      writeStorage('streak7_streakFreezes', updatedFreezes);
      writeStorage('streak7_bestStreak', nextBest);
      localStorage.setItem('streak7_lastHabitResetDate', todayIso);

      await syncPatchToFirestore({
        habits: updatedHabits,
        activityLog: updatedLog,
        streakFreezes: updatedFreezes,
        bestStreak: nextBest,
        lastHabitResetDate: todayIso,
      });
    },
    [activityLog, streakFreezes, storedBestStreak, syncPatchToFirestore]
  );

  const addHabit = useCallback(
    async (title: string, category: string) => {
      const trimmed = title.trim();
      if (!trimmed) return;
      const newHabit: Habit = {
        id: Date.now(),
        title: trimmed,
        streak: 0,
        bestStreak: 0,
        category,
        completed: false,
        isActive: true,
      };
      showToast('Habit added');
      await saveHabitsState([...habits, newHabit]);
    },
    [habits, saveHabitsState, showToast]
  );

  const editHabit = useCallback(
    async (id: number, title: string, category: string) => {
      const trimmed = title.trim();
      if (!trimmed) return;
      const updated = habits.map((h) => (h.id === id ? { ...h, title: trimmed, category } : h));
      await saveHabitsState(updated);
    },
    [habits, saveHabitsState]
  );

  const toggleHabit = useCallback(
    async (id: number) => {
      const todayIso = getIsoDateStr();
      const yesterdayIso = getYesterdayIsoDateStr();
      const shortKey = formatShortDate();
      let wasCompleted = false;
      let earnedMilestone: string | null = null;
      let nextFreezes = streakFreezes;

      const updated = habits.map((h) => {
        if (h.id !== id) return h;
        wasCompleted = !h.completed;
        if (wasCompleted) {
          const newStreak = (h.streak || 0) + 1;
          const milestone = getStreakMilestoneLabel(newStreak);
          if (milestone) {
            earnedMilestone = `${h.title}: ${milestone}!`;
            if (nextFreezes < MAX_STREAK_FREEZES) {
              nextFreezes += 1;
            }
          }
          return {
            ...h,
            completed: true,
            streak: newStreak,
            bestStreak: Math.max(h.bestStreak || 0, newStreak),
            prevLastCompletedDate: h.lastCompletedDate,
            lastCompletedDate: todayIso,
          };
        }

        const newStreak = Math.max(0, (h.streak || 0) - 1);
        const restoredDate = h.prevLastCompletedDate ?? (newStreak > 0 ? yesterdayIso : undefined);
        return {
          ...h,
          completed: false,
          streak: newStreak,
          lastCompletedDate: restoredDate,
          prevLastCompletedDate: undefined,
        };
      });

      const currentCount = activityLog[todayIso] ?? activityLog[shortKey] ?? 0;
      const newCount = wasCompleted ? currentCount + 1 : Math.max(0, currentCount - 1);
      const updatedLog = { ...activityLog, [todayIso]: newCount };
      if (shortKey !== todayIso && shortKey in updatedLog) {
        delete updatedLog[shortKey];
      }

      await saveHabitsState(updated, updatedLog, nextFreezes);
      if (earnedMilestone) {
        showToast(`Milestone reached — ${earnedMilestone} (+1 Streak Freeze)`);
      }
    },
    [habits, activityLog, streakFreezes, saveHabitsState, showToast]
  );

  const deleteHabit = useCallback(
    async (id: number) => {
      const removed = habits.find((h) => h.id === id);
      if (!removed) return;
      const updated = habits.filter((h) => h.id !== id);
      await saveHabitsState(updated);

      showToast(`Deleted "${removed.title}"`, 'Undo', async () => {
        const current = readStorage<Habit[]>('streak7_habits', []);
        const restored = [...current, removed];
        dismissToast();
        await saveHabitsState(restored);
      });
    },
    [habits, saveHabitsState, showToast, dismissToast]
  );

  const seedStarterHabits = useCallback(async () => {
    if (habits.length > 0) return;
    const starters = createStarterHabits();
    await saveHabitsState(starters);
    showToast('3 starter habits added! Check one off to start your streak.');
  }, [habits.length, saveHabitsState, showToast]);

  const persistDiary = useCallback(
    async (updatedEntries: DiaryEntry[]) => {
      setDiaryEntries(updatedEntries);
      writeStorage('streak7_diaryEntries', updatedEntries);
      await syncPatchToFirestore({ diaryEntries: updatedEntries });
    },
    [syncPatchToFirestore]
  );

  const addDiaryEntry = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      const newEntry: DiaryEntry = {
        id: Date.now(),
        date: formatLongDate(),
        title: formatDiaryTitle(trimmed, 25),
        snippet: trimmed,
      };
      showToast('Diary entry added');
      await persistDiary([newEntry, ...diaryEntries]);
    },
    [diaryEntries, persistDiary, showToast]
  );

  const editDiaryEntry = useCallback(
    async (id: number, text: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      const updated = diaryEntries.map((item) =>
        item.id === id ? { ...item, title: formatDiaryTitle(trimmed, 25), snippet: trimmed } : item
      );
      await persistDiary(updated);
    },
    [diaryEntries, persistDiary]
  );

  const deleteDiaryEntry = useCallback(
    async (id: number) => {
      const updated = diaryEntries.filter((item) => item.id !== id);
      await persistDiary(updated);
    },
    [diaryEntries, persistDiary]
  );

  const toggleFavoriteQuote = useCallback(
    async (quote: Quote) => {
      const exists = favoriteQuotes.some((q) => q.quote === quote.quote);
      const updated = exists
        ? favoriteQuotes.filter((q) => q.quote !== quote.quote)
        : [quote, ...favoriteQuotes];
      setFavoriteQuotes(updated);
      writeStorage('streak7_favoriteQuotes', updated);
      await syncPatchToFirestore({ favoriteQuotes: updated });
    },
    [favoriteQuotes, syncPatchToFirestore]
  );

  const value = useMemo(
    () => ({
      user,
      authResolved,
      userName,
      setUserName,
      tasks,
      habits,
      diaryEntries,
      activityLog,
      bestStreak,
      streakFreezes,
      favoriteQuotes,
      toast,
      dismissToast,
      showToast,
      addTask,
      toggleTask,
      deleteTask,
      addHabit,
      editHabit,
      toggleHabit,
      deleteHabit,
      seedStarterHabits,
      addDiaryEntry,
      editDiaryEntry,
      deleteDiaryEntry,
      toggleFavoriteQuote,
    }),
    [
      user,
      authResolved,
      userName,
      tasks,
      habits,
      diaryEntries,
      activityLog,
      bestStreak,
      streakFreezes,
      favoriteQuotes,
      toast,
      dismissToast,
      showToast,
      addTask,
      toggleTask,
      deleteTask,
      addHabit,
      editHabit,
      toggleHabit,
      deleteHabit,
      seedStarterHabits,
      addDiaryEntry,
      editDiaryEntry,
      deleteDiaryEntry,
      toggleFavoriteQuote,
    ]
  );

  return <UserDataContext.Provider value={value}>{children}</UserDataContext.Provider>;
};

