import { month, plusDays } from '../investments/model';
import { dateKey } from '../signature/plan';
import { trajectory, type Dream } from './model';

export const intervals = ['Daily', 'Weekly', 'Monthly', 'Yearly'] as const;
export function growth(goal: Dream, interval: typeof intervals[number], now: Date, offset: number) {
  const today = dateKey(now);
  const monday = plusDays(today, -((now.getDay() + 6) % 7));
  const first = today.slice(0, 7) + '-01';
  function boundary(i: number) {
    if (interval === 'Daily') return plusDays(today, i);
    if (interval === 'Weekly') return plusDays(monday, 7 * i);
    if (interval === 'Monthly') return month(first, i);
    return month(today.slice(0, 4) + '-01-01', i * 12);
  }
  let cursor = 0, actual = 0;
  return Array.from({ length: 6 }, (_, i) => {
    const step = offset * 6 + i - 5;
    const start = boundary(step);
    const end = step === 0 ? today : plusDays(boundary(step + 1), -1);
    while (cursor < goal.history.length && dateKey(new Date(goal.history[cursor].at)) <= end) {
      actual = goal.history[cursor++].balance;
    }
    return { start, end, actual, planned: trajectory(goal, end) };
  });
}

export function dreamCsv(goals: Dream[]) {
  const quote = (v: string) => '"' + v.replace(/^(?=\s*[=+@-])/, "'").replace(/"/g, '""') + '"';
  const lines = ['Goal ID,Name,Target (BDT),Date,Type,Source,Reference,Notes,Change (BDT),Balance (BDT)'];
  for (const goal of goals) {
    const base = [quote(goal.id), quote(goal.name), (goal.target / 100).toFixed(2)];
    if (!goal.history.length) lines.push([...base, goal.start, 'Created', '', '', '', '0', '0'].join(','));
    for (const row of goal.history) lines.push([...base, new Date(row.at).toISOString(), row.type, quote(row.source),
      quote(row.ref), quote(row.note), (row.amount / 100).toFixed(2), (row.balance / 100).toFixed(2)].join(','));
  }
  return lines.join('\r\n');
}
