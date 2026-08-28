import { useState } from 'react';
import { AppProvider } from './context/AppContext';
import { NavProvider } from './context/nav';
import { ThemeProvider } from './context/theme';
import { ToastProvider } from './components/Toast';
import { LockScreen } from './components/LockScreen';
import { AppShell } from './components/AppShell';

function Root() {
  const [unlocked, setUnlocked] = useState(false);

  if (!unlocked) {
    return <LockScreen onUnlock={() => setUnlocked(true)} />;
  }

  return (
    <NavProvider>
      <AppShell onLock={() => setUnlocked(false)} />
    </NavProvider>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AppProvider>
          <Root />
        </AppProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
