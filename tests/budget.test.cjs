const assert = require('node:assert/strict');
const test = require('node:test');
const { typescriptLoader } = require('./loadTypeScript.cjs');

const load = typescriptLoader();
const { emptyLedger, recordEntry, restoreLedger } = load('src/features/dashboard/ledger.ts');
const { pocketMoneyId, readBudget, summarizeBudget } = load('src/features/budget/budget.ts');

const now = new Date(2026, 0, 1, 12);
const plan = {
  categories: [{ id: 'housing', name: 'Housing', limit: 80_000 }],
  pocket: { Today: 2_000, 'This week': 5_000, 'This month': 20_000 },
};

function expense(amount, month, day, budgetCategoryId, note = '') {
  return { kind: 'expense', amount, timestamp: +new Date(2026, month, day), note, budgetCategoryId };
}

test('pocket limits track one expense across calendar periods without adding the daily and weekly limits to the monthly total', () => {
  const entries = [
    expense(500, 0, 1, pocketMoneyId),
    expense(1_000, -1, 29, pocketMoneyId),
    expense(2_000, -1, 28, pocketMoneyId),
    expense(15_000, 0, 1, 'housing'),
    expense(5_000, 0, 1, undefined, '  HOUSING  '),
    expense(1_000, 0, 1, null, 'Housing'),
    { kind: 'transfer', amount: 15_000, fee: 500, timestamp: +now },
  ];
  const summary = summarizeBudget(entries, plan, now);
  assert.deepEqual(summary.monthly, { limit: 100_000, spent: 22_000, remaining: 78_000, percent: 78 });
  assert.deepEqual(summary.pocket.map(({ spent, percent }) => [spent, percent]), [[500, 75], [1_500, 70], [500, 97]]);
  assert.deepEqual(summary.categories.map(({ spent, percent }) => [spent, percent]), [[20_000, 75]]);
});

test('saved limits and expense category IDs round-trip and remain useful after a category rename', () => {
  const ledger = recordEntry({ ...emptyLedger, budget: plan }, expense(2_500, 0, 1, pocketMoneyId));
  const restored = restoreLedger(JSON.stringify(ledger));
  assert.deepEqual(readBudget(restored.budget), plan);
  assert.equal(restored.entries[0].budgetCategoryId, pocketMoneyId);

  const renamed = { ...restored.budget, categories: [{ ...plan.categories[0], name: 'Rent' }] };
  const summary = summarizeBudget([...restored.entries, expense(10_000, 0, 1, 'housing')], renamed, now);
  assert.equal(summary.categories[0].name, 'Rent');
  assert.equal(summary.categories[0].spent, 10_000);
  assert.equal(summary.pocket[0].remaining, -500);
  assert.equal(summary.pocket[0].percent, 0);

  const legacy = restoreLedger('{"balance":500,"entries":[]}');
  const legacySummary = summarizeBudget(legacy.entries, readBudget(legacy.budget), now, 30_000);
  assert.equal(legacySummary.monthly.percent, 100);
  assert.equal(legacySummary.pocket[0].percent, null);
});
