import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Course, DailyLog, Lesson, NoteFile, QuestionBankItem, Session } from '../types';
import * as store from '../storage/store';

export interface AppData {
  courses: Course[];
  sessions: Session[];
  lessons: Lesson[];
  questions: QuestionBankItem[];
  dailyLogs: DailyLog[];
}

const EMPTY: AppData = { courses: [], sessions: [], lessons: [], questions: [], dailyLogs: [] };

interface AppContextValue {
  data: AppData;
  loaded: boolean;
  reload: () => Promise<void>;
  saveCourse: (c: Course) => Promise<void>;
  deleteCourse: (id: string) => Promise<void>;
  saveSession: (s: Session) => Promise<void>;
  deleteSession: (id: string) => Promise<void>;
  saveLesson: (l: Lesson, questions?: QuestionBankItem[]) => Promise<void>;
  deleteLesson: (id: string) => Promise<void>;
  saveDailyLog: (l: DailyLog) => Promise<void>;
  uploadFiles: (files: File[]) => Promise<NoteFile[]>;
  deleteFile: (id: string) => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<AppData>(EMPTY);
  const [loaded, setLoaded] = useState(false);

  const reload = useCallback(async () => {
    const [courses, sessions, lessons, questions, dailyLogs] = await Promise.all([
      store.listCourses(),
      store.listSessions(),
      store.listLessons(),
      store.listQuestions(),
      store.listDailyLogs(),
    ]);
    setData({ courses, sessions, lessons, questions, dailyLogs });
    setLoaded(true);
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const saveCourse = useCallback(async (c: Course) => {
    const next = { ...c, updatedAt: Date.now() };
    setData((d) => ({
      ...d,
      courses: d.courses.some((x) => x.id === next.id)
        ? d.courses.map((x) => (x.id === next.id ? next : x))
        : [...d.courses, next],
    }));
    await store.saveCourse(next);
  }, []);

  const deleteCourse = useCallback(async (id: string) => {
    await store.deleteCourse(id);
    await reload();
  }, [reload]);

  const saveSession = useCallback(async (s: Session) => {
    const next = { ...s, updatedAt: Date.now() };
    setData((d) => ({
      ...d,
      sessions: d.sessions.some((x) => x.id === next.id)
        ? d.sessions.map((x) => (x.id === next.id ? next : x))
        : [...d.sessions, next],
    }));
    await store.saveSession(next);
  }, []);

  const deleteSession = useCallback(async (id: string) => {
    await store.deleteSession(id);
    await reload();
  }, [reload]);

  const saveLesson = useCallback(async (l: Lesson, questions: QuestionBankItem[] = []) => {
    setData((d) => ({
      ...d,
      lessons: d.lessons.some((x) => x.id === l.id)
        ? d.lessons.map((x) => (x.id === l.id ? l : x))
        : [...d.lessons, l],
      questions:
        questions.length > 0
          ? d.questions.filter((q) => q.sessionId !== l.sessionId).concat(questions)
          : d.questions,
    }));
    await store.saveLesson(l);
    if (questions.length > 0) {
      await store.deleteQuestionsForSession(l.sessionId);
      for (const q of questions) await store.saveQuestion(q);
    }
  }, []);

  const deleteLesson = useCallback(async (id: string) => {
    setData((d) => ({ ...d, lessons: d.lessons.filter((x) => x.id !== id) }));
    await store.deleteLesson(id);
  }, []);

  const saveDailyLog = useCallback(async (l: DailyLog) => {
    const next = { ...l, updatedAt: Date.now() };
    setData((d) => {
      const exists = d.dailyLogs.some((x) => x.date === next.date);
      return {
        ...d,
        dailyLogs: exists
          ? d.dailyLogs.map((x) => (x.date === next.date ? next : x))
          : [...d.dailyLogs, next],
      };
    });
    await store.saveDailyLog(next);
  }, []);

  const uploadFiles = useCallback(async (files: File[]): Promise<NoteFile[]> => {
    const out: NoteFile[] = [];
    for (const f of files) {
      try {
        out.push(await store.putFile(f));
      } catch (e) {
        console.error('[study-os] upload failed:', e);
        throw e;
      }
    }
    return out;
  }, []);

  const deleteFile = useCallback(async (id: string) => {
    await store.deleteFile(id);
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      data,
      loaded,
      reload,
      saveCourse,
      deleteCourse,
      saveSession,
      deleteSession,
      saveLesson,
      deleteLesson,
      saveDailyLog,
      uploadFiles,
      deleteFile,
    }),
    [data, loaded, reload, saveCourse, deleteCourse, saveSession, deleteSession, saveLesson, deleteLesson, saveDailyLog, uploadFiles, deleteFile],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
