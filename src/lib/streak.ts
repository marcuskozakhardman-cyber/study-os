import type { DailyLog } from '../types';
import { addDays, dateKey, startOfWeek, todayKey } from './dates';

export function isFloorMet(log: DailyLog): boolean {
  return log.blocks >= 1 || log.minimalDone;
}

/**
 * Consecutive floor-met days ending today (or yesterday if today isn't logged
 * yet — a one-day grace so an un-logged morning never silently kills a streak).
 * A day explicitly logged as zero is a true break.
 */
export function currentStreak(logs: DailyLog[]): number {
  const map = new Map(logs.map((l) => [l.date, l]));
  const today = todayKey();
  const todayLog = map.get(today);

  let cursor: string;
  if (todayLog && isFloorMet(todayLog)) {
    cursor = today;
  } else if (todayLog && !isFloorMet(todayLog)) {
    return 0;
  } else {
    cursor = addDays(today, -1);
  }

  let streak = 0;
  for (;;) {
    const log = map.get(cursor);
    if (log && isFloorMet(log)) {
      streak += 1;
      cursor = addDays(cursor, -1);
    } else {
      break;
    }
  }
  return streak;
}

export function longestStreak(logs: DailyLog[]): number {
  const keys = [...logs].map((l) => l.date).sort();
  if (keys.length === 0) return 0;
  const map = new Map(logs.map((l) => [l.date, l]));
  let best = 0;
  let run = 0;
  let prev: string | null = null;
  for (const k of keys) {
    const log = map.get(k)!;
    if (!isFloorMet(log)) {
      run = 0;
      prev = k;
      continue;
    }
    run = prev !== null && addDays(prev, 1) === k ? run + 1 : 1;
    if (run > best) best = run;
    prev = k;
  }
  return best;
}

/** Sum of focus blocks for the current Monday-based week. */
export function blocksThisWeek(logs: DailyLog[], now = new Date()): number {
  const start = startOfWeek(dateKey(now));
  const end = todayKey();
  let total = 0;
  for (const l of logs) {
    if (l.date >= start && l.date <= end) total += l.blocks;
  }
  return total;
}

export function blocksLast7Days(logs: DailyLog[]): number {
  const end = todayKey();
  const start = addDays(end, -6);
  let total = 0;
  for (const l of logs) {
    if (l.date >= start && l.date <= end) total += l.blocks;
  }
  return total;
}
