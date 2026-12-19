import type { Account } from '../dashboard/ledger';
import { dateKey, dayNumber } from '../signature/plan';

export type Kind = 'DPS' | 'FDR';
export const periods = { Monthly: 1, Quarterly: 3, 'Half-yearly': 6, Yearly: 12 };
export type Period = keyof typeof periods;
export type Terms = {
  kind: Kind; name: string; bank: string; number: string; source: Account; amount: number;
  opened: string; first: string; due: number; duration: number; unit: 'Days' | 'Months' | 'Years';
  maturity: string; rate: number; method: 'Simple' | 'Compound'; frequency: Period;
  timing: 'Beginning' | 'End'; payout: Period | 'At maturity'; basis: 360 | 365 | 366;
  tax: number; duty: number; charges: number; override?: number; autoRenew: boolean;
  reminder: number | null; nominee: string; notes: string; documents: { name: string; uri: string }[];
};
export type EndState = 'Completed' | 'Redeemed' | 'Closed Early' | 'Cancelled' | 'Renewed';
export type Operation = 'Import' | 'Open' | 'Installment' | 'Interest' | 'Waive' | 'Rollover' | EndState;
export type Event = {
  id: string; at: number; date: string; action: Operation; account: Account;
  principal: number; interest: number; tax: number; fees: number; cash: number;
  ref: string; note: string; parts: { index: number; amount: number }[];
  reversed?: { at: number; reason: string }; linked?: string;
};
export type Investment = Terms & {
  id: string; created: number; updated: number; events: Event[]; end?: EndState;
  archived?: boolean; previous?: string; revisions: { at: number; before: Terms }[];
};
export function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}
export function money(value: number) {
  check(Number.isSafeInteger(value) && value >= 0, 'Check the amounts. Use non-negative values within range.');
  return value;
}
export function day(value: string) {
  const n = dayNumber(value);
  check(n !== null && value >= '1900-01-01', 'Enter a valid date in YYYY-MM-DD format.');
  return n;
}
export const today = () => dateKey(new Date());
export function plusDays(date: string, count: number) {
  return new Date((day(date) + count) * 86400000).toISOString().slice(0, 10);
}
export function month(date: string, count: number, due = Number(date.slice(-2))) {
  day(date);
  const [year, m] = date.split('-').map(Number);
  const last = new Date(Date.UTC(year, m + count, 0)).getUTCDate();
  return new Date(Date.UTC(year, m - 1 + count, Math.min(last, due))).toISOString().slice(0, 10);
}
export const months = (t: Terms) => t.duration * (t.unit === 'Years' ? 12 : 1);
export function maturity(t: Terms) {
  return t.unit === 'Days' ? plusDays(t.opened, t.duration) : month(t.opened, months(t));
}
export function dueDate(t: Terms, index: number) {
  return index ? month(t.first, index, t.due) : t.first;
}
export function validate(t: Terms) {
  check(Number.isInteger(t.duration) && t.duration > 0 && (t.unit === 'Days' ? t.duration <= 36525 : months(t) <= 1200),
    'Use a positive whole tenure of up to 100 years.');
  check(money(t.amount) > 0, 'Enter a positive principal or installment.');
  check(Number.isFinite(t.rate) && t.rate >= 0 && t.rate <= 100 && Number.isFinite(t.tax) && t.tax >= 0 && t.tax <= 100,
    'Interest and tax rates must be between 0 and 100%.');
  money(t.charges);
  money(t.duty);
  if (t.override !== undefined) money(t.override);
  check(day(t.maturity) > day(t.opened), 'Maturity must be after opening.');
  check(day(t.maturity) - day(t.opened) <= 36526, 'Maturity must be within 100 years.');
  check([360, 365, 366].includes(t.basis) && Object.hasOwn(periods, t.frequency), 'Choose a valid interest convention.');
  check(t.reminder === null || [0, 1, 3, 7, 15, 30].includes(t.reminder), 'Choose a valid reminder.');
  if (t.kind === 'DPS') {
    check(t.unit !== 'Days' && Number.isInteger(t.due) && t.due >= 1 && t.due <= 31, 'Choose a monthly due day from 1 to 31.');
    check(day(t.first) >= day(t.opened) && dueDate(t, months(t) - 1) <= t.maturity, 'Check the first installment and maturity dates.');
  }
}
export function live(i: Investment) { return i.events.filter(e => !e.reversed); }
export function principal(i: Investment) { return live(i).reduce((sum, e) => sum + e.principal, 0); }
export function received(i: Investment) { return live(i).reduce((sum, e) => sum + e.interest, 0); }
export function status(i: Investment, now: string) { return i.end ?? (now >= i.maturity ? 'Matured' : 'Active'); }

export function schedule(i: Investment, now: string) {
  const parts = new Map<number, number>();
  const waived = new Set<number>();
  for (const e of live(i)) for (const part of e.parts) {
    parts.set(part.index, (parts.get(part.index) ?? 0) + part.amount);
    if (e.action === 'Waive') waived.add(part.index);
  }
  const dates: string[] = [];
  if (i.kind === 'DPS') {
    for (let k = 0; k < months(i); k++) dates.push(dueDate(i, k));
  } else if (i.payout !== 'At maturity') {
    const step = periods[i.payout];
    for (let k = step; month(i.opened, k) < i.maturity; k += step) dates.push(month(i.opened, k));
    dates.push(i.maturity);
  }
  return dates.map((date, index) => {
    const paid = parts.get(index) ?? 0;
    const settled = i.kind === 'DPS' ? paid >= i.amount : parts.has(index);
    const closed = settled || waived.has(index);
    const remaining = i.kind === 'DPS' && !closed ? i.amount - paid : 0;
    const state = settled ? 'Paid' : closed ? 'Waived' : paid ? 'Partially Paid'
      : date < now ? 'Overdue' : date === now ? 'Due' : 'Upcoming';
    return { index, date, paid, remaining, state, closed, overdue: !closed && date < now };
  });
}

// Rates are percentages. Monetary results are rounded only at posting/quotation boundaries.
export function estimate(t: Terms, investment?: Investment, asOf = today()) {
  validate(t);
  const rate = t.rate / 100;
  const n = 12 / periods[t.frequency];
  const growth = (years: number) => t.method === 'Simple' ? rate * years : Math.expm1(Math.log1p(rate / n) * n * years);
  const span = day(t.maturity) - day(t.opened);
  const years = t.unit === 'Days' || t.maturity !== maturity(t) ? span / t.basis : months(t) / 12;
  const elapsed = Math.min(1, Math.max(0, (day(asOf) - day(t.opened)) / span));
  let base = t.amount;
  let gross = base * growth(years);
  let accrued = base * growth(years * elapsed);
  if (t.kind === 'DPS') {
    const count = months(t);
    const rows = investment && schedule(investment, asOf);
    base = 0;
    gross = 0;
    accrued = 0;
    // Sum each deposit's future value, also allowing waived installments and zero rates.
    for (let k = 0; k < count; k++) {
      const amount = rows?.[k].state === 'Waived' ? 0 : t.amount;
      const start = (k + (t.timing === 'Beginning' ? 0 : 1)) / 12;
      base += amount;
      gross += amount * growth(Math.max(0, years - start));
      accrued += (rows?.[k].paid ?? 0) * growth(Math.max(0, years * elapsed - start));
    }
  }
  money(base);
  const interest = money(Math.round(gross));
  const tax = money(Math.round(interest * t.tax / 100));
  const deductions = money(tax + t.duty + t.charges);
  const paid = investment ? received(investment) : 0;
  const withheld = investment ? live(investment).reduce((sum, e) => sum + e.tax, 0) : 0;
  const pending = Math.max(0, interest - paid);
  const remainingTax = Math.min(pending, Math.max(0, tax - withheld));
  const net = t.override ?? Math.max(0, base + pending - remainingTax - t.duty - t.charges);
  return { base, interest, tax, deductions, gross: money(base + interest), net: money(net),
    profit: net + paid - withheld - base, pending, remainingTax, accrued: Math.max(0, Math.round(accrued) - paid) };
}
