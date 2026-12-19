import { validateLedger } from './ledgerValidation';
import type { Dream } from '../dreams/model';
import type { Investment } from '../investments/model';
import type { BudgetPlan } from '../budget/budget';
import type { Loan } from '../loans/loans';
import type { SignaturePlan } from '../signature/plan';

export const accounts = {
  city: { name: 'City Bank', short: 'City Bank' },
  dbbl: { name: 'Dutch-Bangla Bank (DBBL)', short: 'DBBL' },
  bkash: { name: 'bKash', short: 'bKash' },
  wallet: { name: 'Hand Cash · Wallet', short: 'Wallet' },
  stored: { name: 'Hand Cash · Stored', short: 'Stored' },
};

type CustomBankId = `bank-${number}`;
export type BankId = CustomBankId | 'city' | 'dbbl' | 'bkash';
export const bankTypes = ['Bank account', 'Savings account', 'Current account', 'Mobile banking'] as const;
export function isBank(id: Account): id is BankId {
  return id !== 'wallet' && id !== 'stored';
}

export function defaultBankType(id?: BankId) {
  return id === 'bkash' ? 'Mobile banking' : 'Bank account';
}
export type Account = keyof typeof accounts | BankId;
export type Bank = { name: string; type?: typeof bankTypes[number]; logo?: string };
type AccountInfo = Bank & { short: string };
export const accountIds = Object.keys(accounts) as Account[];
export type EntryKind = 'income' | 'expense' | 'savings' | 'protected';

interface Activity {
  investmentId?: string;
  eventId?: string;
  amount: number;
  note: string;
  timestamp: number;
}

export interface Entry extends Activity {
  kind: EntryKind;
  account?: Account;
  unfundedSavings?: true;
  budgetCategoryId?: string | null;
  categoryName?: string;
}

export interface Transfer extends Activity {
  kind: 'transfer';
  from: Account;
  to: Account;
  fee: number;
}

export type AdjustmentReason = 'unmatched' | 'lost' | 'expense' | 'extra';

export interface Adjustment extends Activity {
  kind: 'adjustment';
  account: Account;
  reason: AdjustmentReason;
}

export function adjustmentReasons(difference: number): AdjustmentReason[] {
  if (difference < 0) return ['unmatched', 'lost', 'expense'];
  if (difference > 0) return ['unmatched', 'extra'];
  return [];
}

export interface Ledger {
  dreams?: Dream[];
  balances: Record<Account, number>;
  banks?: Partial<Record<BankId, Bank>>;
  investments?: Investment[];
  entries: (Entry | Transfer | Adjustment | (Activity & { kind: 'investment'; account: Account }))[];
  loans: Loan[];
  signature?: SignaturePlan;
  budget?: BudgetPlan;
}

export function accountList(banks?: Ledger['banks']) {
  const lookup: Record<Account, AccountInfo> = { ...accounts };
  const ids = [...accountIds];
  for (const id of Object.keys(banks ?? {}) as BankId[]) {
    const bank = banks?.[id];
    const custom = /^bank-\d+$/.test(id);
    if ((!custom && !['city', 'dbbl', 'bkash'].includes(id)) || !bank?.name) continue;
    lookup[id] = { ...bank, short: bank.name };
    if (custom) ids.push(id);
  }
  return { accounts: lookup, accountIds: ids };
}

export function saveBank(ledger: Ledger, bank: Bank, opening: number, existing?: BankId): Ledger {
  const name = bank.name.trim().replace(/\s+/g, ' ');
  if (!name || !Number.isSafeInteger(opening) || opening < 0) throw new Error('Invalid bank details');
  const list = accountList(ledger.banks);
  if (list.accountIds.some((id) => id !== existing && list.accounts[id].name.toLowerCase() === name.toLowerCase())) {
    throw new Error('Duplicate bank name');
  }
  if (existing && !list.accountIds.includes(existing)) throw new Error('Unknown bank');
  let index = 1;
  while (`bank-${index}` in ledger.balances) index++;
  const id: BankId = existing ?? `bank-${index}`;
  return {
    ...ledger,
    banks: { ...ledger.banks, [id]: { ...bank, name } },
    balances: existing ? ledger.balances : { ...ledger.balances, [id]: opening },
  };
}

type StoredLedger = Pick<Ledger, 'dreams' | 'entries' | 'signature' | 'budget' | 'banks' | 'investments'> & { balances: Partial<Record<keyof typeof accounts, number>> & Record<CustomBankId, number>; loans?: Loan[] };

interface LegacyLedger {
  balance: number;
  entries: Entry[];
}

export const emptyLedger: Ledger = {
  balances: { city: 0, dbbl: 0, bkash: 0, wallet: 0, stored: 0 },
  entries: [],
  loans: [],
};

export function restoreLedger(stored: string | null): Ledger {
  if (stored === null) return emptyLedger;
  const data: StoredLedger | LegacyLedger = JSON.parse(stored);

  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Invalid ledger.');
  if ('balances' in data) {
    validateLedger(data);
    return { ...data, balances: { ...emptyLedger.balances, ...data.balances }, loans: data.loans ?? [] };
  }
  if (!Number.isSafeInteger(data.balance)) throw new Error('Invalid legacy balance.');
  const migrated = {
    balances: { ...emptyLedger.balances, wallet: data.balance },
    entries: data.entries,
    loans: [],
  };
  validateLedger(migrated);
  return migrated;
}

const taka = new Intl.NumberFormat('en-BD', { maximumFractionDigits: 2 });

export function formatAmount(paisa: number, formatter = taka) {
  return `${paisa < 0 ? '−' : ''}৳${formatter.format(Math.abs(paisa) / 100)}`;
}

export function normalizeDigits(input: string) {
  return input.replace(/[০-৯]/g, (digit) => String('০১২৩৪৫৬৭৮৯'.indexOf(digit)));
}

export function parseAmount(input: string) {
  const normalized = normalizeDigits(input.trim());
  if (!/^\d{1,9}(?:[.,]\d{1,2})?$/.test(normalized)) return null;

  const [taka, paisa = ''] = normalized.split(/[.,]/);
  return Number(taka) * 100 + Number(paisa.padEnd(2, '0'));
}

function emptyTotals(): Record<EntryKind, number> {
  return { income: 0, expense: 0, savings: 0, protected: 0 };
}

export function expenseAmount(entry: Ledger['entries'][number]) {
  if (entry.kind === 'transfer') return entry.fee;
  if (entry.kind === 'expense' || (entry.kind === 'adjustment' && entry.reason === 'expense')) {
    return Math.abs(entry.amount);
  }
  return 0;
}

function addToTotals(totals: Record<EntryKind, number>, entry: Ledger['entries'][number]) {
  if (entry.kind === 'income' || entry.kind === 'protected') totals[entry.kind] += Math.abs(entry.amount);
  else if (entry.kind === 'savings') totals.savings += entry.amount;
  else totals.expense += expenseAmount(entry);
}

export function summarize(entries: Ledger['entries'], now: Date) {
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const nextMonthStart = new Date(now.getFullYear(), now.getMonth() + 1, 1).getTime();
  const nextDayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();
  const today = emptyTotals();
  const month = emptyTotals();

  for (const entry of entries) {
    if (entry.timestamp >= monthStart && entry.timestamp < nextMonthStart) addToTotals(month, entry);
    if (entry.timestamp >= todayStart && entry.timestamp < nextDayStart) addToTotals(today, entry);
  }

  return { today, month };
}

export const spendingPeriods = ['Today', 'This week', 'This month', 'This year'] as const;
export type SpendingPeriod = (typeof spendingPeriods)[number];

export function spendingDateRange(now: Date, period: SpendingPeriod) {
  const year = now.getFullYear();
  const month = now.getMonth();
  const day = now.getDate();
  switch (period) {
    case 'Today':
      return { start: new Date(year, month, day), end: new Date(year, month, day + 1) };
    case 'This week': {
      const monday = day - (now.getDay() + 6) % 7;
      return { start: new Date(year, month, monday), end: new Date(year, month, monday + 7) };
    }
    case 'This month':
      return { start: new Date(year, month, 1), end: new Date(year, month + 1, 1) };
    case 'This year':
      return { start: new Date(year, 0, 1), end: new Date(year + 1, 0, 1) };
  }
}

export function summarizeSpending(entries: Ledger['entries'], now: Date, period: SpendingPeriod) {
  const { start, end } = spendingDateRange(now, period);
  const startTime = start.getTime();
  const endTime = end.getTime();
  const groups = new Map<string, { key: string; label: string; amount: number }>();
  let total = 0;
  let other = 0;

  for (const entry of entries) {
    if (!(entry.timestamp >= startTime && entry.timestamp < endTime)) continue;
    const amount = expenseAmount(entry);
    if (!Number.isFinite(amount) || amount <= 0) continue;
    total += amount;
    const label = entry.kind === 'transfer' ? 'Transfer fees' : entry.kind === 'adjustment' ? 'Missed Expense'
      : entry.note?.trim().replace(/\s+/g, ' ');
    if (!label) {
      other += amount;
      continue;
    }
    const key = label.toLowerCase();
    const group = groups.get(key);
    if (group) group.amount += amount;
    else groups.set(key, { key, label, amount });
  }

  const sorted = [...groups.values()].sort((a, b) => b.amount - a.amount);
  const sections = sorted.slice(0, 3);
  other += sorted.slice(3).reduce((sum, group) => sum + group.amount, 0);
  if (other > 0) sections.push({ key: '', label: 'Others', amount: other });

  const shares = sections.map(({ amount }) => amount / total * 100);
  const percentages = shares.map(Math.floor);
  const remaining = 100 - percentages.reduce((sum, percent) => sum + percent, 0);
  shares.map((share, index) => ({ index, fraction: share - percentages[index] }))
    .sort((a, b) => b.fraction - a.fraction)
    .slice(0, remaining)
    .forEach(({ index }) => { percentages[index] += 1; });

  return { start, end, total, sections: sections.map((section, index) => ({ ...section, percent: percentages[index] })) };
}

export function summarizeProtectedMoney(entries: Ledger['entries'], start: Date, end: Date) {
  const startTime = start.getTime();
  const endTime = end.getTime();
  const purposes = new Map<string, { label: string; amount: number }>();
  let total = 0;

  for (const entry of entries) {
    if (entry.kind !== 'protected' || entry.timestamp < startTime || entry.timestamp >= endTime) continue;

    const purpose = entry.note.trim().replace(/\s+/g, ' ');
    const key = purpose.toLowerCase();
    const amount = Math.abs(entry.amount);
    const previous = purposes.get(key);
    purposes.set(key, { label: previous?.label ?? purpose, amount: (previous?.amount ?? 0) + amount });
    total += amount;
  }

  return { total, purposes: [...purposes.values()].sort((a, b) => b.amount - a.amount) };
}

export function recordEntry(ledger: Ledger, entry: Entry): Ledger {
  const balances = { ...ledger.balances };
  if (entry.kind === 'expense' && entry.budgetCategoryId && !entry.categoryName) {
    const category = ledger.budget?.categories?.find((item) => item.id === entry.budgetCategoryId);
    if (category) entry = { ...entry, categoryName: category.name };
  }
  const unfunded = entry.kind === 'savings' && entry.amount > 0 &&
    (!entry.account || balances[entry.account] < entry.amount);
  if (entry.kind !== 'protected' && entry.account) {
    balances[entry.account] += entry.kind === 'income' ? entry.amount : -entry.amount;
  }
  return { ...ledger, balances, entries: [unfunded ? { ...entry, unfundedSavings: true } : entry, ...ledger.entries] };
}

export function recordTransfer(ledger: Ledger, transfer: Transfer): Ledger {
  const { from, to, amount, fee } = transfer;
  if (from === to) throw new Error('Choose two different accounts.');
  if (!Number.isSafeInteger(amount) || amount <= 0 || !Number.isSafeInteger(fee) || fee < 0) {
    throw new Error('Enter a valid transfer amount and fee.');
  }
  if (amount + fee > ledger.balances[from]) {
    throw new Error('The sending account needs enough balance for the amount and fee.');
  }

  return {
    ...ledger,
    balances: {
      ...ledger.balances,
      [from]: ledger.balances[from] - amount - fee,
      [to]: ledger.balances[to] + amount,
    },
    entries: [transfer, ...ledger.entries],
  };
}

export function updateAdjustmentReason(ledger: Ledger, adjustment: Adjustment, reason: AdjustmentReason): Ledger {
  if (!adjustmentReasons(adjustment.amount).includes(reason)) throw new Error('Choose a reason for this difference.');
  if (!ledger.entries.includes(adjustment)) throw new Error('This adjustment could not be found.');
  return {
    ...ledger,
    entries: ledger.entries.map((entry) => entry === adjustment ? { ...adjustment, reason } : entry),
  };
}

export function summarizeAdjustments(adjustments: Adjustment[]) {
  let lost = 0;
  let unmatchedShortage = 0;
  let unmatchedExtra = 0;
  let extraCash = 0;

  for (const entry of adjustments) {
    if (entry.reason === 'extra') extraCash += entry.amount;
    if (entry.reason === 'lost') lost -= entry.amount;
    if (entry.reason === 'unmatched' && entry.amount < 0) unmatchedShortage -= entry.amount;
    if (entry.reason === 'unmatched' && entry.amount > 0) unmatchedExtra += entry.amount;
  }
  return { lost, unmatchedShortage, unmatchedExtra, extraCash };
}

export function summarizeReport(entries: Ledger['entries'], start: Date, end: Date) {
  const startTime = start.getTime();
  const endTime = end.getTime();
  const withinPeriod = entries.filter(({ timestamp }) => timestamp >= startTime && timestamp < endTime);
  const adjustments = withinPeriod.filter((entry) => entry.kind === 'adjustment');
  const totals = emptyTotals();

  for (const entry of withinPeriod) addToTotals(totals, entry);

  return {
    totals,
    adjustments,
    balance: summarizeAdjustments(adjustments),
    fees: summarizeFees(withinPeriod),
  };
}

function summarizeFees(entries: Ledger['entries']) {
  const byAccount = { ...emptyLedger.balances };
  let total = 0;
  let count = 0;

  for (const entry of entries) {
    if (entry.kind !== 'transfer' || entry.fee === 0) continue;
    byAccount[entry.from] = (byAccount[entry.from] ?? 0) + entry.fee;
    total += entry.fee;
    count += 1;
  }

  return { total, count, byAccount };
}
