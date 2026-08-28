import { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { Badge, Button, Card, Toggle } from './ui';
import { Field, NumberInput, TextInput, TimeInput } from './inputs';
import { addDays, relativeDayLabel, todayKey } from '../lib/dates';
import { currentStreak } from '../lib/streak';
import { deriveFloor, emptyDailyLog } from '../lib/dailyLog';
import { IconBack, IconMinus, IconPlus } from './icons';
import { cn } from '../lib/cn';
import type { DailyLog as DailyLogType } from '../types';

function Stepper({
  label,
  value,
  onChange,
  min = 0,
  max = 99,
  step = 1,
  unit,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
}) {
  return (
    <div className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2.5 dark:border-slate-700">
      <span className="text-sm font-medium text-slate-700 dark:text-slate-200">{label}</span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onChange(Math.max(min, value - step))}
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          aria-label={`decrease ${label}`}
        >
          <IconMinus size={16} />
        </button>
        <span className="w-12 text-center text-base font-semibold text-slate-900 dark:text-slate-100">
          {value}
          {unit ? <span className="ml-0.5 text-xs font-normal text-slate-400 dark:text-slate-500">{unit}</span> : null}
        </span>
        <button
          type="button"
          onClick={() => onChange(Math.min(max, value + step))}
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          aria-label={`increase ${label}`}
        >
          <IconPlus size={16} />
        </button>
      </div>
    </div>
  );
}

export function DailyLogScreen() {
  const { data, saveDailyLog } = useApp();
  const [date, setDate] = useState(todayKey());

  const log: DailyLogType = useMemo(
    () => data.dailyLogs.find((l) => l.date === date) ?? emptyDailyLog(date),
    [data.dailyLogs, date],
  );

  const streak = useMemo(() => currentStreak(data.dailyLogs), [data.dailyLogs]);
  const floor = deriveFloor(log);

  function update(partial: Partial<DailyLogType>) {
    const next = { ...log, ...partial };
    next.floorMet = deriveFloor(next);
    void saveDailyLog(next);
  }

  const isToday = date === todayKey();

  return (
    <div className="space-y-5">
      {/* Date + streak */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => setDate(addDays(date, -1))} aria-label="Previous day">
            <IconBack size={16} />
          </Button>
          <span className="min-w-[8rem] text-center text-lg font-semibold text-slate-800 dark:text-slate-100">
            {relativeDayLabel(date)}
          </span>
          <Button variant="secondary" size="sm" onClick={() => setDate(addDays(date, 1))} disabled={isToday}>
            <span className="rotate-180"><IconBack size={16} /></span>
          </Button>
          {!isToday ? (
            <Button variant="ghost" size="sm" onClick={() => setDate(todayKey())}>
              Today
            </Button>
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-sm text-slate-500 dark:text-slate-400">Streak</span>
          <span className={cn('text-2xl font-bold', streak > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-300 dark:text-slate-600')}>{streak}</span>
          <span className="text-sm text-slate-400 dark:text-slate-500">days</span>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Blocks — the headline */}
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-800 dark:text-slate-100">Focus blocks</h2>
            <span className="text-xs text-slate-400 dark:text-slate-500">1 block = 40 min work / 10 min break</span>
          </div>
          <div className="mt-4 flex items-center gap-4">
            <button
              type="button"
              onClick={() => update({ blocks: Math.max(0, log.blocks - 1) })}
              className="flex h-16 w-16 items-center justify-center rounded-2xl border border-slate-300 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              aria-label="Remove a block"
            >
              <IconMinus size={24} />
            </button>
            <div className="flex-1 text-center">
              <p className="text-6xl font-bold text-slate-900 dark:text-slate-100">{log.blocks}</p>
              <p className="text-sm text-slate-500 dark:text-slate-400">≈ {((log.blocks * 40) / 60).toFixed(1)} h</p>
            </div>
            <button
              type="button"
              onClick={() => update({ blocks: log.blocks + 1 })}
              className="flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-600 text-white hover:bg-indigo-500"
              aria-label="Add a block"
            >
              <IconPlus size={24} />
            </button>
          </div>
          <div className="mt-4">
            {floor ? (
              <Badge color="emerald">Floor met — streak holds</Badge>
            ) : (
              <span className="text-sm text-slate-500 dark:text-slate-400">No floor yet today.</span>
            )}
          </div>
        </Card>

        {/* Sleep + body */}
        <Card className="space-y-3 p-5">
          <h2 className="text-base font-semibold text-slate-800 dark:text-slate-100">Rest &amp; recovery</h2>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Wake">
              <TimeInput value={log.wakeTime} onChange={(v) => update({ wakeTime: v })} />
            </Field>
            <Field label="Bed">
              <TimeInput value={log.bedTime} onChange={(v) => update({ bedTime: v })} />
            </Field>
          </div>
          <div className="pt-1">
            <Toggle checked={log.gym} onChange={(v) => update({ gym: v })} label="Gym" />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Stepper label="Meditation (min)" value={log.meditationMinutes} onChange={(n) => update({ meditationMinutes: n })} step={5} />
            <Stepper label="Longest clean run" value={log.longestCleanRun} onChange={(n) => update({ longestCleanRun: n })} max={10} />
          </div>
        </Card>
      </div>

      {/* Floor + taper + note */}
      <Card className="space-y-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Toggle
            checked={log.minimalDone}
            onChange={(v) => update({ minimalDone: v })}
            label="Minimal day — 10 minutes at the desk"
          />
          <span className="text-xs text-slate-400 dark:text-slate-500">A minimal day also keeps the streak.</span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Nicotine (mg) — tracking the taper">
            <NumberInput
              value={log.nicotineMg}
              min={0}
              step={0.5}
              onChange={(e) => update({ nicotineMg: Math.max(0, Number(e.target.value) || 0) })}
            />
          </Field>
          <Field label="Where it broke today">
            <TextInput
              value={log.breakNote}
              onChange={(e) => update({ breakNote: e.target.value })}
              placeholder="one line, optional"
            />
          </Field>
        </div>
      </Card>

      <p className="text-center text-xs text-slate-400 dark:text-slate-500">Everything saves as you type — no save button.</p>
    </div>
  );
}
