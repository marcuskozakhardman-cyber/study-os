// Inline SVG charts — no CDN, fully offline, dark-mode aware.

import { useMemo } from 'react';
import type { DailyLog } from '../types';
import { lastNDays, minutesToTime, parseKey, timeToMinutes } from '../lib/dates';

const W = 720;
const H = 210;
const PAD = { l: 44, r: 14, t: 14, b: 28 };
const PLOT_W = W - PAD.l - PAD.r;
const PLOT_H = H - PAD.t - PAD.b;

function useSeries(logs: DailyLog[], days = 30) {
  return useMemo(() => {
    const keys = lastNDays(days);
    const map = new Map(logs.map((l) => [l.date, l]));
    return keys.map((key) => ({ key, log: map.get(key) }));
  }, [logs, days]);
}

function xTicks(series: { key: string }[]): number[] {
  const step = Math.ceil(series.length / 6);
  const ticks: number[] = [];
  for (let i = 0; i < series.length; i += step) ticks.push(i);
  if (ticks[ticks.length - 1] !== series.length - 1) ticks.push(series.length - 1);
  return ticks;
}

function dayLabel(key: string): string {
  const d = parseKey(key);
  return `${d.getDate()}/${d.getMonth() + 1}`;
}

const AXIS = 'fill-slate-400 dark:fill-slate-500';
const GRID = 'stroke-slate-200 dark:stroke-slate-700';

function XAxis({ series }: { series: { key: string }[] }) {
  const ticks = xTicks(series);
  return (
    <g>
      {ticks.map((i) => (
        <text key={series[i].key} x={PAD.l + (i + 0.5) * (PLOT_W / series.length)} y={H - 8} textAnchor="middle" fontSize={11} className={AXIS}>
          {dayLabel(series[i].key)}
        </text>
      ))}
    </g>
  );
}

// ---- Blocks per day (bars) ----

export function BlocksChart({ logs }: { logs: DailyLog[] }) {
  const series = useSeries(logs);
  const max = Math.max(4, ...series.map((s) => s.log?.blocks ?? 0));
  const bw = PLOT_W / series.length;
  const yTicks = [0, Math.ceil(max / 2), max];

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Blocks per day, last 30 days">
      {yTicks.map((v) => {
        const y = PAD.t + PLOT_H - (v / max) * PLOT_H;
        return (
          <g key={v}>
            <line x1={PAD.l} y1={y} x2={W - PAD.r} y2={y} className={GRID} />
            <text x={PAD.l - 6} y={y + 4} textAnchor="end" fontSize={11} className={AXIS}>
              {v}
            </text>
          </g>
        );
      })}
      {series.map((s, i) => {
        const v = s.log?.blocks ?? 0;
        const h = (v / max) * PLOT_H;
        const x = PAD.l + i * bw;
        const y = PAD.t + PLOT_H - h;
        return (
          <rect
            key={s.key}
            x={x + bw * 0.18}
            y={y}
            width={Math.max(2, bw * 0.64)}
            height={Math.max(0, h)}
            rx={2}
            className={v > 0 ? 'fill-indigo-500 dark:fill-indigo-400' : 'fill-slate-200 dark:fill-slate-700'}
          >
            {v > 0 ? <title>{`${dayLabel(s.key)}: ${v} blocks`}</title> : null}
          </rect>
        );
      })}
      <XAxis series={series} />
    </svg>
  );
}

// ---- Wake-time consistency (scatter + median line) ----

export function WakeChart({ logs }: { logs: DailyLog[] }) {
  const series = useSeries(logs);
  const points = series
    .map((s, i) => ({ i, key: s.key, min: s.log ? timeToMinutes(s.log.wakeTime) : null }))
    .filter((p) => p.min !== null) as { i: number; key: string; min: number }[];

  if (points.length === 0) {
    return <p className="py-10 text-center text-sm text-slate-400 dark:text-slate-500">Log wake times to see consistency.</p>;
  }

  const mins = points.map((p) => p.min);
  const sorted = [...mins].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  const lo = Math.min(...mins) - 30;
  const hi = Math.max(...mins) + 30;

  const y = (min: number) => PAD.t + ((hi - min) / (hi - lo)) * PLOT_H;
  const x = (i: number) => PAD.l + (i + 0.5) * (PLOT_W / series.length);
  const yTickValues = [lo, median, hi];

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Wake-time consistency">
      {yTickValues.map((v) => (
        <g key={v}>
          <line
            x1={PAD.l}
            y1={y(v)}
            x2={W - PAD.r}
            y2={y(v)}
            className={v === median ? 'stroke-amber-400 dark:stroke-amber-500' : GRID}
            strokeDasharray={v === median ? '4 3' : undefined}
          />
          <text x={PAD.l - 6} y={y(v) + 4} textAnchor="end" fontSize={11} className={AXIS}>
            {minutesToTime(v)}
          </text>
        </g>
      ))}
      <text x={W - PAD.r - 4} y={y(median) - 6} textAnchor="end" fontSize={11} className="fill-amber-600 dark:fill-amber-400">
        median {minutesToTime(median)}
      </text>
      {points.map((p) => (
        <circle key={p.key} cx={x(p.i)} cy={y(p.min)} r={4} className="fill-sky-500 dark:fill-sky-400">
          <title>{`${dayLabel(p.key)}: ${minutesToTime(p.min)}`}</title>
        </circle>
      ))}
      <XAxis series={series} />
    </svg>
  );
}

// ---- Nicotine over time (line) ----

export function NicotineChart({ logs }: { logs: DailyLog[] }) {
  const series = useSeries(logs);
  const values = series.map((s) => s.log?.nicotineMg ?? 0);
  const max = Math.max(4, ...values);
  const x = (i: number) => PAD.l + (i + 0.5) * (PLOT_W / series.length);
  const y = (v: number) => PAD.t + PLOT_H - (v / max) * PLOT_H;
  const yTicks = [0, Math.ceil(max / 2), max];

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Nicotine mg over time">
      {yTicks.map((v) => (
        <g key={v}>
          <line x1={PAD.l} y1={y(v)} x2={W - PAD.r} y2={y(v)} className={GRID} />
          <text x={PAD.l - 6} y={y(v) + 4} textAnchor="end" fontSize={11} className={AXIS}>
            {v}
          </text>
        </g>
      ))}
      <polyline
        points={series.map((s, i) => `${x(i)},${y(s.log?.nicotineMg ?? 0)}`).join(' ')}
        fill="none"
        strokeWidth={2}
        strokeLinejoin="round"
        className="stroke-green-600 dark:stroke-green-500"
      />
      {series.map((s, i) => {
        const v = s.log?.nicotineMg ?? 0;
        return <circle key={s.key} cx={x(i)} cy={y(v)} r={3} className={v > 0 ? 'fill-green-600 dark:fill-green-500' : 'fill-slate-200 dark:fill-slate-700'} />;
      })}
      <XAxis series={series} />
    </svg>
  );
}
