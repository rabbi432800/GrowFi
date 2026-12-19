import type { Ledger } from '../dashboard/ledger';
import { dateKey } from '../signature/plan';
import { trackEmergencyEdit } from '../dreams/emergency';
import { reconcile, saveDream } from '../dreams/model';
import { openInvestment } from './book';
import { maturity } from './model';
import type { Terms } from './model';

// Reuse the normal historical import path, never synthetic cash transactions.
export function importDeposits2026(ledger: Ledger, deposits: Terms[]) {
  let next = ledger;
  for (const terms of deposits) {
    const exists = next.investments?.some(i => matchesDeposit(i, terms));
    if (exists) continue;
    next = openInvestment(next, { ...terms, maturity: maturity(terms) }, true, terms.kind === 'DPS' ? 12 : 0);
  }
  return next;
}

function matchesDeposit(i: Terms, terms: Terms) {
  return i.kind === terms.kind && (
      (i.opened === terms.opened && i.amount === terms.amount &&
        (i.source === terms.source || i.bank.trim().toLowerCase() === terms.bank.toLowerCase())) ||
      (i.bank.trim().toLowerCase() === terms.bank.toLowerCase() && i.name.trim().toLowerCase() === terms.name.toLowerCase())
    );
}

function goalPattern(kind: Terms['kind']) {
  return kind === 'FDR' ? /\b(germany|deutschland)\b|জার্মানি/i
    : /\bemergency[ -]*fund\b|জরুরি তহবিল|notreserve/i;
}

export function addPersonalGoals(ledger: Ledger, targets: { germany: number; emergency: number }, at = Date.now()) {
  let next = ledger;
  const goals = [
    { kind: 'FDR', name: 'Germany 🇩🇪', icon: 'globe', category: 'Travel', target: targets.germany },
    { kind: 'DPS', name: 'Emergency Fund', icon: 'shield', category: 'Emergency Fund', target: targets.emergency },
  ] as const;
  for (const { kind, ...goal } of goals) {
    const matches = next.dreams?.filter(g => !g.archived && goalPattern(kind).test(g.name)) ?? [];
    if (matches.length > 1) continue;
    const existing = matches[0];
    if (existing) {
      if (existing.target !== goal.target) {
        const dreams = next.dreams?.map(g => g === existing ? trackEmergencyEdit(g, { ...g, target: goal.target }, at) : g);
        next = reconcile({ ...next, dreams }, at, {
          goal: existing.id, type: 'Adjustment', note: 'Goal updated',
        });
      }
      continue;
    }
    next = saveDream(next, {
      ...goal, description: '', notes: '', start: dateKey(new Date(at)), due: '',
      monthly: 0, priority: 'Normal', reminders: false,
    }, [], null, undefined, at);
  }
  return next;
}

// Run separately from the original import so existing installations get the links too.
export function linkDepositGoals(ledger: Ledger, deposits: Terms[], done: string[], at = Date.now()) {
  let next = ledger;
  const linked = [...done];
  for (const terms of deposits) {
    if (done.includes(terms.kind)) continue;
    const plans = next.investments?.filter(i => !i.end && !i.archived && matchesDeposit(i, terms));
    if (plans?.length !== 1) continue;
    const dreams = next.dreams ?? [];
    const pattern = goalPattern(terms.kind);
    const targets = dreams.filter(g => !g.archived && pattern.test(g.name));
    if (targets.length !== 1) continue;
    const goal = targets[0];
    const source = 'plan:' + plans[0].id;
    const bps = 10000 - dreams.reduce((sum, g) => g.archived ? sum :
      sum + (g.allocations.find(a => a.source === source)?.bps ?? 0), 0);
    if (bps > 0) {
      const allocations = goal.allocations.filter(a => a.source !== source);
      const existing = goal.allocations.find(a => a.source === source);
      allocations.push({ source, fixed: 0, funded: existing?.funded ?? 0, bps: bps + (existing?.bps ?? 0) });
      next = reconcile({ ...next, dreams: dreams.map(g => g === goal ? { ...g, allocations } : g) }, at);
    }
    linked.push(terms.kind);
  }
  return { ledger: next, linked };
}
