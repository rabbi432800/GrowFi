import type { Account } from '../dashboard/ledger';
import { estimate, live, status } from './model';
import type { Investment } from './model';

export type Filters = { kind: string; bank: string; status: string; source: Account | ''; start: string; end: string };
export function report(items: Investment[], f: Filters, now: string) {
  const within = (date: string) => (!f.start || date >= f.start) && (!f.end || date <= f.end);
  const end = f.end && f.end < now ? f.end : now;
  const list = items.filter(i => (!f.kind || i.kind === f.kind) && (!f.bank || i.bank === f.bank)
    && (!f.status || status(i, now) === f.status) && (!f.source || f.source === i.source));
  const institutions = new Map<string, number>();
  const monthly = new Map<string, number>();
  const yearly = new Map<string, number>();
  const growth = new Map<string, number>();
  const add = (map: Map<string, number>, key: string, value: number) => map.set(key, (map.get(key) ?? 0) + value);
  const totals = { DPS: 0, FDR: 0, interest: 0, expected: 0, tax: 0, fees: 0 };
  const timeline = list.filter(i => !i.end && within(i.maturity)).sort((a, b) => a.maturity.localeCompare(b.maturity));
  const events = list.flatMap(i => live(i).map(e => ({ i, e })))
    .sort((a, b) => a.e.date.localeCompare(b.e.date) || a.e.at - b.e.at);
  let balance = 0;
  for (const i of timeline) totals.expected += estimate(i, i, now).pending;
  for (const { i, e } of events) {
    if (e.date > end) continue;
    balance += e.principal;
    add(institutions, i.bank, e.principal);
    totals[i.kind] += e.principal;
    if (!within(e.date)) continue;
    totals.interest += e.interest;
    totals.tax += e.tax;
    totals.fees += e.fees;
    const key = e.date.slice(0, 7);
    growth.set(key, balance);
    const prior = e.action === 'Rollover' ? items.find(parent => parent.id === i.previous) : undefined;
    const settlement = prior && live(prior).find(row => row.action === 'Renewed');
    const contribution = e.action === 'Import' ? 0 : Math.max(0, e.principal - (settlement?.cash ?? 0));
    if (contribution) {
      add(monthly, key, contribution);
      add(yearly, key.slice(0, 4), contribution);
    }
  }
  return { institutions, monthly, yearly, growth, totals, timeline, events: events.filter(({ e }) => within(e.date)).reverse() };
}
