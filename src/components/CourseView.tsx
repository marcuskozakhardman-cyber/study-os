import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useApp } from '../context/AppContext';
import { useNav } from '../context/nav';
import { Badge, Button, Card, EmptyState, Modal } from './ui';
import { Field, NumberInput, Select, TextArea, TextInput } from './inputs';
import { matchSyllabusToSessions } from '../lib/syllabus';
import { dueLessons, nextReviewLabel } from '../lib/spacedReview';
import { formatDate, formatDateTime } from '../lib/dates';
import { copyText } from '../lib/clipboard';
import {
  buildCourseAskPrompt,
  buildCourseStudyGuidePrompt,
  buildExamPrepPrompt,
  buildQuizPrompt,
  buildWeakSpotsPrompt,
} from '../ai/gateway';
import { generateWithServer } from '../ai/client';
import { deleteCourseNote, listCourseNotes, saveCourseNote, type CourseNote } from '../lib/courseNotes';
import { ConfidenceDots } from './ConfidenceDots';
import { IconCheck, IconCopy, IconPlus, IconSearch, IconSpark, IconTrash } from './icons';
import { useToast } from './Toast';
import type { Session } from '../types';

function sortSessions(sessions: Session[]): Session[] {
  return sessions
    .slice()
    .sort((a, b) => (a.date === b.date ? a.sessionNumber - b.sessionNumber : a.date.localeCompare(b.date)));
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs font-medium uppercase tracking-wide text-slate-400 dark:text-slate-500">{label}</p>
      <p className="mt-0.5 text-2xl font-bold text-slate-900 dark:text-slate-100">{value}</p>
    </div>
  );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">{label}</dt>
      <dd className="mt-0.5 whitespace-pre-wrap text-sm text-slate-600 dark:text-slate-300">{children || '—'}</dd>
    </div>
  );
}

export function CourseView({ courseId }: { courseId: string }) {
  const { data, deleteCourse } = useApp();
  const { navigate, back } = useNav();
  const toast = useToast();

  const course = data.courses.find((c) => c.id === courseId);
  const sessions = useMemo(
    () => sortSessions(data.sessions.filter((s) => s.courseId === courseId)),
    [data.sessions, courseId],
  );

  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [notes, setNotes] = useState<CourseNote[]>([]);
  const [aiQuestion, setAiQuestion] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiResult, setAiResult] = useState('');
  const [aiLabel, setAiLabel] = useState('');
  const [copiedResult, setCopiedResult] = useState(false);
  const [showQuiz, setShowQuiz] = useState(false);
  const [quizFrom, setQuizFrom] = useState('');
  const [quizTo, setQuizTo] = useState('');
  const [quizCount, setQuizCount] = useState(10);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const coverage = useMemo(
    () =>
      matchSyllabusToSessions(
        course?.syllabus ?? '',
        sessions.map((s) => ({ id: s.id, topic: s.topic, notesText: s.notesText, emphasis: s.emphasis })),
      ),
    [course?.syllabus, sessions],
  );

  const due = useMemo(() => dueLessons(data.lessons).filter((l) => l.courseId === courseId), [data.lessons, courseId]);
  const lessonFor = (sessionId: string) => data.lessons.find((l) => l.sessionId === sessionId);

  useEffect(() => {
    listCourseNotes(courseId).then(setNotes);
  }, [courseId]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sessions.filter((s) => {
      if (typeFilter && s.type !== typeFilter) return false;
      if (q && !`${s.topic} ${s.notesText} ${s.emphasis}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [sessions, query, typeFilter]);

  if (!course) {
    return (
      <EmptyState
        title="Course not found"
        action={
          <Button variant="secondary" onClick={back}>
            Back
          </Button>
        }
      />
    );
  }

  const coveredCount = coverage.filter((c) => c.covered).length;
  const avgConfidence = sessions.length
    ? (sessions.reduce((sum, s) => sum + s.confidence, 0) / sessions.length).toFixed(1)
    : '—';

  const runAi = async (label: string, prompt: string) => {
    if (sessions.length === 0) {
      toast('Log some sessions first — the AI uses your confidence ratings.', 'error');
      return;
    }
    setAiBusy(true);
    setAiLabel(label);
    setAiResult('');
    try {
      const res = await generateWithServer(prompt, { json: false });
      if (res.ok) setAiResult(res.text);
      else if (res.unavailable) toast('Server AI not available here. Deploy the Netlify function first.', 'error');
      else toast(`Generation failed: ${res.error}`, 'error');
    } catch (e) {
      toast(`Generation failed: ${e instanceof Error ? e.message : 'unknown error'}`, 'error');
    } finally {
      setAiBusy(false);
    }
  };

  const studyGuide = () => void runAi('Study guide', buildCourseStudyGuidePrompt({ course, sessions }));
  const weakSpots = () => void runAi('Weak spots', buildWeakSpotsPrompt({ course, sessions }));
  const examPrep = () => void runAi('Exam prep', buildExamPrepPrompt({ course, sessions }));
  const ask = () => {
    if (!aiQuestion.trim()) {
      toast('Type a question first.', 'error');
      return;
    }
    void runAi('Question', buildCourseAskPrompt({ course, sessions }, aiQuestion));
  };

  const copyResult = async () => {
    if (await copyText(aiResult)) {
      setCopiedResult(true);
      setTimeout(() => setCopiedResult(false), 1600);
      toast('Result copied.', 'success');
    }
  };

  const saveNote = async () => {
    if (!aiResult.trim()) return;
    setNotes(await saveCourseNote(courseId, { label: aiLabel || 'Note', text: aiResult }));
    toast('Saved to course notes.', 'success');
  };

  const removeNote = async (id: string) => {
    setNotes(await deleteCourseNote(courseId, id));
  };

  const openQuiz = () => {
    if (sessions.length === 0) {
      toast('Log some sessions first.', 'error');
      return;
    }
    setQuizFrom(String(sessions[0].sessionNumber));
    setQuizTo(String(sessions[sessions.length - 1].sessionNumber));
    setShowQuiz(true);
  };

  const assembleQuiz = () => {
    const from = Number(quizFrom);
    const to = Number(quizTo);
    const range = sessions.filter((s) => s.sessionNumber >= from && s.sessionNumber <= to);
    if (range.length === 0) {
      toast('That range has no sessions.', 'error');
      return;
    }
    setShowQuiz(false);
    void runAi(
      'Quiz',
      buildQuizPrompt({
        course,
        sessions: range,
        count: Math.min(Math.max(quizCount, 1), 50),
        rangeLabel: `sessions ${from}–${to}`,
      }),
    );
  };

  const handleDelete = async () => {
    await deleteCourse(courseId);
    toast('Course deleted.', 'success');
    navigate({ name: 'courses' });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <Card className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">{course.name}</h2>
              {course.code ? <Badge color="indigo">{course.code}</Badge> : null}
            </div>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {[course.lecturer, course.period].filter(Boolean).join(' · ') || 'No details yet'}
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => navigate({ name: 'courseEdit', courseId })}>
              Edit
            </Button>
            <Button variant="danger" onClick={() => setConfirmDelete(true)}>
              <IconTrash size={16} />
              Delete
            </Button>
          </div>
        </div>
      </Card>

      {/* Stats */}
      <Card className="p-5">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Stat label="Sessions" value={String(sessions.length)} />
          <Stat label="Avg confidence" value={avgConfidence} />
          <Stat label="Syllabus covered" value={coverage.length ? `${coveredCount}/${coverage.length}` : '—'} />
          <Stat label="Due to review" value={String(due.length)} />
        </div>
      </Card>

      {/* Course AI */}
      <Card className="p-5">
        <div className="flex items-center gap-2">
          <IconSpark size={18} className="text-indigo-500 dark:text-indigo-400" />
          <h3 className="text-base font-semibold text-slate-800 dark:text-slate-100">Course AI</h3>
          <span className="text-xs text-slate-400 dark:text-slate-500">runs via your Netlify-hosted key</span>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={studyGuide} disabled={aiBusy}>
            Study guide
          </Button>
          <Button variant="secondary" size="sm" onClick={weakSpots} disabled={aiBusy}>
            Weak spots
          </Button>
          <Button variant="secondary" size="sm" onClick={examPrep} disabled={aiBusy}>
            Exam prep
          </Button>
          <Button variant="secondary" size="sm" onClick={openQuiz} disabled={aiBusy}>
            Quiz me
          </Button>
        </div>

        <div className="mt-3 flex gap-2">
          <TextArea
            rows={2}
            value={aiQuestion}
            onChange={(e) => setAiQuestion(e.target.value)}
            placeholder="Ask anything about this course — e.g. 'How does week 3 link to week 4?'"
          />
          <Button onClick={ask} disabled={aiBusy || !aiQuestion.trim()} className="shrink-0">
            Ask
          </Button>
        </div>

        {aiBusy ? (
          <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
            Generating… this can take a few seconds.
          </div>
        ) : aiResult ? (
          <div className="mt-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-200">{aiLabel}</p>
              <div className="flex gap-2">
                <Button variant="subtle" size="sm" onClick={copyResult}>
                  {copiedResult ? <IconCheck size={14} /> : <IconCopy size={14} />}
                  {copiedResult ? 'Copied' : 'Copy'}
                </Button>
                <Button variant="secondary" size="sm" onClick={saveNote}>
                  Save to notes
                </Button>
              </div>
            </div>
            <div className="mt-2 max-h-80 overflow-y-auto whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm leading-relaxed text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
              {aiResult}
            </div>
          </div>
        ) : null}
      </Card>

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Left column */}
        <div className="space-y-6 lg:col-span-2">
          {/* Syllabus coverage */}
          <Card className="p-5">
            <div className="flex items-baseline justify-between">
              <h3 className="text-base font-semibold text-slate-800 dark:text-slate-100">Syllabus coverage</h3>
              <span className="text-sm text-slate-500 dark:text-slate-400">
                {coveredCount}/{coverage.length}
              </span>
            </div>
            {coverage.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
                No syllabus set. Paste the topic list in{' '}
                <button className="text-indigo-600 dark:text-indigo-400" onClick={() => navigate({ name: 'courseEdit', courseId })}>
                  course settings
                </button>{' '}
                to see coverage.
              </p>
            ) : (
              <ul className="mt-3 max-h-80 space-y-1.5 overflow-y-auto pr-1">
                {coverage.map((t, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm">
                    <span
                      className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${t.covered ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'}`}
                    />
                    <span className={t.covered ? 'text-slate-700 dark:text-slate-200' : 'text-slate-400 dark:text-slate-500'}>{t.topic}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {/* Course details */}
          <Card className="p-5">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-800 dark:text-slate-100">Course details</h3>
              <button
                type="button"
                onClick={() => setDetailsOpen((o) => !o)}
                className="text-sm font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-400 dark:hover:text-indigo-300"
              >
                {detailsOpen ? 'Hide' : 'Show'}
              </button>
            </div>
            {detailsOpen ? (
              <dl className="mt-3 space-y-3">
                <Detail label="Textbook(s)">{course.textbooks}</Detail>
                <Detail label="Assessment">{course.assessment}</Detail>
                <Detail label="What's examinable">{course.examinable}</Detail>
                <Detail label="Notation &amp; conventions">{course.notationNotes}</Detail>
                <Detail label="Syllabus">{course.syllabus}</Detail>
              </dl>
            ) : (
              <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                Review everything you set — textbooks, assessment, examinable notes, notation and the full syllabus.
              </p>
            )}
          </Card>

          {/* Course notes */}
          {notes.length > 0 ? (
            <Card className="p-5">
              <h3 className="text-base font-semibold text-slate-800 dark:text-slate-100">Course notes</h3>
              <ul className="mt-3 space-y-2">
                {notes.map((n) => (
                  <li key={n.id} className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-medium text-slate-800 dark:text-slate-100">{n.label}</p>
                      <button
                        type="button"
                        onClick={() => removeNote(n.id)}
                        className="shrink-0 text-slate-400 hover:text-rose-500 dark:text-slate-500 dark:hover:text-rose-400"
                        aria-label="Delete note"
                      >
                        <IconTrash size={14} />
                      </button>
                    </div>
                    <p className="text-xs text-slate-400 dark:text-slate-500">{formatDateTime(n.createdAt)}</p>
                    <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                      {n.text.length > 600 ? `${n.text.slice(0, 600)}…` : n.text}
                    </p>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}
        </div>

        {/* Sessions */}
        <div className="lg:col-span-3">
          <div className="mb-3 flex gap-2">
            <div className="relative flex-1">
              <IconSearch size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
              <TextInput value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search sessions…" className="pl-9" />
            </div>
            <Select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="w-40">
              <option value="">All types</option>
              <option value="lecture">Lecture</option>
              <option value="tutorial">Tutorial</option>
              <option value="self-study">Self-study</option>
              <option value="other">Other</option>
            </Select>
            <Button onClick={() => navigate({ name: 'sessionEdit', courseId })}>
              <IconPlus size={16} />
              New
            </Button>
          </div>

          {due.length > 0 ? (
            <button
              type="button"
              onClick={() => navigate({ name: 'review' })}
              className="mb-3 text-sm font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-400 dark:hover:text-indigo-300"
            >
              {due.length} lesson{due.length === 1 ? '' : 's'} due to review →
            </button>
          ) : null}

          {filtered.length === 0 ? (
            <EmptyState
              title={sessions.length === 0 ? 'No sessions yet' : 'No matches'}
              description={
                sessions.length === 0
                  ? 'Log a lecture or self-study session — type notes and/or upload your iPad handwriting.'
                  : 'Try a different search or filter.'
              }
              action={
                sessions.length === 0 ? (
                  <Button onClick={() => navigate({ name: 'sessionEdit', courseId })}>
                    <IconPlus size={16} />
                    Add session
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <ul className="space-y-2">
              {filtered.map((s) => {
                const lesson = lessonFor(s.id);
                return (
                  <li key={s.id}>
                    <button
                      type="button"
                      onClick={() => navigate({ name: 'session', sessionId: s.id })}
                      className="flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-left shadow-sm transition-shadow hover:shadow-md dark:border-slate-800 dark:bg-slate-900"
                    >
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-sm font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {s.sessionNumber}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span className="truncate font-medium text-slate-800 dark:text-slate-100">{s.topic || 'Untitled session'}</span>
                          {lesson ? (
                            lesson.parseStatus === 'parsed' ? (
                              <Badge color="emerald">lesson</Badge>
                            ) : (
                              <Badge color="amber">raw</Badge>
                            )
                          ) : null}
                        </span>
                        <span className="mt-0.5 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                          {formatDate(s.date)} · {s.type}
                          <ConfidenceDots value={s.confidence} size="sm" />
                        </span>
                        {lesson && !lesson.graduated ? (
                          <span className="mt-0.5 block text-xs text-slate-400 dark:text-slate-500">{nextReviewLabel(lesson)}</span>
                        ) : null}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      {/* Quiz config modal */}
      {showQuiz ? (
        <Modal
          title="Quiz me"
          onClose={() => setShowQuiz(false)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setShowQuiz(false)}>
                Cancel
              </Button>
              <Button onClick={assembleQuiz}>Build quiz</Button>
            </>
          }
        >
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <Field label="From session">
                <Select value={quizFrom} onChange={(e) => setQuizFrom(e.target.value)}>
                  {sessions.map((s) => (
                    <option key={s.id} value={s.sessionNumber}>
                      {s.sessionNumber} — {s.topic}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="To session">
                <Select value={quizTo} onChange={(e) => setQuizTo(e.target.value)}>
                  {sessions.map((s) => (
                    <option key={s.id} value={s.sessionNumber}>
                      {s.sessionNumber} — {s.topic}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <Field label="Number of questions">
              <NumberInput value={quizCount} min={1} max={50} onChange={(e) => setQuizCount(Number(e.target.value) || 10)} />
            </Field>
          </div>
        </Modal>
      ) : null}

      {/* Delete confirm */}
      {confirmDelete ? (
        <Modal
          title="Delete course?"
          onClose={() => setConfirmDelete(false)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setConfirmDelete(false)}>
                Cancel
              </Button>
              <Button variant="danger" onClick={handleDelete}>
                Delete course &amp; sessions
              </Button>
            </>
          }
        >
          <p className="text-sm text-slate-600 dark:text-slate-300">
            This deletes <strong>{course.name}</strong>, all its sessions, uploaded files, lessons and question-bank
            items. This cannot be undone (export first if unsure).
          </p>
        </Modal>
      ) : null}
    </div>
  );
}
