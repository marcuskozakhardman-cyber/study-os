import { useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { useNav } from '../context/nav';
import { Card, EmptyState, Button, Badge } from './ui';
import { dueLessons, nextReviewLabel } from '../lib/spacedReview';
import { blocksThisWeek, currentStreak, longestStreak } from '../lib/streak';
import { todayKey, formatDate } from '../lib/dates';
import { emptyDailyLog, deriveFloor } from '../lib/dailyLog';
import { IconMinus, IconPlus, IconRefresh } from './icons';

export function Today() {
  const { data, saveDailyLog } = useApp();
  const { navigate } = useNav();

  const due = useMemo(() => dueLessons(data.lessons), [data.lessons]);
  const weekBlocks = useMemo(() => blocksThisWeek(data.dailyLogs), [data.dailyLogs]);
  const streak = useMemo(() => currentStreak(data.dailyLogs), [data.dailyLogs]);
  const best = useMemo(() => longestStreak(data.dailyLogs), [data.dailyLogs]);

  const today = todayKey();
  const todayLog = data.dailyLogs.find((l) => l.date === today) ?? emptyDailyLog(today);
  const floor = deriveFloor(todayLog);

  const courseName = (id: string) => data.courses.find((c) => c.id === id)?.name ?? 'Course';
  const sessionTopic = (id: string) => data.sessions.find((s) => s.id === id)?.topic ?? 'Session';

  function bumpBlocks(delta: number) {
    const next = { ...todayLog, blocks: Math.max(0, todayLog.blocks + delta) };
    next.floorMet = deriveFloor(next);
    void saveDailyLog(next);
  }

  return (
    <div className="space-y-6">
      {/* Headline metrics */}
      <div className="grid grid-cols-2 gap-4">
        <Card className="p-5">
          <p className="text-sm font-medium text-slate-500 dark:text-slate-400">Blocks this week</p>
          <p className="mt-1 text-5xl font-bold tracking-tight text-slate-900 dark:text-slate-100">{weekBlocks}</p>
          <p className="mt-1 text-sm text-slate-400 dark:text-slate-500">≈ {(weekBlocks * 40) / 60} h of focus</p>
        </Card>
        <Card className="p-5">
          <p className="text-sm font-medium text-slate-500 dark:text-slate-400">Current streak</p>
          <p className="mt-1 text-5xl font-bold tracking-tight text-emerald-600 dark:text-emerald-400">
            {streak}
            <span className="ml-1 text-xl font-medium text-slate-400 dark:text-slate-500">days</span>
          </p>
          <p className="mt-1 text-sm text-slate-400 dark:text-slate-500">Best: {best} days</p>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Quick log */}
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-800 dark:text-slate-100">Today's log</h2>
            <button
              type="button"
              onClick={() => navigate({ name: 'log' })}
              className="text-sm font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-400 dark:hover:text-indigo-300"
            >
              Full log →
            </button>
          </div>
          <div className="mt-4 flex items-center gap-4">
            <button
              type="button"
              onClick={() => bumpBlocks(-1)}
              className="flex h-12 w-12 items-center justify-center rounded-xl border border-slate-300 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              aria-label="Remove a block"
            >
              <IconMinus size={20} />
            </button>
            <div className="flex-1 text-center">
              <p className="text-4xl font-bold text-slate-900 dark:text-slate-100">{todayLog.blocks}</p>
              <p className="text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400">focus blocks</p>
            </div>
            <button
              type="button"
              onClick={() => bumpBlocks(1)}
              className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-600 text-white hover:bg-indigo-500 dark:bg-indigo-500 dark:hover:bg-indigo-600"
              aria-label="Add a block"
            >
              <IconPlus size={20} />
            </button>
          </div>
          <div className="mt-4">
            {floor ? (
              <Badge color="emerald">Floor met — streak holds</Badge>
            ) : (
              <span className="text-sm text-slate-500 dark:text-slate-400">One block (or a 10-min minimum) keeps the streak.</span>
            )}
          </div>
        </Card>

        {/* Due for review */}
        <Card className="p-5">
          <h2 className="text-base font-semibold text-slate-800 dark:text-slate-100">Due for review</h2>
          {due.length === 0 ? (
            <div className="mt-3">
              <EmptyState
                title="Nothing due"
                description="Completed lessons show up here on their 1 / 3 / 7 / 21 / 60-day schedule."
              />
            </div>
          ) : (
            <ul className="mt-3 space-y-2">
              {due.slice(0, 6).map((l) => (
                <li key={l.id} className="flex items-center gap-3 rounded-lg border border-slate-200 px-3 py-2.5 dark:border-slate-800">
                  <IconRefresh size={16} className="shrink-0 text-indigo-500 dark:text-indigo-400" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-800 dark:text-slate-100">
                      {courseName(l.courseId)} · {sessionTopic(l.sessionId)}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {formatDate(today)} · {nextReviewLabel(l)}
                    </p>
                  </div>
                  <Button size="sm" onClick={() => navigate({ name: 'reviewSession', lessonId: l.id })}>
                    Review
                  </Button>
                </li>
              ))}
              {due.length > 6 ? (
                <li>
                  <button
                    type="button"
                    onClick={() => navigate({ name: 'review' })}
                    className="text-sm font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-400 dark:hover:text-indigo-300"
                  >
                    +{due.length - 6} more →
                  </button>
                </li>
              ) : null}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
