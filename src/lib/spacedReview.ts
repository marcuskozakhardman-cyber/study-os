import type { Lesson } from '../types';

/** Review cadence in days. A completed lesson revisits at these offsets. */
export const REVIEW_INTERVALS = [1, 3, 7, 21, 60];

const DAY_MS = 24 * 60 * 60 * 1000;

export interface ReviewState {
  intervalIndex: number;
  nextReviewAt: number | null;
  reviewsDone: number;
  lastReviewedAt: number | null;
  lastConfidence: number | null;
  graduated: boolean;
}

export function initialSchedule(now = Date.now()): ReviewState {
  return {
    intervalIndex: 0,
    nextReviewAt: now + REVIEW_INTERVALS[0] * DAY_MS,
    reviewsDone: 0,
    lastReviewedAt: null,
    lastConfidence: null,
    graduated: false,
  };
}

/**
 * Confidence-driven rescheduling:
 *  1–2 → step back one interval, see again in 1 day (sooner)
 *  3   → repeat the current interval
 *  4–5 → advance; completing the 60-day slot graduates the lesson
 */
export function applyReview(
  lesson: Lesson,
  newConfidence: number,
  now = Date.now(),
): { intervalIndex: number; nextReviewAt: number | null; graduated: boolean } {
  const idx = lesson.intervalIndex;
  if (newConfidence <= 2) {
    const back = Math.max(0, idx - 1);
    return { intervalIndex: back, nextReviewAt: now + REVIEW_INTERVALS[back] * DAY_MS, graduated: false };
  }
  if (newConfidence === 3) {
    return { intervalIndex: idx, nextReviewAt: now + REVIEW_INTERVALS[idx] * DAY_MS, graduated: false };
  }
  if (idx >= REVIEW_INTERVALS.length - 1) {
    return { intervalIndex: idx, nextReviewAt: null, graduated: true };
  }
  const next = idx + 1;
  return { intervalIndex: next, nextReviewAt: now + REVIEW_INTERVALS[next] * DAY_MS, graduated: false };
}

export function isDue(lesson: Lesson, now = Date.now()): boolean {
  return !lesson.graduated && lesson.nextReviewAt !== null && lesson.nextReviewAt <= now;
}

export function dueLessons(lessons: Lesson[], now = Date.now()): Lesson[] {
  return lessons
    .filter((l) => isDue(l, now))
    .sort((a, b) => (a.nextReviewAt ?? 0) - (b.nextReviewAt ?? 0));
}

export function nextReviewLabel(lesson: Lesson, now = Date.now()): string {
  if (lesson.graduated) return 'Mastered';
  if (lesson.nextReviewAt === null) return '—';
  const days = Math.ceil((lesson.nextReviewAt - now) / DAY_MS);
  if (days <= 0) return 'Due now';
  if (days === 1) return 'Due tomorrow';
  return `Due in ${days}d`;
}
