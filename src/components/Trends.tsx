import { useApp } from '../context/AppContext';
import { Card } from './ui';
import { BlocksChart, NicotineChart, WakeChart } from './charts';

export function Trends() {
  const { data } = useApp();

  return (
    <div className="space-y-5">
      <p className="text-sm text-slate-500 dark:text-slate-400">Last 30 days, drawn inline — works fully offline.</p>

      <Card className="p-5">
        <h2 className="text-base font-semibold text-slate-800 dark:text-slate-100">Blocks per day</h2>
        <p className="text-xs text-slate-400 dark:text-slate-500">Returns, not hours — how many times you sat back down.</p>
        <div className="mt-3">
          <BlocksChart logs={data.dailyLogs} />
        </div>
      </Card>

      <Card className="p-5">
        <h2 className="text-base font-semibold text-slate-800 dark:text-slate-100">Wake-time consistency</h2>
        <p className="text-xs text-slate-400 dark:text-slate-500">Each dot is a wake time; the dashed line is your median.</p>
        <div className="mt-3">
          <WakeChart logs={data.dailyLogs} />
        </div>
      </Card>

      <Card className="p-5">
        <h2 className="text-base font-semibold text-slate-800 dark:text-slate-100">Nicotine (mg) over time</h2>
        <p className="text-xs text-slate-400 dark:text-slate-500">Tracking the taper down.</p>
        <div className="mt-3">
          <NicotineChart logs={data.dailyLogs} />
        </div>
      </Card>
    </div>
  );
}
