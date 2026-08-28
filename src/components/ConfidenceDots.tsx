import { cn } from '../lib/cn';

export function ConfidenceDots({ value, size = 'md' }: { value: number; size?: 'sm' | 'md' }) {
  const dim = size === 'sm' ? 'h-1.5 w-1.5' : 'h-2 w-2';
  return (
    <span className="inline-flex items-center gap-0.5" title={`Confidence ${value}/5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span
          key={n}
          className={cn(
            'rounded-full',
            dim,
            n <= value
              ? value <= 2
                ? 'bg-amber-500'
                : value === 3
                  ? 'bg-sky-500'
                  : 'bg-emerald-500'
              : 'bg-slate-200',
          )}
        />
      ))}
    </span>
  );
}
