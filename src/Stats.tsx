import { useState, useMemo, FC } from 'react';
import { Menu, Download, Flame, Trophy, BookOpen, Compass, CheckCircle2, Shield, Lock } from 'lucide-react';
import { Radar, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, ResponsiveContainer } from 'recharts';
import Sidebar from './Sidebar';
import GlowCard from './GlowCard';
import AnimatedNumber from './AnimatedNumber';
import './Stats.css';
import { OnNavigateFn, RadarSubject } from './types';
import { usePWAInstall } from './usePWAInstall';
import { PWAInstallModal } from './PWAInstallModal';
import { useUserData } from './useUserData';
import { HABIT_CATEGORIES } from './appUtils';
import { computeAchievementBadges, AchievementBadge } from './gamificationUtils';

export interface StatsProps {
  userName?: string;
  onNavigate: OnNavigateFn;
}

const Stats: FC<StatsProps> = ({ userName, onNavigate }) => {
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(false);
  const { isModalOpen, setIsModalOpen, triggerInstall } = usePWAInstall();
  const { habits, tasks, diaryEntries, bestStreak, streakFreezes } = useUserData();

  const badges = useMemo(
    () => computeAchievementBadges(habits, tasks, diaryEntries, bestStreak, streakFreezes),
    [habits, tasks, diaryEntries, bestStreak, streakFreezes]
  );

  const unlockedCount = useMemo(() => badges.filter((b) => b.unlocked).length, [badges]);

  const renderBadgeIcon = (icon: AchievementBadge['icon']) => {
    switch (icon) {
      case 'flame':
        return <Flame size={22} />;
      case 'trophy':
        return <Trophy size={22} />;
      case 'book':
        return <BookOpen size={22} />;
      case 'compass':
        return <Compass size={22} />;
      case 'check':
        return <CheckCircle2 size={22} />;
      case 'shield':
        return <Shield size={22} />;
    }
  };

  const currentStreak = useMemo(() => {
    if (habits.length === 0) return 0;
    return Math.max(0, ...habits.map((h) => h.streak || 0));
  }, [habits]);

  const radarData: RadarSubject[] = useMemo(() => {
    const categories = [
      HABIT_CATEGORIES[0],
      HABIT_CATEGORIES[4],
      HABIT_CATEGORIES[3],
      HABIT_CATEGORIES[2],
      HABIT_CATEGORIES[1],
    ];
    return categories.map((cat) => {
      const catHabits = habits.filter((h) => h.category === cat);
      if (catHabits.length === 0) return { subject: cat, A: 0, fullMark: 100 };
      const completed = catHabits.filter((h) => h.completed).length;
      return { subject: cat, A: Math.round((completed / catHabits.length) * 100), fullMark: 100 };
    });
  }, [habits]);

  const dailyProgressPercent = useMemo(() => {
    const totalItems = habits.length + tasks.length;
    if (totalItems === 0) return 0;
    const completedItems = habits.filter((h) => h.completed).length + tasks.filter((t) => t.completed).length;
    return Math.round((completedItems / totalItems) * 100);
  }, [habits, tasks]);

  const completedList = useMemo(() => {
    const habitTitles = habits.filter((h) => h.completed).map((h) => h.title);
    const taskTitles = tasks.filter((t) => t.completed).map((t) => t.title);
    return [...habitTitles, ...taskTitles];
  }, [habits, tasks]);

  const yetToCompleteList = useMemo(() => {
    const habitTitles = habits.filter((h) => !h.completed).map((h) => h.title);
    const taskTitles = tasks.filter((t) => !t.completed).map((t) => t.title);
    return [...habitTitles, ...taskTitles];
  }, [habits, tasks]);

  return (
    <div className="dashboard-layout stats-layout">
      <Sidebar isOpen={isSidebarOpen} toggleSidebar={() => setIsSidebarOpen(false)} onNavigate={onNavigate} active="stats" />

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
          <h2 className="topbar-title">Stats / Achievements</h2>
        </GlowCard>

        {/* Header Row */}
        <div className="stats-header-row">
          <h1 className="stats-greeting">{userName || 'Streak Builder'}, here's a look at your journey so far</h1>
          <GlowCard className="stat-card streak-card">
            <h3 className="stat-title">Current Streak</h3>
            <p className="stat-value"><AnimatedNumber value={currentStreak} /></p>
          </GlowCard>
        </div>

        {/* Main Grid Layout */}
        <div className="stats-grid">
          {/* Left Column: Overall Progress Radar Chart */}
          <GlowCard className="stats-overall-card">
            <h3 className="widget-title overall-title">Overall<br />Progress</h3>
            <div className="radar-container">
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart cx="50%" cy="50%" outerRadius="80%" data={radarData}>
                  <PolarGrid stroke="var(--color-border)" strokeWidth={1.5} />
                  <PolarAngleAxis
                    dataKey="subject"
                    tick={{ fill: 'var(--color-heading)', fontSize: 13, fontWeight: 600 }}
                  />
                  <PolarRadiusAxis angle={30} domain={[0, 100]} tick={false} axisLine={false} />
                  <Radar
                    name="Progress"
                    dataKey="A"
                    stroke="var(--color-primary)"
                    strokeWidth={2.5}
                    fill="var(--color-primary)"
                    fillOpacity={0.45}
                  />
                </RadarChart>
              </ResponsiveContainer>
            </div>
          </GlowCard>

          {/* Right Column */}
          <div className="stats-right-col">
            {/* Top: Progress Bar */}
            <GlowCard className="widget-card stats-progress-widget">
              <h3 className="widget-title">Daily Level Progress</h3>
              <div className="progress-bar-container">
                <div className="progress-bar-fill" style={{ width: `${dailyProgressPercent}%` }}></div>
                <span className="progress-text">{dailyProgressPercent} %</span>
              </div>
            </GlowCard>

            {/* Bottom: Daily Progress List */}
            <GlowCard className="widget-card daily-progress-list-card">
              <h3 className="widget-title">Daily progress</h3>

              <div className="daily-progress-box">
                <div className="progress-section">
                  <h4 className="progress-section-title">Completed Task</h4>
                  {completedList.length === 0 ? (
                    <p style={{ color: 'var(--color-text-muted)', fontSize: '0.88rem', margin: 0 }}>None completed yet today</p>
                  ) : (
                    <ul className="progress-list">
                      {completedList.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="progress-section">
                  <h4 className="progress-section-title">Yet to complete</h4>
                  {yetToCompleteList.length === 0 ? (
                    <p style={{ color: 'var(--color-text-muted)', fontSize: '0.88rem', margin: 0 }}>All caught up for today!</p>
                  ) : (
                    <ul className="progress-list">
                      {yetToCompleteList.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </GlowCard>
          </div>
        </div>

        {/* Trophy Room / Unlockable Badges */}
        <div className="trophy-room-section">
          <div className="trophy-room-header">
            <h2 className="trophy-room-title">
              <Trophy size={20} color="var(--color-primary)" /> Trophy Room
            </h2>
            <span className="trophy-room-count">
              {unlockedCount} / {badges.length} Unlocked
            </span>
          </div>

          <div className="trophy-grid">
            {badges.map((badge) => {
              const pct = Math.min(100, Math.round((badge.progress / badge.target) * 100));
              return (
                <GlowCard
                  key={badge.id}
                  className={`trophy-card ${badge.unlocked ? 'unlocked' : 'locked'}`}
                >
                  <div className="trophy-card-top">
                    <div className="trophy-icon-wrap">
                      {renderBadgeIcon(badge.icon)}
                    </div>
                    <span className="trophy-status-pill">
                      {badge.unlocked ? 'Unlocked' : <><Lock size={11} /> {badge.progress}/{badge.target}</>}
                    </span>
                  </div>
                  <h4 className="trophy-name">{badge.title}</h4>
                  <p className="trophy-desc">{badge.description}</p>
                  <div className="trophy-progress-track">
                    <div className="trophy-progress-fill" style={{ width: `${pct}%` }} />
                  </div>
                </GlowCard>
              );
            })}
          </div>
        </div>
      </div>
      <PWAInstallModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} />
    </div>
  );
};

export default Stats;
