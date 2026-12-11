import { useState, useEffect, FC } from 'react';
import { Menu, Trash2, AlertTriangle, Palette, Download, Volume2, VolumeX, Zap, Cloud, RefreshCw } from 'lucide-react';
import { signOut, updateProfile, deleteUser, reauthenticateWithPopup } from 'firebase/auth';
import { doc, getDoc, setDoc, deleteDoc } from 'firebase/firestore';
import { auth, db, googleProvider } from './firebase';
import Sidebar from './Sidebar';
import GlowCard from './GlowCard';
import './Settings.css';
import { OnNavigateFn, ThemePalette } from './types';
import { playCheckSound, playTapSound } from './soundEffects';
import { DailyXpGoal } from './gamificationUtils';
import { useUserData } from './useUserData';
import { usePWAInstall } from './usePWAInstall';
import { PWAInstallModal } from './PWAInstallModal';

export interface SettingsProps {
  userName?: string;
  onNavigate: OnNavigateFn;
}

const getErrorInfo = (err: unknown): { code?: string; message?: string } => {
  if (typeof err === 'object' && err !== null) {
    return err as { code?: string; message?: string };
  }
  return {};
};

const Settings: FC<SettingsProps> = ({ userName, onNavigate }) => {
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(false);
  const { isModalOpen, setIsModalOpen, triggerInstall } = usePWAInstall();
  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [inputValue, setInputValue] = useState<string>(userName || 'Streak Builder');
  const [showDeleteModal, setShowDeleteModal] = useState<boolean>(false);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [deleteError, setDeleteError] = useState<string>('');
  const {
    user,
    themePalette: activeTheme,
    soundEnabled: soundOn,
    dailyXpGoal: xpGoal,
    syncStatus,
    syncErrorMessage,
    lastSyncedAt,
    updateThemePalette,
    updateSoundEnabled,
    updateDailyXpGoal,
    updateDisplayName,
    forceSyncNow,
  } = useUserData();

  const handleXpGoalChange = (goal: DailyXpGoal) => {
    void updateDailyXpGoal(goal);
    playTapSound();
  };

  const handleToggleSound = () => {
    const next = !soundOn;
    void updateSoundEnabled(next);
    if (next) playCheckSound();
  };

  useEffect(() => {
    if (!showDeleteModal || isDeleting) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowDeleteModal(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showDeleteModal, isDeleting]);

  const displayName = userName || 'Streak Builder';
  const avatarLetter = displayName.charAt(0).toUpperCase();

  const handleThemeChange = (themeKey: ThemePalette) => {
    playTapSound();
    void updateThemePalette(themeKey);
  };

  const handleSave = async () => {
    const trimmed = inputValue.trim();
    if (!trimmed) {
      setInputValue(displayName);
      setIsEditing(false);
      return;
    }

    setIsEditing(false);
    if (auth.currentUser) {
      try {
        await updateProfile(auth.currentUser, { displayName: trimmed });
      } catch (err) {
        console.error('Failed to update profile name:', err);
      }
    }
    await updateDisplayName(trimmed);
    onNavigate('settings', { name: trimmed });
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
    } catch (err) {
      console.error('Sign out error:', err);
    }
    onNavigate('signin', { name: '' });
  };

  const handleDeleteAccount = async () => {
    const user = auth.currentUser;
    if (!user) return;

    setIsDeleting(true);
    setDeleteError('');

    const userDocRef = doc(db, 'users', user.uid);
    let backupData: Record<string, unknown> | null = null;

    try {
      const snap = await getDoc(userDocRef);
      if (snap.exists()) {
        backupData = snap.data();
      }

      // Delete Firestore data while user is still authenticated, then delete Auth user
      await deleteDoc(userDocRef);
      await deleteUser(user);

      localStorage.clear();
      sessionStorage.clear();
      onNavigate('signin', { name: '' });
    } catch (err: unknown) {
      const { code, message } = getErrorInfo(err);

      if (code === 'auth/requires-recent-login') {
        try {
          await reauthenticateWithPopup(user, googleProvider);
          await deleteDoc(userDocRef);
          await deleteUser(user);

          localStorage.clear();
          sessionStorage.clear();
          onNavigate('signin', { name: '' });
          return;
        } catch (reauthErr: unknown) {
          // Restore Firestore backup so the user does not lose data if re-auth was cancelled or failed
          if (backupData) {
            await setDoc(userDocRef, backupData).catch((restoreErr) => {
              console.error('Failed to restore Firestore backup:', restoreErr);
            });
          }
          const reauthInfo = getErrorInfo(reauthErr);
          if (reauthInfo.code === 'auth/popup-closed-by-user') {
            setDeleteError('Re-authentication was cancelled. Your account was not deleted.');
          } else {
            setDeleteError('Please sign out and sign in again before deleting your account for security reasons.');
          }
        }
      } else {
        if (backupData) {
          await setDoc(userDocRef, backupData).catch((restoreErr) => {
            console.error('Failed to restore Firestore backup:', restoreErr);
          });
        }
        setDeleteError(message || 'Failed to delete account. Please try again.');
      }
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="dashboard-layout settings-layout">
      <Sidebar isOpen={isSidebarOpen} toggleSidebar={() => setIsSidebarOpen(false)} onNavigate={onNavigate} active="settings" />
      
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
          <h2 className="topbar-title">Settings</h2>
        </GlowCard>

        {/* Settings Content */}
        <div className="settings-content-area">
          
          <div className="settings-avatar-circle">
            {avatarLetter}
          </div>

          <GlowCard className="settings-display-name-card">
            {isEditing ? (
              <div className="display-name-edit-mode">
                <span className="settings-label">Display Name</span>
                <input 
                  type="text" 
                  className="display-name-input" 
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSave()}
                  autoFocus
                />
                <button className="settings-btn-primary full-width" onClick={handleSave}>
                  Save Changes
                </button>
              </div>
            ) : (
              <div className="display-name-read-mode">
                <div className="display-name-info">
                  <span className="settings-label">Display Name</span>
                  <span className="settings-value">{displayName}</span>
                </div>
                <button className="settings-btn-primary" onClick={() => { setInputValue(displayName); setIsEditing(true); }}>
                  Edit
                </button>
              </div>
            )}
          </GlowCard>

          {/* Cloud Sync Status Card */}
          <GlowCard className="settings-display-name-card">
            <div className="display-name-read-mode">
              <div className="display-name-info">
                <span className="settings-label" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Cloud size={18} /> Cloud Sync
                  <span className={`sync-status-pill status-${syncStatus}`}>
                    {syncStatus === 'synced'
                      ? 'Synced'
                      : syncStatus === 'syncing'
                      ? 'Syncing...'
                      : syncStatus === 'offline'
                      ? 'Offline'
                      : syncStatus === 'error'
                      ? 'Error'
                      : 'Ready'}
                  </span>
                </span>
                <span className="theme-option-desc">
                  {syncErrorMessage
                    ? syncErrorMessage
                    : user?.email
                    ? `Account: ${user.email}${lastSyncedAt ? ` • Updated ${new Date(lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}`
                    : 'Not signed in'}
                </span>
              </div>
              <button
                type="button"
                className="settings-btn-primary sync-now-btn"
                onClick={() => {
                  playTapSound();
                  void forceSyncNow();
                }}
                disabled={syncStatus === 'syncing'}
              >
                <RefreshCw size={16} className={syncStatus === 'syncing' ? 'spin-icon' : ''} />
                <span>Sync</span>
              </button>
            </div>
          </GlowCard>

          {/* Theme Palette Selection Card */}
          <GlowCard className="settings-display-name-card">
            <div className="theme-selection-area">
              <div className="theme-header-row">
                <Palette size={20} className="theme-icon" />
                <span className="settings-label theme-label">Theme Color & Contrast</span>
              </div>

              <div className="theme-options-grid">
                <div 
                  className={`theme-option-card ${activeTheme === 'naruto' ? 'active' : ''}`}
                  onClick={() => handleThemeChange('naruto')}
                >
                  <div className="theme-preview-swatch naruto-swatch">
                    <div className="swatch-color orange"></div>
                    <div className="swatch-color charcoal"></div>
                  </div>
                  <div className="theme-option-info">
                    <span className="theme-option-name">Naruto Orange & Charcoal</span>
                    <span className="theme-option-desc">Vibrant Fox Orange with Charcoal contrast</span>
                  </div>
                </div>

                <div 
                  className={`theme-option-card ${activeTheme === 'green' ? 'active' : ''}`}
                  onClick={() => handleThemeChange('green')}
                >
                  <div className="theme-preview-swatch green-swatch">
                    <div className="swatch-color green"></div>
                    <div className="swatch-color dark-surface"></div>
                  </div>
                  <div className="theme-option-info">
                    <span className="theme-option-name">Feather Green</span>
                    <span className="theme-option-desc">Classic Feather Green & Dark Charcoal</span>
                  </div>
                </div>

                <div
                  className={`theme-option-card ${activeTheme === 'burgundy' ? 'active' : ''}`}
                  onClick={() => handleThemeChange('burgundy')}
                >
                  <div className="theme-preview-swatch burgundy-swatch">
                    <div className="swatch-color burgundy"></div>
                    <div className="swatch-color wine-surface"></div>
                  </div>
                  <div className="theme-option-info">
                    <span className="theme-option-name">Royal Burgundy</span>
                    <span className="theme-option-desc">Deep Wine & Velvet Charcoal contrast</span>
                  </div>
                </div>

                <div
                  className={`theme-option-card ${activeTheme === 'cyan' ? 'active' : ''}`}
                  onClick={() => handleThemeChange('cyan')}
                >
                  <div className="theme-preview-swatch cyan-swatch">
                    <div className="swatch-color cyan"></div>
                    <div className="swatch-color abyss-surface"></div>
                  </div>
                  <div className="theme-option-info">
                    <span className="theme-option-name">Frost Cyan</span>
                    <span className="theme-option-desc">Arcane Blue with Abyssal Navy contrast</span>
                  </div>
                </div>
              </div>
            </div>
          </GlowCard>

          {/* Daily XP Goal Card */}
          <GlowCard className="settings-display-name-card">
            <div className="theme-selection-area">
              <div className="theme-header-row">
                <Zap size={20} className="theme-icon" />
                <span className="settings-label theme-label">Daily XP Goal</span>
              </div>
              <div className="xp-goal-options-row">
                {([
                  { goal: 30 as DailyXpGoal, label: 'Casual', sub: '30 XP / day' },
                  { goal: 50 as DailyXpGoal, label: 'Regular', sub: '50 XP / day' },
                  { goal: 100 as DailyXpGoal, label: 'Intense', sub: '100 XP / day' },
                ]).map((opt) => (
                  <button
                    key={opt.goal}
                    type="button"
                    className={`xp-goal-option-btn ${xpGoal === opt.goal ? 'active' : ''}`}
                    onClick={() => handleXpGoalChange(opt.goal)}
                  >
                    <span className="xp-goal-option-name">{opt.label}</span>
                    <span className="xp-goal-option-sub">{opt.sub}</span>
                  </button>
                ))}
              </div>
            </div>
          </GlowCard>

          {/* Sound Effects Toggle Card */}
          <GlowCard className="settings-display-name-card">
            <div className="display-name-read-mode">
              <div className="display-name-info">
                <span className="settings-label" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  {soundOn ? <Volume2 size={18} /> : <VolumeX size={18} />} Sound Effects
                </span>
                <span className="theme-option-desc">
                  {soundOn ? 'Play crisp chimes on check-offs and milestones' : 'Sound effects muted'}
                </span>
              </div>
              <button
                type="button"
                className={`settings-btn-primary ${soundOn ? '' : 'sound-muted-btn'}`}
                onClick={handleToggleSound}
                aria-pressed={soundOn}
              >
                {soundOn ? 'On' : 'Off'}
              </button>
            </div>
          </GlowCard>

          {/* Danger Zone / Delete Account Card */}
          <GlowCard className="settings-danger-card">
            <div className="danger-card-content">
              <div className="danger-card-info">
                <div className="danger-card-header">
                  <AlertTriangle size={20} className="danger-icon" />
                  <span className="danger-title">Danger Zone</span>
                </div>
                <p className="danger-desc">
                  Permanently delete your account and remove all habits, tasks, diary entries, and statistics.
                </p>
              </div>
              <button 
                className="delete-account-btn" 
                onClick={() => setShowDeleteModal(true)}
              >
                Delete Account <Trash2 size={16} />
              </button>
            </div>
          </GlowCard>

        </div>

        {/* Fixed Sign Out Button */}
        <div className="settings-footer">
          <button className="settings-btn-primary full-width signout-btn" onClick={handleSignOut}>
            Sign Out
          </button>
        </div>

      </div>

      {/* Delete Confirmation Modal */}
      {showDeleteModal && (
        <div className="modal-overlay" onClick={() => !isDeleting && setShowDeleteModal(false)}>
          <div onClick={(e) => e.stopPropagation()} style={{ width: '100%', maxWidth: '480px' }}>
            <GlowCard className="delete-account-modal-card">
              <div className="delete-modal-header">
                <div className="delete-modal-icon-badge">
                  <AlertTriangle size={24} color="#DC2626" />
                </div>
                <h3 className="delete-modal-title">Delete Account & Data?</h3>
              </div>
              
              <p className="delete-modal-desc">
                This will permanently delete your account and clear all habits, tasks, streaks, and diary entries from Cloud Firestore.
                When you log in again, you will start fresh with a clean new account.
              </p>

              {deleteError && <div className="auth-error">{deleteError}</div>}

              <div className="modal-actions-row" style={{ marginTop: '1.25rem' }}>
                <button 
                  className="diary-modal-action-btn close" 
                  onClick={() => setShowDeleteModal(false)}
                  disabled={isDeleting}
                >
                  Cancel
                </button>
                <button 
                  className="diary-modal-action-btn delete" 
                  onClick={handleDeleteAccount}
                  disabled={isDeleting}
                  style={{ background: '#DC2626', color: '#FFFFFF' }}
                >
                  {isDeleting ? 'Deleting Data...' : 'Yes, Delete Everything'}
                </button>
              </div>
            </GlowCard>
          </div>
        </div>
      )}
      <PWAInstallModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} />
    </div>
  );
};

export default Settings;
