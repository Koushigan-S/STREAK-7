import { FC, ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User, onAuthStateChanged } from 'firebase/auth';
import {
  DocumentData,
  DocumentSnapshot,
  doc,
  getDocFromServer,
  onSnapshot,
  setDoc,
} from 'firebase/firestore';
import { auth, db } from './firebase';
import { Task, Habit, DiaryEntry, ThemePalette } from './types';
import { Quote } from './quotes';
import { UserDataContext, ToastState } from './userDataStore';
import { applyTheme, getSavedTheme } from './themeUtils';
import { isSoundEnabled, setSoundEnabled as persistSoundEnabled } from './soundEffects';
import { DailyXpGoal, getDailyXpGoal, setDailyXpGoal as persistDailyXpGoal } from './gamificationUtils';
import {
  MAX_STREAK_FREEZES,
  clearAllUserStorage,
  readStorage,
  writeStorage,
  getIsoDateStr,
  getYesterdayIsoDateStr,
  formatShortDate,
  formatLongDate,
  rolloverDailyTasks,
  rolloverDailyHabits,
  computeBestStreak,
  mergeUniqueById,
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
  const [themePalette, setThemePalette] = useState<ThemePalette>(getSavedTheme);
  const [soundEnabled, setSoundEnabledState] = useState<boolean>(isSoundEnabled);
  const [dailyXpGoal, setDailyXpGoalState] = useState<DailyXpGoal>(getDailyXpGoal);

  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSyncErrorRef = useRef<number>(0);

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

  const reportSyncError = useCallback(
    (err: unknown) => {
      console.error('Firestore sync error:', err);
      const now = Date.now();
      if (now - lastSyncErrorRef.current < 15000) return;
      lastSyncErrorRef.current = now;
      const code = typeof err === 'object' && err !== null ? (err as { code?: string }).code : undefined;
      if (code === 'permission-denied') {
        showToast('Cloud sync blocked by Firestore permissions.');
      } else if (code === 'not-found') {
        showToast('Cloud Firestore database is not provisioned yet.');
      } else if (code !== 'unavailable') {
        showToast('Cloud sync failed. Changes saved locally.');
      }
    },
    [showToast]
  );

  const syncPatchToFirestore = useCallback(
    async (patch: Record<string, unknown>) => {
      if (!auth.currentUser) return;
      try {
        await setDoc(doc(db, 'users', auth.currentUser.uid), patch, { merge: true });
        localStorage.setItem('streak7_synced_uid', auth.currentUser.uid);
      } catch (err) {
        reportSyncError(err);
      }
    },
    [reportSyncError]
  );

  const applyRemoteSnapshot = useCallback(
    (uid: string, snap: DocumentSnapshot<DocumentData>) => {
      const currentToday = getIsoDateStr();
      const syncedUid = localStorage.getItem('streak7_synced_uid');
      const hasUnsyncedLocalData = syncedUid === null;
      const userDocRef = doc(db, 'users', uid);

      // First time this account connects and no server doc exists yet: upload local data if any
      if (!snap.exists()) {
        if (snap.metadata.fromCache) return;

        const localTasks = readStorage<Task[]>('streak7_tasks', []);
        const localHabits = readStorage<Habit[]>('streak7_habits', []);
        const localDiary = readStorage<DiaryEntry[]>('streak7_diaryEntries', []);
        const localLog = readStorage<Record<string, number>>('streak7_activityLog', {});
        const localBest = readStorage<number>('streak7_bestStreak', 0);
        const localFreezes = readStorage<number>('streak7_streakFreezes', 1);
        const localQuotes = readStorage<Quote[]>('streak7_favoriteQuotes', []);
        const currentTheme = getSavedTheme();
        const currentSound = isSoundEnabled();
        const currentXpGoal = getDailyXpGoal();
        const authName = auth.currentUser?.displayName?.trim() || auth.currentUser?.email?.split('@')[0];

        const initialDoc: Record<string, unknown> = {
          tasks: localTasks,
          habits: localHabits,
          diaryEntries: localDiary,
          activityLog: localLog,
          bestStreak: computeBestStreak(localHabits, localBest),
          streakFreezes: localFreezes,
          favoriteQuotes: localQuotes,
          themePalette: currentTheme,
          soundEnabled: currentSound,
          dailyXpGoal: currentXpGoal,
          ...(authName ? { displayName: authName } : {}),
          lastTaskResetDate: localStorage.getItem('streak7_lastTaskResetDate') || currentToday,
          lastHabitResetDate: localStorage.getItem('streak7_lastHabitResetDate') || currentToday,
        };

        localStorage.setItem('streak7_synced_uid', uid);
        setDoc(userDocRef, initialDoc, { merge: true }).catch(reportSyncError);
        return;
      }

      const data = snap.data();
      const patch: Record<string, unknown> = {};

      const remoteFreezes =
        typeof data.streakFreezes === 'number'
          ? data.streakFreezes
          : readStorage<number>('streak7_streakFreezes', 1);

      // Tasks
      const remoteTasks = Array.isArray(data.tasks) ? (data.tasks as Task[]) : undefined;
      if (remoteTasks !== undefined) {
        const localTasks = hasUnsyncedLocalData ? readStorage<Task[]>('streak7_tasks', []) : [];
        const baseTasks =
          hasUnsyncedLocalData && localTasks.length > 0
            ? mergeUniqueById(remoteTasks, localTasks)
            : remoteTasks;
        const taskRollover = rolloverDailyTasks(baseTasks, data.lastTaskResetDate, currentToday);
        setTasks(taskRollover.tasks);
        writeStorage('streak7_tasks', taskRollover.tasks);
        localStorage.setItem('streak7_lastTaskResetDate', currentToday);
        if (taskRollover.didReset || baseTasks.length !== remoteTasks.length) {
          patch.tasks = taskRollover.tasks;
          patch.lastTaskResetDate = currentToday;
        }
      } else {
        const localTasks = readStorage<Task[]>('streak7_tasks', []);
        if (localTasks.length > 0) {
          patch.tasks = localTasks;
          patch.lastTaskResetDate = currentToday;
        }
      }

      // Habits
      const remoteHabits = Array.isArray(data.habits) ? (data.habits as Habit[]) : undefined;
      if (remoteHabits !== undefined) {
        const localHabits = hasUnsyncedLocalData ? readStorage<Habit[]>('streak7_habits', []) : [];
        const baseHabits =
          hasUnsyncedLocalData && localHabits.length > 0
            ? mergeUniqueById(remoteHabits, localHabits)
            : remoteHabits;
        const habitRollover = rolloverDailyHabits(
          baseHabits,
          data.lastHabitResetDate,
          remoteFreezes,
          currentToday
        );
        setHabits(habitRollover.habits);
        setStreakFreezes(habitRollover.streakFreezes);
        writeStorage('streak7_habits', habitRollover.habits);
        writeStorage('streak7_streakFreezes', habitRollover.streakFreezes);
        localStorage.setItem('streak7_lastHabitResetDate', currentToday);
        if (habitRollover.didReset || baseHabits.length !== remoteHabits.length) {
          patch.habits = habitRollover.habits;
          patch.lastHabitResetDate = currentToday;
          patch.streakFreezes = habitRollover.streakFreezes;
          if (habitRollover.freezeUsed) {
            showToast('Streak Freeze used! Your active habit streaks were protected.');
          }
        }
      } else {
        const localHabits = readStorage<Habit[]>('streak7_habits', []);
        if (localHabits.length > 0) {
          patch.habits = localHabits;
          patch.lastHabitResetDate = currentToday;
          patch.streakFreezes = remoteFreezes;
        } else if (typeof data.streakFreezes === 'number') {
          setStreakFreezes(data.streakFreezes);
          writeStorage('streak7_streakFreezes', data.streakFreezes);
        }
      }

      // Diary Entries
      const remoteDiary = Array.isArray(data.diaryEntries) ? (data.diaryEntries as DiaryEntry[]) : undefined;
      if (remoteDiary !== undefined) {
        const localDiary = hasUnsyncedLocalData ? readStorage<DiaryEntry[]>('streak7_diaryEntries', []) : [];
        const mergedDiary =
          hasUnsyncedLocalData && localDiary.length > 0
            ? mergeUniqueById(remoteDiary, localDiary)
            : remoteDiary;
        setDiaryEntries(mergedDiary);
        writeStorage('streak7_diaryEntries', mergedDiary);
        if (mergedDiary.length !== remoteDiary.length) {
          patch.diaryEntries = mergedDiary;
        }
      } else {
        const localDiary = readStorage<DiaryEntry[]>('streak7_diaryEntries', []);
        if (localDiary.length > 0) {
          patch.diaryEntries = localDiary;
        }
      }

      // Activity Log
      if (data.activityLog !== undefined && typeof data.activityLog === 'object' && data.activityLog !== null) {
        const remoteLog = data.activityLog as Record<string, number>;
        const localLog = hasUnsyncedLocalData ? readStorage<Record<string, number>>('streak7_activityLog', {}) : {};
        const mergedLog: Record<string, number> = { ...remoteLog };
        let logChanged = false;
        for (const [k, v] of Object.entries(localLog)) {
          if ((mergedLog[k] || 0) < v) {
            mergedLog[k] = v;
            logChanged = true;
          }
        }
        setActivityLog(mergedLog);
        writeStorage('streak7_activityLog', mergedLog);
        if (logChanged) patch.activityLog = mergedLog;
      } else {
        const localLog = readStorage<Record<string, number>>('streak7_activityLog', {});
        if (Object.keys(localLog).length > 0) {
          patch.activityLog = localLog;
        }
      }

      // Best Streak
      if (typeof data.bestStreak === 'number') {
        const localBest = hasUnsyncedLocalData ? readStorage<number>('streak7_bestStreak', 0) : 0;
        const best = Math.max(data.bestStreak, localBest);
        setStoredBestStreak(best);
        writeStorage('streak7_bestStreak', best);
        if (best !== data.bestStreak) patch.bestStreak = best;
      }

      // Favorite Quotes
      if (Array.isArray(data.favoriteQuotes)) {
        setFavoriteQuotes(data.favoriteQuotes as Quote[]);
        writeStorage('streak7_favoriteQuotes', data.favoriteQuotes);
      }

      // Cross-device Preferences (Theme, Sound, Daily XP Goal, Display Name)
      if (
        data.themePalette === 'naruto' ||
        data.themePalette === 'green' ||
        data.themePalette === 'burgundy' ||
        data.themePalette === 'cyan'
      ) {
        setThemePalette(data.themePalette);
        applyTheme(data.themePalette);
      }

      if (typeof data.soundEnabled === 'boolean') {
        setSoundEnabledState(data.soundEnabled);
        persistSoundEnabled(data.soundEnabled);
      }

      if (data.dailyXpGoal === 30 || data.dailyXpGoal === 50 || data.dailyXpGoal === 100) {
        setDailyXpGoalState(data.dailyXpGoal);
        persistDailyXpGoal(data.dailyXpGoal);
      }

      if (typeof data.displayName === 'string' && data.displayName.trim()) {
        setUserName(data.displayName.trim());
      }

      localStorage.setItem('streak7_synced_uid', uid);

      if (Object.keys(patch).length > 0 && !snap.metadata.fromCache) {
        setDoc(userDocRef, patch, { merge: true }).catch(reportSyncError);
      }
    },
    [reportSyncError, showToast]
  );

  // Auth + real-time Firestore snapshot listener + foreground/online resync
  useEffect(() => {
    let unsubscribeSnapshot: (() => void) | null = null;
    let lastServerFetchAt = 0;

    const forceServerSync = () => {
      const currentUser = auth.currentUser;
      if (!currentUser) return;
      const now = Date.now();
      if (now - lastServerFetchAt < 2000) return;
      lastServerFetchAt = now;

      getDocFromServer(doc(db, 'users', currentUser.uid))
        .then((snap) => applyRemoteSnapshot(currentUser.uid, snap))
        .catch(() => {
          // Offline or transient network error; onSnapshot will deliver when online
        });
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        forceServerSync();
      }
    };

    const handleOnline = () => {
      forceServerSync();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('online', handleOnline);
    window.addEventListener('focus', forceServerSync);
    window.addEventListener('pageshow', forceServerSync);

    const unsubscribeAuth = onAuthStateChanged(auth, (currentUser) => {
      if (unsubscribeSnapshot) {
        unsubscribeSnapshot();
        unsubscribeSnapshot = null;
      }

      setUser(currentUser);
      if (currentUser) {
        const prevSyncedUid = localStorage.getItem('streak7_synced_uid');
        if (prevSyncedUid && prevSyncedUid !== currentUser.uid) {
          // Switched Google accounts on this browser: clear previous account's local cache
          clearAllUserStorage();
          setTasks([]);
          setHabits([]);
          setDiaryEntries([]);
          setActivityLog({});
          setStoredBestStreak(0);
          setStreakFreezes(1);
          setFavoriteQuotes([]);
          setThemePalette('green');
          applyTheme('green');
          setSoundEnabledState(true);
          persistSoundEnabled(true);
          setDailyXpGoalState(50);
          persistDailyXpGoal(50);
        }

        setUserName(currentUser.displayName || currentUser.email?.split('@')[0] || 'Streak Builder');

        const userDocRef = doc(db, 'users', currentUser.uid);
        unsubscribeSnapshot = onSnapshot(
          userDocRef,
          (snap) => applyRemoteSnapshot(currentUser.uid, snap),
          (err) => reportSyncError(err)
        );
        // Guarantee an immediate fresh server read on cold PWA/browser startup
        lastServerFetchAt = 0;
        forceServerSync();
      } else {
        // Signed out: reset in-memory state and clear cached user data
        const hadSyncedUid = localStorage.getItem('streak7_synced_uid');
        if (hadSyncedUid) {
          clearAllUserStorage();
          setTasks([]);
          setHabits([]);
          setDiaryEntries([]);
          setActivityLog({});
          setStoredBestStreak(0);
          setStreakFreezes(1);
          setFavoriteQuotes([]);
          setThemePalette('green');
          applyTheme('green');
          setSoundEnabledState(true);
          persistSoundEnabled(true);
          setDailyXpGoalState(50);
          persistDailyXpGoal(50);
        }
        setUserName('');
      }
      setAuthResolved(true);
    });

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('focus', forceServerSync);
      window.removeEventListener('pageshow', forceServerSync);
      if (unsubscribeSnapshot) unsubscribeSnapshot();
      unsubscribeAuth();
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, [applyRemoteSnapshot, reportSyncError]);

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
            ...(h.lastCompletedDate ? { prevLastCompletedDate: h.lastCompletedDate } : {}),
            lastCompletedDate: todayIso,
          };
        }

        const newStreak = Math.max(0, (h.streak || 0) - 1);
        const restoredDate = h.prevLastCompletedDate ?? (newStreak > 0 ? yesterdayIso : undefined);
        const { prevLastCompletedDate: _prev, lastCompletedDate: _last, ...rest } = h;
        void _prev;
        void _last;

        return {
          ...rest,
          completed: false,
          streak: newStreak,
          ...(restoredDate ? { lastCompletedDate: restoredDate } : {}),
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

  const updateThemePalette = useCallback(
    async (theme: ThemePalette) => {
      setThemePalette(theme);
      applyTheme(theme);
      await syncPatchToFirestore({ themePalette: theme });
    },
    [syncPatchToFirestore]
  );

  const updateSoundEnabled = useCallback(
    async (enabled: boolean) => {
      setSoundEnabledState(enabled);
      persistSoundEnabled(enabled);
      await syncPatchToFirestore({ soundEnabled: enabled });
    },
    [syncPatchToFirestore]
  );

  const updateDailyXpGoal = useCallback(
    async (goal: DailyXpGoal) => {
      setDailyXpGoalState(goal);
      persistDailyXpGoal(goal);
      await syncPatchToFirestore({ dailyXpGoal: goal });
    },
    [syncPatchToFirestore]
  );

  const updateDisplayName = useCallback(
    async (name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      setUserName(trimmed);
      await syncPatchToFirestore({ displayName: trimmed });
    },
    [syncPatchToFirestore]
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
      themePalette,
      soundEnabled,
      dailyXpGoal,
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
      updateThemePalette,
      updateSoundEnabled,
      updateDailyXpGoal,
      updateDisplayName,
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
      themePalette,
      soundEnabled,
      dailyXpGoal,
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
      updateThemePalette,
      updateSoundEnabled,
      updateDailyXpGoal,
      updateDisplayName,
    ]
  );

  return <UserDataContext.Provider value={value}>{children}</UserDataContext.Provider>;
};
