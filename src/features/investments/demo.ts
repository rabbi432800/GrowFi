import { emptyLedger } from '../dashboard/ledger';
import type { Ledger } from '../dashboard/ledger';
import { dueDate, maturity, month } from './model';
import type { Event, Investment, Terms } from './model';

function sample(t: Terms, now: string): Investment {
  const id = 'demo-' + t.kind;
  const created = new Date(t.opened + 'T12:00:00').getTime();
  const events: Event[] = [];
  for (let index = 0; index < (t.kind === 'DPS' ? t.duration : 1); index++) {
    const date = dueDate(t, index);
    if (date > now) break;
    events.push({
      id: id + '-' + index, date, at: new Date(date + 'T12:00:00').getTime(), action: t.kind === 'DPS' ? 'Installment' : 'Open',
      account: t.source, principal: t.amount, cash: -t.amount, tax: 0, fees: 0, interest: 0, ref: '', note: '',
      parts: t.kind === 'DPS' ? [{ index, amount: t.amount }] : [],
    });
  }
  return { ...t, notes: t.kind === 'DPS' ? 'Demo assumes all installments due to date were paid on the 5th.'
    : 'Demo assumes simple interest at maturity with no deductions.', id, created, updated: events.at(-1)?.at ?? created, maturity: maturity(t), events, revisions: [] };
}

// Preview only. Never merge sample transactions into the persisted ledger.
export function demoLedger(now: string): Ledger {
  const start = month(now, -5, 5);
  const common = {
    bank: 'Example Bank', number: '', source: 'wallet', opened: start, first: start, due: 5,
    maturity: '', frequency: 'Monthly', payout: 'At maturity', basis: 365, timing: 'Beginning',
    tax: 0, duty: 0, charges: 0, autoRenew: false, reminder: null, nominee: '', notes: '',
  } as const;
  const dps: Terms = {
    ...common, kind: 'DPS', name: 'Sample DPS', amount: 250_000, method: 'Compound',
    rate: 6.5, duration: 12, unit: 'Months', documents: [],
  };
  const fdr: Terms = {
    ...common, kind: 'FDR', name: 'Sample FDR', amount: 2_000_000, method: 'Simple',
    rate: 7, duration: 1, unit: 'Years', documents: [],
  };
  return { ...emptyLedger, balances: { ...emptyLedger.balances }, entries: [], loans: [],
    investments: [sample(dps, now), sample(fdr, now)] };
}
