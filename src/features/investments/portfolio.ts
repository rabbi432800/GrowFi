import { translate, type Message, type Language } from '../i18n/messages';
import { accountList } from '../dashboard/ledger';
import type { Ledger } from '../dashboard/ledger';
import { summarizeLoans } from '../loans/loans';
import { savingsNet } from '../signature/calculations';
import { estimate, live, plusDays, principal, schedule, status } from './model';
import type { Investment } from './model';

function emptyCounts() {
  return { Total: 0, Active: 0, Matured: 0, Closed: 0, Cancelled: 0, Renewed: 0 };
}

export function investmentCounts(items: Investment[], now: string) {
  const counts = { DPS: emptyCounts(), FDR: emptyCounts() };
  for (const item of items) {
    const group = counts[item.kind];
    const state = status(item, now);
    group.Total++;
    if (state === 'Completed' || state === 'Redeemed' || state === 'Closed Early') group.Closed++;
    else group[state]++;
  }
  return counts;
}

export function portfolio(ledger: Ledger, now: string) {
  const all = ledger.investments ?? [];
  const open = all.filter(i => !i.end).sort((a, b) => a.maturity.localeCompare(b.maturity));
  const active = open.filter(i => i.maturity > now);
  const dps = open.filter(i => i.kind === 'DPS').reduce((sum, i) => sum + principal(i), 0);
  const total = open.reduce((sum, i) => sum + principal(i), 0);
  const cash = accountList(ledger.banks).accountIds.reduce((sum, id) => sum + ledger.balances[id], 0);
  const { receivable, payable } = summarizeLoans(ledger.loans);
  const savings = Math.max(0, savingsNet(ledger.entries));
  const assets = cash + savings + total + receivable;
  const quotes = open.map(i => estimate(i, i, now));
  const upcoming = open.flatMap(i => schedule(i, now).filter(r => !r.closed).map(r => ({ ...r, i })))
    .sort((a, b) => a.date.localeCompare(b.date));
  const history = all.flatMap(i => live(i).map(e => ({ i, e })))
    .sort((a, b) => b.e.date.localeCompare(a.e.date) || b.e.at - a.e.at);
  const realized = history.reduce((sum, { e }) => sum + e.interest - e.tax - e.fees, 0);
  const pending = quotes.reduce((sum, q) => sum + q.pending, 0);
  const net = quotes.reduce((sum, q) => sum + q.net, 0);
  const profit = quotes.reduce((sum, q) => sum + q.net - q.base, 0);
  return { counts: investmentCounts(all, now), open, active, dps, total, fdr: total - dps, cash, savings, receivable, payable, assets,
    worth: assets - payable, upcoming, history, realized, pending, net, profit };
}

export function reminders(list: Investment[], now: number, language: Language = 'en') {
  const queue = new Map<string, { id: string; at: number; body: string }>();
  for (const i of list) {
    if (i.end || i.reminder === null) continue;
    const add = (date: string, type: Message, offset: number) => {
      const at = new Date(plusDays(date, offset) + 'T09:00:00').getTime();
      if (at <= now) return;
      const id = ['growfi-invest', i.id, type, date, offset].join(':');
      queue.set(id, { id, at, body: i.kind + ' · ' + translate(language, type) + ' · ' + date });
    };
    const due = (date: string, type: Message) => {
      if (i.reminder) add(date, type, -i.reminder);
      add(date, type, 0);
    };
    due(i.maturity, i.autoRenew ? 'Maturity and renewal' : 'Maturity');
    for (const row of schedule(i, i.opened)) if (!row.closed) {
      due(row.date, i.kind === 'DPS' ? 'Installment' : 'Interest payout');
      if (i.kind === 'DPS') add(row.date, 'Installment overdue', 1);
    }
  }
  return [...queue.values()].sort((a, b) => a.at - b.at).slice(0, 60);
}
