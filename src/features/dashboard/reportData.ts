import { expenseAmount, summarizeReport, type Ledger } from './ledger';

export const periods = ['Daily', 'Weekly', 'Monthly', 'Yearly'] as const;
export type Period = typeof periods[number];
const counts = { Daily: 7, Weekly: 4, Monthly: 12, Yearly: 5 };

export function windows(now: Date, period: Period, page: number, count = counts[period]) {
  const y = now.getFullYear();
  const m = now.getMonth();
  const d = now.getDate();
  function boundary(index: number) {
    const step = index + 1 - count + page * count;
    switch (period) {
      case 'Daily': return new Date(y, m, d + step);
      case 'Weekly': return new Date(y, m, d - (now.getDay() + 6) % 7 + step * 7);
      case 'Monthly': return new Date(y, m + step, 1);
      case 'Yearly': return new Date(y + step, 0, 1);
    }
  }
  return Array.from({ length: count }, (_, i) => ({ start: boundary(i), end: boundary(i + 1) }));
}

// Use posted ledger legs only. Investment history supplies cancellation and renewal
// metadata, never a second source of transactions.
export function reportEntries({ entries, investments = [] }: Ledger) {
  const ignored = new Set<string>();
  const renewals = new Map<string, number>();
  const proceeds = new Map<string, number>();
  for (const plan of investments) {
    for (const event of plan.events) {
      if (event.reversed || plan.end === 'Cancelled') ignored.add(event.id);
      else if (event.action === 'Renewed') proceeds.set(plan.id, event.cash);
    }
  }
  for (const plan of investments) {
    if (!plan.previous) continue;
    for (const event of plan.events) {
      if (event.action === 'Rollover') renewals.set(event.id, proceeds.get(plan.previous) ?? 0);
    }
  }
  const seen = new Set<string>();
  return entries.filter(entry => {
    if (!entry.eventId) return true;
    const key = entry.eventId + ':' + entry.kind;
    if (ignored.has(entry.eventId) || seen.has(key)) return false;
    seen.add(key);
    return true;
  }).map(entry => {
    if (entry.kind !== 'investment') return entry;
    const amount = Math.max(0, -entry.amount - (renewals.get(entry.eventId ?? '') ?? 0));
    return { ...entry, kind: 'savings' as const, amount };
  });
}

export type Amounts = { income: number; savings: number; expense: number };

export function financialReport(entries: Ledger['entries'], ranges: ReturnType<typeof windows>, focus: number | null) {
  const groups = ranges.map(range => ({ ...range, income: 0, savings: 0, expense: 0 }));
  const selected = focus === null ? groups : [groups[focus]];
  const start = selected[0].start;
  const end = selected[selected.length - 1].end;
  const included: Ledger['entries'] = [];
  for (const entry of entries) {
    if (entry.timestamp < start.getTime() || entry.timestamp >= end.getTime()) continue;
    const group = selected.find(g => entry.timestamp < g.end.getTime());
    if (!group) continue;
    included.push(entry);
    if (entry.kind === 'income') group.income += entry.amount;
    else if (entry.kind === 'savings' && !entry.unfundedSavings) group.savings += entry.amount;
    else if (entry.kind === 'expense') group.expense += entry.amount;
    else group.expense += expenseAmount(entry);
  }
  const details = summarizeReport(included, start, end);
  const totals = { ...details.totals, income: 0, savings: 0, expense: 0 };
  for (const group of selected) {
    totals.income += group.income;
    totals.savings += group.savings;
    totals.expense += group.expense;
  }
  return { ...details, totals, groups: selected, start, end };
}

export function distribution({ income, savings, expense }: Amounts) {
  const remaining = income - savings - expense;
  const ratio = (amount: number) => income > 0 ? amount / income : null;
  return {
    remaining,
    ratios: { income: ratio(income), savings: ratio(savings), expense: ratio(expense), remaining: ratio(remaining) },
    drawable: income > 0 && Math.min(savings, expense, remaining) >= 0,
  };
}

export function reportCsv(report: ReturnType<typeof financialReport>) {
  function date(day: Date) {
    return [day.getFullYear(), day.getMonth() + 1, day.getDate()].map(n => String(n).padStart(2, '0')).join('-');
  }
  function row(start: Date, end: Date, amounts: Amounts) {
    const money = [amounts.income, amounts.savings, amounts.expense, distribution(amounts).remaining];
    return [date(start), date(new Date(end.getTime() - 1)), ...money.map(n => (n / 100).toFixed(2))].join(',');
  }
  return [
    'From,Through,Income (BDT),Savings (BDT),Expense (BDT),Remaining (BDT)',
    ...report.groups.map(group => row(group.start, group.end, group)),
  ].join('\r\n');
}
