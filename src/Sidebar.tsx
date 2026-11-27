import { FC, useEffect } from 'react';
import { ChevronLeft } from 'lucide-react';
import GlowCard from './GlowCard';
import './Sidebar.css';
import { OnNavigateFn, ViewType } from './types';
import { getCreatureImage } from './themeUtils';

export interface SidebarProps {
  isOpen: boolean;
  toggleSidebar: () => void;
  onNavigate?: OnNavigateFn;
  active?: ViewType;
}

const Sidebar: FC<SidebarProps> = ({ isOpen, toggleSidebar, onNavigate, active = 'dashboard' }) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') toggleSidebar();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, toggleSidebar]);

  const handleNav = (view: ViewType) => {
    if (onNavigate) {
      onNavigate(view);
    }
    toggleSidebar();
  };

  return (
    <>
      <div className={`sidebar-overlay ${isOpen ? 'active' : ''}`} onClick={toggleSidebar} />
      <div className={`sidebar ${isOpen ? 'open' : ''}`} role="navigation" aria-label="Main navigation">
        <div className="sidebar-content">
          <div className="sidebar-header" style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', marginBottom: '2rem' }}>
            <img src={getCreatureImage()} alt="Streak 7 Mascot" style={{ width: '42px', height: '42px', borderRadius: '10px', objectFit: 'contain' }} />
            <h2 style={{ margin: 0, fontSize: '1.4rem', fontWeight: 800, fontFamily: 'var(--font-heading)', color: 'var(--color-primary)', letterSpacing: '0.5px' }}>STREAK 7</h2>
            <button className="sidebar-toggle-btn" onClick={toggleSidebar} aria-label="Close sidebar" style={{ marginLeft: 'auto', marginBottom: 0 }}>
              <ChevronLeft size={22} color="var(--color-primary)" />
            </button>
          </div>

          <nav className="sidebar-nav">
            <GlowCard className="sidebar-link-wrapper">
              <a href="#/dashboard" onClick={(e) => { e.preventDefault(); handleNav('dashboard'); }} className={`sidebar-link ${active === 'dashboard' ? 'active' : ''}`}>Home</a>
            </GlowCard>
            <GlowCard className="sidebar-link-wrapper">
              <a href="#/habits" onClick={(e) => { e.preventDefault(); handleNav('habits'); }} className={`sidebar-link ${active === 'habits' ? 'active' : ''}`}>Habits / Tasks</a>
            </GlowCard>
            <GlowCard className="sidebar-link-wrapper">
              <a href="#/diary" onClick={(e) => { e.preventDefault(); handleNav('diary'); }} className={`sidebar-link ${active === 'diary' ? 'active' : ''}`}>Diary</a>
            </GlowCard>
            <GlowCard className="sidebar-link-wrapper">
              <a href="#/stats" onClick={(e) => { e.preventDefault(); handleNav('stats'); }} className={`sidebar-link ${active === 'stats' ? 'active' : ''}`}>Stats & Achievements</a>
            </GlowCard>
            <GlowCard className="sidebar-link-wrapper">
              <a href="#/settings" onClick={(e) => { e.preventDefault(); handleNav('settings'); }} className={`sidebar-link ${active === 'settings' ? 'active' : ''}`}>Settings</a>
            </GlowCard>
          </nav>
        </div>
      </div>
    </>
  );
};

export default Sidebar;
