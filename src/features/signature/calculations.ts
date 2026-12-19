import { emergencyFundAt } from '../dreams/emergency';
import { accountList, summarizeReport } from '../dashboard/ledger';
import type { Ledger } from '../dashboard/ledger';
import { dateKey, dayNumber, readPlan, standardPulseWeights, validMoney } from './plan';
import type { PulseMetric, SignaturePlan } from './plan';

const clamp = (value: number) => Math.max(0, Math.min(100, value));

function isValidEntry(entry: Ledger['entries'][number]) {
  return Number.isSafeInteger(entry.amount) && Number.isFinite(entry.timestamp) &&
    (entry.kind !== 'transfer' || validMoney(entry.fee));
}

export function savingsNet(entries: Ledger['entries'], before = Infinity) {
  return entries.reduce((total, entry) =>
    entry.kind === 'savings' && !entry.unfundedSavings && Number.isSafeInteger(entry.amount) && entry.timestamp < before
      ? total + entry.amount : total, 0);
}

export function gardenProgress(ledger: Ledger, plan = readPlan(ledger.signature)) {
  const saved = Math.max(0, savingsNet(ledger.entries));
  const target = plan.goals.reduce((total, goal) => total + goal.target, 0);
  const thresholds = target > 0 ? plan.milestones.map((percent) => Math.ceil(target * percent / 100)) : [];
  const reached = thresholds.filter((amount) => saved >= amount).length;
  const previous = thresholds[reached - 1] ?? 0;
  const next = thresholds[reached] ?? null;
  const percent = next === null ? (target > 0 ? 100 : 0) : Math.floor(clamp((saved - previous) * 100 / (next - previous)));
  const level = reached + 1;
  const earnedLevel = Math.max(level, ...plan.earned);
  return { saved, target, thresholds, level, earnedLevel, next, percent, remaining: next === null ? 0 : next - saved };
}

export function awardMilestones(ledger: Ledger): Ledger {
  if (!ledger.signature) return ledger;
  const plan = readPlan(ledger.signature);
  const { level } = gardenProgress(ledger, plan);
  const unlocked = Array.from({ length: level - 1 }, (_, index) => index + 2);
  if (unlocked.every((stage) => plan.earned.includes(stage))) return ledger;
  return { ...ledger, signature: { ...plan, earned: [...new Set([...plan.earned, ...unlocked])].sort((a, b) => a - b) } };
}

export function calculateSafeSpend(ledger: Ledger, now: Date, plan = readPlan(ledger.signature)) {
  const today = dateKey(now);
  const payday = (month: number) => dateKey(new Date(now.getFullYear(), month,
    Math.min(plan.monthlyPayday, new Date(now.getFullYear(), month + 1, 0).getDate())));
  const thisPayday = plan.monthlyPayday ? payday(now.getMonth()) : '';
  const monthlyIncome = thisPayday && (thisPayday >= today ? thisPayday : payday(now.getMonth() + 1));
  const income = plan.incomeDate >= today ? plan.incomeDate : monthlyIncome;
  const end = income || (plan.budgetEnd >= today ? plan.budgetEnd : '');
  const days = end ? Math.max(1, dayNumber(end)! - dayNumber(today)!) : null;
  const eligible = accountList(ledger.banks).accountIds.filter((id) => !plan.excludedAccounts.includes(id));
  const balancesKnown = eligible.every((id) => Number.isSafeInteger(ledger.balances[id]));
  const liquid = balancesKnown ? eligible.reduce((total, id) => total + ledger.balances[id], 0) : null;
  const bills = plan.obligations.filter((bill) => (!bill.paidOn || bill.paidOn > today) && bill.due <= (end || today));
  const billTotal = bills.reduce((total, bill) => total + bill.amount, 0);
  const { target, saved } = gardenProgress(ledger, plan);
  const commitments = Math.max(0, target - saved);
  const reserve = plan.reserveOutsideLiquid ? 0 : plan.emergencyReserve;
  const available = liquid === null ? null : liquid - billTotal - commitments - reserve;
  const daily = days === null || available === null ? null : Math.max(0, Math.floor(available / days));
  const previousWeek = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7);
  const averageSpent = summarizeReport(ledger.entries.filter(isValidEntry), previousWeek, new Date(now.getFullYear(), now.getMonth(), now.getDate())).totals.expense / 7;
  const status = available !== null && available < 0 ? 'negative' : daily !== null && (daily === 0 || daily < averageSpent) ? 'low' : 'positive';
  return { liquid, bills, billTotal, commitments, reserve, available, daily, days, income, end, status } as const;
}

export function spendingHistory(ledger: Ledger, now: Date) {
  const entries = ledger.entries.filter(isValidEntry);
  const days = Array.from({ length: 7 }, (_, index) =>
    new Date(now.getFullYear(), now.getMonth(), now.getDate() - (6 - index)));
  return days.map((date) => ({
    date,
    total: summarizeReport(entries, date, new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1)).totals.expense,
  }));
}

function periodScore(ledger: Ledger, plan: SignaturePlan, start: Date, end: Date) {
  const before = end.getTime();
  const entries = ledger.entries.filter((entry) => isValidEntry(entry) && entry.timestamp >= start.getTime() && entry.timestamp < before);
  const { totals } = summarizeReport(entries, start, end);
  const savingsEntries = entries.filter((entry) => entry.kind === 'savings' && !entry.unfundedSavings && validMoney(entry.amount) && entry.amount > 0);
  const spendEntries = entries.some((entry) => entry.kind === 'expense' ||
    (entry.kind === 'transfer' && entry.fee > 0) || (entry.kind === 'adjustment' && entry.reason === 'expense'));
  const completedDays = (dayNumber(dateKey(end)) ?? 0) - (dayNumber(dateKey(start)) ?? 0);
  const fullDays = new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate();
  const fraction = Math.min(1, Math.max(1, completedDays) / fullDays);
  const weeks = Math.ceil(Math.max(1, completedDays) / 7);
  const savingWeeks = new Set(savingsEntries.map((entry) => {
    const day = dayNumber(dateKey(new Date(entry.timestamp)))!;
    return Math.floor((day - dayNumber(dateKey(start))!) / 7);
  })).size;
  const emergencyFund = emergencyFundAt(ledger.dreams ?? [], before);
  const lastReserve = plan.reserves.filter((snapshot) => snapshot.date < dateKey(end))
    .reduce<(typeof plan.reserves)[number] | undefined>((latest, item) => !latest || latest.date <= item.date ? item : latest, undefined);
  const reserveAmount = emergencyFund?.amount ?? lastReserve?.amount;
  const reserveTarget = emergencyFund?.target ?? plan.emergencyReserve;
  const due = plan.obligations.filter((bill) => bill.due >= dateKey(start) && bill.due < dateKey(end));
  const scores: Record<PulseMetric, number | null> = {
    savings: plan.monthlySavingsTarget > 0 && (totals.income > 0 || savingsEntries.length > 0)
      ? Math.round(clamp(Math.min(
        100 * Math.max(0, savingsNet(entries)) / (plan.monthlySavingsTarget * fraction),
        100 * savingWeeks / weeks,
      ))) : null,
    budget: plan.monthlyBudget > 0 && spendEntries
      ? Math.round(clamp(100 - 100 * Math.max(0, totals.expense / (plan.monthlyBudget * fraction) - 1))) : null,
    ratio: totals.income > 0 && spendEntries ? Math.round(clamp(100 * (1 - totals.expense / totals.income))) : null,
    reserve: reserveTarget > 0 && reserveAmount !== undefined
      ? Math.round(clamp(100 * reserveAmount / reserveTarget)) : null,
    obligations: due.length > 0
      ? Math.round(100 * due.filter((bill) => bill.paidOn && bill.paidOn <= bill.due).length / due.length) : null,
  };
  return { start, scores, emergencyFund, ...weightedScore(scores, plan.pulseWeights) };
}

export function weightedScore(scores: Record<PulseMetric, number | null>, weights = standardPulseWeights, comparable?: PulseMetric[]) {
  const available = (Object.keys(standardPulseWeights) as PulseMetric[]).filter((metric) =>
    scores[metric] !== null && (!comparable || comparable.includes(metric)));
  const coverage = available.reduce((sum, metric) => sum + weights[metric], 0);
  const score = available.length < 2 || coverage < 40 ? null : Math.round(available.reduce((sum, metric) =>
    sum + scores[metric]! * weights[metric], 0) / coverage);
  return { score, coverage, available };
}

export function calculatePulse(ledger: Ledger, now: Date, plan = readPlan(ledger.signature)) {
  const year = now.getFullYear();
  const month = now.getMonth();
  const start = new Date(year, month, 1);
  const priorStart = new Date(year, month - 1, 1);
  const comparableDays = Math.min(now.getDate(), new Date(year, month, 0).getDate());
  const end = new Date(year, month, now.getDate() + 1);
  const current = periodScore(ledger, plan, start, end);
  const comparableCurrent = periodScore(ledger, plan, start, new Date(year, month, comparableDays + 1));
  const previous = periodScore(ledger, plan, priorStart, new Date(year, month - 1, comparableDays + 1));
  const common = comparableCurrent.available.filter((metric) => previous.available.includes(metric));
  const comparableScore = weightedScore(comparableCurrent.scores, plan.pulseWeights, common).score;
  const previousScore = weightedScore(previous.scores, plan.pulseWeights, common).score;
  const change = comparableScore === null || previousScore === null ? null : comparableScore - previousScore;
  const history = Array.from({ length: 5 }, (_, index) =>
    periodScore(ledger, plan, new Date(year, month - 5 + index, 1), new Date(year, month - 4 + index, 1)));
  return { ...current, change, history: [...history, current] };
}

export function scoreBand(score: number) {
  return score < 40 ? 'attention' : score < 60 ? 'improving' : score < 80 ? 'stable' : 'healthy';
}
