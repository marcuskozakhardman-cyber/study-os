import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { useNav, type View } from '../context/nav';
import { useTheme } from '../context/theme';
import { dueLessons } from '../lib/spacedReview';
import { getStorageEstimate } from '../storage/store';
import { cn } from '../lib/cn';
import {
  IconBack,
  IconBook,
  IconChart,
  IconCheckSquare,
  IconHome,
  IconLock,
  IconMoon,
  IconRefresh,
  IconSettings,
  IconSun,
} from './icons';
import { Today } from './Today';
import { Courses } from './Courses';
import { CourseView } from './CourseView';
import { CourseForm } from './CourseForm';
import { SessionView } from './SessionView';
import { SessionForm } from './SessionForm';
import { ReviewQueue } from './ReviewQueue';
import { ReviewSession } from './ReviewSession';
import { DailyLogScreen } from './DailyLog';
import { Trends } from './Trends';
import { Settings } from './Settings';

function ViewRouter({ view }: { view: View }) {
  switch (view.name) {
    case 'today':
      return <Today />;
    case 'courses':
      return <Courses />;
    case 'course':
      return <CourseView courseId={view.courseId} />;
    case 'courseEdit':
      return <CourseForm courseId={view.courseId} />;
    case 'session':
      return <SessionView sessionId={view.sessionId} />;
    case 'sessionEdit':
      return <SessionForm courseId={view.courseId} sessionId={view.sessionId} />;
    case 'review':
      return <ReviewQueue />;
    case 'reviewSession':
      return <ReviewSession lessonId={view.lessonId} />;
    case 'log':
      return <DailyLogScreen />;
    case 'trends':
      return <Trends />;
    case 'settings':
      return <Settings />;
    default:
      return <Today />;
  }
}

function pageTitle(view: View, data: ReturnType<typeof useApp>['data']): string {
  switch (view.name) {
    case 'today':
      return 'Today';
    case 'courses':
      return 'Courses';
    case 'course':
      return data.courses.find((c) => c.id === view.courseId)?.name ?? 'Course';
    case 'courseEdit':
      return view.courseId ? 'Edit course' : 'New course';
    case 'session':
      return data.sessions.find((s) => s.id === view.sessionId)?.topic || 'Session';
    case 'sessionEdit':
      return view.sessionId ? 'Edit session' : 'New session';
    case 'review':
      return 'Review';
    case 'reviewSession':
      return 'Review session';
    case 'log':
      return 'Daily log';
    case 'trends':
      return 'Trends';
    case 'settings':
      return 'Settings';
    default:
      return 'Study OS';
  }
}

export function AppShell({ onLock }: { onLock: () => void }) {
  const { data } = useApp();
  const { view, back, resetTo, canGoBack } = useNav();
  const { theme, toggle } = useTheme();
  const [storagePct, setStoragePct] = useState<number | null>(null);

  useEffect(() => {
    let alive = true;
    const check = () => {
      getStorageEstimate().then((est) => {
        if (alive) setStoragePct(est ? est.pct : null);
      });
    };
    check();
    const id = window.setInterval(check, 60_000);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, []);

  const due = useMemo(() => dueLessons(data.lessons).length, [data.lessons]);
  const title = pageTitle(view, data);

  const navItems = [
    { key: 'today', label: 'Today', icon: IconHome, view: { name: 'today' } as View },
    { key: 'courses', label: 'Courses', icon: IconBook, view: { name: 'courses' } as View },
    { key: 'review', label: 'Review', icon: IconRefresh, view: { name: 'review' } as View, badge: due },
    { key: 'log', label: 'Daily log', icon: IconCheckSquare, view: { name: 'log' } as View },
    { key: 'trends', label: 'Trends', icon: IconChart, view: { name: 'trends' } as View },
    { key: 'settings', label: 'Settings', icon: IconSettings, view: { name: 'settings' } as View },
  ];

  return (
    <div className="flex min-h-full">
      {/* Sidebar */}
      <aside className="flex w-60 shrink-0 flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2.5 px-5 py-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-sm font-bold text-white dark:bg-indigo-500">
            S
          </div>
          <div>
            <div className="text-base font-semibold leading-tight text-slate-900 dark:text-slate-100">Study OS</div>
            <div className="text-[11px] leading-tight text-slate-400 dark:text-slate-500">personal study system</div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-2">
          {navItems.map((item) => {
            const active =
              view.name === item.key ||
              (item.key === 'courses' &&
                (view.name === 'course' || view.name === 'courseEdit' || view.name === 'session' || view.name === 'sessionEdit'));
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => resetTo(item.view)}
                className={cn(
                  'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                  active
                    ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800',
                )}
              >
                <Icon size={18} />
                <span className="flex-1 text-left">{item.label}</span>
                {item.badge ? (
                  <span className="rounded-full bg-indigo-600 px-2 py-0.5 text-xs font-semibold text-white dark:bg-indigo-500">
                    {item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-3 dark:border-slate-800">
          <button
            type="button"
            onClick={onLock}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <IconLock size={18} />
            Lock
          </button>
        </div>
      </aside>

      {/* Main */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-3 border-b border-slate-200 bg-white px-6 dark:border-slate-800 dark:bg-slate-900">
          {canGoBack ? (
            <button
              type="button"
              onClick={back}
              className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              aria-label="Back"
            >
              <IconBack size={18} />
            </button>
          ) : null}
          <h1 className="truncate text-base font-semibold text-slate-800 dark:text-slate-100">{title}</h1>
          <div className="ml-auto flex items-center gap-2">
            {storagePct !== null && storagePct > 80 ? (
              <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-medium text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
                Storage {Math.round(storagePct)}% full
              </span>
            ) : null}
            <button
              type="button"
              onClick={toggle}
              className="rounded-md p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              aria-label="Toggle dark mode"
              title={theme === 'dark' ? 'Switch to light' : 'Switch to dark'}
            >
              {theme === 'dark' ? <IconSun size={18} /> : <IconMoon size={18} />}
            </button>
          </div>
        </header>
        <main className="flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-5xl px-6 py-6">
            <ViewRouter view={view} />
          </div>
        </main>
      </div>
    </div>
  );
}
