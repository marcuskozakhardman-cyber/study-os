import { useState } from 'react';
import { useApp } from '../context/AppContext';
import { useNav } from '../context/nav';
import { Badge, Button, Card, ConfidencePicker, EmptyState, Reveal } from './ui';
import { applyReview, nextReviewLabel } from '../lib/spacedReview';
import { formatDate } from '../lib/dates';
import { useToast } from './Toast';
import type { Lesson } from '../types';

export function ReviewSession({ lessonId }: { lessonId: string }) {
  const { data, saveLesson } = useApp();
  const { navigate, back } = useNav();
  const toast = useToast();

  const lesson = data.lessons.find((l) => l.id === lessonId);
  const session = lesson ? data.sessions.find((s) => s.id === lesson.sessionId) : undefined;
  const course = lesson ? data.courses.find((c) => c.id === lesson.courseId) : undefined;

  const [confidence, setConfidence] = useState<number>(() => lesson?.lastConfidence ?? 3);
  const [saving, setSaving] = useState(false);

  if (!lesson || !session) {
    return (
      <EmptyState
        title="Lesson not found"
        action={
          <Button variant="secondary" onClick={back}>
            Back
          </Button>
        }
      />
    );
  }

  const questions = lesson.content?.retrievalQuestions ?? [];

  async function complete() {
    setSaving(true);
    const out = applyReview(lesson!, confidence);
    const updated: Lesson = {
      ...lesson!,
      ...out,
      reviewsDone: lesson!.reviewsDone + 1,
      lastReviewedAt: Date.now(),
      lastConfidence: confidence,
    };
    await saveLesson(updated);
    setSaving(false);
    if (out.graduated) {
      toast('Lesson mastered — off the review schedule.', 'success');
    } else {
      toast(`Reviewed. ${nextReviewLabel(updated)}.`, 'success');
    }
    navigate({ name: 'review' });
  }

  return (
    <div className="space-y-5">
      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {course?.name} · {formatDate(session.date)}
            </p>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              #{session.sessionNumber} {session.topic}
            </h2>
          </div>
          <Badge color="indigo">Review {lesson.reviewsDone + 1}</Badge>
        </div>
      </Card>

      <Card className="p-5">
        <h3 className="text-base font-semibold text-slate-800 dark:text-slate-100">Answer these from memory</h3>
        {questions.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
            No retrieval questions were parsed for this lesson. Re-rate your confidence and complete the review
            anyway — it still advances the schedule.
          </p>
        ) : (
          <ol className="mt-3 space-y-4">
            {questions.map((q, i) => (
              <li key={i} className="space-y-2">
                <p className="font-medium text-slate-800 dark:text-slate-100">
                  {i + 1}. {q.question}
                </p>
                <Reveal tone="answer">{q.answer || '(no answer)'}</Reveal>
              </li>
            ))}
          </ol>
        )}
      </Card>

      <Card className="p-5">
        <p className="mb-2 text-sm font-semibold text-slate-700 dark:text-slate-200">Re-rate your confidence (1–5)</p>
        <ConfidencePicker value={confidence} onChange={setConfidence} size="lg" />
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
          A low rating (1–2) brings this back sooner; 4–5 advances it to the next interval.
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="secondary" onClick={back}>
            Back
          </Button>
          <Button onClick={complete} disabled={saving}>
            Complete review
          </Button>
        </div>
      </Card>
    </div>
  );
}
