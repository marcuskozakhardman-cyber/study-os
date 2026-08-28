import { useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { useNav } from '../context/nav';
import { Button, Card, EmptyState, Badge } from './ui';
import { dueLessons } from '../lib/spacedReview';
import { daysBetween, todayKey } from '../lib/dates';
import { ConfidenceDots } from './ConfidenceDots';
import { IconRefresh } from './icons';

export function ReviewQueue() {
  const { data } = useApp();
  const { navigate } = useNav();

  const due = useMemo(() => dueLessons(data.lessons), [data.lessons]);

  const courseName = (id: string) => data.courses.find((c) => c.id === id)?.name ?? 'Course';
  const sessionFor = (id: string) => data.sessions.find((s) => s.id === id);
  const today = todayKey();

  function overdueLabel(nextReviewAt: number | null): string {
    if (nextReviewAt === null) return '';
    const d = new Date(nextReviewAt);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const diff = daysBetween(key, today);
    if (diff <= 0) return 'Due today';
    return `${diff} day${diff === 1 ? '' : 's'} overdue`;
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-500 dark:text-slate-400">
        {due.length === 0
          ? 'Nothing due. You never have to decide what to revise — it shows up here on schedule.'
          : `${due.length} lesson${due.length === 1 ? '' : 's'} due. Work the queue top-down.`}
      </p>

      {due.length === 0 ? (
        <EmptyState
          title="Review queue is clear"
          description="Build a lesson from a session and it will appear here after 1 day, then 3, 7, 21 and 60 days."
          action={
            <Button variant="secondary" onClick={() => navigate({ name: 'courses' })}>
              Go to courses
            </Button>
          }
        />
      ) : (
        <div className="space-y-2">
          {due.map((l) => {
            const s = sessionFor(l.sessionId);
            return (
              <Card key={l.id} className="flex items-center gap-4 p-4">
                <IconRefresh size={18} className="shrink-0 text-indigo-500 dark:text-indigo-400" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-slate-800 dark:text-slate-100">
                    {courseName(l.courseId)}
                    {s ? ` · #${s.sessionNumber} ${s.topic}` : ''}
                  </p>
                  <div className="mt-1 flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                    <span>{overdueLabel(l.nextReviewAt)}</span>
                    <ConfidenceDots value={l.lastConfidence ?? 3} size="sm" />
                    <Badge color="slate">{l.reviewsDone} review{l.reviewsDone === 1 ? '' : 's'} done</Badge>
                  </div>
                </div>
                <Button onClick={() => navigate({ name: 'reviewSession', lessonId: l.id })}>Review</Button>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
