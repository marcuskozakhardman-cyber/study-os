// The single AI gateway. All prompt assembly and result parsing lives here, so
// a future server-side DeepSeek call can replace the clipboard round-trip
// without changing any UI: swap these pure functions for fetch() calls and keep
// the signatures.

import type { Course, LessonContent, QuestionBankItem, Session } from '../types';
import { LESSON_SCHEMA_EXAMPLE, normalizeLesson } from './schema';
import { uid } from '../lib/id';

// ---------------------------------------------------------------------------
// Prompt assembly
// ---------------------------------------------------------------------------

function courseProfile(course: Course): string {
  return [
    `Course: ${course.name}${course.code ? ` (${course.code})` : ''}`,
    `Lecturer: ${course.lecturer || '—'}`,
    `Period/block: ${course.period || '—'}`,
    `Textbook(s) and edition: ${course.textbooks || '—'}`,
    `Assessment structure: ${course.assessment || '—'}`,
    `What the lecturer has said is examinable: ${course.examinable || '—'}`,
    `Notation and conventions (use these exactly): ${course.notationNotes || '—'}`,
    '',
    'Syllabus / topic list (the spine of the course):',
    course.syllabus?.trim() || '—',
  ].join('\n');
}

function sessionBlock(session: Session, previous: Session | null): string {
  const lines = [
    `Session type: ${session.type}`,
    `Session number: ${session.sessionNumber}`,
    `Date: ${session.date}`,
    `Topic: ${session.topic || '—'}`,
    '',
    'My typed notes (from the lecture):',
    session.notesText?.trim() || '(no typed notes — see attached photos if any)',
    '',
    'What the lecturer emphasised:',
    session.emphasis?.trim() || '(not recorded)',
    '',
    'What I did not understand (address this specifically):',
    session.notUnderstood?.trim() || '(nothing specific recorded)',
    '',
    `My confidence (1–5): ${session.confidence}`,
  ];
  if (previous) {
    lines.push(`Previous session in this course: #${previous.sessionNumber} — ${previous.topic}`);
  } else {
    lines.push('Previous session in this course: (this is the first session)');
  }
  return lines.join('\n');
}

export interface LessonPromptContext {
  course: Course;
  session: Session;
  previousSession: Session | null;
}

export function buildLessonPrompt(ctx: LessonPromptContext): string {
  return `You are a senior tutor reconstructing ONE specific lecture for a first-year econometrics student, from HIS OWN notes, in HIS course's exact notation and scope. Do not write a generic textbook explanation — reconstruct THIS lecture as it was actually taught.

<COURSE PROFILE>
${courseProfile(ctx.course)}
</COURSE PROFILE>

<THIS SESSION>
${sessionBlock(ctx.session, ctx.previousSession)}
</THIS SESSION>

<MY NOTE PHOTOS>
If I have attached images or a PDF of my handwritten notes, treat them as the PRIMARY source for what was actually taught and use them to reconstruct the lecture. If no images are attached, rely on the typed notes above.
</MY NOTE PHOTOS>

Return EXACTLY these eight sections:

1. PREREQUISITES — everything I need to already know for this session to make sense, each with a one-line refresher. My maths foundation is thin; assume nothing.
2. CORE CONCEPTS — 3 to 6 of them. For each, give the actual derivation or reasoning, not just the statement of the result, using the course's own notation and conventions.
3. WORKED EXAMPLES — 2 to 3, fully worked, in the style the course uses.
4. COMMON MISTAKES — what students get wrong here and why.
5. GAPS IN MY NOTES — cross-reference my notes against the syllabus topic list above and name explicitly what this session SHOULD have covered that my notes do NOT. This section is required; never skip it.
6. RETRIEVAL QUESTIONS — 5 short active-recall questions, answers kept concise.
7. PRACTICE PROBLEMS — 5, tiered easy → medium → exam-level, each with a full worked solution.
8. CONNECTION — one paragraph on how this session links to the previous one and where the course is heading next.

OUTPUT FORMAT — CRITICAL:
Return ONLY a single JSON object. No prose, no "here you go", no markdown code fences, no visible reasoning, no comments. Use this exact schema (field names must match exactly):

${LESSON_SCHEMA_EXAMPLE}

Rules:
- coreConcepts: 3–6 items; retrievalQuestions: exactly 5; practiceProblems: exactly 5 (tiers "easy", "medium", "exam").
- gapsInNotes: map each missing syllabus topic to what is missing.
- Keep every string plain prose; do not wrap the response in a code fence.
- Output the raw JSON object and nothing else.`;
}

export interface StuckContext {
  course: Course;
  session: Session;
  previousSession: Session | null;
  problem: string;
}

export function buildStuckPrompt(ctx: StuckContext): string {
  return `You are my personal tutor for ${ctx.course.name}. I am stuck on one specific thing and want targeted help — not a whole topic summary.

<COURSE PROFILE>
${courseProfile(ctx.course)}
</COURSE PROFILE>

<SESSION CONTEXT>
${sessionBlock(ctx.session, ctx.previousSession)}
</SESSION CONTEXT>

<WHAT I'M STUCK ON>
${ctx.problem.trim() || '(not described)'}
</WHAT I'M STUCK ON>

Explain ONLY what I asked, step by step, in the course's notation and scope. Then give one small worked example, and finish with two quick self-check questions (with answers) so I can confirm I understand.`;
}

export interface QuizContext {
  course: Course;
  sessions: Session[];
  count: number;
  rangeLabel: string;
}

export function buildQuizPrompt(ctx: QuizContext): string {
  const sessionLines = ctx.sessions
    .slice()
    .sort((a, b) => a.sessionNumber - b.sessionNumber)
    .map((s) => `#${s.sessionNumber} — ${s.topic} (confidence ${s.confidence}/5)${s.notUnderstood ? ` — struggled with: ${s.notUnderstood}` : ''}`)
    .join('\n');

  return `You are my tutor for ${ctx.course.name}. Build me a quiz of ${ctx.count} questions covering ${ctx.rangeLabel}.

<SESSIONS IN RANGE>
${sessionLines || '(no sessions logged yet)'}
</SESSIONS IN RANGE>

<COURSE PROFILE>
${courseProfile(ctx.course)}
</COURSE PROFILE>

Write questions in the course's notation and scope. Weight them toward the topics where my confidence is lowest, and toward what is examinable. Mix recall and short derivation questions. Provide the questions first (numbered), then a separate "Answer key" section.`;
}

export interface ExamPrepContext {
  course: Course;
  sessions: Session[];
}

export function buildExamPrepPrompt(ctx: ExamPrepContext): string {
  const sessionLines = ctx.sessions
    .slice()
    .sort((a, b) => a.sessionNumber - b.sessionNumber)
    .map(
      (s) =>
        `#${s.sessionNumber} — ${s.topic} (confidence ${s.confidence}/5)` +
        (s.emphasis ? ` · emphasised: ${s.emphasis}` : '') +
        (s.notUnderstood ? ` · didn't understand: ${s.notUnderstood}` : ''),
    )
    .join('\n');

  return `You are my tutor for ${ctx.course.name}. Build me a concrete revision plan for the exam.

<COURSE PROFILE>
${courseProfile(ctx.course)}
</COURSE PROFILE>

<SESSIONS WITH MY CONFIDENCE>
${sessionLines || '(no sessions logged yet)'}
</SESSIONS WITH MY CONFIDENCE>

Weight the plan toward low-confidence sessions (1–2 especially) and toward whatever is examinable per the assessment structure. Give me: (1) a week-by-week revision plan, (2) the highest-yield topics to drill, and (3) a final-week strategy. Use the course's notation throughout.`;
}

function sessionSummaryLines(sessions: Session[]): string {
  return sessions
    .slice()
    .sort((a, b) => a.sessionNumber - b.sessionNumber)
    .map(
      (s) =>
        `#${s.sessionNumber} — ${s.topic} (confidence ${s.confidence}/5)` +
        (s.notUnderstood ? ` · didn't understand: ${s.notUnderstood}` : ''),
    )
    .join('\n');
}

export interface CoursePromptContext {
  course: Course;
  sessions: Session[];
}

export function buildCourseStudyGuidePrompt(ctx: CoursePromptContext): string {
  return `You are my tutor for ${ctx.course.name}. Write a concise study guide that ties the whole course together.

<COURSE PROFILE>
${courseProfile(ctx.course)}
</COURSE PROFILE>

<SESSIONS SO FAR>
${sessionSummaryLines(ctx.sessions) || '(no sessions logged yet)'}
</SESSIONS SO FAR>

Organise it by the syllabus topics. For each topic give: the key idea in one or two lines, the notation used, and how it connects to the next topic. End with a short list of the highest-yield things to make sure I can do from memory. Use the course's notation throughout.`;
}

export function buildWeakSpotsPrompt(ctx: CoursePromptContext): string {
  return `You are my tutor for ${ctx.course.name}. Analyse where I am weakest and tell me exactly where to focus.

<COURSE PROFILE>
${courseProfile(ctx.course)}
</COURSE PROFILE>

<SESSIONS WITH CONFIDENCE AND STRUGGLES>
${sessionSummaryLines(ctx.sessions) || '(no sessions logged yet)'}
</SESSIONS WITH CONFIDENCE AND STRUGGLES>

List my weakest topics first (weight confidence 1–2 highest, then 3), and for each say what to review and one concrete action. Then flag any syllabus topics that have no sessions logged at all. Use the course's notation.`;
}

export function buildCourseAskPrompt(ctx: CoursePromptContext, question: string): string {
  return `You are my tutor for ${ctx.course.name}. Answer my question in the course's notation and scope.

<COURSE PROFILE>
${courseProfile(ctx.course)}
</COURSE PROFILE>

<SESSIONS SO FAR>
${sessionSummaryLines(ctx.sessions) || '(no sessions logged yet)'}
</SESSIONS SO FAR>

<MY QUESTION>
${question.trim()}
</MY QUESTION>

Answer clearly and directly, with a small worked example if it helps. Use the course's notation and stay within the course's scope.`;
}

// ---------------------------------------------------------------------------
// Result parsing
// ---------------------------------------------------------------------------

export type ParseResult =
  | { status: 'parsed'; content: LessonContent; rawText: string }
  | { status: 'fallback'; rawText: string; error: string };

function tryParseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** Find the first balanced `{...}` object in a blob of text (brace matching). */
function extractFirstJsonObject(text: string): string | null {
  const start = text.indexOf('{');
  if (start === -1) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  return null;
}

/**
 * Tolerant parse: strip ```json fences, trim surrounding prose, and fall back
 * to the first balanced JSON object. Returns a safe LessonContent or a raw
 * fallback the caller can store verbatim.
 */
export function parseLessonResult(text: string): ParseResult {
  const raw = text ?? '';
  if (!raw.trim()) return { status: 'fallback', rawText: raw, error: 'Empty input' };

  let cleaned = raw.trim();
  const fence = cleaned.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fence) cleaned = fence[1].trim();

  let parsed = tryParseJson(cleaned);
  if (parsed === undefined) {
    const extracted = extractFirstJsonObject(cleaned);
    if (extracted) parsed = tryParseJson(extracted);
  }

  if (parsed === undefined || parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { status: 'fallback', rawText: raw, error: 'No valid JSON object found' };
  }

  return { status: 'parsed', content: normalizeLesson(parsed), rawText: raw };
}

// ---------------------------------------------------------------------------
// Question-bank extraction
// ---------------------------------------------------------------------------

/** Split a parsed lesson's retrieval + practice items into question-bank rows. */
export function extractQuestions(
  content: LessonContent,
  course: Course,
  session: Session,
): QuestionBankItem[] {
  const items: QuestionBankItem[] = [];
  const sourceLabel = `${course.name} · S${session.sessionNumber} ${session.topic}`;
  const now = Date.now();

  for (const q of content.retrievalQuestions) {
    if (!q.question) continue;
    items.push({
      id: uid('q-'),
      courseId: course.id,
      sessionId: session.id,
      type: 'retrieval',
      question: q.question,
      answer: q.answer,
      tier: null,
      sourceLabel,
      createdAt: now,
    });
  }
  for (const p of content.practiceProblems) {
    if (!p.problem) continue;
    items.push({
      id: uid('q-'),
      courseId: course.id,
      sessionId: session.id,
      type: 'practice',
      question: p.problem,
      answer: p.solution,
      tier: p.tier || null,
      sourceLabel,
      createdAt: now,
    });
  }
  return items;
}
