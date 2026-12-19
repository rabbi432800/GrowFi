import { accountList } from '../dashboard/ledger';
import type { Account, Ledger } from '../dashboard/ledger';
import { check, day, dueDate, estimate, live, money, months, principal, schedule, today } from './model';
import type { Event, Investment, Terms } from './model';

let counter = 0;
function uid() { return Date.now().toString(36) + '-' + (++counter).toString(36) + '-' + Math.random().toString(36).slice(2); }
function account(l: Ledger, id: Account) {
  check(accountList(l.banks).accountIds.includes(id) && Number.isSafeInteger(l.balances[id]), 'Choose a valid account.');
}
function identify(l: Ledger, t: Terms, skip?: string) {
  estimate(t);
  account(l, t.source);
  check(t.name.trim() && t.bank.trim(), 'Enter a name and institution.');
  check(t.opened <= today(), 'Opening date cannot be in the future.');
  check(!(l.investments ?? []).some(i => i.id !== skip && !i.end && i.kind === t.kind &&
    i.bank.trim().toLowerCase() === t.bank.trim().toLowerCase() &&
    (t.number.trim() ? i.number.trim() === t.number.trim() : i.name.trim().toLowerCase() === t.name.trim().toLowerCase())),
  'This investment already exists. Check its name or account number.');
}
function replace(l: Ledger, i: Investment): Ledger {
  return { ...l, investments: [i, ...(l.investments ?? []).filter(item => item.id !== i.id)] };
}
function get(l: Ledger, id: string) {
  const i = l.investments?.find(item => item.id === id);
  check(i && !i.archived, 'Cannot change this investment.');
  return i;
}
function event(i: Investment, action: Event['action'], date: string, source = i.source): Event {
  day(date);
  check(date >= i.opened && date <= today(), 'Transaction date must be between opening and today.');
  return { action, date, account: source, id: uid(), at: Date.now(), principal: 0, interest: 0, fees: 0, tax: 0,
    ref: '', note: '', parts: [], cash: 0 };
}
function post(l: Ledger, i: Investment, e: Event): Ledger {
  account(l, e.account);
  const balance = l.balances[e.account] + e.cash;
  check(Number.isSafeInteger(e.cash) && Number.isSafeInteger(e.fees + e.tax), 'Amount out of range.');
  check(Number.isSafeInteger(balance) && (e.cash >= 0 || balance >= 0), 'Insufficient funds or amount out of range.');
  const next = replace(l, { ...i, updated: e.at, events: [...i.events, e] });
  if (e.action === 'Import' || e.action === 'Waive') return next;
  const timestamp = e.date === today() ? e.at : new Date(e.date + 'T12:00:00').getTime();
  const common = { account: e.account, timestamp, investmentId: i.id, eventId: e.id,
    note: [i.kind, i.name, e.action, e.ref, e.note].filter(Boolean).join(' · ') };
  const entries: Ledger['entries'] = [];
  if (e.principal) entries.push({ ...common, kind: 'investment', amount: -e.principal });
  if (e.interest) entries.push({ ...common, kind: 'income', amount: e.interest });
  if (e.tax + e.fees) entries.push({ ...common, kind: 'expense', amount: e.tax + e.fees, budgetCategoryId: null });
  return { ...next, balances: { ...l.balances, [e.account]: balance }, entries: [...entries, ...l.entries] };
}
function create(t: Terms): Investment {
  const at = Date.now();
  return { ...t, id: uid(), created: at, updated: at, events: [], revisions: [] };
}
export function openInvestment(l: Ledger, t: Terms, existing = false, paid = 0, pastInterest = 0, pastTax = 0) {
  identify(l, t);
  const i = create(t);
  const e = event(i, existing ? 'Import' : 'Open', i.opened);
  if (t.kind === 'DPS') {
    check(money(paid) <= months(t) && (!paid || existing), 'Check the number of existing installments.');
    e.parts = Array.from({ length: paid }, (_, index) => ({ index, amount: t.amount }));
    e.principal = paid * t.amount;
    if (paid) e.date = dueDate(t, paid - 1) > today() ? today() : dueDate(t, paid - 1);
  } else {
    e.principal = t.amount;
    if (paid || pastInterest || pastTax) {
      const rows = schedule(i, today());
      check(existing && money(paid) > 0 && paid <= rows.length && rows[paid - 1].date <= today(),
        'Check the number of historical interest payouts.');
      check(money(pastInterest) > 0 && money(pastTax) <= pastInterest, 'Check prior gross interest and tax.');
      e.interest = pastInterest;
      e.tax = pastTax;
      // The bank may have paid unequal amounts. Do not invent a split across past periods.
      e.parts = rows.slice(0, paid).map(row => ({ index: row.index, amount: 0 }));
    }
  }
  e.cash = existing ? 0 : -e.principal;
  return post(l, i, e);
}
export function editInvestment(l: Ledger, id: string, t: Terms) {
  const i = get(l, id);
  check(!i.end && i.kind === t.kind && i.amount === t.amount && i.opened === t.opened, 'Funded amounts and opening dates cannot be changed.');
  check(i.kind === 'DPS' || i.source === t.source, 'The original funding account cannot be changed.');
  identify(l, t, id);
  const { events, revisions, created, updated: _updated, id: key, previous, ...before } = i;
  const at = Date.now();
  const next: Investment = { ...t, id: key, events, created, previous, updated: at, revisions: [...revisions, { at, before }] };
  const rows = schedule(next, today());
  const old = schedule(i, today());
  for (const e of live(i)) for (const part of e.parts) {
    check(rows[part.index]?.date === old[part.index]?.date, 'This change would move a recorded payment.');
  }
  return replace(l, next);
}
export type Payment = { account: Account; date: string; index: number; amount: number; fees: number; tax: number; ref: string; note: string; multiple?: boolean };
export function pay(l: Ledger, id: string, p: Payment, waive = false) {
  const i = get(l, id);
  check(!i.end, 'Already closed.');
  const rows = schedule(i, today());
  const row = rows[p.index];
  check(row && !row.closed, 'This payment is already settled or unavailable.');
  const e = event(i, waive ? 'Waive' : i.kind === 'DPS' ? 'Installment' : 'Interest', p.date, p.account);
  e.note = p.note;
  e.ref = p.ref.trim();
  check(!e.ref || !live(i).some(old => old.ref === e.ref), 'This transaction reference already exists.');
  if (waive) {
    check(i.kind === 'DPS' && !row.paid, 'Only unpaid installments can be waived.');
    e.parts.push({ index: p.index, amount: 0 });
  } else {
    check(money(p.amount) > 0, 'Enter a positive amount.');
    e.fees = money(p.fees);
    e.tax = money(p.tax);
    if (i.kind === 'DPS') {
      check(!p.tax, 'Record DPS tax at settlement.');
      let left = p.amount;
      for (const part of rows.slice(p.index)) {
        if (!left || part.index !== p.index && !p.multiple) break;
        if (part.closed) continue;
        const amount = Math.min(left, part.remaining);
        e.parts.push({ index: part.index, amount });
        left -= amount;
      }
      check(!left, 'Amount exceeds the selected installment. Enable multiple payments to cover later dues.');
      e.principal = p.amount;
    } else {
      check(e.tax + e.fees <= p.amount, 'Deductions exceed interest.');
      e.interest = p.amount;
      e.parts.push({ index: p.index, amount: p.amount });
    }
    e.cash = e.interest - e.principal - e.fees - e.tax;
  }
  return post(l, i, e);
}
export type Settlement = { date: string; account: Account; net: number; interest: number; tax: number; fees: number; note: string; ref: string };
export function settle(l: Ledger, id: string, s: Settlement, renewal?: Terms, cancel = false) {
  const i = get(l, id);
  check(!i.end, 'Already settled.');
  const early = s.date < i.maturity;
  check(!renewal || (!early && i.kind === 'FDR' && renewal.kind === 'FDR' && renewal.opened === s.date && renewal.source === s.account),
    'Renew an FDR on or after maturity using the settlement account.');
  check(live(i).every(e => e.date <= s.date), 'Settlement cannot precede a posted payment.');
  const base = principal(i);
  check(base > 0 || cancel, 'There is no principal to settle. Cancel the unfunded registration instead.');
  check(!cancel || (!renewal && !base && !s.net && !s.interest), 'Only unfunded plans can be cancelled. Settle funded plans instead.');
  check(!s.ref.trim() || !live(i).some(e => e.ref === s.ref.trim()), 'This transaction reference already exists.');
  const end = cancel ? 'Cancelled' : renewal ? 'Renewed' : early ? 'Closed Early' : i.kind === 'DPS' ? 'Completed' : 'Redeemed';
  const e = event(i, end, s.date, s.account);
  e.principal = -base;
  e.interest = money(s.interest);
  e.tax = money(s.tax);
  e.fees = money(s.fees);
  e.cash = money(s.net);
  e.note = s.note;
  e.ref = s.ref.trim();
  check(e.cash === base + e.interest - e.tax - e.fees, 'Net receipt must equal principal plus new interest minus tax and penalties.');
  const child = renewal && create(renewal);
  if (child) e.linked = child.id;
  const result = post(l, { ...i, end }, e);
  if (!child) return result;
  identify(result, child);
  child.previous = id;
  const rollover = event(child, 'Rollover', child.opened);
  rollover.linked = id;
  rollover.principal = child.amount;
  rollover.cash = -child.amount;
  return post(result, child, rollover);
}
export function cancelRegistration(l: Ledger, id: string) {
  const i = get(l, id);
  const [opening, later] = live(i);
  check(!i.end && !later && (opening.action === 'Open' || opening.action === 'Import'),
    'Only a registration without later payments can be cancelled.');
  const e = event(i, 'Cancelled', today());
  e.principal = -opening.principal;
  e.cash = -opening.cash;
  e.linked = opening.id;
  if (opening.action === 'Import') {
    return replace(l, { ...i, end: 'Cancelled', updated: e.at, events: [
      { ...opening, reversed: { at: e.at, reason: 'Cancelled import' } }, { ...e, principal: 0 },
    ] });
  }
  return post(l, { ...i, end: 'Cancelled' }, e);
}

export function archive(l: Ledger, id: string) {
  const i = get(l, id);
  check(i.end, 'Settle before archiving.');
  return replace(l, { ...i, updated: Date.now(), archived: true });
}
export function reverse(l: Ledger, id: string, eventId: string, reason: string) {
  const i = get(l, id);
  const e = live(i).find(row => row.id === eventId);
  check(e && !i.end && ['Installment', 'Interest', 'Waive'].includes(e.action), 'Only open-plan payments can be reversed.');
  check(reason.trim(), 'Enter a correction reason.');
  const balance = l.balances[e.account] - e.cash;
  check(Number.isSafeInteger(balance) && (e.cash <= 0 || balance >= 0), 'Insufficient funds to reverse this receipt.');
  const at = Date.now();
  return replace({ ...l, balances: { ...l.balances, [e.account]: balance },
    entries: l.entries.filter(entry => entry.eventId !== e.id) },
  { ...i, updated: at, events: i.events.map(row => row === e ? { ...row, reversed: { at, reason } } : row) });
}
