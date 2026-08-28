import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useApp } from '../context/AppContext';
import { useNav } from '../context/nav';
import { Button, Card, ConfidencePicker } from './ui';
import { Field, Select, TextArea, TextInput } from './inputs';
import { todayKey } from '../lib/dates';
import { bytesLabel } from '../lib/format';
import { uid } from '../lib/id';
import { useToast } from './Toast';
import { IconUpload, IconX } from './icons';
import type { NoteFile, Session, SessionType } from '../types';

interface PendingFile {
  file: File;
  previewUrl: string;
}

function computePreviousSessionId(
  sessions: Session[],
  courseId: string,
  current: { id: string; date: string; sessionNumber: number },
): string | null {
  let best: Session | null = null;
  for (const o of sessions) {
    if (o.courseId !== courseId || o.id === current.id) continue;
    const before = o.date < current.date || (o.date === current.date && o.sessionNumber < current.sessionNumber);
    if (!before) continue;
    if (!best || o.date > best.date || (o.date === best.date && o.sessionNumber > best.sessionNumber)) {
      best = o;
    }
  }
  return best?.id ?? null;
}

export function SessionForm({ courseId, sessionId }: { courseId: string; sessionId?: string }) {
  const { data, saveSession, uploadFiles, deleteFile } = useApp();
  const { navigate, back } = useNav();
  const toast = useToast();

  const existing = sessionId ? data.sessions.find((s) => s.id === sessionId) : undefined;
  const sessionsInCourse = useMemo(
    () => data.sessions.filter((s) => s.courseId === courseId),
    [data.sessions, courseId],
  );
  const nextNumber = useMemo(
    () => (sessionsInCourse.reduce((m, s) => Math.max(m, s.sessionNumber), 0) + 1),
    [sessionsInCourse],
  );

  const [date, setDate] = useState(todayKey());
  const [type, setType] = useState<SessionType>('lecture');
  const [sessionNumber, setSessionNumber] = useState(nextNumber);
  const [topic, setTopic] = useState('');
  const [notesText, setNotesText] = useState('');
  const [emphasis, setEmphasis] = useState('');
  const [notUnderstood, setNotUnderstood] = useState('');
  const [confidence, setConfidence] = useState(3);
  const [existingFiles, setExistingFiles] = useState<NoteFile[]>([]);
  const [pendingFiles, setPendingFiles] = useState<PendingFile[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (existing) {
      setDate(existing.date);
      setType(existing.type);
      setSessionNumber(existing.sessionNumber);
      setTopic(existing.topic);
      setNotesText(existing.notesText);
      setEmphasis(existing.emphasis);
      setNotUnderstood(existing.notUnderstood);
      setConfidence(existing.confidence);
      setExistingFiles(existing.files ?? []);
    } else {
      setSessionNumber(nextNumber);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [existing]);

  useEffect(() => {
    return () => pendingFiles.forEach((p) => URL.revokeObjectURL(p.previewUrl));
  }, [pendingFiles]);

  function onPickFiles(list: FileList | null) {
    if (!list) return;
    const accepted = Array.from(list).filter(
      (f) => f.type.startsWith('image/') || f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'),
    );
    if (accepted.length !== list.length) {
      toast('Only images and PDFs are accepted.', 'error');
    }
    setPendingFiles((prev) => [
      ...prev,
      ...accepted.map((file) => ({ file, previewUrl: URL.createObjectURL(file) })),
    ]);
  }

  function removePending(i: number) {
    setPendingFiles((prev) => {
      const next = prev.slice();
      URL.revokeObjectURL(next[i].previewUrl);
      next.splice(i, 1);
      return next;
    });
  }

  function removeExisting(id: string) {
    setExistingFiles((prev) => prev.filter((f) => f.id !== id));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!topic.trim() && !notesText.trim() && pendingFiles.length === 0 && existingFiles.length === 0) {
      toast('Add at least a topic, some notes, or a file.', 'error');
      return;
    }
    setSaving(true);
    try {
      let uploaded: NoteFile[] = [];
      if (pendingFiles.length > 0) {
        uploaded = await uploadFiles(pendingFiles.map((p) => p.file));
      }
      const files = [...existingFiles, ...uploaded];
      const prevId = computePreviousSessionId(data.sessions, courseId, {
        id: existing?.id ?? '',
        date,
        sessionNumber,
      });
      const session: Session = {
        id: existing?.id ?? uid('session-'),
        courseId,
        date,
        type,
        sessionNumber,
        topic: topic.trim(),
        notesText,
        files,
        emphasis,
        notUnderstood,
        confidence,
        previousSessionId: prevId,
        createdAt: existing?.createdAt ?? Date.now(),
        updatedAt: Date.now(),
      };
      await saveSession(session);
      // Remove any existing files the user dropped.
      if (existing) {
        for (const f of existing.files ?? []) {
          if (!files.some((x) => x.id === f.id)) await deleteFile(f.id);
        }
      }
      toast(existing ? 'Session updated.' : 'Session saved.', 'success');
      navigate({ name: 'session', sessionId: session.id });
    } catch (err) {
      toast(`Save failed: ${err instanceof Error ? err.message : 'unknown error'}`, 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <Card className="space-y-4 p-5">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Date">
            <TextInput type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Type">
            <Select value={type} onChange={(e) => setType(e.target.value as SessionType)}>
              <option value="lecture">Lecture</option>
              <option value="tutorial">Tutorial</option>
              <option value="self-study">Self-study</option>
              <option value="other">Other</option>
            </Select>
          </Field>
          <Field label="Session number">
            <TextInput
              type="number"
              min={1}
              value={sessionNumber}
              onChange={(e) => setSessionNumber(Number(e.target.value) || 1)}
            />
          </Field>
        </div>

        <Field label="Topic">
          <TextInput value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="e.g. Least-squares estimation" autoFocus />
        </Field>

        <Field label="Notes" hint="Typed notes — the generated lesson uses these plus any attached photos.">
          <TextArea rows={8} value={notesText} onChange={(e) => setNotesText(e.target.value)} placeholder="Type what was covered, or leave this empty if you're uploading handwritten notes." />
        </Field>

        <Field label="Handwritten notes (photos / PDF from your iPad)">
          <div className="flex flex-wrap gap-2">
            {existingFiles.map((f) => (
              <div key={f.id} className="relative">
                <span className="flex h-16 w-16 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-[10px] font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  {f.kind === 'image' ? 'IMG' : f.kind === 'pdf' ? 'PDF' : 'FILE'}
                </span>
                <button
                  type="button"
                  onClick={() => removeExisting(f.id)}
                  className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-slate-700 text-white hover:bg-slate-900"
                  aria-label={`Remove ${f.name}`}
                >
                  <IconX size={12} />
                </button>
              </div>
            ))}
            {pendingFiles.map((p, i) => (
              <div key={i} className="relative">
                {p.file.type.startsWith('image/') ? (
                  <img src={p.previewUrl} alt={p.file.name} className="h-16 w-16 rounded-lg border border-slate-200 object-cover dark:border-slate-700" />
                ) : (
                  <span className="flex h-16 w-16 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-[10px] font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    PDF
                  </span>
                )}
                <span className="absolute bottom-0 left-0 right-0 truncate rounded-b-lg bg-black/50 px-1 text-[9px] text-white">
                  {bytesLabel(p.file.size)}
                </span>
                <button
                  type="button"
                  onClick={() => removePending(i)}
                  className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-slate-700 text-white hover:bg-slate-900"
                  aria-label={`Remove ${p.file.name}`}
                >
                  <IconX size={12} />
                </button>
              </div>
            ))}
            <label className="flex h-16 w-16 cursor-pointer items-center justify-center rounded-lg border border-dashed border-slate-300 text-slate-400 hover:border-indigo-400 hover:text-indigo-500 dark:border-slate-700 dark:text-slate-500 dark:hover:border-indigo-400 dark:hover:text-indigo-400">
              <IconUpload size={18} />
              <input
                type="file"
                multiple
                accept="image/*,application/pdf"
                className="hidden"
                onChange={(e) => {
                  onPickFiles(e.target.files);
                  e.target.value = '';
                }}
              />
            </label>
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Stored in IndexedDB, not localStorage — so images won't overflow storage. Export regularly from Settings.</p>
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="What the lecturer emphasised">
            <TextArea rows={2} value={emphasis} onChange={(e) => setEmphasis(e.target.value)} placeholder="Short free text." />
          </Field>
          <Field label="What I didn't understand" hint="This drives the generated lesson.">
            <TextArea rows={2} value={notUnderstood} onChange={(e) => setNotUnderstood(e.target.value)} placeholder="Short free text." />
          </Field>
        </div>

        <div>
          <p className="mb-1 text-sm font-medium text-slate-700 dark:text-slate-200">Confidence (1–5)</p>
          <ConfidencePicker value={confidence} onChange={setConfidence} />
        </div>
      </Card>

      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={back}>
          Cancel
        </Button>
        <Button type="submit" disabled={saving}>
          {existing ? 'Save changes' : 'Save session'}
        </Button>
      </div>
    </form>
  );
}
