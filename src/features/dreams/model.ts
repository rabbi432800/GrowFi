import { isMessage, locales, translate, type Language } from '../i18n/messages';
import { accountList, type Ledger } from '../dashboard/ledger';
import { check, day, month, plusDays, principal } from '../investments/model';
import { savingsNet } from '../signature/calculations';
import { dateKey } from '../signature/plan';
import { trackEmergencyEdit } from './emergency';

export const icons = ['star', 'home', 'book-open', 'briefcase', 'map', 'truck', 'monitor', 'heart', 'shield', 'globe'] as const;
export const priorities = ['High', 'Normal', 'Low'] as const;
export const categories = ['Education', 'Career', 'Travel', 'Immigration', 'Dream House', 'Vehicle', 'Technology',
  'Business', 'Marriage', 'Emergency Fund', 'Personal Dream', 'Others'];
export const stages = [0, 25, 50, 75, 100];
export const statuses = ['All', 'Active', 'Completed', 'Paused', 'Archived'] as const;
export type Terms = {
  name: string; category: string; description: string; notes: string; icon: typeof icons[number]; cover?: string;
  start: string; due: string; target: number; monthly: number; priority: typeof priorities[number]; reminders: boolean;
};
export type Allocation = { source: string; fixed: number; bps: number; funded: number };
type Operation = 'Contribution' | 'Withdrawal' | 'Adjustment' | 'Linked balance' | 'Archive' | 'Completion';
type RecordLine = { at: number; amount: number; balance: number; type: Operation; source: string; ref: string; note: string };
export type Dream = Terms & {
  id: string; created: number; paused: boolean; archived: boolean; confirmed: boolean;
  reserveChanges?: { at: number; target: number }[];
  allocations: Allocation[]; history: RecordLine[]; milestones: { level: number; at: number }[];
};
export type Source = { id: string; name: string; amount: number; locked: boolean };
export function sources(ledger: Ledger): Source[] {
  const { accounts, accountIds } = accountList(ledger.banks);
  return [
    ...accountIds.map(id => ({ id, name: accounts[id].name, amount: Math.max(0, ledger.balances[id] ?? 0), locked: false })),
    { id: 'bloom', name: 'Bloom', amount: Math.max(0, savingsNet(ledger.entries)), locked: false },
    ...(ledger.investments ?? []).filter(i => !i.end && !i.archived).map(i => ({
      id: 'plan:' + i.id, name: i.kind + ' · ' + i.name, amount: Math.max(0, principal(i)), locked: true,
    })),
  ];
}
export const balance = (goal: Dream) => goal.allocations.reduce((sum, item) => sum + item.funded, 0);
export const status = (goal: Dream) => goal.archived ? 'Archived' : balance(goal) >= goal.target ? 'Completed'
  : goal.paused ? 'Paused' : 'Active';
export function overview(goals: Dream[]) {
  const live = goals.filter(g => !g.archived);
  const target = live.reduce((sum, g) => sum + g.target, 0);
  const capped = live.reduce((sum, g) => sum + Math.min(g.target, balance(g)), 0);
  return { count: goals.length, active: live.filter(g => status(g) === 'Active').length,
    completed: live.filter(g => status(g) === 'Completed').length, target,
    allocated: live.reduce((sum, g) => sum + balance(g), 0), remaining: target - capped,
    ratio: target ? capped / target : 0 };
}

// Percentages reserve a share of the current source. Fixed earmarks use only
// the remainder, in creation order. No allocation posts an account transaction.
function share(amount: number, bps: number) {
  return Math.floor(amount / 10000) * bps + Math.floor((amount % 10000) * bps / 10000);
}
function reservations(goals: Dream[], source: Source) {
  let bps = 0, fixed = 0, linked = 0;
  for (const g of goals) {
    if (g.archived) continue;
    const a = g.allocations.find(row => row.source === source.id);
    if (!a) continue;
    bps += a.bps;
    fixed += a.fixed;
    linked += share(source.amount, a.bps);
  }
  return { bps, fixed, linked, free: Math.max(0, source.amount - linked - fixed) };
}
export const available = (ledger: Ledger, source: Source) => reservations(ledger.dreams ?? [], source).free;

type Change = { goal: string; type: Operation; note: string; ref?: string };
export function reconcile(ledger: Ledger, at = Date.now(), change?: Change): Ledger {
  if (!ledger.dreams?.length) return ledger;
  const existing = ledger.dreams;
  const pool = new Map(sources(ledger).map(s => [s.id, { ...s, left: s.amount - reservations(existing, s).linked }]));
  let changed = false;
  const dreams = existing.map(g => {
    const action = change?.goal === g.id ? change : undefined;
    let running = balance(g);
    const history = [...g.history];
    const allocations = g.allocations.map(a => {
      const source = pool.get(a.source);
      const fixed = source && !g.archived ? Math.min(source.left, a.fixed) : 0;
      if (source) source.left -= fixed;
      const funded = source && !g.archived ? fixed + share(source.amount, a.bps) : 0;
      const amount = funded - a.funded;
      if (amount) {
        running += amount;
        const closed = !source && ledger.investments?.find(i => 'plan:' + i.id === a.source);
        const name = source?.name ?? (closed ? closed.kind + ' · ' + closed.name : a.source);
        history.push({ at, amount, balance: running, source: name,
          type: action?.type ?? 'Linked balance', note: action?.note ?? '',
          ref: action?.ref || g.id + '-' + (history.length + 1) });
      }
      return { ...a, funded };
    }).filter(a => !g.archived && (a.fixed || a.bps));
    if (action && history.length === g.history.length && (action.type === 'Completion' || action.type === 'Archive' || action.type === 'Adjustment')) {
      history.push({ at, amount: 0, balance: running, source: '—', type: action.type,
        ref: g.id + '-' + (history.length + 1), note: action.note });
    }
    const unlocked = stages.filter(level => !g.archived && running * 100 >= g.target * level &&
      !g.milestones.some(m => m.level === level));
    if (!action && !unlocked.length && history.length === g.history.length) return g;
    changed = true;
    return { ...g, history, allocations, confirmed: g.confirmed && running >= g.target,
      milestones: [...g.milestones, ...unlocked.map(level => ({ level, at }))] };
  });
  return changed ? { ...ledger, dreams } : ledger;
}

function commit(ledger: Ledger, goal: Dream, change: Omit<Change, 'goal'>, at: number) {
  const before = ledger.dreams ?? [];
  const dreams = before.some(g => g.id === goal.id) ? before.map(g => g.id === goal.id ? goal : g) : [...before, goal];
  for (const source of sources(ledger)) {
    const old = reservations(before, source);
    const next = reservations(dreams, source);
    check(next.bps <= 10000 && next.fixed + next.linked <= Math.max(source.amount, old.fixed + old.linked),
      'Not enough unallocated funds in this source.');
  }
  return reconcile({ ...ledger, dreams }, at, { ...change, goal: goal.id });
}

export function saveDream(ledger: Ledger, terms: Terms, links: { source: string; bps: number }[],
  initial: { source: string; amount: number } | null, id?: string, at = Date.now()) {
  const old = ledger.dreams?.find(g => g.id === id);
  check(!id || (old && !old.archived && !initial), 'This goal cannot be edited.');
  check(terms.name.trim() && terms.category.trim(), 'Enter a dream name and category.');
  check(Number.isSafeInteger(terms.target) && terms.target > 0 && Number.isSafeInteger(terms.monthly) && terms.monthly >= 0,
    'Check the target and monthly amounts.');
  check(day(terms.start) <= day(dateKey(new Date(at))), 'Start date cannot be in the future.');
  check(!terms.due || day(terms.due) >= day(terms.start), 'Target date cannot precede the start date.');
  const pool = sources(ledger);
  const allocations = (old?.allocations ?? []).map(a => ({ ...a, bps: 0 }));
  const seen = new Set<string>();
  for (const link of links) {
    check(!seen.has(link.source) && pool.some(s => s.id === link.source) && Number.isInteger(link.bps)
      && link.bps > 0 && link.bps <= 10000, 'Choose each source once and enter a percentage up to 100.');
    seen.add(link.source);
    const row = allocations.find(a => a.source === link.source);
    if (row) row.bps = link.bps;
    else allocations.push({ ...link, fixed: 0, funded: 0 });
  }
  if (initial) {
    check(Number.isSafeInteger(initial.amount) && initial.amount > 0 && pool.some(s => s.id === initial.source && !s.locked),
      'Choose an available source for the initial savings.');
    const row = allocations.find(a => a.source === initial.source);
    if (row) row.fixed = initial.amount;
    else allocations.push({ source: initial.source, fixed: initial.amount, bps: 0, funded: 0 });
  }
  const goal: Dream = {
    id: old?.id ?? 'dream-' + at + '-' + (ledger.dreams?.length ?? 0), created: at, paused: false,
    archived: false, confirmed: false, history: [], milestones: [], ...old, ...terms,
    name: terms.name.trim(), category: terms.category.trim(), allocations,
  };
  return commit(ledger, old ? trackEmergencyEdit(old, goal, at) : goal, { type: old ? 'Adjustment' : 'Contribution', note: old ? 'Goal updated' : 'Initial allocation' }, at);
}

export function allocate(ledger: Ledger, id: string, source: string, amount: number, note = '', ref = '', at = Date.now()) {
  const goal = ledger.dreams?.find(g => g.id === id);
  check(goal && !goal.archived && !goal.paused, 'Select an active goal.');
  check(Number.isSafeInteger(amount) && amount !== 0, 'Enter a positive amount.');
  ref = ref.trim();
  check(!ref || !goal.history.some(h => h.ref === ref), 'This reference has already been used.');
  const s = sources(ledger).find(item => item.id === source);
  check(s && !s.locked, 'Choose an available account.');
  const allocations = goal.allocations.map(a => ({ ...a }));
  let row = allocations.find(a => a.source === source);
  if (!row) {
    row = { source, fixed: 0, funded: 0, bps: 0 };
    allocations.push(row);
  }
  if (amount < 0) {
    check(-amount <= row.funded, 'Withdrawal exceeds allocated savings.');
    // Releasing part of a live share freezes the remainder as a fixed reservation.
    if (row.bps || row.funded < row.fixed) {
      row.bps = 0;
      row.fixed = row.funded + amount;
    } else row.fixed += amount;
  } else row.fixed += amount;
  const updated = commit(ledger, { ...goal, allocations }, {
    type: amount > 0 ? 'Contribution' : 'Withdrawal', note, ref: ref.trim(),
  }, at);
  // Converting a live share to fixed funds can give older reservations priority.
  const after = updated.dreams?.find(g => g.id === id);
  check(after && balance(after) === balance(goal) + amount,
    'Another goal needs these funds. Reduce its allocation before making a partial withdrawal.');
  return updated;
}

export function changeStatus(ledger: Ledger, id: string, action: 'Pause' | 'Resume' | 'Complete' | 'Archive', at = Date.now()) {
  const goal = ledger.dreams?.find(g => g.id === id);
  check(goal && !goal.archived, 'This goal cannot be edited.');
  check(action !== 'Complete' || balance(goal) >= goal.target, 'Reach the target before marking this dream complete.');
  const next = { ...goal, paused: action === 'Pause' || (goal.paused && action !== 'Resume' && action !== 'Complete'),
    archived: action === 'Archive', confirmed: action === 'Complete' || goal.confirmed };
  return commit(ledger, next, { type: action === 'Complete' ? 'Completion' : action === 'Archive' ? 'Archive' : 'Adjustment', note: action }, at);
}

function periodsBetween(start: string, end: string) {
  const count = (Number(end.slice(0, 4)) - Number(start.slice(0, 4))) * 12 + Number(end.slice(5, 7)) - Number(start.slice(5, 7));
  return Math.max(0, count + (month(start, count) < end ? 1 : 0));
}
export function planning(g: Dream, today: string) {
  const saved = balance(g);
  const remaining = Math.max(0, g.target - saved);
  const days = g.due ? day(g.due) - day(today) : null;
  const periods = days === null || days < 0 ? 0 : Math.max(1, periodsBetween(today, g.due));
  const months = g.monthly ? Math.ceil(remaining / g.monthly) : 0;
  const horizon = (9999 - Number(today.slice(0, 4))) * 12 + 12 - Number(today.slice(5, 7));
  let eta: string | null = null;
  if (!remaining) {
    let funded = g.history.length - 1;
    while (funded > 0 && g.history[funded - 1].balance >= g.target) funded--;
    eta = dateKey(new Date(g.history[funded]?.at ?? g.created));
  } else if (months && months <= horizon && !g.paused && !g.archived) {
    eta = month(today, months);
  }
  const planned = trajectory(g, today);
  const pace = !remaining ? 'Completed' : days !== null && days < 0 ? 'Overdue'
    : !g.monthly && !g.due ? 'No schedule' : saved > planned ? 'Ahead of schedule'
    : saved < planned ? 'Behind schedule' : 'On track';
  return { saved, remaining, ratio: saved / g.target, extra: Math.max(0, saved - g.target),
    days, required: !remaining ? 0 : periods ? Math.ceil(remaining / periods) : null, eta, pace };
}
export function trajectory(g: Dream, date: string) {
  if (date < g.start) return 0;
  const elapsed = day(date) - day(g.start);
  if (g.due) {
    if (date >= g.due) return g.target;
    return Math.round(g.target * elapsed / (day(g.due) - day(g.start)));
  }
  return Math.min(g.target, Math.round(g.monthly * elapsed / 30.4375));
}

export function dreamReminders(goals: Dream[], now: number, language: Language = 'en') {
  const rows: { id: string; at: number; body: string }[] = [];
  const today = dateKey(new Date(now));
  for (const g of goals) {
    if (!g.reminders || g.archived || g.paused) continue;
    const add = (key: string, at: number, body: string) => {
      if (at > now) rows.push({ id: 'growfi-dream:' + g.id + ':' + key, at, body: g.name + ' · ' + (isMessage(body) ? translate(language, body) : body) });
    };
    const m = g.milestones.at(-1);
    if (m?.level && balance(g) * 100 >= g.target * m.level) {
      add('stage:' + m.level, m.at + 5000, m.level === 100 ? 'Dream achieved!' : translate(language, '{level}% milestone reached', { level: m.level.toLocaleString(locales[language]) }));
    }
    if (status(g) === 'Completed') continue;
    const morning = (date: string) => new Date(date + 'T09:00:00').getTime();
    if (g.due) {
      if (g.due > today) add('upcoming', morning(plusDays(g.due, -7)), 'Target date in one week');
      add('deadline', morning(g.due), 'Target date today');
    }
    if (!g.monthly) continue;
    // Credit a payment on the grace day to the previous shortfall first.
    // Only the excess belongs to the new month.
    const payments = new Map<number, number>();
    for (const h of g.history) {
      const date = dateKey(new Date(h.at));
      if (date <= g.start || date > today || h.at > now || !h.amount) continue;
      const period = periodsBetween(g.start, date);
      let amount = h.amount;
      if (period > 1 && amount > 0 && date === plusDays(month(g.start, period - 1), 1)) {
        const previous = payments.get(period - 1) ?? 0;
        const late = Math.min(amount, Math.max(0, g.monthly - previous));
        payments.set(period - 1, previous + late);
        amount -= late;
      }
      payments.set(period, (payments.get(period) ?? 0) + amount);
    }
    const index = periodsBetween(g.start, today);
    for (let n = Math.max(1, index - 1); n <= index + 6; n++) {
      const due = month(g.start, n);
      if (g.due && due > g.due) break;
      if ((payments.get(n) ?? 0) >= g.monthly) continue;
      add('due:' + due, morning(due), 'Monthly savings due');
      add('missed:' + due, morning(plusDays(due, 1)), 'Monthly savings still due');
    }
  }
  return rows;
}
