import type { ReactNode } from 'react';
import { Badge, Card, Reveal } from './ui';
import type { Lesson } from '../types';

function Section({ number, title, children, tone = 'default' }: { number: string; title: string; children: ReactNode; tone?: 'default' | 'gap' }) {
  return (
    <Card className={tone === 'gap' ? 'border-amber-300 bg-amber-50/40 p-5 dark:border-amber-500/40 dark:bg-amber-500/10' : 'p-5'}>
      <div className="mb-3 flex items-baseline gap-2">
        <span className="text-sm font-bold text-indigo-500 dark:text-indigo-400">{number}</span>
        <h3 className="text-base font-semibold text-slate-800 dark:text-slate-100">{title}</h3>
      </div>
      <div className="space-y-3 text-sm leading-relaxed text-slate-700 dark:text-slate-200">{children}</div>
    </Card>
  );
}

export function LessonView({ lesson }: { lesson: Lesson }) {
  if (lesson.parseStatus === 'fallback' || !lesson.content) {
    return (
      <Card className="p-5">
        <Badge color="amber">Couldn't parse the reply as JSON — saved the raw text instead</Badge>
        <pre className="mt-4 whitespace-pre-wrap text-sm leading-relaxed text-slate-700 dark:text-slate-200">{lesson.rawText}</pre>
      </Card>
    );
  }

  const c = lesson.content;

  return (
    <div className="space-y-4">
      <Section number="1" title="Prerequisites">
        {c.prerequisites.length === 0 ? (
          <p className="text-slate-400 dark:text-slate-500">None returned.</p>
        ) : (
          c.prerequisites.map((p, i) => (
            <div key={i}>
              <p className="font-semibold text-slate-800 dark:text-slate-100">{p.title}</p>
              <p className="text-slate-600 dark:text-slate-300">{p.refresher}</p>
            </div>
          ))
        )}
      </Section>

      <Section number="2" title="Core concepts">
        {c.coreConcepts.length === 0 ? (
          <p className="text-slate-400 dark:text-slate-500">None returned.</p>
        ) : (
          c.coreConcepts.map((x, i) => (
            <div key={i}>
              <p className="font-semibold text-slate-800 dark:text-slate-100">{x.name}</p>
              <p className="whitespace-pre-wrap text-slate-600 dark:text-slate-300">{x.derivation}</p>
            </div>
          ))
        )}
      </Section>

      <Section number="3" title="Worked examples">
        {c.workedExamples.length === 0 ? (
          <p className="text-slate-400 dark:text-slate-500">None returned.</p>
        ) : (
          c.workedExamples.map((x, i) => (
            <div key={i} className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800">
              <p className="font-semibold text-slate-800 dark:text-slate-100">{x.title || `Example ${i + 1}`}</p>
              {x.problem ? <p className="mt-1 whitespace-pre-wrap text-slate-600 dark:text-slate-300">{x.problem}</p> : null}
              {x.solution ? (
                <div className="mt-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">Solution</p>
                  <p className="mt-1 whitespace-pre-wrap text-slate-600 dark:text-slate-300">{x.solution}</p>
                </div>
              ) : null}
            </div>
          ))
        )}
      </Section>

      <Section number="4" title="Common mistakes">
        {c.commonMistakes.length === 0 ? (
          <p className="text-slate-400 dark:text-slate-500">None returned.</p>
        ) : (
          c.commonMistakes.map((m, i) => (
            <div key={i}>
              <p className="font-semibold text-slate-800 dark:text-slate-100">{m.mistake}</p>
              <p className="text-slate-600 dark:text-slate-300">{m.why}</p>
            </div>
          ))
        )}
      </Section>

      <Section number="5" title="Gaps in my notes" tone="gap">
        {c.gapsInNotes.length === 0 ? (
          <p className="text-slate-600 dark:text-slate-300">No gaps identified.</p>
        ) : (
          c.gapsInNotes.map((g, i) => (
            <div key={i} className="flex gap-2">
              {g.topic ? <Badge color="amber" className="mt-0.5 shrink-0">{g.topic}</Badge> : null}
              <p className="text-slate-700 dark:text-slate-200">{g.what}</p>
            </div>
          ))
        )}
      </Section>

      <Section number="6" title="Retrieval questions">
        {c.retrievalQuestions.length === 0 ? (
          <p className="text-slate-400 dark:text-slate-500">None returned.</p>
        ) : (
          c.retrievalQuestions.map((q, i) => (
            <div key={i} className="space-y-2">
              <p className="font-medium text-slate-800 dark:text-slate-100">
                {i + 1}. {q.question}
              </p>
              <Reveal tone="answer">{q.answer || '(no answer returned)'}</Reveal>
            </div>
          ))
        )}
      </Section>

      <Section number="7" title="Practice problems">
        {c.practiceProblems.length === 0 ? (
          <p className="text-slate-400 dark:text-slate-500">None returned.</p>
        ) : (
          c.practiceProblems.map((p, i) => (
            <div key={i} className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800">
              <div className="flex items-center gap-2">
                <Badge color={p.tier === 'exam' ? 'rose' : p.tier === 'easy' ? 'emerald' : 'sky'}>
                  {p.tier || 'medium'}
                </Badge>
                <p className="font-semibold text-slate-800 dark:text-slate-100">{i + 1}</p>
              </div>
              <p className="whitespace-pre-wrap text-slate-700 dark:text-slate-200">{p.problem}</p>
              <Reveal label="Reveal worked solution" tone="answer">{p.solution || '(no solution returned)'}</Reveal>
            </div>
          ))
        )}
      </Section>

      <Section number="8" title="Connection">
        <p className="whitespace-pre-wrap text-slate-700 dark:text-slate-200">{c.connection || 'None returned.'}</p>
      </Section>
    </div>
  );
}
