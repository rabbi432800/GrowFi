import type { Account } from '../dashboard/ledger';

export type Obligation = { id: string; label: string; amount: number; due: string; paidOn?: string };
export type SavingsGoal = { id: string; name: string; target: number };
export type ReserveSnapshot = { date: string; amount: number };
export const standardPulseWeights = { savings: 30, budget: 25, ratio: 20, reserve: 15, obligations: 10 };
export type PulseMetric = keyof typeof standardPulseWeights;

export type SignaturePlan = {
  incomeDate: string;
  monthlyPayday: number;
  budgetEnd: string;
  excludedAccounts: Account[];
  emergencyReserve: number;
  reserveOutsideLiquid: boolean;
  monthlyBudget: number;
  monthlySavingsTarget: number;
  reserves: ReserveSnapshot[];
  obligations: Obligation[];
  goals: SavingsGoal[];
  milestones: number[];
  earned: number[];
  seenAchievements: number[];
  pulseWeights: Record<PulseMetric, number>;
};

export const standardMilestones = [10, 25, 45, 70, 90, 100];
export const defaultPlan: SignaturePlan = {
  incomeDate: '', monthlyPayday: 0, budgetEnd: '', excludedAccounts: [], emergencyReserve: 0, reserveOutsideLiquid: false,
  monthlyBudget: 0, monthlySavingsTarget: 0, reserves: [], obligations: [], goals: [],
  milestones: standardMilestones, earned: [], seenAchievements: [], pulseWeights: standardPulseWeights,
};

const dayMs = 86_400_000;

export function dateKey(date: Date) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

export function dayNumber(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? date.getTime() / dayMs : null;
}

export function validMilestones(values: number[]) {
  return values.length === 6 && values[5] === 100 && values.every((value, index) =>
    Number.isInteger(value) && value > (values[index - 1] ?? 0) && value <= 100);
}

export function validMoney(value: number) {
  return Number.isSafeInteger(value) && value >= 0;
}

export function validWeights(values: number[]) {
  return values.length === 5 && values.every((value) => Number.isInteger(value) && value > 0) &&
    values.reduce((sum, value) => sum + value, 0) === 100;
}

export function readPlan(plan?: SignaturePlan): SignaturePlan {
  if (!plan || typeof plan !== 'object') return defaultPlan;
  return {
    incomeDate: dayNumber(plan.incomeDate) === null ? '' : plan.incomeDate,
    monthlyPayday: Number.isInteger(plan.monthlyPayday) && plan.monthlyPayday >= 1 && plan.monthlyPayday <= 31 ? plan.monthlyPayday : 0,
    budgetEnd: dayNumber(plan.budgetEnd) === null ? '' : plan.budgetEnd,
    excludedAccounts: Array.isArray(plan.excludedAccounts) ? plan.excludedAccounts : [],
    emergencyReserve: validMoney(plan.emergencyReserve) ? plan.emergencyReserve : 0,
    reserveOutsideLiquid: plan.reserveOutsideLiquid === true,
    monthlyBudget: validMoney(plan.monthlyBudget) ? plan.monthlyBudget : 0,
    monthlySavingsTarget: validMoney(plan.monthlySavingsTarget) ? plan.monthlySavingsTarget : 0,
    reserves: Array.isArray(plan.reserves) ? plan.reserves.filter((item) =>
      item && dayNumber(item.date) !== null && validMoney(item.amount)) : [],
    obligations: Array.isArray(plan.obligations) ? plan.obligations.filter((item) => item &&
      typeof item.id === 'string' && typeof item.label === 'string' && validMoney(item.amount) &&
      item.amount > 0 && dayNumber(item.due) !== null &&
      (item.paidOn === undefined || dayNumber(item.paidOn) !== null)) : [],
    goals: Array.isArray(plan.goals) ? plan.goals.filter((item) => item &&
      typeof item.id === 'string' && typeof item.name === 'string' && validMoney(item.target) && item.target > 0) : [],
    milestones: Array.isArray(plan.milestones) && validMilestones(plan.milestones) ? plan.milestones : standardMilestones,
    earned: Array.isArray(plan.earned) ? [...new Set(plan.earned.filter((level) => Number.isInteger(level) && level >= 2 && level <= 7))] : [],
    seenAchievements: Array.isArray(plan.seenAchievements) ? [...new Set(plan.seenAchievements.filter((level) => Number.isInteger(level) && level >= 2 && level <= 7))] : [],
    pulseWeights: plan.pulseWeights && validWeights((Object.keys(standardPulseWeights) as PulseMetric[]).map((key) => plan.pulseWeights[key]))
      ? plan.pulseWeights : standardPulseWeights,
  };
}
