import { useState, useEffect, useMemo, useCallback, useRef, FC } from 'react';
import { Menu, CheckSquare, Square, Trash2, Download } from 'lucide-react';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import { db, auth } from './firebase';
import Sidebar from './Sidebar';
import GlowCard from './GlowCard';
import './Dashboard.css';
import { OnNavigateFn, Task, Habit, DiaryEntry } from './types';
import { getDailyQuote, Quote } from './quotes';
import { usePWAInstall } from './usePWAInstall';
import { PWAInstallModal } from './PWAInstallModal';
import {
  readStorage,
  writeStorage,
  getIsoDateStr,
  formatLongDate,
  rolloverDailyTasks,
  rolloverDailyHabits,
  computeBestStreak,
  formatDiaryTitle,
} from './appUtils';

export interface DashboardProps {
  userName?: string;
  onNavigate: OnNavigateFn;
}

const Dashboard: FC<DashboardProps> = ({ userName, onNavigate }) => {
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(false);
  const { isModalOpen, setIsModalOpen, triggerInstall } = usePWAInstall();

  const [tasks, setTasks] = useState<Task[]>(() => {
    const saved = readStorage<Task[]>('streak7_tasks', []);
    const lastReset = localStorage.getItem('streak7_lastTaskResetDate');
    const { tasks: rolledTasks, didReset } = rolloverDailyTasks(saved, lastReset);
    if (didReset) {
      writeStorage('streak7_tasks', rolledTasks);
      localStorage.setItem('streak7_lastTaskResetDate', getIsoDateStr());
    }
    return rolledTasks;
  });

  const [habits, setHabits] = useState<Habit[]>(() => {
    const saved = readStorage<Habit[]>('streak7_habits', []);
    const lastReset = localStorage.getItem('streak7_lastHabitResetDate');
    const { habits: rolledHabits, didReset } = rolloverDailyHabits(saved, lastReset);
    if (didReset) {
      writeStorage('streak7_habits', rolledHabits);
      localStorage.setItem('streak7_lastHabitResetDate', getIsoDateStr());
    }
    return rolledHabits;
  });

  const [activityLog, setActivityLog] = useState<Record<string, number>>(() =>
    readStorage<Record<string, number>>('streak7_activityLog', {})
  );
  const [storedBestStreak, setStoredBestStreak] = useState<number>(() =>
    readStorage<number>('streak7_bestStreak', 0)
  );
  const [newTaskTitle, setNewTaskTitle] = useState<string>('');
  const [showAddTaskInput, setShowAddTaskInput] = useState<boolean>(false);
  const [diaryInput, setDiaryInput] = useState<string>('');
  const [isEntryAdded, setIsEntryAdded] = useState<boolean>(false);
  const entryToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const currentQuote: Quote = useMemo(() => getDailyQuote(), []);

  const saveTasksToFirestore = useCallback(
    async (updatedTasks: Task[], updatedLog?: Record<string, number>) => {
      const todayStr = getIsoDateStr();
      const logToSave = updatedLog ?? activityLog;
      setTasks(updatedTasks);
      if (updatedLog) setActivityLog(updatedLog);

      writeStorage('streak7_tasks', updatedTasks);
      localStorage.setItem('streak7_lastTaskResetDate', todayStr);
      if (updatedLog) writeStorage('streak7_activityLog', updatedLog);

      if (!auth.currentUser) return;
      try {
        const userDocRef = doc(db, 'users', auth.currentUser.uid);
        await setDoc(
          userDocRef,
          {
            tasks: updatedTasks,
            lastTaskResetDate: todayStr,
            ...(updatedLog ? { activityLog: logToSave } : {}),
          },
          { merge: true }
        );
      } catch (err) {
        console.error('Firestore save error:', err);
      }
    },
    [activityLog]
  );

  useEffect(() => {
    // Schedule sharp 12:00 AM midnight rollover for both tasks and habits
    const now = new Date();
    const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0);
    const msUntilMidnight = nextMidnight.getTime() - now.getTime();

    const midnightTimer = setTimeout(async () => {
      const newTodayStr = getIsoDateStr();
      const rolledHabitsResult = rolloverDailyHabits(
        readStorage<Habit[]>('streak7_habits', []),
        localStorage.getItem('streak7_lastHabitResetDate'),
        newTodayStr
      );
      setTasks([]);
      setHabits(rolledHabitsResult.habits);
      writeStorage('streak7_tasks', []);
      writeStorage('streak7_habits', rolledHabitsResult.habits);
      localStorage.setItem('streak7_lastTaskResetDate', newTodayStr);
      localStorage.setItem('streak7_lastHabitResetDate', newTodayStr);

      if (auth.currentUser) {
        try {
          await setDoc(
            doc(db, 'users', auth.currentUser.uid),
            {
              tasks: [],
              lastTaskResetDate: newTodayStr,
              habits: rolledHabitsResult.habits,
              lastHabitResetDate: newTodayStr,
            },
            { merge: true }
          );
        } catch (err) {
          console.error('Midnight Firestore reset error:', err);
        }
      }
    }, msUntilMidnight);

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) return;
      try {
        const userDocRef = doc(db, 'users', user.uid);
        const userDoc = await getDoc(userDocRef);
        if (userDoc.exists()) {
          const data = userDoc.data();
          const currentToday = getIsoDateStr();
          const patch: Record<string, unknown> = {};

          if (data.tasks !== undefined) {
            const taskRollover = rolloverDailyTasks(data.tasks, data.lastTaskResetDate, currentToday);
            setTasks(taskRollover.tasks);
            writeStorage('streak7_tasks', taskRollover.tasks);
            localStorage.setItem('streak7_lastTaskResetDate', currentToday);
            if (taskRollover.didReset) {
              patch.tasks = taskRollover.tasks;
              patch.lastTaskResetDate = currentToday;
            }
          }

          if (data.habits !== undefined) {
            const habitRollover = rolloverDailyHabits(data.habits, data.lastHabitResetDate, currentToday);
            setHabits(habitRollover.habits);
            writeStorage('streak7_habits', habitRollover.habits);
            localStorage.setItem('streak7_lastHabitResetDate', currentToday);
            if (habitRollover.didReset) {
              patch.habits = habitRollover.habits;
              patch.lastHabitResetDate = currentToday;
            }
          }

          if (data.activityLog !== undefined) {
            setActivityLog(data.activityLog);
            writeStorage('streak7_activityLog', data.activityLog);
          }

          if (data.bestStreak !== undefined) {
            setStoredBestStreak(data.bestStreak);
            writeStorage('streak7_bestStreak', data.bestStreak);
          }

          if (data.diaryEntries !== undefined) {
            writeStorage('streak7_diaryEntries', data.diaryEntries);
          }

          if (Object.keys(patch).length > 0) {
            await setDoc(userDocRef, patch, { merge: true });
          }
        }
      } catch (err) {
        console.error('Firestore load error:', err);
      }
    });

    return () => {
      clearTimeout(midnightTimer);
      unsubscribe();
      if (entryToastTimerRef.current) clearTimeout(entryToastTimerRef.current);
    };
  }, []);

  const handleDeleteTask = (id: number, e: React.MouseEvent) => {
    e.stopPropagation();
    const updated = tasks.filter((t) => t.id !== id);
    saveTasksToFirestore(updated);
  };

  const toggleTask = (id: number) => {
    const todayIso = getIsoDateStr();
    let wasCompleted = false;
    const updated = tasks.map((t) => {
      if (t.id === id) {
        wasCompleted = !t.completed;
        return { ...t, completed: wasCompleted };
      }
      return t;
    });

    const currentCount = activityLog[todayIso] || 0;
    const newCount = wasCompleted ? currentCount + 1 : Math.max(0, currentCount - 1);
    const updatedLog = { ...activityLog, [todayIso]: newCount };

    saveTasksToFirestore(updated, updatedLog);
  };

  const handleAddTask = () => {
    if (!newTaskTitle.trim()) return;
    const newTask: Task = {
      id: Date.now(),
      title: newTaskTitle.trim(),
      completed: false,
      isRed: true,
    };
    const updated = [...tasks, newTask];
    saveTasksToFirestore(updated);
    setNewTaskTitle('');
    setShowAddTaskInput(false);
  };

  const handleAddDiaryEntry = async () => {
    const textToSave = diaryInput.trim();
    if (!textToSave) return;

    const newEntry: DiaryEntry = {
      id: Date.now(),
      date: formatLongDate(),
      title: formatDiaryTitle(textToSave, 28),
      snippet: textToSave,
    };

    let existingEntries = readStorage<DiaryEntry[]>('streak7_diaryEntries', []);

    if (auth.currentUser && existingEntries.length === 0) {
      try {
        const snap = await getDoc(doc(db, 'users', auth.currentUser.uid));
        if (snap.exists() && Array.isArray(snap.data().diaryEntries)) {
          existingEntries = snap.data().diaryEntries as DiaryEntry[];
        }
      } catch (err) {
        console.error('Failed to read existing diary entries before saving:', err);
      }
    }

    const updatedEntries = [newEntry, ...existingEntries];
    writeStorage('streak7_diaryEntries', updatedEntries);

    if (auth.currentUser) {
      try {
        const userDocRef = doc(db, 'users', auth.currentUser.uid);
        await setDoc(userDocRef, { diaryEntries: updatedEntries }, { merge: true });
      } catch (err) {
        console.error('Failed to sync diary entry to Firestore:', err);
      }
    }

    setDiaryInput('');
    setIsEntryAdded(true);

    if (entryToastTimerRef.current) clearTimeout(entryToastTimerRef.current);
    entryToastTimerRef.current = setTimeout(() => {
      setIsEntryAdded(false);
    }, 3000);
  };

  const currentStreak = useMemo(() => {
    if (habits.length === 0) return 0;
    return Math.max(0, ...habits.map((h) => h.streak || 0));
  }, [habits]);

  const bestStreak = useMemo(
    () => computeBestStreak(habits, storedBestStreak),
    [habits, storedBestStreak]
  );

  const activeHabitsCount = useMemo(() => habits.length, [habits]);

  const progressPercent = useMemo(() => {
    const totalItems = tasks.length + habits.length;
    if (totalItems === 0) return 0;
    const completedItems =
      tasks.filter((t) => t.completed).length + habits.filter((h) => h.completed).length;
    return Math.round((completedItems / totalItems) * 100);
  }, [tasks, habits]);

  return (
    <div className="dashboard-layout">
      <Sidebar isOpen={isSidebarOpen} toggleSidebar={() => setIsSidebarOpen(false)} onNavigate={onNavigate} active="dashboard" />
      
      <div className={`dashboard-main ${isSidebarOpen ? 'shifted' : ''}`}>
        
        {/* Top Bar */}
        <GlowCard className="topbar">
          <button className="topbar-toggle" onClick={() => setIsSidebarOpen(true)} title="Menu">
            <Menu size={24} />
          </button>
          <button 
            className="topbar-pwa-btn" 
            onClick={triggerInstall} 
            title="Download / Install App to Home Screen"
          >
            <Download size={22} />
          </button>
          <h2 className="topbar-title">Welcome back, {userName || 'Streak Builder'}</h2>
        </GlowCard>

        <div className="dashboard-grid">
          
          {/* Stats Row */}
          <GlowCard className="stat-card">
            <h3 className="stat-title">Current Streak</h3>
            <p className="stat-value">{currentStreak}</p>
          </GlowCard>
          <GlowCard className="stat-card">
            <h3 className="stat-title">Best Streak</h3>
            <p className="stat-value">{bestStreak}</p>
          </GlowCard>
          <GlowCard className="stat-card">
            <h3 className="stat-title">Active Habits</h3>
            <p className="stat-value">{activeHabitsCount}</p>
          </GlowCard>

          {/* Middle Row */}
          <GlowCard className="widget-card progress-widget">
            <h3 className="widget-title">Daily Level Progress</h3>
            <div className="progress-bar-container">
              <div className="progress-bar-fill" style={{ width: `${progressPercent}%` }}></div>
              <span className="progress-text">{progressPercent} %</span>
            </div>
          </GlowCard>
          
          <GlowCard className="widget-card quote-widget">
            <h3 className="widget-title">Quote of the Day</h3>
            <p className="quote-text">"{currentQuote.quote}"</p>
            <p style={{ marginTop: '0.75rem', marginBottom: 0, textAlign: 'right', fontSize: '0.85rem', color: 'var(--color-primary)', fontWeight: 600 }}>— {currentQuote.author}</p>
          </GlowCard>

          {/* Bottom Row */}
          <GlowCard className="widget-card tasks-widget glow-panel">
            <h3 className="widget-title">Today's Task</h3>
            <div className="tasks-list">
              {tasks.length === 0 ? (
                <p style={{ color: 'var(--color-text-muted)', fontSize: '0.95rem', margin: 'auto 0' }}>
                  No tasks created for today yet.
                </p>
              ) : (
                tasks.map((task) => (
                  <div 
                    key={task.id} 
                    className={`task-item ${task.isRed ? 'task-red-border' : ''} ${task.completed ? 'completed' : ''}`}
                    onClick={() => toggleTask(task.id)}
                  >
                    <span className="task-title">{task.title}</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                      {task.completed ? <CheckSquare size={20} className="task-icon" /> : <Square size={20} className="task-icon" />}
                      <button 
                        className="delete-task-btn"
                        title="Delete task"
                        onClick={(e) => handleDeleteTask(task.id, e)}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
            
            {showAddTaskInput ? (
              <div className="add-task-input-container">
                <input 
                  type="text" 
                  className="form-input" 
                  placeholder="Task title..."
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleAddTask()}
                  autoFocus
                />
                <button className="add-task-btn" style={{ margin: 0, width: 'auto' }} onClick={handleAddTask}>Add</button>
              </div>
            ) : (
              <button className="add-task-btn" onClick={() => setShowAddTaskInput(true)}>Add Tasks</button>
            )}
          </GlowCard>
          
          <GlowCard className="widget-card diary-widget">
            <h3 className="widget-title">Diary Entry</h3>
            {isEntryAdded && (
              <div className="diary-toast-success">
                <span>Entry added successfully</span>
                <button className="view-diary-link" onClick={() => onNavigate('diary')}>View Diary</button>
              </div>
            )}
            <textarea 
              className="diary-textarea" 
              placeholder="Type your thoughts...."
              value={diaryInput}
              onChange={(e) => {
                setDiaryInput(e.target.value);
                if (isEntryAdded) setIsEntryAdded(false);
              }}
            ></textarea>
            <button 
              className="add-entry-btn" 
              onClick={handleAddDiaryEntry}
            >
              Add Entry
            </button>
          </GlowCard>

        </div>
      </div>
      <PWAInstallModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} />
    </div>
  );
};

export default Dashboard;
