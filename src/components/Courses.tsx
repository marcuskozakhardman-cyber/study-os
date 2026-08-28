import { useApp } from '../context/AppContext';
import { useNav } from '../context/nav';
import { Card, EmptyState, Button, Badge } from './ui';
import { IconPlus } from './icons';

export function Courses() {
  const { data } = useApp();
  const { navigate } = useNav();

  const sessionCount = (courseId: string) => data.sessions.filter((s) => s.courseId === courseId).length;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {data.courses.length} course{data.courses.length === 1 ? '' : 's'}
        </p>
        <Button onClick={() => navigate({ name: 'courseEdit' })}>
          <IconPlus size={16} />
          New course
        </Button>
      </div>

      {data.courses.length === 0 ? (
        <EmptyState
          title="No courses yet"
          description="Set up a course profile first — syllabus, notation, assessment — so every generated prompt stays faithful to how YOUR course is taught."
          action={
            <Button onClick={() => navigate({ name: 'courseEdit' })}>
              <IconPlus size={16} />
              Create your first course
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {data.courses.map((c) => (
            <Card
              key={c.id}
              className="cursor-pointer p-5 transition-shadow hover:shadow-md"
              onClick={() => navigate({ name: 'course', courseId: c.id })}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="truncate text-base font-semibold text-slate-900 dark:text-slate-100">{c.name}</h3>
                  {c.code ? <p className="text-sm text-slate-500 dark:text-slate-400">{c.code}</p> : null}
                </div>
                <Badge color="indigo">{sessionCount(c.id)} sessions</Badge>
              </div>
              <dl className="mt-3 space-y-1 text-sm text-slate-500 dark:text-slate-400">
                {c.lecturer ? (
                  <div className="flex gap-2">
                    <dt className="shrink-0 text-slate-400 dark:text-slate-500">Lecturer</dt>
                    <dd className="truncate">{c.lecturer}</dd>
                  </div>
                ) : null}
                {c.period ? (
                  <div className="flex gap-2">
                    <dt className="shrink-0 text-slate-400 dark:text-slate-500">Period</dt>
                    <dd className="truncate">{c.period}</dd>
                  </div>
                ) : null}
              </dl>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
