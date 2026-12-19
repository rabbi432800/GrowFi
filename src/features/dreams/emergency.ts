import type { Dream, Terms } from './model';

const emergencyName = /\bemergency[ -]*fund\b|জরুরি তহবিল|notreserve/i;

export function emergencyTarget(goal: Pick<Terms, 'category' | 'name' | 'target'>) {
  return emergencyName.test(goal.category) || emergencyName.test(goal.name) ? goal.target : 0;
}

// Preserve the previous target (zero for unrelated goals) when a goal is edited.
export function trackEmergencyEdit(previous: Dream, next: Dream, at: number) {
  const target = emergencyTarget(previous);
  if (target === emergencyTarget(next)) return next;
  return { ...next, reserveChanges: [...(previous.reserveChanges ?? []), { at, target }] };
}

export function emergencyFundAt(goals: Dream[], before: number) {
  let amount = 0;
  let target = 0;
  for (const goal of goals) {
    if (goal.created >= before) continue;
    const limit = goal.reserveChanges?.find(change => change.at >= before)?.target ?? emergencyTarget(goal);
    if (!limit) continue;
    if (goal.archived && (goal.history.at(-1)?.at ?? goal.created) < before) continue;
    let index = goal.history.length - 1;
    while (index >= 0 && goal.history[index].at >= before) index--;
    target += limit;
    amount += goal.history[index]?.balance ?? 0;
  }
  return target ? { amount, target } : null;
}
