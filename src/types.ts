// Central data model. Everything persisted by the storage layer conforms to
// these shapes. The "lesson" JSON schema the AI gateway asks DeepSeek for is
// mirrored by `LessonContent` below.

export type SessionType = 'lecture' | 'tutorial' | 'self-study' | 'other';

export interface Course {
  id: string;
  name: string;
  code: string;
  lecturer: string;
  period: string;
  textbooks: string;
  syllabus: string;
  notationNotes: string;
  assessment: string;
  examinable: string;
  createdAt: number;
  updatedAt: number;
}

export interface NoteFile {
  id: string;
  name: string;
  mime: string;
  size: number;
  kind: 'image' | 'pdf' | 'other';
  createdAt: number;
}

export interface Session {
  id: string;
  courseId: string;
  date: string; // YYYY-MM-DD (local)
  type: SessionType;
  sessionNumber: number;
  topic: string;
  notesText: string;
  files: NoteFile[];
  emphasis: string;
  notUnderstood: string;
  confidence: number; // 1..5
  previousSessionId: string | null;
  createdAt: number;
  updatedAt: number;
}

// ---- Generated lesson JSON (the DeepSeek output schema) ----

export interface Prerequisite {
  title: string;
  refresher: string;
}

export interface CoreConcept {
  name: string;
  derivation: string;
}

export interface WorkedExample {
  title: string;
  problem: string;
  solution: string;
}

export interface CommonMistake {
  mistake: string;
  why: string;
}

export interface Gap {
  topic: string;
  what: string;
}

export interface QA {
  question: string;
  answer: string;
}

export interface PracticeProblem {
  tier: string; // easy | medium | exam
  problem: string;
  solution: string;
}

export interface LessonContent {
  prerequisites: Prerequisite[];
  coreConcepts: CoreConcept[];
  workedExamples: WorkedExample[];
  commonMistakes: CommonMistake[];
  gapsInNotes: Gap[];
  retrievalQuestions: QA[];
  practiceProblems: PracticeProblem[];
  connection: string;
}

export interface Lesson {
  id: string;
  sessionId: string;
  courseId: string;
  createdAt: number;
  parseStatus: 'parsed' | 'fallback';
  content: LessonContent | null;
  rawText: string | null;
  // spaced review state
  intervalIndex: number;
  nextReviewAt: number | null; // epoch ms; null = graduated
  reviewsDone: number;
  lastReviewedAt: number | null;
  lastConfidence: number | null;
  graduated: boolean;
}

export interface QuestionBankItem {
  id: string;
  courseId: string;
  sessionId: string;
  type: 'retrieval' | 'practice';
  question: string;
  answer: string;
  tier: string | null;
  sourceLabel: string;
  createdAt: number;
}

export interface DailyLog {
  date: string; // YYYY-MM-DD key
  blocks: number; // focus blocks (40 min work / 10 min break)
  minimalDone: boolean; // terrible-day floor: 10 minutes at the desk
  wakeTime: string | null; // HH:MM
  bedTime: string | null; // HH:MM
  gym: boolean;
  meditationMinutes: number;
  longestCleanRun: number; // 0..10
  nicotineMg: number;
  breakNote: string;
  floorMet: boolean; // derived: blocks >= 1 || minimalDone
  updatedAt: number;
}

export interface ExportBundle {
  app: 'study-os';
  version: number;
  exportedAt: string;
  courses: Course[];
  sessions: Session[];
  lessons: Lesson[];
  questions: QuestionBankItem[];
  dailyLogs: DailyLog[];
  files: { id: string; name: string; mime: string; dataBase64: string }[];
  meta: Record<string, unknown>;
}
