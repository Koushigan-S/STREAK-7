import { useState, useEffect, useRef } from 'react';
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
import { applyTheme, getSavedTheme } from './themeUtils';

function App() {
  const [currentView, setCurrentView] = useState<ViewType>('intro');
  const [userName, setUserName] = useState<string>('');
  const authResolvedRef = useRef<boolean>(false);
  const introDoneRef = useRef<boolean>(false);

  useEffect(() => {
    applyTheme(getSavedTheme());

    const maybeFinishIntro = () => {
      if (authResolvedRef.current && introDoneRef.current) {
        setCurrentView((prev) =>
          prev === 'intro' ? (auth.currentUser ? 'dashboard' : 'signin') : prev
        );
      }
    };

    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user) {
        setUserName(user.displayName || user.email?.split('@')[0] || 'Streak Builder');
      } else {
        setUserName('');
      }
      authResolvedRef.current = true;
      maybeFinishIntro();
    });

    const timer = setTimeout(() => {
      introDoneRef.current = true;
      maybeFinishIntro();
    }, 3500);

    return () => {
      clearTimeout(timer);
      unsubscribe();
    };
  }, []);

  const handleNavigate = (view: ViewType, data: NavigateData = {}) => {
    if (data.name !== undefined) {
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
