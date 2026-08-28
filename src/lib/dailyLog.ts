import type { DailyLog } from '../types';

export function emptyDailyLog(date: string): DailyLog {
  return {
    date,
    blocks: 0,
    minimalDone: false,
    wakeTime: null,
    bedTime: null,
    gym: false,
    meditationMinutes: 0,
    longestCleanRun: 0,
    nicotineMg: 0,
    breakNote: '',
    floorMet: false,
    updatedAt: Date.now(),
  };
}

/** Floor is auto-derived: a block, or the 10-minute-at-desk minimum, keeps it. */
export function deriveFloor(log: DailyLog): boolean {
  return log.blocks >= 1 || log.minimalDone;
}
