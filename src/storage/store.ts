// The single persistence gateway. All reads/writes go through this module so a
// real backend can be dropped in later without touching the UI. Every operation
// is wrapped to fail soft (render empty state, never crash the app).

import {
  dbClearAll,
  dbDelete,
  dbGet,
  dbGetAll,
  dbGetAllByIndex,
  dbPut,
} from './db';
import type {
  Course,
  DailyLog,
  ExportBundle,
  Lesson,
  NoteFile,
  QuestionBankItem,
  Session,
} from '../types';

function safe<T>(promise: Promise<T>, fallback: T): Promise<T> {
  return promise.catch((e) => {
    console.error('[study-os] storage error:', e);
    return fallback;
  });
}

// ---- courses ----

export function listCourses(): Promise<Course[]> {
  return safe(dbGetAll<Course>('courses'), []);
}
export function getCourse(id: string): Promise<Course | undefined> {
  return safe(dbGet<Course>('courses', id), undefined);
}
export function saveCourse(c: Course): Promise<void> {
  return safe(dbPut('courses', c), undefined);
}

// ---- sessions ----

export function listSessions(): Promise<Session[]> {
  return safe(dbGetAll<Session>('sessions'), []);
}
export function listSessionsForCourse(courseId: string): Promise<Session[]> {
  return safe(dbGetAllByIndex<Session>('sessions', 'courseId', courseId), []);
}
export function getSession(id: string): Promise<Session | undefined> {
  return safe(dbGet<Session>('sessions', id), undefined);
}
export function saveSession(s: Session): Promise<void> {
  return safe(dbPut('sessions', s), undefined);
}

// ---- files (images / PDFs live here, never in localStorage) ----

interface FileRecord extends NoteFile {
  blob: Blob;
}

function kindFromMime(mime: string, name: string): NoteFile['kind'] {
  if (mime.startsWith('image/')) return 'image';
  if (mime === 'application/pdf' || name.toLowerCase().endsWith('.pdf')) return 'pdf';
  return 'other';
}

export async function putFile(file: File): Promise<NoteFile> {
  const id = `file-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const mime = file.type || 'application/octet-stream';
  const record: FileRecord = {
    id,
    name: file.name,
    mime,
    size: file.size,
    kind: kindFromMime(mime, file.name),
    createdAt: Date.now(),
    blob: file,
  };
  await dbPut('files', record);
  const { blob: _blob, ...meta } = record;
  return meta;
}

export async function getFileBlob(id: string): Promise<Blob | undefined> {
  const rec = await safe(dbGet<FileRecord>('files', id), undefined);
  return rec?.blob;
}

export async function getFileMeta(id: string): Promise<NoteFile | undefined> {
  const rec = await safe(dbGet<FileRecord>('files', id), undefined);
  if (!rec) return undefined;
  const { blob: _blob, ...meta } = rec;
  return meta;
}

export function deleteFile(id: string): Promise<void> {
  return safe(dbDelete('files', id), undefined);
}

// ---- lessons ----

export function listLessons(): Promise<Lesson[]> {
  return safe(dbGetAll<Lesson>('lessons'), []);
}
export function getLesson(id: string): Promise<Lesson | undefined> {
  return safe(dbGet<Lesson>('lessons', id), undefined);
}
export async function getLessonForSession(sessionId: string): Promise<Lesson | undefined> {
  const all = await listLessons();
  return all.find((l) => l.sessionId === sessionId);
}
export function saveLesson(l: Lesson): Promise<void> {
  return safe(dbPut('lessons', l), undefined);
}
export function deleteLesson(id: string): Promise<void> {
  return safe(dbDelete('lessons', id), undefined);
}

// ---- question bank ----

export function listQuestions(): Promise<QuestionBankItem[]> {
  return safe(dbGetAll<QuestionBankItem>('questions'), []);
}
export async function listQuestionsForSession(sessionId: string): Promise<QuestionBankItem[]> {
  return safe(dbGetAllByIndex<QuestionBankItem>('questions', 'sessionId', sessionId), []);
}
export async function listQuestionsForCourse(courseId: string): Promise<QuestionBankItem[]> {
  return safe(dbGetAllByIndex<QuestionBankItem>('questions', 'courseId', courseId), []);
}
export function saveQuestion(q: QuestionBankItem): Promise<void> {
  return safe(dbPut('questions', q), undefined);
}
export function deleteQuestion(id: string): Promise<void> {
  return safe(dbDelete('questions', id), undefined);
}
export async function deleteQuestionsForSession(sessionId: string): Promise<void> {
  const qs = await listQuestionsForSession(sessionId);
  await Promise.all(qs.map((q) => deleteQuestion(q.id)));
}

// ---- daily logs ----

export function listDailyLogs(): Promise<DailyLog[]> {
  return safe(dbGetAll<DailyLog>('dailyLogs'), []);
}
export function getDailyLog(date: string): Promise<DailyLog | undefined> {
  return safe(dbGet<DailyLog>('dailyLogs', date), undefined);
}
export function saveDailyLog(l: DailyLog): Promise<void> {
  return safe(dbPut('dailyLogs', l), undefined);
}

// ---- meta (small key/value config: password hash, last export date, ...) ----

export async function getMeta<T = unknown>(key: string): Promise<T | undefined> {
  const row = await safe(dbGet<{ key: string; value: T }>('meta', key), undefined);
  return row?.value;
}
export function setMeta(key: string, value: unknown): Promise<void> {
  return safe(dbPut('meta', { key, value }), undefined);
}

// ---- quota (for the "storage getting full" warning) ----

export interface StorageEstimate {
  usage: number;
  quota: number;
  pct: number;
}

export async function getStorageEstimate(): Promise<StorageEstimate | null> {
  try {
    if (navigator.storage?.estimate) {
      const est = await navigator.storage.estimate();
      const usage = est.usage ?? 0;
      const quota = est.quota ?? 0;
      if (quota > 0) return { usage, quota, pct: (usage / quota) * 100 };
    }
  } catch (e) {
    console.error('[study-os] storage estimate failed:', e);
  }
  return null;
}

// ---- cascade deletes ----

export async function deleteSession(id: string): Promise<void> {
  const s = await getSession(id);
  if (s) {
    for (const f of s.files) await deleteFile(f.id);
    await deleteQuestionsForSession(id);
    const lessons = await listLessons();
    for (const l of lessons) if (l.sessionId === id) await deleteLesson(l.id);
  }
  await safe(dbDelete('sessions', id), undefined);
}

export async function deleteCourse(id: string): Promise<void> {
  const sessions = await listSessionsForCourse(id);
  for (const s of sessions) await deleteSession(s.id);
  const lessons = await listLessons();
  for (const l of lessons) if (l.courseId === id) await deleteLesson(l.id);
  const qs = await listQuestions();
  for (const q of qs) if (q.courseId === id) await deleteQuestion(q.id);
  await safe(dbDelete('courses', id), undefined);
}

// ---- export / import ----

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      resolve(result.includes(',') ? result.split(',')[1] : result);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function base64ToBlob(b64: string, mime: string): Blob {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

export async function exportAll(): Promise<ExportBundle> {
  const [courses, sessions, lessons, questions, dailyLogs] = await Promise.all([
    listCourses(),
    listSessions(),
    listLessons(),
    listQuestions(),
    listDailyLogs(),
  ]);

  const fileRows = await safe(dbGetAll<FileRecord>('files'), []);
  const files: ExportBundle['files'] = [];
  for (const f of fileRows) {
    files.push({ id: f.id, name: f.name, mime: f.mime, dataBase64: await blobToBase64(f.blob) });
  }

  const meta: Record<string, unknown> = {};
  const metaRows = await safe(dbGetAll<{ key: string; value: unknown }>('meta'), []);
  for (const m of metaRows) meta[m.key] = m.value;

  return {
    app: 'study-os',
    version: 1,
    exportedAt: new Date().toISOString(),
    courses,
    sessions,
    lessons,
    questions,
    dailyLogs,
    files,
    meta,
  };
}

export async function importAll(bundle: ExportBundle): Promise<void> {
  if (!bundle || bundle.app !== 'study-os') {
    throw new Error('Not a study-os export file');
  }
  await dbClearAll();
  for (const c of bundle.courses ?? []) await dbPut('courses', c);
  for (const s of bundle.sessions ?? []) await dbPut('sessions', s);
  for (const l of bundle.lessons ?? []) await dbPut('lessons', l);
  for (const q of bundle.questions ?? []) await dbPut('questions', q);
  for (const d of bundle.dailyLogs ?? []) await dbPut('dailyLogs', d);
  for (const f of bundle.files ?? []) {
    const blob = base64ToBlob(f.dataBase64, f.mime);
    await dbPut('files', {
      id: f.id,
      name: f.name,
      mime: f.mime,
      size: blob.size,
      kind: kindFromMime(f.mime, f.name),
      createdAt: Date.now(),
      blob,
    });
  }
  for (const [k, v] of Object.entries(bundle.meta ?? {})) {
    await dbPut('meta', { key: k, value: v });
  }
}
