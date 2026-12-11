import { useState, useMemo, useEffect, useRef, useCallback, FC } from 'react';
import { Menu, CheckSquare, Square, X, Trash2, Download, Edit3, Shield, List, Route, Check } from 'lucide-react';
import Sidebar from './Sidebar';
import GlowCard from './GlowCard';
import { XpBurstLayer, XpBurst } from './CelebrationEffects';
import { playCheckSound, playTapSound } from './soundEffects';
import './HabitsTasks.css';
import { OnNavigateFn, Habit } from './types';
import { usePWAInstall } from './usePWAInstall';
import { PWAInstallModal } from './PWAInstallModal';
import { useUserData } from './useUserData';
import {
  HABIT_CATEGORIES,
  MAX_STREAK_FREEZES,
  getIsoDateStr,
  formatShortDate,
  formatLongDate,
  getDaysInYear,
  getStreakMilestoneLabel,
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
  const {
    habits,
    tasks,
    diaryEntries,
    activityLog,
    streakFreezes,
    addHabit,
    editHabit,
    toggleHabit,
    deleteHabit,
  } = useUserData();

  const [isAddModalOpen, setIsAddModalOpen] = useState<boolean>(false);
  const [newHabitTitle, setNewHabitTitle] = useState<string>('');
  const [newHabitCategory, setNewHabitCategory] = useState<string>('Health');
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const [editHabitTitle, setEditHabitTitle] = useState<string>('');
  const [editHabitCategory, setEditHabitCategory] = useState<string>('Health');

  const [activeFilter, setActiveFilter] = useState<string>('All');
  const [viewMode, setViewMode] = useState<'list' | 'path'>('list');
  const [xpBursts, setXpBursts] = useState<XpBurst[]>([]);
  const burstIdRef = useRef<number>(1);
  const touchStartXRef = useRef<number | null>(null);
  const currentYear = new Date().getFullYear();

  const spawnXpBurst = useCallback((x: number, y: number, amount: number) => {
    const id = burstIdRef.current++;
    setXpBursts((prev) => [...prev, { id, x, y, amount }]);
    setTimeout(() => {
      setXpBursts((prev) => prev.filter((b) => b.id !== id));
    }, 950);
  }, []);

  const handleToggleHabitWithFeedback = (
    habit: Habit,
    e?: React.MouseEvent | React.KeyboardEvent | React.TouchEvent
  ) => {
    if (!habit.completed) {
      playCheckSound();
      if (e && 'clientX' in e && e.clientX > 0) {
        spawnXpBurst(e.clientX, e.clientY, 15);
      } else {
        spawnXpBurst(window.innerWidth / 2, window.innerHeight / 2, 15);
      }
    }
    void toggleHabit(habit.id);
  };
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [hoveredDay, setHoveredDay] = useState<GitHubHeatmapDay | null>(null);
  const [selectedDay, setSelectedDay] = useState<GitHubHeatmapDay | null>(null);

  const selectedDayDiaryEntries = useMemo(() => {
    if (!selectedDay) return [];
    const targetLong = formatLongDate(selectedDay.date);
    return diaryEntries.filter((entry) => entry.date === targetLong);
  }, [selectedDay, diaryEntries]);

  const filters = ['All', ...HABIT_CATEGORIES];
  const years = useMemo(() => [currentYear, currentYear - 1, currentYear - 2], [currentYear]);

  useEffect(() => {
    if (!isAddModalOpen && !editingHabit) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsAddModalOpen(false);
        setEditingHabit(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isAddModalOpen, editingHabit]);

  const openAddModal = () => {
    setNewHabitCategory(activeFilter !== 'All' ? activeFilter : 'Health');
    setNewHabitTitle('');
    setIsAddModalOpen(true);
  };

  const handleAddHabit = () => {
    const title = newHabitTitle.trim();
    if (!title) return;
    setNewHabitTitle('');
    setIsAddModalOpen(false);
    void addHabit(title, newHabitCategory);
  };

  const openEditModal = (habit: Habit, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingHabit(habit);
    setEditHabitTitle(habit.title);
    setEditHabitCategory(habit.category);
  };

  const handleSaveEditHabit = () => {
    if (!editingHabit) return;
    const title = editHabitTitle.trim();
    if (!title) return;
    const id = editingHabit.id;
    setEditingHabit(null);
    void editHabit(id, title, editHabitCategory);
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
          <h2 className="topbar-title">Habits / Tasks</h2>
          <div className="topbar-freeze-pill" title="Streak Freezes earned at 7-day milestones">
            <Shield size={16} />
            <span>{streakFreezes}/{MAX_STREAK_FREEZES} Freezes</span>
          </div>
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
          <button className="add-habit-btn" onClick={openAddModal}>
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
              <div className="habits-col-header-row">
                <h3 className="habits-col-title">My Habits ({filteredHabits.length})</h3>
                <div className="habits-view-toggle" role="group" aria-label="Habit view mode">
                  <button
                    type="button"
                    className={`view-toggle-btn ${viewMode === 'list' ? 'active' : ''}`}
                    onClick={() => { playTapSound(); setViewMode('list'); }}
                  >
                    <List size={14} /> List
                  </button>
                  <button
                    type="button"
                    className={`view-toggle-btn ${viewMode === 'path' ? 'active' : ''}`}
                    onClick={() => { playTapSound(); setViewMode('path'); }}
                  >
                    <Route size={14} /> Path
                  </button>
                </div>
              </div>
              <div className="habits-scroll-area">
                {filteredHabits.length === 0 ? (
                  <p style={{ color: 'var(--color-text-muted)', fontSize: '0.95rem', padding: '1rem 0', margin: 0 }}>
                    No habits created yet. Click 'Add Habit' above to get started!
                  </p>
                ) : viewMode === 'path' ? (
                  <div className="habit-path-container">
                    {(() => {
                      const firstIncompleteIdx = filteredHabits.findIndex((h) => !h.completed);
                      const offsets = [0, 36, 0, -36];
                      return filteredHabits.map((habit, idx) => {
                        const offsetX = offsets[idx % offsets.length];
                        const isNextUp = idx === firstIncompleteIdx;
                        return (
                          <div
                            key={habit.id}
                            className="habit-path-step"
                            style={{ transform: `translateX(${offsetX}px)` }}
                          >
                            {isNextUp && <span className="habit-path-start-tag">START</span>}
                            <button
                              type="button"
                              className={`habit-path-node ${habit.completed ? 'completed' : ''} ${isNextUp ? 'next-up' : ''}`}
                              onClick={(e) => handleToggleHabitWithFeedback(habit, e)}
                              aria-label={`Toggle ${habit.title}`}
                            >
                              {habit.completed ? <Check size={24} strokeWidth={3} /> : <span>{idx + 1}</span>}
                            </button>
                            <span className="habit-path-label">{habit.title}</span>
                            <span className="habit-path-meta">
                              {habit.category} • {habit.streak}d streak
                            </span>
                          </div>
                        );
                      });
                    })()}
                  </div>
                ) : (
                  filteredHabits.map((habit) => {
                    const milestone = getStreakMilestoneLabel(habit.streak || 0);
                    return (
                      <div
                        key={habit.id}
                        role="button"
                        tabIndex={0}
                        className={`habit-list-item ${habit.isActive ? 'active-border' : ''}`}
                        onClick={(e) => handleToggleHabitWithFeedback(habit, e)}
                        onTouchStart={(e) => {
                          touchStartXRef.current = e.touches[0]?.clientX ?? null;
                        }}
                        onTouchEnd={(e) => {
                          if (touchStartXRef.current === null) return;
                          const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
                          if (endX - touchStartXRef.current > 65 && !habit.completed) {
                            handleToggleHabitWithFeedback(habit, e);
                          }
                          touchStartXRef.current = null;
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleToggleHabitWithFeedback(habit, e);
                          }
                        }}
                      >
                        <div className="habit-item-left">
                          {habit.completed ? <CheckSquare size={20} className="task-icon" /> : <Square size={20} className="task-icon" />}
                          <div className="habit-info">
                            <span className="habit-title">{habit.title}</span>
                            <span className="habit-streak">
                              ( {habit.streak} Day Streak)
                              {milestone && <span className="habit-milestone-badge">{milestone}</span>}
                            </span>
                          </div>
                        </div>
                        <div className="habit-item-right" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                          <div className="habit-category-tag">
                            {habit.category}
                          </div>
                          <button
                            className="edit-habit-btn"
                            title="Edit habit"
                            aria-label={`Edit habit ${habit.title}`}
                            onClick={(e) => openEditModal(habit, e)}
                          >
                            <Edit3 size={15} />
                          </button>
                          <button
                            className="delete-habit-btn"
                            title="Delete habit permanently"
                            aria-label={`Delete habit ${habit.title}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              deleteHabit(habit.id);
                            }}
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </div>
                    );
                  })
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
                              role="button"
                              tabIndex={0}
                              className={`github-cell level-${day.level} ${hoveredDay?.id === day.id ? 'hovered' : ''} ${selectedDay?.id === day.id && selectedDay?.dateStr === day.dateStr ? 'selected' : ''}`}
                              onMouseEnter={() => setHoveredDay(day)}
                              onMouseLeave={() => setHoveredDay(null)}
                              onClick={() => {
                                playTapSound();
                                setSelectedDay((prev) => (prev?.dateStr === day.dateStr ? null : day));
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  playTapSound();
                                  setSelectedDay((prev) => (prev?.dateStr === day.dateStr ? null : day));
                                }
                              }}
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

              {selectedDay && (
                <div className="heatmap-day-popover" role="region" aria-label="Selected day details">
                  <div className="heatmap-popover-header">
                    <div>
                      <strong>{formatLongDate(selectedDay.date)}</strong>
                      <span className="heatmap-popover-count">
                        {selectedDay.count} {selectedDay.count === 1 ? 'completion' : 'completions'}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="heatmap-popover-close"
                      onClick={() => setSelectedDay(null)}
                      aria-label="Close day details"
                    >
                      <X size={15} />
                    </button>
                  </div>
                  {selectedDayDiaryEntries.length > 0 ? (
                    <div className="heatmap-popover-diary">
                      <span className="heatmap-popover-diary-label">Diary Note:</span>
                      <p className="heatmap-popover-diary-text">
                        "{selectedDayDiaryEntries[0].snippet}"
                      </p>
                    </div>
                  ) : (
                    <p className="heatmap-popover-empty">
                      No diary reflection recorded on this day.
                    </p>
                  )}
                </div>
              )}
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
                aria-label="Close modal"
                className="modal-close-btn"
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
            <div className="modal-category-picker" role="group" aria-label="Habit category">
              {HABIT_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  className={`modal-category-chip ${newHabitCategory === cat ? 'active' : ''}`}
                  onClick={() => setNewHabitCategory(cat)}
                >
                  {cat}
                </button>
              ))}
            </div>
            <button className="modal-submit-btn" onClick={handleAddHabit}>
              Add
            </button>
          </GlowCard>
        </div>
      )}

      {/* Edit Habit Modal */}
      {editingHabit && (
        <div className="modal-overlay" onClick={() => setEditingHabit(null)}>
          <GlowCard className="modal-card" onClick={(e: React.MouseEvent) => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
              <h3 className="modal-title" style={{ margin: 0 }}>Edit Habit</h3>
              <button
                onClick={() => setEditingHabit(null)}
                title="Cancel"
                aria-label="Close modal"
                className="modal-close-btn"
              >
                <X size={20} />
              </button>
            </div>
            <input
              type="text"
              className="modal-input"
              placeholder="Habit title"
              value={editHabitTitle}
              onChange={(e) => setEditHabitTitle(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSaveEditHabit()}
              autoFocus
            />
            <div className="modal-category-picker" role="group" aria-label="Habit category">
              {HABIT_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  className={`modal-category-chip ${editHabitCategory === cat ? 'active' : ''}`}
                  onClick={() => setEditHabitCategory(cat)}
                >
                  {cat}
                </button>
              ))}
            </div>
            <button className="modal-submit-btn" onClick={handleSaveEditHabit}>
              Save Changes
            </button>
          </GlowCard>
        </div>
      )}

      <XpBurstLayer bursts={xpBursts} />
      <PWAInstallModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} />
    </div>
  );
};

export default HabitsTasks;
