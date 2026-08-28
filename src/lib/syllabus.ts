/**
 * Syllabus ↔ session coverage matching. This is deliberately heuristic: a
 * syllabus line is "covered" when the majority of its significant words appear
 * in a session's topic/notes/emphasis, or when the whole line appears verbatim.
 * It's a visual aid, not a grading system.
 */

export function syllabusTopics(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:[-*•–—]|\d+[.)]|[a-z][.)])\s*/i, '').trim())
    .filter((line) => line.length > 0);
}

const STOP = new Set([
  'the', 'a', 'an', 'of', 'and', 'or', 'for', 'to', 'in', 'on', 'with', 'from',
  'by', 'at', 'is', 'are', 'as', 'into', 'this', 'that', 'we', 'will', 'be',
  'its', 'our', 'your', 'their',
]);

function significantTokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 3 && !STOP.has(t));
}

export interface TopicCoverage {
  topic: string;
  covered: boolean;
  sessionIds: string[];
}

interface SessionText {
  id: string;
  topic: string;
  notesText: string;
  emphasis: string;
}

export function matchSyllabusToSessions(syllabus: string, sessions: SessionText[]): TopicCoverage[] {
  const topics = syllabusTopics(syllabus);
  const sessionHays = sessions.map((s) => ({
    id: s.id,
    text: `${s.topic} ${s.notesText} ${s.emphasis}`,
    tokens: significantTokens(`${s.topic} ${s.notesText} ${s.emphasis}`),
    topicLower: s.topic.toLowerCase(),
  }));

  return topics.map((topic) => {
    const tokens = significantTokens(topic);
    const topicLower = topic.toLowerCase();
    const sessionIds: string[] = [];

    for (const hay of sessionHays) {
      const verbatim = hay.topicLower.includes(topicLower) || topicLower.includes(hay.topicLower);
      let tokenMatch = false;
      if (tokens.length > 0) {
        const hits = tokens.filter((t) => hay.tokens.includes(t)).length;
        tokenMatch = hits / tokens.length >= 0.6;
      }
      if (verbatim || tokenMatch) sessionIds.push(hay.id);
    }

    return { topic, covered: sessionIds.length > 0, sessionIds };
  });
}
