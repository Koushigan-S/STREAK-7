import { useState, useEffect, useMemo, useRef, useCallback, FC } from 'react';
import { Menu, CheckSquare, Square, Trash2, Download, RefreshCw, Heart, Shield, X, Sparkles, Flame, Zap, Target, CheckCircle2 } from 'lucide-react';
import Sidebar from './Sidebar';
import GlowCard from './GlowCard';
import MascotBuddy from './MascotBuddy';
import AnimatedNumber from './AnimatedNumber';
import { XpBurstLayer, XpBurst, DayCompleteModal } from './CelebrationEffects';
import { playCheckSound, playCelebrationSound } from './soundEffects';
import { calculateDailyXp, getDailyXpGoal, getCurrentWeekStrip } from './gamificationUtils';
import { formatLongDate } from './appUtils';
import './Dashboard.css';
import { OnNavigateFn } from './types';
import { curatedQuotes, getDailyQuoteIndex, Quote } from './quotes';
import { usePWAInstall } from './usePWAInstall';
import { PWAInstallModal } from './PWAInstallModal';
import { useUserData } from './useUserData';
import { getStreakMilestoneLabel } from './appUtils';

export interface DashboardProps {
  userName?: string;
  onNavigate: OnNavigateFn;
}

const Dashboard: FC<DashboardProps> = ({ userName, onNavigate }) => {
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(false);
  const { isModalOpen, setIsModalOpen, triggerInstall } = usePWAInstall();
  const {
    tasks,
    habits,
    diaryEntries,
    activityLog,
    bestStreak,
    streakFreezes,
    favoriteQuotes,
    addTask,
    toggleTask,
    deleteTask,
    toggleHabit,
    seedStarterHabits,
    addDiaryEntry,
    toggleFavoriteQuote,
  } = useUserData();

  const [newTaskTitle, setNewTaskTitle] = useState<string>('');
  const [showAddTaskInput, setShowAddTaskInput] = useState<boolean>(false);
  const [diaryInput, setDiaryInput] = useState<string>('');
  const [isEntryAdded, setIsEntryAdded] = useState<boolean>(false);
  const [quoteIndex, setQuoteIndex] = useState<number>(getDailyQuoteIndex);
  const [showSavedQuotes, setShowSavedQuotes] = useState<boolean>(false);
  const [savedQuoteIdx, setSavedQuoteIdx] = useState<number>(0);
  const [xpBursts, setXpBursts] = useState<XpBurst[]>([]);
  const [showDayComplete, setShowDayComplete] = useState<boolean>(false);
  const entryToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const burstIdRef = useRef<number>(1);
  const prevProgressRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (entryToastTimerRef.current) clearTimeout(entryToastTimerRef.current);
    };
  }, []);

  const spawnXpBurst = useCallback((x: number, y: number, amount: number) => {
    const id = burstIdRef.current++;
    setXpBursts((prev) => [...prev, { id, x, y, amount }]);
    setTimeout(() => {
      setXpBursts((prev) => prev.filter((b) => b.id !== id));
    }, 950);
  }, []);

  const displayedQuote: Quote = useMemo(() => {
    if (showSavedQuotes && favoriteQuotes.length > 0) {
      return favoriteQuotes[savedQuoteIdx % favoriteQuotes.length];
    }
    return curatedQuotes[quoteIndex % curatedQuotes.length];
  }, [showSavedQuotes, favoriteQuotes, savedQuoteIdx, quoteIndex]);

  const isQuoteSaved = useMemo(
    () => favoriteQuotes.some((q) => q.quote === displayedQuote.quote),
    [favoriteQuotes, displayedQuote]
  );

  const handleNextQuote = () => {
    if (showSavedQuotes && favoriteQuotes.length > 0) {
      setSavedQuoteIdx((prev) => (prev + 1) % favoriteQuotes.length);
    } else {
      setQuoteIndex((prev) => (prev + 1) % curatedQuotes.length);
    }
  };

  const handleAddTask = () => {
    const title = newTaskTitle.trim();
    if (!title) return;
    setNewTaskTitle('');
    setShowAddTaskInput(false);
    void addTask(title);
  };

  const handleCancelAddTask = () => {
    setNewTaskTitle('');
    setShowAddTaskInput(false);
  };

  const handleAddDiaryEntry = () => {
    const text = diaryInput.trim();
    if (!text) return;
    setDiaryInput('');
    setIsEntryAdded(true);
    void addDiaryEntry(text);

    if (entryToastTimerRef.current) clearTimeout(entryToastTimerRef.current);
    entryToastTimerRef.current = setTimeout(() => {
      setIsEntryAdded(false);
    }, 3000);
  };

  const currentStreak = useMemo(() => {
    if (habits.length === 0) return 0;
    return Math.max(0, ...habits.map((h) => h.streak || 0));
  }, [habits]);

  const { totalItems, completedItems, progressPercent } = useMemo(() => {
    const total = tasks.length + habits.length;
    if (total === 0) return { totalItems: 0, completedItems: 0, progressPercent: 0 };
    const completed =
      tasks.filter((t) => t.completed).length + habits.filter((h) => h.completed).length;
    return {
      totalItems: total,
      completedItems: completed,
      progressPercent: Math.round((completed / total) * 100),
    };
  }, [tasks, habits]);

  const dailyXp = useMemo(
    () => calculateDailyXp(habits, tasks, diaryEntries),
    [habits, tasks, diaryEntries]
  );
  const dailyXpGoal = useMemo(() => getDailyXpGoal(), []);
  const weekStrip = useMemo(
    () => getCurrentWeekStrip(activityLog, completedItems),
    [activityLog, completedItems]
  );

  const dailyQuests = useMemo(() => {
    const completedHabitsCount = habits.filter((h) => h.completed).length;
    const completedTasksCount = tasks.filter((t) => t.completed).length;
    const todayLong = formatLongDate(new Date());
    const todayDiaryCount = diaryEntries.filter((e) => e.date === todayLong).length;

    const habitTarget = Math.min(2, Math.max(1, habits.length));
    const taskTarget = Math.max(1, tasks.length);

    return [
      {
        id: 'quest-habits',
        title: `Complete ${habitTarget} ${habitTarget === 1 ? 'Habit' : 'Habits'}`,
        progress: Math.min(completedHabitsCount, habitTarget),
        target: habitTarget,
        reward: '+25 XP',
        done: habits.length > 0 && completedHabitsCount >= habitTarget,
      },
      {
        id: 'quest-diary',
        title: 'Write 1 Diary Reflection',
        progress: Math.min(todayDiaryCount, 1),
        target: 1,
        reward: '+20 XP',
        done: todayDiaryCount >= 1,
      },
      {
        id: 'quest-tasks',
        title: tasks.length > 0 ? "Clear All Today's Tasks" : 'Add & Complete 1 Task',
        progress: Math.min(completedTasksCount, taskTarget),
        target: taskTarget,
        reward: '+15 XP',
        done: tasks.length > 0 && completedTasksCount >= taskTarget,
      },
    ];
  }, [habits, tasks, diaryEntries]);

  useEffect(() => {
    if (prevProgressRef.current !== null && prevProgressRef.current < 100 && progressPercent === 100 && totalItems > 0) {
      playCelebrationSound();
      setShowDayComplete(true);
    }
    prevProgressRef.current = progressPercent;
  }, [progressPercent, totalItems]);

  const handleToggleTask = (taskId: number, isCurrentlyCompleted: boolean, e?: React.MouseEvent | React.KeyboardEvent) => {
    if (!isCurrentlyCompleted) {
      playCheckSound();
      if (e && 'clientX' in e && e.clientX > 0) {
        spawnXpBurst(e.clientX, e.clientY, 10);
      } else {
        spawnXpBurst(window.innerWidth / 2, window.innerHeight / 2, 10);
      }
    }
    void toggleTask(taskId);
  };

  const handleToggleHabit = (habitId: number, isCurrentlyCompleted: boolean, e?: React.MouseEvent | React.KeyboardEvent) => {
    if (!isCurrentlyCompleted) {
      playCheckSound();
      if (e && 'clientX' in e && e.clientX > 0) {
        spawnXpBurst(e.clientX, e.clientY, 15);
      } else {
        spawnXpBurst(window.innerWidth / 2, window.innerHeight / 2, 15);
      }
    }
    void toggleHabit(habitId);
  };

  return (
    <div className="dashboard-layout">
      <Sidebar isOpen={isSidebarOpen} toggleSidebar={() => setIsSidebarOpen(false)} onNavigate={onNavigate} active="dashboard" />

      <div className={`dashboard-main ${isSidebarOpen ? 'shifted' : ''}`}>
        {/* Top Bar */}
        <GlowCard className="topbar">
          <button className="topbar-toggle" onClick={() => setIsSidebarOpen(true)} title="Menu" aria-label="Open menu">
            <Menu size={24} />
          </button>
          <button
            className="topbar-pwa-btn"
            onClick={triggerInstall}
            title="Download / Install App to Home Screen"
            aria-label="Install app"
          >
            <Download size={22} />
          </button>
          <h2 className="topbar-title">Welcome back, {userName || 'Streak Builder'}</h2>
          <div className="topbar-freeze-pill" title="Streak Freezes protect your active streaks if you miss a day (earned every 7-day milestone)">
            <Shield size={16} />
            <span>{streakFreezes} {streakFreezes === 1 ? 'Freeze' : 'Freezes'}</span>
          </div>
        </GlowCard>

        {habits.length === 0 && tasks.length === 0 && (
          <GlowCard className="onboarding-banner">
            <div className="onboarding-banner-inner">
              <div className="onboarding-banner-text">
                <Sparkles size={20} className="onboarding-icon" />
                <div>
                  <strong>New to Streak 7?</strong> Start with 3 curated starter habits or create your own.
                </div>
              </div>
              <div className="onboarding-banner-actions">
                <button className="onboarding-btn primary" onClick={seedStarterHabits}>
                  Load Starter Habits
                </button>
                <button className="onboarding-btn secondary" onClick={() => onNavigate('habits')}>
                  Create Custom Habit
                </button>
              </div>
            </div>
          </GlowCard>
        )}

        <MascotBuddy
          userName={userName}
          progressPercent={progressPercent}
          currentStreak={currentStreak}
          streakFreezes={streakFreezes}
          totalItems={totalItems}
          completedItems={completedItems}
        />

        {/* Weekly 7-Day Streak Strip */}
        <GlowCard className="week-strip-card">
          <div className="week-strip-inner">
            <div className="week-strip-label">
              <Flame size={16} color="var(--color-primary)" />
              <span>This Week</span>
            </div>
            <div className="week-strip-days">
              {weekStrip.map((day) => (
                <div
                  key={day.isoDate}
                  className={`week-day-pill ${day.isCompleted ? 'completed' : ''} ${day.isToday ? 'today' : ''} ${day.isFuture ? 'future' : ''}`}
                  title={`${day.isoDate}: ${day.count} ${day.count === 1 ? 'activity' : 'activities'}`}
                >
                  <span className="week-day-letter">{day.label}</span>
                  <div className="week-day-circle">
                    {day.isCompleted ? <Flame size={14} /> : <span className="week-day-dot" />}
                  </div>
                </div>
              ))}
            </div>
            <div className="week-strip-xp-pill" title="Daily XP earned from habits (+15), tasks (+10), and diary (+20)">
              <Zap size={14} />
              <span>{dailyXp} / {dailyXpGoal} XP</span>
            </div>
          </div>
        </GlowCard>

        <div className="dashboard-grid">
          {/* Stats Row */}
          <GlowCard className="stat-card">
            <h3 className="stat-title">Current Streak</h3>
            <p className="stat-value"><AnimatedNumber value={currentStreak} /></p>
          </GlowCard>
          <GlowCard className="stat-card">
            <h3 className="stat-title">Best Streak</h3>
            <p className="stat-value"><AnimatedNumber value={bestStreak} /></p>
          </GlowCard>
          <GlowCard className="stat-card">
            <h3 className="stat-title">Active Habits</h3>
            <p className="stat-value"><AnimatedNumber value={habits.length} /></p>
          </GlowCard>

          {/* Middle Row */}
          <GlowCard className="widget-card progress-widget">
            <div className="widget-header-row">
              <h3 className="widget-title" style={{ marginBottom: 0 }}>Daily Level Progress</h3>
              <span className="xp-goal-badge">
                <Zap size={13} /> {dailyXp >= dailyXpGoal ? 'XP Goal Met!' : `${dailyXp}/${dailyXpGoal} XP`}
              </span>
            </div>
            <div className="progress-bar-container">
              <div className="progress-bar-fill" style={{ width: `${progressPercent}%` }}></div>
              <span className="progress-text">{progressPercent} %</span>
            </div>
          </GlowCard>

          <GlowCard className="widget-card quote-widget">
            <div className="widget-header-row">
              <h3 className="widget-title" style={{ marginBottom: 0 }}>
                {showSavedQuotes && favoriteQuotes.length > 0 ? 'Saved Quotes' : 'Quote of the Day'}
              </h3>
              <div className="quote-actions">
                {favoriteQuotes.length > 0 && (
                  <button
                    className={`quote-mode-pill ${showSavedQuotes ? 'active' : ''}`}
                    onClick={() => setShowSavedQuotes((prev) => !prev)}
                    title="Toggle between Daily and Saved quotes"
                  >
                    Saved ({favoriteQuotes.length})
                  </button>
                )}
                <button
                  className={`quote-icon-btn ${isQuoteSaved ? 'favorited' : ''}`}
                  onClick={() => toggleFavoriteQuote(displayedQuote)}
                  title={isQuoteSaved ? 'Remove from favorites' : 'Save quote'}
                  aria-label="Favorite quote"
                >
                  <Heart size={16} fill={isQuoteSaved ? 'currentColor' : 'none'} />
                </button>
                <button
                  className="quote-icon-btn"
                  onClick={handleNextQuote}
                  title="Next quote"
                  aria-label="Next quote"
                >
                  <RefreshCw size={16} />
                </button>
              </div>
            </div>
            <p className="quote-text">"{displayedQuote.quote}"</p>
            <p className="quote-author">— {displayedQuote.author}</p>
          </GlowCard>

          {/* Daily Quests Row */}
          <GlowCard className="widget-card daily-quests-widget">
            <div className="widget-header-row">
              <h3 className="widget-title" style={{ marginBottom: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Target size={18} color="var(--color-primary)" /> Daily Quests
              </h3>
              <span className="quests-summary-pill">
                {dailyQuests.filter((q) => q.done).length} / {dailyQuests.length} Done
              </span>
            </div>
            <div className="daily-quests-grid">
              {dailyQuests.map((quest) => {
                const pct = Math.min(100, Math.round((quest.progress / quest.target) * 100));
                return (
                  <div key={quest.id} className={`daily-quest-item ${quest.done ? 'done' : ''}`}>
                    <div className="daily-quest-top">
                      <span className="daily-quest-title">
                        {quest.done && <CheckCircle2 size={15} color="var(--color-primary)" />}
                        {quest.title}
                      </span>
                      <span className="daily-quest-reward">{quest.reward}</span>
                    </div>
                    <div className="daily-quest-bar-row">
                      <div className="daily-quest-bar-track">
                        <div className="daily-quest-bar-fill" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="daily-quest-count">
                        {quest.progress}/{quest.target}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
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
                    role="button"
                    tabIndex={0}
                    className={`task-item ${task.isRed ? 'task-red-border' : ''} ${task.completed ? 'completed' : ''}`}
                    onClick={(e) => handleToggleTask(task.id, task.completed, e)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleToggleTask(task.id, task.completed, e);
                      }
                    }}
                  >
                    <span className="task-title">{task.title}</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                      {task.completed ? <CheckSquare size={20} className="task-icon" /> : <Square size={20} className="task-icon" />}
                      <button
                        className="delete-task-btn"
                        title="Delete task"
                        aria-label={`Delete task ${task.title}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteTask(task.id);
                        }}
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
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleAddTask();
                    if (e.key === 'Escape') handleCancelAddTask();
                  }}
                  autoFocus
                />
                <button className="add-task-btn" style={{ margin: 0, width: 'auto', padding: '0.75rem 1rem' }} onClick={handleAddTask}>
                  Add
                </button>
                <button
                  className="cancel-task-btn"
                  onClick={handleCancelAddTask}
                  title="Cancel"
                  aria-label="Cancel adding task"
                >
                  <X size={18} />
                </button>
              </div>
            ) : (
              <button className="add-task-btn" onClick={() => setShowAddTaskInput(true)}>Add Tasks</button>
            )}
          </GlowCard>

          <GlowCard className="widget-card quick-habits-widget">
            <div className="widget-header-row">
              <h3 className="widget-title" style={{ marginBottom: 0 }}>Today's Habits</h3>
              <button className="manage-habits-link" onClick={() => onNavigate('habits')}>
                Manage
              </button>
            </div>
            <div className="tasks-list" style={{ marginTop: '1rem', marginBottom: 0 }}>
              {habits.length === 0 ? (
                <p style={{ color: 'var(--color-text-muted)', fontSize: '0.95rem', margin: 'auto 0' }}>
                  No habits yet. Add one in Habits / Tasks.
                </p>
              ) : (
                habits.map((habit) => {
                  const milestone = getStreakMilestoneLabel(habit.streak || 0);
                  return (
                    <div
                      key={habit.id}
                      role="button"
                      tabIndex={0}
                      className={`task-item ${habit.completed ? 'completed' : ''}`}
                      onClick={(e) => handleToggleHabit(habit.id, habit.completed, e)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleToggleHabit(habit.id, habit.completed, e);
                        }
                      }}
                    >
                      <div className="quick-habit-left">
                        <span className="task-title">{habit.title}</span>
                        <span className="quick-habit-meta">
                          {habit.streak}d streak{milestone ? ` • ${milestone}` : ''}
                        </span>
                      </div>
                      {habit.completed ? <CheckSquare size={20} className="task-icon" /> : <Square size={20} className="task-icon" />}
                    </div>
                  );
                })
              )}
            </div>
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
            <button className="add-entry-btn" onClick={handleAddDiaryEntry}>
              Add Entry
            </button>
          </GlowCard>
        </div>
      </div>
      <XpBurstLayer bursts={xpBursts} />
      <DayCompleteModal
        isOpen={showDayComplete}
        currentStreak={currentStreak}
        onClose={() => setShowDayComplete(false)}
      />
      <PWAInstallModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} />
    </div>
  );
};

export default Dashboard;
