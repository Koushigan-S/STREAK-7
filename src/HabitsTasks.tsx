import { useState, useMemo, useEffect, FC } from 'react';
import { Menu, CheckSquare, Square, X, Trash2, Download } from 'lucide-react';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import { db, auth } from './firebase';
import Sidebar from './Sidebar';
import GlowCard from './GlowCard';
import './HabitsTasks.css';
import { OnNavigateFn, Habit, Task } from './types';
import { usePWAInstall } from './usePWAInstall';
import { PWAInstallModal } from './PWAInstallModal';
import {
  HABIT_CATEGORIES,
  readStorage,
  writeStorage,
  getIsoDateStr,
  getYesterdayIsoDateStr,
  formatShortDate,
  getDaysInYear,
  rolloverDailyTasks,
  rolloverDailyHabits,
  computeBestStreak,
} from './appUtils';

export interface HabitsTasksProps {
  userName?: string;
  onNavigate: OnNavigateFn;
}

export interface GitHubHeatmapDay {
  id: number;
  date: Date;
  dateStr: string;
  count: number;
  level: number;
  isPlaceholder?: boolean;
}

const generateYearHeatmapData = (year: number, activityLog: Record<string, number>): GitHubHeatmapDay[] => {
  const jan1 = new Date(year, 0, 1);
  // Align Jan 1 to Monday=0..Sunday=6 row in the 7-row column grid
  const leadingEmpty = (jan1.getDay() + 6) % 7;
  const totalDays = getDaysInYear(year);
  const days: GitHubHeatmapDay[] = [];

  for (let p = 0; p < leadingEmpty; p++) {
    days.push({
      id: -(p + 1),
      date: jan1,
      dateStr: '',
      count: 0,
      level: 0,
      isPlaceholder: true,
    });
  }

  for (let i = 0; i < totalDays; i++) {
    const d = new Date(year, 0, 1 + i);
    const isoKey = getIsoDateStr(d);
    const shortKey = formatShortDate(d);
    const count = activityLog[isoKey] ?? activityLog[shortKey] ?? 0;

    days.push({
      id: i,
      date: d,
      dateStr: shortKey,
      count,
      level: Math.min(count, 4),
    });
  }
  return days;
};

const HabitsTasks: FC<HabitsTasksProps> = ({ onNavigate }) => {
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(false);
  const { isModalOpen, setIsModalOpen, triggerInstall } = usePWAInstall();
  const [isAddModalOpen, setIsAddModalOpen] = useState<boolean>(false);
  const [newHabitTitle, setNewHabitTitle] = useState<string>('');
  const [activeFilter, setActiveFilter] = useState<string>('All');
  const currentYear = new Date().getFullYear();
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [hoveredDay, setHoveredDay] = useState<GitHubHeatmapDay | null>(null);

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

  const [activityLog, setActivityLog] = useState<Record<string, number>>(() =>
    readStorage<Record<string, number>>('streak7_activityLog', {})
  );
  const [storedBestStreak, setStoredBestStreak] = useState<number>(() =>
    readStorage<number>('streak7_bestStreak', 0)
  );

  const filters = ['All', ...HABIT_CATEGORIES];
  const years = useMemo(() => [currentYear, currentYear - 1, currentYear - 2], [currentYear]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) return;
      try {
        const userDocRef = doc(db, 'users', user.uid);
        const userDoc = await getDoc(userDocRef);
        if (userDoc.exists()) {
          const data = userDoc.data();
          const currentToday = getIsoDateStr();
          const patch: Record<string, unknown> = {};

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

          if (data.activityLog !== undefined) {
            setActivityLog(data.activityLog);
            writeStorage('streak7_activityLog', data.activityLog);
          }

          if (data.bestStreak !== undefined) {
            setStoredBestStreak(data.bestStreak);
            writeStorage('streak7_bestStreak', data.bestStreak);
          }

          if (Object.keys(patch).length > 0) {
            await setDoc(userDocRef, patch, { merge: true });
          }
        }
      } catch (err) {
        console.error('Failed to fetch user data from Firestore:', err);
      }
    });
    return () => unsubscribe();
  }, []);

  const saveHabits = async (updatedHabits: Habit[], updatedActivityLog?: Record<string, number>) => {
    const todayIso = getIsoDateStr();
    const newLog = updatedActivityLog ?? activityLog;
    const nextBestStreak = computeBestStreak(updatedHabits, storedBestStreak);

    setHabits(updatedHabits);
    if (updatedActivityLog) setActivityLog(updatedActivityLog);
    if (nextBestStreak !== storedBestStreak) setStoredBestStreak(nextBestStreak);

    writeStorage('streak7_habits', updatedHabits);
    writeStorage('streak7_activityLog', newLog);
    writeStorage('streak7_bestStreak', nextBestStreak);
    localStorage.setItem('streak7_lastHabitResetDate', todayIso);

    if (!auth.currentUser) return;
    try {
      const userDocRef = doc(db, 'users', auth.currentUser.uid);
      await setDoc(
        userDocRef,
        {
          habits: updatedHabits,
          activityLog: newLog,
          bestStreak: nextBestStreak,
          lastHabitResetDate: todayIso,
        },
        { merge: true }
      );
    } catch (err) {
      console.error('Failed to save habits to Firestore:', err);
    }
  };

  const handleDeleteHabit = (id: number, e: React.MouseEvent) => {
    e.stopPropagation();
    const updated = habits.filter((h) => h.id !== id);
    saveHabits(updated);
  };

  const toggleHabit = (id: number) => {
    const todayIso = getIsoDateStr();
    const yesterdayIso = getYesterdayIsoDateStr();
    const shortKey = formatShortDate();
    let wasCompleted = false;

    const updated = habits.map((h) => {
      if (h.id !== id) return h;

      wasCompleted = !h.completed;
      if (wasCompleted) {
        const newStreak = (h.streak || 0) + 1;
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
    const updatedActivityLog = { ...activityLog, [todayIso]: newCount };
    if (shortKey !== todayIso && shortKey in updatedActivityLog) {
      delete updatedActivityLog[shortKey];
    }

    saveHabits(updated, updatedActivityLog);
  };

  const handleAddHabit = () => {
    if (!newHabitTitle.trim()) return;
    const category = activeFilter !== 'All' ? activeFilter : 'Health';
    const newHabit: Habit = {
      id: Date.now(),
      title: newHabitTitle.trim(),
      streak: 0,
      bestStreak: 0,
      category,
      completed: false,
      isActive: true,
    };
    const updated = [...habits, newHabit];
    saveHabits(updated);
    setNewHabitTitle('');
    setIsAddModalOpen(false);
  };

  const yearHeatmapData = useMemo(() => generateYearHeatmapData(selectedYear, activityLog), [selectedYear, activityLog]);

  const totalCompletedInYear = useMemo(() => {
    return yearHeatmapData.reduce((sum, d) => sum + d.count, 0);
  }, [yearHeatmapData]);

  const dailyProgressPercent = useMemo(() => {
    const totalItems = habits.length + tasks.length;
    if (totalItems === 0) return 0;
    const completedItems = habits.filter((h) => h.completed).length + tasks.filter((t) => t.completed).length;
    return Math.round((completedItems / totalItems) * 100);
  }, [habits, tasks]);

  const filteredHabits = useMemo(
    () => habits.filter((h) => activeFilter === 'All' || h.category === activeFilter),
    [habits, activeFilter]
  );

  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  return (
    <div className="dashboard-layout habits-layout">
      <Sidebar isOpen={isSidebarOpen} toggleSidebar={() => setIsSidebarOpen(false)} onNavigate={onNavigate} active="habits" />
      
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
          <h2 className="topbar-title">Habits / Tasks</h2>
        </GlowCard>

        <div className="dashboard-grid habits-stats-grid">
          <GlowCard className="widget-card progress-widget progress-card">
            <h3 className="widget-title">Daily Level Progress</h3>
            <div className="progress-bar-container">
              <div className="progress-bar-fill" style={{ width: `${dailyProgressPercent}%` }}></div>
              <span className="progress-text">{dailyProgressPercent} %</span>
            </div>
          </GlowCard>
          <GlowCard className="stat-card active-habits-card">
            <h3 className="stat-title">Active Habits</h3>
            <p className="stat-value">{habits.length}</p>
          </GlowCard>
        </div>

        <GlowCard className="habits-main-card">
          <button className="add-habit-btn" onClick={() => setIsAddModalOpen(true)}>
            Add Habit
          </button>

          <div className="filters-row">
            {filters.map((filter) => (
              <button 
                key={filter} 
                className={`filter-btn ${activeFilter === filter ? 'active' : ''}`}
                onClick={() => setActiveFilter(filter)}
              >
                {filter}
              </button>
            ))}
          </div>

          <div className="habits-split-view">
            
            <div className="habits-list-col">
              <h3 className="habits-col-title">My Habits ({filteredHabits.length})</h3>
              <div className="habits-scroll-area">
                {filteredHabits.length === 0 ? (
                  <p style={{ color: 'var(--color-text-muted)', fontSize: '0.95rem', padding: '1rem 0', margin: 0 }}>
                    No habits created yet. Click 'Add Habit' above to get started!
                  </p>
                ) : (
                  filteredHabits.map((habit) => (
                    <div 
                      key={habit.id} 
                      className={`habit-list-item ${habit.isActive ? 'active-border' : ''}`}
                      onClick={() => toggleHabit(habit.id)}
                    >
                      <div className="habit-item-left">
                        {habit.completed ? <CheckSquare size={20} className="task-icon" /> : <Square size={20} className="task-icon" />}
                        <div className="habit-info">
                          <span className="habit-title">{habit.title}</span>
                          <span className="habit-streak">( {habit.streak} Day Streak)</span>
                        </div>
                      </div>
                      <div className="habit-item-right" style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                        <div className="habit-category-tag">
                          {habit.category}
                        </div>
                        <button 
                          className="delete-habit-btn"
                          title="Delete habit permanently"
                          onClick={(e) => handleDeleteHabit(habit.id, e)}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="github-heatmap-container">
              <div className="github-heatmap-header">
                <h3 className="github-heatmap-title">{totalCompletedInYear} completions in {selectedYear}</h3>
              </div>

              <div className="github-heatmap-wrapper">
                <div className="github-heatmap-box">
                  <div className="github-heatmap-inner">
                    <div className="github-months-row">
                      <span style={{ width: '28px' }}></span>
                      {months.map((m) => (
                        <span key={m} className="github-month-label">{m}</span>
                      ))}
                    </div>

                    <div className="github-matrix-container">
                      <div className="github-days-col">
                        <span className="github-day-label"></span>
                        <span className="github-day-label">Mon</span>
                        <span className="github-day-label"></span>
                        <span className="github-day-label">Wed</span>
                        <span className="github-day-label"></span>
                        <span className="github-day-label">Fri</span>
                        <span className="github-day-label"></span>
                      </div>

                      <div className="github-grid-52">
                        {yearHeatmapData.map((day) =>
                          day.isPlaceholder ? (
                            <div key={day.id} className="github-cell placeholder" aria-hidden="true" />
                          ) : (
                            <div
                              key={day.id}
                              className={`github-cell level-${day.level} ${hoveredDay?.id === day.id ? 'hovered' : ''}`}
                              onMouseEnter={() => setHoveredDay(day)}
                              onMouseLeave={() => setHoveredDay(null)}
                              title={`${day.count} completions on ${day.dateStr}`}
                            ></div>
                          )
                        )}
                      </div>
                    </div>

                    <div className="github-heatmap-footer">
                      <span>
                        {hoveredDay ? (
                          <strong>{hoveredDay.count} completions on {hoveredDay.dateStr}</strong>
                        ) : (
                          'Hover over days to view completion history'
                        )}
                      </span>

                      <div className="github-legend">
                        <span>Less</span>
                        <div className="github-cell level-0 github-legend-cell"></div>
                        <div className="github-cell level-1 github-legend-cell"></div>
                        <div className="github-cell level-2 github-legend-cell"></div>
                        <div className="github-cell level-3 github-legend-cell"></div>
                        <div className="github-cell level-4 github-legend-cell"></div>
                        <span>More</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="github-years-list">
                  {years.map((year) => (
                    <button
                      key={year}
                      className={`github-year-btn ${selectedYear === year ? 'active' : ''}`}
                      onClick={() => setSelectedYear(year)}
                    >
                      {year}
                    </button>
                  ))}
                </div>
              </div>
            </div>

          </div>
        </GlowCard>

      </div>

      {/* Add Habit Modal */}
      {isAddModalOpen && (
        <div className="modal-overlay" onClick={() => setIsAddModalOpen(false)}>
          <GlowCard className="modal-card" onClick={(e: React.MouseEvent) => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
              <h3 className="modal-title" style={{ margin: 0 }}>Add Habit</h3>
              <button 
                onClick={() => setIsAddModalOpen(false)}
                title="Cancel"
                className="modal-close-btn"
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--color-text-muted)',
                  cursor: 'pointer',
                  padding: '4px',
                  borderRadius: '6px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  transition: 'color 0.2s, background-color 0.2s'
                }}
              >
                <X size={20} />
              </button>
            </div>
            <input 
              type="text" 
              className="modal-input" 
              placeholder="Enter Habit" 
              value={newHabitTitle}
              onChange={(e) => setNewHabitTitle(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleAddHabit()}
              autoFocus
            />
            <button className="modal-submit-btn" onClick={handleAddHabit}>
              Add
            </button>
          </GlowCard>
        </div>
      )}
      <PWAInstallModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} />
    </div>
  );
};

export default HabitsTasks;
