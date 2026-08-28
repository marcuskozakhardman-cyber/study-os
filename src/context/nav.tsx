import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';

export type View =
  | { name: 'today' }
  | { name: 'courses' }
  | { name: 'course'; courseId: string }
  | { name: 'courseEdit'; courseId?: string }
  | { name: 'session'; sessionId: string }
  | { name: 'sessionEdit'; courseId: string; sessionId?: string }
  | { name: 'review' }
  | { name: 'reviewSession'; lessonId: string }
  | { name: 'log' }
  | { name: 'trends' }
  | { name: 'settings' };

interface NavContextValue {
  view: View;
  navigate: (v: View) => void;
  back: () => void;
  resetTo: (v: View) => void;
  canGoBack: boolean;
}

const NavContext = createContext<NavContextValue | null>(null);

export function NavProvider({ children }: { children: ReactNode }) {
  const [stack, setStack] = useState<View[]>([{ name: 'today' }]);

  const navigate = useCallback((v: View) => setStack((s) => [...s, v]), []);
  const back = useCallback(() => setStack((s) => (s.length > 1 ? s.slice(0, -1) : s)), []);
  const resetTo = useCallback((v: View) => setStack([v]), []);

  const view = stack[stack.length - 1];

  return (
    <NavContext.Provider value={{ view, navigate, back, resetTo, canGoBack: stack.length > 1 }}>
      {children}
    </NavContext.Provider>
  );
}

export function useNav(): NavContextValue {
  const ctx = useContext(NavContext);
  if (!ctx) throw new Error('useNav must be used within NavProvider');
  return ctx;
}
