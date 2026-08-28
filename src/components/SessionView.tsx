import { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { useNav } from '../context/nav';
import { Badge, Button, Card, ConfidencePicker, EmptyState, Modal } from './ui';
import { Field, TextArea } from './inputs';
import { formatDate } from '../lib/dates';
import { bytesLabel } from '../lib/format';
import { uid } from '../lib/id';
import { useFileUrl } from '../hooks/useFileUrl';
import { buildLessonPrompt, buildStuckPrompt, extractQuestions, parseLessonResult } from '../ai/gateway';
import { initialSchedule, isDue, nextReviewLabel } from '../lib/spacedReview';
import { PromptWorkbench, type PasteBackResult } from './PromptWorkbench';
import { LessonView } from './LessonView';
import { useToast } from './Toast';
import { IconSpark, IconTrash } from './icons';
import type { Lesson, NoteFile } from '../types';

function FilePreview({ file }: { file: NoteFile }) {
  const url = useFileUrl(file.id);
  if (!url) return null;
  if (file.kind === 'image') {
    return (
      <a href={url} target="_blank" rel="noreferrer" className="block">
        <img
          src={url}
          alt={file.name}
          className="h-24 w-24 rounded-lg border border-slate-200 object-cover transition-transform hover:scale-105 dark:border-slate-700"
        />
      </a>
    );
  }
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className="flex h-24 w-24 flex-col items-center justify-center gap-1 rounded-lg border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
    >
      <span className="text-lg font-bold">PDF</span>
      <span className="max-w-[80px] truncate text-[10px]">{file.name}</span>
    </a>
  );
}

function countSections(content: NonNullable<Lesson['content']>): number {
  const listFields: (keyof NonNullable<Lesson['content']>)[] = [
    'prerequisites',
    'coreConcepts',
    'workedExamples',
    'commonMistakes',
    'gapsInNotes',
    'retrievalQuestions',
    'practiceProblems',
  ];
  let n = listFields.filter((k) => (content[k] as unknown[]).length > 0).length;
  if (content.connection) n += 1;
  return n;
}

interface WorkbenchState {
  title: string;
  description: string;
  prompt: string;
  files: NoteFile[];
  showOcrHint: boolean;
  generate: boolean;
  json: boolean;
  pasteBack?: (text: string) => Promise<PasteBackResult>;
}

export function SessionView({ sessionId }: { sessionId: string }) {
  const { data, saveLesson, saveSession, deleteSession } = useApp();
  const { navigate, back } = useNav();
  const toast = useToast();

  const session = data.sessions.find((s) => s.id === sessionId);
  const course = session ? data.courses.find((c) => c.id === session.courseId) : undefined;
  const lesson = useMemo(() => data.lessons.find((l) => l.sessionId === sessionId), [data.lessons, sessionId]);
  const previousSession = session?.previousSessionId
    ? data.sessions.find((s) => s.id === session.previousSessionId)
    : undefined;

  const [workbench, setWorkbench] = useState<WorkbenchState | null>(null);
  const [stuckInput, setStuckInput] = useState('');
  const [showStuck, setShowStuck] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (!session || !course) {
    return (
      <EmptyState
        title="Session not found"
        action={
          <Button variant="secondary" onClick={back}>
            Back
          </Button>
        }
      />
    );
  }

  const typedOnly = !session.notesText.trim() && session.files.length > 0;

  const handleLessonResult = async (text: string): Promise<PasteBackResult> => {
    const result = parseLessonResult(text);
    const existingLessonId = data.lessons.find((l) => l.sessionId === session.id)?.id ?? uid('lesson-');

    if (result.status === 'parsed') {
      const content = result.content!;
      const lesson: Lesson = {
        id: existingLessonId,
        sessionId: session.id,
        courseId: course.id,
        createdAt: Date.now(),
        parseStatus: 'parsed',
        content,
        rawText: null,
        ...initialSchedule(Date.now()),
      };
      const questions = extractQuestions(content, course, session);
      await saveLesson(lesson, questions);
      return {
        message: `Parsed ${countSections(content)} sections · ${questions.length} questions added to the bank.`,
        close: true,
      };
    }

    const lesson: Lesson = {
      id: existingLessonId,
      sessionId: session.id,
      courseId: course.id,
      createdAt: Date.now(),
      parseStatus: 'fallback',
      content: null,
      rawText: result.rawText,
      ...initialSchedule(Date.now()),
    };
    await saveLesson(lesson, []);
    return { message: 'Saved as raw text — the reply wasn\'t valid JSON.', close: true };
  };

  const openBuildLesson = () => {
    const prompt = buildLessonPrompt({ course, session, previousSession: previousSession ?? null });
    setWorkbench({
      title: 'Build lesson',
      description: 'Generate directly (your API key stays server-side), or copy the prompt and paste it into DeepSeek, then paste the reply back.',
      prompt,
      files: session.files,
      showOcrHint: typedOnly,
      generate: true,
      json: true,
      pasteBack: handleLessonResult,
    });
  };

  const openStuck = () => {
    setStuckInput('');
    setShowStuck(true);
  };

  const assembleStuck = () => {
    if (!stuckInput.trim()) {
      toast('Describe what you are stuck on first.', 'error');
      return;
    }
    const prompt = buildStuckPrompt({ course, session, previousSession: previousSession ?? null, problem: stuckInput });
    setShowStuck(false);
    setWorkbench({
      title: 'I’m stuck',
      description: 'Targeted help on one specific thing, with full course context.',
      prompt,
      files: [],
      showOcrHint: false,
      generate: true,
      json: false,
    });
  };

  const updateConfidence = (n: number) => {
    void saveSession({ ...session, confidence: n });
  };

  const handleDelete = async () => {
    await deleteSession(session.id);
    toast('Session deleted.', 'success');
    navigate({ name: 'course', courseId: session.courseId });
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <Card className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {course.name} · Session {session.sessionNumber} · {formatDate(session.date)}
            </p>
            <h2 className="mt-0.5 text-xl font-semibold text-slate-900 dark:text-slate-100">{session.topic || 'Untitled session'}</h2>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Badge color="indigo">{session.type}</Badge>
              {previousSession ? (
                <Badge color="slate">← after #{previousSession.sessionNumber} {previousSession.topic}</Badge>
              ) : (
                <Badge color="slate">first session</Badge>
              )}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => navigate({ name: 'sessionEdit', courseId: session.courseId, sessionId: session.id })}>
              Edit
            </Button>
            <Button variant="danger" onClick={() => setConfirmDelete(true)}>
              <IconTrash size={16} />
              Delete
            </Button>
          </div>
        </div>

        <div className="mt-4 border-t border-slate-100 pt-4">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm font-medium text-slate-600 dark:text-slate-300">Confidence</span>
            <ConfidencePicker value={session.confidence} onChange={updateConfidence} size="sm" />
            {lesson ? (
              <span className="ml-auto text-sm text-slate-500 dark:text-slate-400">{nextReviewLabel(lesson)}</span>
            ) : null}
          </div>
        </div>
      </Card>

      {/* Notes + files */}
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Card className="p-5">
            <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">Notes</h3>
            {session.notesText.trim() ? (
              <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-700 dark:text-slate-200">{session.notesText}</p>
            ) : (
              <p className="mt-2 text-sm italic text-slate-400 dark:text-slate-500">No typed notes.</p>
            )}

            {session.emphasis.trim() ? (
              <div className="mt-4">
                <h4 className="text-sm font-semibold text-slate-600 dark:text-slate-300">Lecturer emphasised</h4>
                <p className="mt-1 text-sm text-slate-700 dark:text-slate-200">{session.emphasis}</p>
              </div>
            ) : null}

            {session.notUnderstood.trim() ? (
              <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 dark:border-amber-500/30 dark:bg-amber-500/10">
                <h4 className="text-sm font-semibold text-amber-800 dark:text-amber-200">I didn't understand</h4>
                <p className="mt-1 text-sm text-amber-900 dark:text-amber-200">{session.notUnderstood}</p>
              </div>
            ) : null}
          </Card>

          {lesson ? <LessonView lesson={lesson} /> : null}
        </div>

        <div className="space-y-5">
          <Card className="p-5">
            <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">Handwritten notes</h3>
            {session.files.length === 0 ? (
              <p className="mt-2 text-sm italic text-slate-400 dark:text-slate-500">No files attached.</p>
            ) : (
              <div className="mt-2 flex flex-wrap gap-2">
                {session.files.map((f) => (
                  <FilePreview key={f.id} file={f} />
                ))}
              </div>
            )}
            {session.files.length > 0 ? (
              <p className="mt-2 text-xs text-slate-400 dark:text-slate-500">
                {session.files.map((f) => `${f.name} (${bytesLabel(f.size)})`).join(' · ')}
              </p>
            ) : null}
          </Card>

          <Card className="p-5">
            <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">Lesson</h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              Reconstruct THIS lecture, in your course's notation, from your notes.
            </p>
            <div className="mt-3 space-y-2">
              <Button onClick={openBuildLesson} className="w-full">
                <IconSpark size={16} />
                {lesson ? 'Rebuild lesson' : 'Build lesson'}
              </Button>
              <Button variant="secondary" onClick={openStuck} className="w-full">
                I'm stuck
              </Button>
              {lesson && isDue(lesson) ? (
                <Button variant="subtle" className="w-full" onClick={() => navigate({ name: 'reviewSession', lessonId: lesson.id })}>
                  Review now
                </Button>
              ) : null}
            </div>
          </Card>
        </div>
      </div>

      {/* I'm stuck modal */}
      {showStuck ? (
        <Modal
          title="I'm stuck"
          onClose={() => setShowStuck(false)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setShowStuck(false)}>
                Cancel
              </Button>
              <Button onClick={assembleStuck}>Build prompt</Button>
            </>
          }
        >
          <Field label="What exactly are you stuck on?">
            <TextArea
              rows={4}
              value={stuckInput}
              onChange={(e) => setStuckInput(e.target.value)}
              placeholder="e.g. I don't see why we divide by n-1 in the sample variance…"
              autoFocus
            />
          </Field>
        </Modal>
      ) : null}

      {/* Delete confirm */}
      {confirmDelete ? (
        <Modal
          title="Delete session?"
          onClose={() => setConfirmDelete(false)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setConfirmDelete(false)}>
                Cancel
              </Button>
              <Button variant="danger" onClick={handleDelete}>
                Delete session
              </Button>
            </>
          }
        >
          <p className="text-sm text-slate-600 dark:text-slate-300">
            This deletes the session, its uploaded files, lesson and question-bank items. Export first if unsure.
          </p>
        </Modal>
      ) : null}

      {/* Prompt workbench */}
      {workbench ? (
        <PromptWorkbench
          title={workbench.title}
          description={workbench.description}
          prompt={workbench.prompt}
          files={workbench.files}
          showOcrHint={workbench.showOcrHint}
          generate={workbench.generate}
          json={workbench.json}
          pasteBack={workbench.pasteBack ? { label: 'Save lesson', placeholder: 'Paste DeepSeek’s JSON reply here…', onSubmit: workbench.pasteBack } : undefined}
          onClose={() => setWorkbench(null)}
        />
      ) : null}
    </div>
  );
}
