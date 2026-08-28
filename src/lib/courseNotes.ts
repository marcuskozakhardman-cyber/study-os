// Course-level AI notes (study guides, weak-spot analyses, exam plans, answers).
// Stored in the meta store so they ride along with export/import automatically.

import { getMeta, setMeta } from '../storage/store';
import { uid } from './id';

export interface CourseNote {
  id: string;
  label: string;
  text: string;
  createdAt: number;
}

const key = (courseId: string) => `aiNotes.${courseId}`;

export async function listCourseNotes(courseId: string): Promise<CourseNote[]> {
  return (await getMeta<CourseNote[]>(key(courseId))) ?? [];
}

export async function saveCourseNote(
  courseId: string,
  note: { label: string; text: string },
): Promise<CourseNote[]> {
  const notes = await listCourseNotes(courseId);
  const next: CourseNote = { id: uid('note-'), label: note.label, text: note.text, createdAt: Date.now() };
  const all = [next, ...notes].slice(0, 50);
  await setMeta(key(courseId), all);
  return all;
}

export async function deleteCourseNote(courseId: string, noteId: string): Promise<CourseNote[]> {
  const notes = await listCourseNotes(courseId);
  const all = notes.filter((n) => n.id !== noteId);
  await setMeta(key(courseId), all);
  return all;
}
