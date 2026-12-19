import { expenseAmount, spendingDateRange } from '../dashboard/ledger';
import type { Ledger } from '../dashboard/ledger';
import { validMoney } from '../signature/plan';

export const pocketPeriods = ['Today', 'This week', 'This month'] as const;
type PocketPeriod = (typeof pocketPeriods)[number];

export const pocketMoneyId = 'pocket-money';

export type BudgetCategory = { id: string; name: string; limit: number };
export type BudgetPlan = { defaultsApplied?: boolean; useLegacyLimit?: boolean; categories: BudgetCategory[]; pocket: Record<PocketPeriod, number> };

export function budgetNameKey(name: string) {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function readBudget(plan?: BudgetPlan): BudgetPlan {
  const ids = new Set([pocketMoneyId]);
  const names = new Set<string>();
  const categories = Array.isArray(plan?.categories) ? plan.categories.filter((item) => {
    if (!item || typeof item.id !== 'string' || !item.id || ids.has(item.id) ||
      typeof item.name !== 'string' || !validMoney(item.limit)) return false;
    const name = budgetNameKey(item.name);
    if (!name || names.has(name)) return false;
    ids.add(item.id);
    names.add(name);
    return true;
  }) : [];
  const pocket = {
    Today: plan?.pocket?.Today ?? 0,
    'This week': plan?.pocket?.['This week'] ?? 0,
    'This month': plan?.pocket?.['This month'] ?? 0,
  };
  for (const period of pocketPeriods) {
    if (!validMoney(pocket[period])) pocket[period] = 0;
  }
  return {
    categories, pocket,
    ...(plan?.defaultsApplied ? { defaultsApplied: true } : {}),
    ...(plan?.useLegacyLimit ? { useLegacyLimit: true } : {}),
  };
}

export function plannedMonthlyBudget(plan: BudgetPlan) {
  return plan.categories.reduce((total, item) => total + item.limit, plan.pocket['This month']);
}

export function budgetBalance(limit: number, spent: number) {
  const remaining = limit - spent;
  const percent = limit > 0 ? Math.floor(Math.max(0, remaining) * 100 / limit) : null;
  return { limit, spent, remaining, percent };
}

export function summarizeBudget(entries: Ledger['entries'], plan: BudgetPlan, now: Date, legacyMonthlyLimit = 0) {
  const ranges = pocketPeriods.map((period) => {
    const { start, end } = spendingDateRange(now, period);
    return { period, start: +start, end: +end, pocketSpent: 0 };
  });
  const month = ranges[2];
  const categoryIdsByName = new Map(plan.categories.map(({ name, id }) => [budgetNameKey(name), id]));
  const categorySpending = new Map<string, number>();
  let monthlySpent = 0;

  for (const entry of entries) {
    const amount = expenseAmount(entry);
    if (!Number.isFinite(amount) || amount <= 0) continue;
    const inMonth = entry.timestamp >= month.start && entry.timestamp < month.end;
    if (inMonth) monthlySpent += amount;
    if (entry.kind !== 'expense') continue;

    const categoryId = entry.budgetCategoryId === undefined
      ? categoryIdsByName.get(budgetNameKey(entry.note ?? '')) : entry.budgetCategoryId;
    if (categoryId === pocketMoneyId) {
      for (const range of ranges) {
        if (entry.timestamp >= range.start && entry.timestamp < range.end) range.pocketSpent += amount;
      }
    } else if (categoryId && inMonth) {
      categorySpending.set(categoryId, (categorySpending.get(categoryId) ?? 0) + amount);
    }
  }

  return {
    monthly: budgetBalance(plannedMonthlyBudget(plan) || legacyMonthlyLimit, monthlySpent),
    categories: plan.categories.map((category) => ({
      ...category, ...budgetBalance(category.limit, categorySpending.get(category.id) ?? 0),
    })),
    pocket: ranges.map(({ period, pocketSpent }) => ({ period, ...budgetBalance(plan.pocket[period], pocketSpent) })),
  };
}
