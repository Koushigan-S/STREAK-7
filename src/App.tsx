import { useState, useEffect, useRef, useCallback, lazy, Suspense } from 'react';
import { X } from 'lucide-react';
import IntroAnimation from './IntroAnimation';
import SignIn from './SignIn';
import Welcome from './Welcome';
import './App.css';
import { ViewType, NavigateData } from './types';
import { applyTheme, getSavedTheme } from './themeUtils';
import { UserDataProvider } from './UserDataContext';
import { useUserData } from './useUserData';

const Dashboard = lazy(() => import('./Dashboard'));
const HabitsTasks = lazy(() => import('./HabitsTasks'));
const Diary = lazy(() => import('./Diary'));
const Stats = lazy(() => import('./Stats'));
const Settings = lazy(() => import('./Settings'));

const PROTECTED_VIEWS = new Set<ViewType>(['dashboard', 'habits', 'diary', 'stats', 'settings']);
const VALID_VIEWS = new Set<ViewType>(['signin', 'welcome', 'dashboard', 'habits', 'diary', 'stats', 'settings']);

const parseHashView = (): ViewType | null => {
  const raw = window.location.hash.replace(/^#\/?/, '').trim() as ViewType;
  return VALID_VIEWS.has(raw) ? raw : null;
};

function AppContent() {
  const { user, authResolved, userName, setUserName, toast, dismissToast } = useUserData();
  const [currentView, setCurrentView] = useState<ViewType>('intro');
  const introDoneRef = useRef<boolean>(false);
  const authResolvedRef = useRef<boolean>(false);
  const userRef = useRef(user);

  const resolveInitialView = useCallback(() => {
    if (!introDoneRef.current || !authResolvedRef.current) return;
    const requested = parseHashView();
    let next: ViewType;
    if (userRef.current) {
      next = requested && PROTECTED_VIEWS.has(requested) ? requested : 'dashboard';
    } else {
      next = requested === 'welcome' ? 'welcome' : 'signin';
    }
    window.location.hash = `#/${next}`;
    setCurrentView((prev) => (prev === 'intro' ? next : prev));
  }, []);

  useEffect(() => {
    applyTheme(getSavedTheme());

    const timer = setTimeout(() => {
      introDoneRef.current = true;
      resolveInitialView();
    }, 3500);

    return () => clearTimeout(timer);
  }, [resolveInitialView]);

  useEffect(() => {
    userRef.current = user;
    authResolvedRef.current = authResolved;
    if (authResolved) {
      resolveInitialView();
    }
  }, [user, authResolved, resolveInitialView]);

  useEffect(() => {
    const handleHashChange = () => {
      if (currentView === 'intro') return;
      const hashView = parseHashView();
      if (!hashView) return;
      if (PROTECTED_VIEWS.has(hashView) && !user) {
        setCurrentView('signin');
        window.location.hash = '#/signin';
        return;
      }
      setCurrentView(hashView);
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, [currentView, user]);

  const handleNavigate = useCallback(
    (view: ViewType, data: NavigateData = {}) => {
      if (data.name !== undefined) {
        setUserName(data.name);
      }
      if (view !== 'intro') {
        window.location.hash = `#/${view}`;
      }
      setCurrentView(view);
    },
    [setUserName]
  );

  return (
    <div className="App">
      <Suspense fallback={<div className="app-view-loader">Loading Streak 7...</div>}>
        {currentView === 'intro' && <IntroAnimation />}
        {currentView === 'signin' && <SignIn onNavigate={handleNavigate} />}
        {currentView === 'welcome' && <Welcome onNavigate={handleNavigate} userName={userName} />}
        {currentView === 'dashboard' && <Dashboard onNavigate={handleNavigate} userName={userName} />}
        {currentView === 'habits' && <HabitsTasks onNavigate={handleNavigate} userName={userName} />}
        {currentView === 'diary' && <Diary onNavigate={handleNavigate} userName={userName} />}
        {currentView === 'stats' && <Stats onNavigate={handleNavigate} userName={userName} />}
        {currentView === 'settings' && <Settings onNavigate={handleNavigate} userName={userName} />}
      </Suspense>

      {toast && (
        <div className="app-toast-banner" role="status" aria-live="polite">
          <span>{toast.message}</span>
          {toast.actionLabel && toast.onAction && (
            <button className="app-toast-action" onClick={toast.onAction}>
              {toast.actionLabel}
            </button>
          )}
          <button className="app-toast-dismiss" onClick={dismissToast} aria-label="Dismiss notification">
            <X size={16} />
          </button>
        </div>
      )}
    </div>
  );
}

function App() {
  return (
    <UserDataProvider>
      <AppContent />
    </UserDataProvider>
  );
}

export default App;
