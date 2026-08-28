import { useEffect, useState, type FormEvent } from 'react';
import { useApp } from '../context/AppContext';
import { useNav } from '../context/nav';
import { Button, Card } from './ui';
import { Field, TextArea, TextInput } from './inputs';
import { uid } from '../lib/id';
import { useToast } from './Toast';
import type { Course } from '../types';

export function CourseForm({ courseId }: { courseId?: string }) {
  const { data, saveCourse } = useApp();
  const { navigate, back } = useNav();
  const toast = useToast();

  const existing = courseId ? data.courses.find((c) => c.id === courseId) : undefined;

  const [form, setForm] = useState<Omit<Course, 'id' | 'createdAt' | 'updatedAt'>>({
    name: '',
    code: '',
    lecturer: '',
    period: '',
    textbooks: '',
    syllabus: '',
    notationNotes: '',
    assessment: '',
    examinable: '',
  });

  useEffect(() => {
    if (existing) {
      const { id: _id, createdAt: _ca, updatedAt: _ua, ...rest } = existing;
      setForm(rest);
    }
  }, [existing]);

  function set<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!form.name.trim()) {
      toast('Give the course a name.', 'error');
      return;
    }
    const course: Course = {
      ...form,
      id: existing?.id ?? uid('course-'),
      createdAt: existing?.createdAt ?? Date.now(),
      updatedAt: Date.now(),
    };
    await saveCourse(course);
    toast(existing ? 'Course updated.' : 'Course created.', 'success');
    navigate({ name: 'course', courseId: course.id });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <Card className="space-y-4 p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Course name *">
            <TextInput
              value={form.name}
              onChange={(e) => set('name', e.target.value)}
              placeholder="e.g. Linear Algebra"
              autoFocus
            />
          </Field>
          <Field label="Course code">
            <TextInput value={form.code} onChange={(e) => set('code', e.target.value)} placeholder="e.g. EBC1001" />
          </Field>
          <Field label="Lecturer">
            <TextInput value={form.lecturer} onChange={(e) => set('lecturer', e.target.value)} />
          </Field>
          <Field label="Period / block">
            <TextInput value={form.period} onChange={(e) => set('period', e.target.value)} placeholder="e.g. Period 1, Block 2" />
          </Field>
        </div>

        <Field label="Textbook(s) and edition">
          <TextInput
            value={form.textbooks}
            onChange={(e) => set('textbooks', e.target.value)}
            placeholder="e.g. Sydsæter & Hammond, Essential Mathematics (5th ed.)"
          />
        </Field>

        <Field
          label="Full syllabus / topic list"
          hint="Paste the whole topic list as text — one topic per line. This is the spine of everything the app generates."
        >
          <TextArea
            rows={8}
            value={form.syllabus}
            onChange={(e) => set('syllabus', e.target.value)}
            placeholder={'Week 1: Sets and logic\nWeek 2: Linear systems\nWeek 3: Matrices\n…'}
          />
        </Field>

        <Field
          label="Notation and convention notes"
          hint="Anything that keeps output faithful to your course: 'uses ^ for estimators', 'bold = vectors', etc."
        >
          <TextArea
            rows={3}
            value={form.notationNotes}
            onChange={(e) => set('notationNotes', e.target.value)}
            placeholder="e.g. uses β̂ for OLS estimator, bold lowercase for vectors, ln not log"
          />
        </Field>

        <Field
          label="Assessment structure"
          hint="Exam format, weights, whether a formula sheet is allowed."
        >
          <TextArea
            rows={3}
            value={form.assessment}
            onChange={(e) => set('assessment', e.target.value)}
            placeholder="e.g. Final exam 100%, closed book, formula sheet allowed"
          />
        </Field>

        <Field label="What the lecturer has said is examinable">
          <TextArea
            rows={3}
            value={form.examinable}
            onChange={(e) => set('examinable', e.target.value)}
            placeholder="Anything the lecturer flagged as exam material."
          />
        </Field>
      </Card>

      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={back}>
          Cancel
        </Button>
        <Button type="submit">{existing ? 'Save changes' : 'Create course'}</Button>
      </div>
    </form>
  );
}
