import { useState, useEffect, useMemo, FC } from 'react';
import { Menu, CheckSquare, Square, Trash2, Download } from 'lucide-react';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import { db, auth } from './firebase';
import Sidebar from './Sidebar';
import GlowCard from './GlowCard';
import './Dashboard.css';
import { OnNavigateFn, Task, Habit } from './types';
import { getDailyQuote, Quote } from './quotes';
import { usePWAInstall } from './usePWAInstall';
import { PWAInstallModal } from './PWAInstallModal';

export interface DashboardProps {
  userName?: string;
  onNavigate: OnNavigateFn;
}

const getTodayDateStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const Dashboard: FC<DashboardProps> = ({ userName, onNavigate }) => {
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(false);
  const { isModalOpen, setIsModalOpen, triggerInstall } = usePWAInstall();
  const [tasks, setTasks] = useState<Task[]>(() => {
    try {
      const todayStr = getTodayDateStr();
      const lastReset = localStorage.getItem('streak7_lastTaskResetDate');
      if (lastReset && lastReset !== todayStr) {
        localStorage.setItem('streak7_tasks', JSON.stringify([]));
        localStorage.setItem('streak7_lastTaskResetDate', todayStr);
        return [];
      }
      const saved = localStorage.getItem('streak7_tasks');
      return saved ? JSON.parse(saved) : [];
    } catch (e) {
      return [];
    }
  });
  const [habits, setHabits] = useState<Habit[]>(() => {
    try {
      const saved = localStorage.getItem('streak7_habits');
      return saved ? JSON.parse(saved) : [];
    } catch (e) {
      return [];
    }
  });
  const [newTaskTitle, setNewTaskTitle] = useState<string>('');
  const [showAddTaskInput, setShowAddTaskInput] = useState<boolean>(false);
  const [diaryInput, setDiaryInput] = useState<string>('');

  const currentQuote: Quote = useMemo(() => getDailyQuote(), []);

  useEffect(() => {
    const todayStr = getTodayDateStr();
    const lastReset = localStorage.getItem('streak7_lastTaskResetDate');
    if (lastReset && lastReset !== todayStr) {
      saveTasksToFirestore([]);
      localStorage.setItem('streak7_lastTaskResetDate', todayStr);
    }

    // Set timer for sharp 12:00 AM Midnight reset
    const now = new Date();
    const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0);
    const msUntilMidnight = nextMidnight.getTime() - now.getTime();

    const midnightTimer = setTimeout(() => {
      const newTodayStr = getTodayDateStr();
      saveTasksToFirestore([]);
      localStorage.setItem('streak7_lastTaskResetDate', newTodayStr);
    }, msUntilMidnight);

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) return;
      try {
        const userDocRef = doc(db, 'users', user.uid);
        const userDoc = await getDoc(userDocRef);
        if (userDoc.exists()) {
          const data = userDoc.data();
          const firestoreResetDate = data.lastTaskResetDate;
          const currentToday = getTodayDateStr();

          if (firestoreResetDate && firestoreResetDate !== currentToday) {
            setTasks([]);
            localStorage.setItem('streak7_tasks', JSON.stringify([]));
            localStorage.setItem('streak7_lastTaskResetDate', currentToday);
            await setDoc(userDocRef, { tasks: [], lastTaskResetDate: currentToday }, { merge: true });
          } else if (data.tasks !== undefined) {
            setTasks(data.tasks);
            localStorage.setItem('streak7_tasks', JSON.stringify(data.tasks));
          }
          if (data.habits !== undefined) {
            setHabits(data.habits);
            localStorage.setItem('streak7_habits', JSON.stringify(data.habits));
          }
        }
      } catch (err) {
        console.error('Firestore load error:', err);
      }
    });
    return () => {
      clearTimeout(midnightTimer);
      unsubscribe();
    };
  }, []);

  const saveTasksToFirestore = async (updatedTasks: Task[]) => {
    const todayStr = getTodayDateStr();
    setTasks(updatedTasks);
    try {
      localStorage.setItem('streak7_tasks', JSON.stringify(updatedTasks));
      localStorage.setItem('streak7_lastTaskResetDate', todayStr);
    } catch (e) {
      console.error('LocalStorage write error:', e);
    }
    if (!auth.currentUser) return;
    try {
      const userDocRef = doc(db, 'users', auth.currentUser.uid);
      await setDoc(userDocRef, { tasks: updatedTasks, lastTaskResetDate: todayStr }, { merge: true });
    } catch (err) {
      console.error('Firestore save error:', err);
    }
  };

  const handleDeleteTask = (id: number, e: React.MouseEvent) => {
    e.stopPropagation();
    const updated = tasks.filter(t => t.id !== id);
    saveTasksToFirestore(updated);
  };

  const toggleTask = (id: number) => {
    const updated = tasks.map(t => t.id === id ? { ...t, completed: !t.completed } : t);
    saveTasksToFirestore(updated);
  };

  const handleAddTask = () => {
    if (!newTaskTitle.trim()) return;
    const newTask: Task = {
      id: Date.now(),
      title: newTaskTitle.trim(),
      completed: false,
      isRed: true
    };
    const updated = [...tasks, newTask];
    saveTasksToFirestore(updated);
    setNewTaskTitle('');
    setShowAddTaskInput(false);
  };

  const [isEntryAdded, setIsEntryAdded] = useState<boolean>(false);

  const handleAddDiaryEntry = async () => {
    if (!diaryInput.trim()) return;
    
    const textToSave = diaryInput.trim();
    const newEntry = {
      id: Date.now(),
      date: new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }),
      title: textToSave.length > 28 ? textToSave.slice(0, 28) + '...' : textToSave,
      snippet: textToSave
    };

    let existingEntries: Array<{ id: number; date: string; title: string; snippet: string }> = [];
    try {
      const saved = localStorage.getItem('streak7_diaryEntries');
      existingEntries = saved ? JSON.parse(saved) : [];
    } catch (e) {
      existingEntries = [];
    }

    const updatedEntries = [newEntry, ...existingEntries];
    
    try {
      localStorage.setItem('streak7_diaryEntries', JSON.stringify(updatedEntries));
    } catch (e) {
      console.error('LocalStorage write error:', e);
    }

    if (auth.currentUser) {
      try {
        const userDocRef = doc(db, 'users', auth.currentUser.uid);
        await setDoc(userDocRef, { diaryEntries: updatedEntries }, { merge: true });
      } catch (err) {
        console.error('Failed to sync diary entry to Firestore:', err);
      }
    }

    // Immediately clear text input and display success message banner
    setDiaryInput('');
    setIsEntryAdded(true);

    setTimeout(() => {
      setIsEntryAdded(false);
    }, 3000);
  };

  // Real-Time Stats Calculations
  const currentStreak = useMemo(() => {
    if (habits.length === 0) return 0;
    const maxStreak = Math.max(...habits.map(h => h.streak || 0));
    return maxStreak > 0 ? maxStreak : 0;
  }, [habits]);

  const bestStreak = useMemo(() => {
    if (habits.length === 0) return 0;
    return Math.max(...habits.map(h => h.streak || 0));
  }, [habits]);

  const activeHabitsCount = useMemo(() => habits.length, [habits]);

  const progressPercent = useMemo(() => {
    const totalItems = tasks.length + habits.length;
    if (totalItems === 0) return 0;
    const completedItems = tasks.filter(t => t.completed).length + habits.filter(h => h.completed).length;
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
          <h2 className="topbar-title">Welcome back, {userName || 'Name'}</h2>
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
                tasks.map(task => (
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
