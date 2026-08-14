import { useState, useEffect } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from './firebase';
import IntroAnimation from './IntroAnimation';
import SignIn from './SignIn';
import Welcome from './Welcome';
import Dashboard from './Dashboard';
import HabitsTasks from './HabitsTasks';
import Diary from './Diary';
import Stats from './Stats';
import Settings from './Settings';
import './App.css';
import { ViewType, NavigateData } from './types';
import { updateFavicon } from './themeUtils';

function App() {
  const [currentView, setCurrentView] = useState<ViewType>('intro');
  const [userName, setUserName] = useState<string>('');
  const [authResolved, setAuthResolved] = useState<boolean>(false);

  useEffect(() => {
    const savedPalette = localStorage.getItem('streak7_theme_palette') || 'naruto';
    document.documentElement.setAttribute('data-theme', savedPalette);
    updateFavicon(savedPalette);

    // Single application-level Auth listener
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user) {
        setUserName(user.displayName || user.email?.split('@')[0] || 'User');
      } else {
        setUserName('');
      }
      setAuthResolved(true);
    });

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    // Transition from intro screen after animation completes and auth state resolves
    if (currentView === 'intro') {
      const timer = setTimeout(() => {
        if (auth.currentUser) {
          setCurrentView('dashboard');
        } else {
          setCurrentView('signin');
        }
      }, 3500);
      return () => clearTimeout(timer);
    }
  }, [currentView, authResolved]);

  const handleNavigate = (view: ViewType, data: NavigateData = {}) => {
    if (data.name) {
      setUserName(data.name);
    }
    setCurrentView(view);
  };

  return (
    <div className="App">
      {currentView === 'intro' && <IntroAnimation />}
      {currentView === 'signin' && <SignIn onNavigate={handleNavigate} />}
      {currentView === 'welcome' && <Welcome onNavigate={handleNavigate} userName={userName} />}
      {currentView === 'dashboard' && <Dashboard onNavigate={handleNavigate} userName={userName} />}
      {currentView === 'habits' && <HabitsTasks onNavigate={handleNavigate} userName={userName} />}
      {currentView === 'diary' && <Diary onNavigate={handleNavigate} userName={userName} />}
      {currentView === 'stats' && <Stats onNavigate={handleNavigate} userName={userName} />}
      {currentView === 'settings' && <Settings onNavigate={handleNavigate} userName={userName} />}
    </div>
  );
}

export default App;
