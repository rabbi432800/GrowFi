import { periods, validate as validateInvestment } from '../investments/model';
import { dayNumber, validMoney, validMilestones, validWeights, standardPulseWeights } from '../signature/plan';
import type { Ledger } from './ledger';

const integer = Number.isSafeInteger;
const text = (value: unknown) => typeof value === 'string';
const optionalFlag = (value: unknown) => value === undefined || typeof value === 'boolean';
const name = (value: string) => text(value) && !!value.trim();
const date = (value: string) => text(value) && dayNumber(value) !== null;
const time = (value: number) => integer(value) && Number.isFinite(new Date(value).getTime());
const positive = (value: number) => validMoney(value) && value > 0;
const object = (value: unknown) => value !== null && typeof value === 'object' && !Array.isArray(value);

function requireValid(ok: unknown): asserts ok {
  if (!ok) throw new Error('Invalid financial records.');
}

function list<T>(rows: T[], valid: (row: T) => boolean) {
  requireValid(Array.isArray(rows) && rows.every(row => row != null && valid(row)));
}

function unique<T>(rows: T[], key: (row: T) => string | number) {
  requireValid(new Set(rows.map(key)).size === rows.length);
}

// Called before defaults, reconciliation or a write can hide malformed fields.
export function validateLedger(data: Omit<Ledger, 'balances' | 'loans'> & { balances: Partial<Ledger['balances']>; loans?: Ledger['loans'] }) {
  requireValid(object(data) && object(data.balances) && Object.keys(data.balances).length > 0);
  const accounts = new Set(['wallet', 'stored', 'city', 'dbbl', 'bkash']);
  if (data.banks !== undefined) {
    requireValid(object(data.banks));
    for (const [id, bank] of Object.entries(data.banks)) {
      requireValid(bank && name(bank.name) && (bank.logo === undefined || text(bank.logo)));
      requireValid(['city', 'dbbl', 'bkash'].includes(id) || /^bank-\d+$/.test(id));
      if (!accounts.has(id)) requireValid(integer(data.balances[id as keyof Ledger['balances']]));
      accounts.add(id);
    }
  }
  for (const [id, value] of Object.entries(data.balances)) requireValid(accounts.has(id) && integer(value));
  list(data.entries, entry => {
    if (!time(entry.timestamp) || !text(entry.note) || !integer(entry.amount)) return false;
    if (entry.kind === 'transfer') return accounts.has(entry.from) && accounts.has(entry.to) &&
      entry.from !== entry.to && positive(entry.amount) && validMoney(entry.fee);
    if (entry.account !== undefined && !accounts.has(entry.account)) return false;
    if (entry.kind === 'adjustment') return !!entry.account && ['lost', 'expense', 'extra', 'unmatched'].includes(entry.reason);
    if (entry.kind === 'investment') return !!entry.account;
    if (!optionalFlag(entry.unfundedSavings)) return false;
    if (entry.budgetCategoryId != null && !text(entry.budgetCategoryId)) return false;
    if (entry.categoryName !== undefined && !text(entry.categoryName)) return false;
    return ['income', 'expense', 'protected', 'savings'].includes(entry.kind) &&
      (entry.kind === 'savings' || entry.amount >= 0);
  });

  if (data.loans !== undefined) {
    list(data.loans, loan => {
      list(loan.payments, row => positive(row.amount) && date(row.date));
      return integer(loan.id) && name(loan.person) && date(loan.date) && positive(loan.amount) &&
        ['lent', 'borrowed'].includes(loan.direction) &&
        loan.payments.reduce((sum, row) => sum + row.amount, 0) <= loan.amount;
    });
    unique(data.loans, row => row.id);
  }

  if (data.budget !== undefined) {
    const budget = data.budget;
    requireValid(object(budget));
    list(budget.categories, item => name(item.id) && name(item.name) && validMoney(item.limit));
    unique(budget.categories, item => item.id);
    if (budget.pocket !== undefined) requireValid(object(budget.pocket) && Object.values(budget.pocket).every(validMoney));
  }

  if (data.signature !== undefined) {
    const plan = data.signature;
    requireValid(object(plan) && optionalFlag(plan.reserveOutsideLiquid));
    for (const value of [plan.incomeDate, plan.budgetEnd]) {
      requireValid(value === undefined || value === '' || date(value));
    }
    if (plan.monthlyPayday !== undefined) requireValid(validMoney(plan.monthlyPayday) && plan.monthlyPayday <= 31);
    for (const levels of [plan.earned, plan.seenAchievements]) {
      if (levels !== undefined) list(levels, level => integer(level) && level >= 2 && level <= 7);
    }
    for (const amount of [plan.monthlyBudget, plan.monthlySavingsTarget, plan.emergencyReserve]) {
      requireValid(amount === undefined || validMoney(amount));
    }
    if (plan.excludedAccounts !== undefined) list(plan.excludedAccounts, id => accounts.has(id));
    if (plan.goals !== undefined) list(plan.goals, g => name(g.id) && name(g.name) && positive(g.target));
    if (plan.obligations !== undefined) list(plan.obligations, bill => name(bill.id) && name(bill.label) &&
      positive(bill.amount) && date(bill.due) && (bill.paidOn === undefined || date(bill.paidOn)));
    if (plan.reserves !== undefined) list(plan.reserves, r => date(r.date) && validMoney(r.amount));
    if (plan.milestones !== undefined) requireValid(Array.isArray(plan.milestones) && validMilestones(plan.milestones));
    if (plan.pulseWeights !== undefined) requireValid(object(plan.pulseWeights) &&
      validWeights((Object.keys(standardPulseWeights) as (keyof typeof standardPulseWeights)[]).map(k => plan.pulseWeights[k])));
  }

  if (data.investments !== undefined) {
    list(data.investments, plan => {
      requireValid(['DPS', 'FDR'].includes(plan.kind) && ['Days', 'Months', 'Years'].includes(plan.unit) &&
        ['Simple', 'Compound'].includes(plan.method) && (plan.payout === 'At maturity' || Object.hasOwn(periods, plan.payout)));
      requireValid(time(plan.created) && time(plan.updated) && optionalFlag(plan.archived) &&
        (plan.end === undefined || ['Completed', 'Redeemed', 'Closed Early', 'Cancelled', 'Renewed'].includes(plan.end)));
      validateInvestment(plan);
      list(plan.documents, doc => name(doc.name) && name(doc.uri));
      list(plan.revisions, rev => time(rev.at) && name(rev.before.name));
      list(plan.events, event => {
        list(event.parts, part => validMoney(part.index) && validMoney(part.amount));
        if (event.reversed !== undefined) requireValid(time(event.reversed.at) && name(event.reversed.reason));
        return name(event.id) && name(event.action) && time(event.at) && date(event.date) && accounts.has(event.account) &&
          integer(event.cash) && integer(event.principal) && [event.tax, event.interest, event.fees].every(validMoney) &&
          text(event.ref) && text(event.note);
      });
      unique(plan.events, event => event.id);
      return name(plan.id) && name(plan.name) && name(plan.bank) && accounts.has(plan.source) && plan.events.length > 0;
    });
    unique(data.investments, i => i.id);
  }

  if (data.dreams !== undefined) {
    const shares = new Map<string, number>();
    list(data.dreams, g => {
      requireValid([g.archived, g.paused, g.confirmed, g.reminders].every(optionalFlag) &&
        text(g.description) && text(g.notes) && (g.cover === undefined || text(g.cover)));
      list(g.allocations, a => {
        const total = (shares.get(a.source) ?? 0) + a.bps;
        shares.set(a.source, total);
        return name(a.source) && (accounts.has(a.source) || a.source === 'bloom' || a.source.startsWith('plan:')) &&
          validMoney(a.fixed) && validMoney(a.funded) && validMoney(a.bps) && total <= 10000;
      });
      unique(g.allocations, a => a.source);
      list(g.milestones, m => time(m.at) && [0, 25, 50, 75, 100].includes(m.level));
      if (g.reserveChanges !== undefined) list(g.reserveChanges, r => time(r.at) && validMoney(r.target));
      let running = 0;
      list(g.history, row => {
        running += row.amount;
        return time(row.at) && integer(row.amount) && validMoney(row.balance) && row.balance === running &&
          text(row.note) && text(row.source) && text(row.ref);
      });
      return name(g.id) && name(g.name) && name(g.category) && positive(g.target) && validMoney(g.monthly) &&
        date(g.start) && (g.due === '' || (date(g.due) && g.due >= g.start)) && time(g.created) &&
        running === g.allocations.reduce((sum, a) => sum + a.funded, 0);
    });
    unique(data.dreams, g => g.id);
  }
}
