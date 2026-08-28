// The contract between the app and DeepSeek. `LESSON_SCHEMA_EXAMPLE` is pasted
// into every "Build lesson" prompt; `normalizeLesson` coerces whatever actually
// comes back into the safe `LessonContent` shape used by the UI.

import type { LessonContent } from '../types';

export const LESSON_SCHEMA_EXAMPLE = `{
  "prerequisites": [
    { "title": "Short name of the prerequisite", "refresher": "One-line refresher, no assumptions." }
  ],
  "coreConcepts": [
    { "name": "Concept name in the course's notation", "derivation": "The actual derivation or reasoning, step by step." }
  ],
  "workedExamples": [
    { "title": "Example title", "problem": "The problem statement", "solution": "Full worked solution in the course's style." }
  ],
  "commonMistakes": [
    { "mistake": "What students get wrong", "why": "Why it happens and how to avoid it." }
  ],
  "gapsInNotes": [
    { "topic": "Syllabus topic that is missing", "what": "What this session should have covered that the notes don't." }
  ],
  "retrievalQuestions": [
    { "question": "A short active-recall question", "answer": "A concise answer." }
  ],
  "practiceProblems": [
    { "tier": "easy", "problem": "Problem statement", "solution": "Full worked solution." }
  ],
  "connection": "One paragraph linking this session to the previous one and to what comes next."
}`;

function str(v: unknown): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  return '';
}

function obj(v: unknown): Record<string, unknown> {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

function arr(v: unknown): unknown[] {
  return Array.isArray(v) ? v : [];
}

/** Coerce arbitrary parsed JSON into a well-formed LessonContent. Never throws. */
export function normalizeLesson(input: unknown): LessonContent {
  const o = obj(input);

  const prerequisites = arr(o.prerequisites).map((p) => {
    if (typeof p === 'string') return { title: p, refresher: '' };
    const x = obj(p);
    return { title: str(x.title), refresher: str(x.refresher) };
  }).filter((p) => p.title || p.refresher);

  const coreConcepts = arr(o.coreConcepts).map((c) => {
    if (typeof c === 'string') return { name: c, derivation: '' };
    const x = obj(c);
    return { name: str(x.name), derivation: str(x.derivation) };
  }).filter((c) => c.name || c.derivation);

  const workedExamples = arr(o.workedExamples).map((w) => {
    if (typeof w === 'string') return { title: '', problem: w, solution: '' };
    const x = obj(w);
    return { title: str(x.title), problem: str(x.problem), solution: str(x.solution) };
  }).filter((w) => w.title || w.problem || w.solution);

  const commonMistakes = arr(o.commonMistakes).map((m) => {
    if (typeof m === 'string') return { mistake: m, why: '' };
    const x = obj(m);
    return { mistake: str(x.mistake), why: str(x.why) };
  }).filter((m) => m.mistake || m.why);

  const gapsInNotes = arr(o.gapsInNotes).map((g) => {
    if (typeof g === 'string') return { topic: '', what: g };
    const x = obj(g);
    return { topic: str(x.topic), what: str(x.what) };
  }).filter((g) => g.topic || g.what);

  const retrievalQuestions = arr(o.retrievalQuestions).map((q) => {
    const x = obj(q);
    return { question: str(x.question), answer: str(x.answer) };
  }).filter((q) => q.question || q.answer);

  const practiceProblems = arr(o.practiceProblems).map((p) => {
    const x = obj(p);
    return { tier: str(x.tier) || 'medium', problem: str(x.problem), solution: str(x.solution) };
  }).filter((p) => p.problem || p.solution);

  const connection = str(o.connection);

  return {
    prerequisites,
    coreConcepts,
    workedExamples,
    commonMistakes,
    gapsInNotes,
    retrievalQuestions,
    practiceProblems,
    connection,
  };
}
