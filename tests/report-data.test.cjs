const assert = require('node:assert/strict');
const test = require('node:test');
const load = require('./loadTypeScript.cjs').typescriptLoader();
const { financialReport, reportEntries, windows, distribution, reportCsv } = load('src/features/dashboard/reportData.ts');
const now = new Date(2024, 1, 29, 12);
const ranges = windows(now, 'Daily', 0);
const entry = (kind, amount, fields = {}) => ({ kind, amount, timestamp: +now, ...fields });
const calculate = (entries, investments = []) => financialReport(reportEntries({ entries, investments }), ranges, null);

test('income reference, unallocated amount and export are synchronized', () => {
  const report = calculate([entry('income', 3000000), entry('savings', 1000000), entry('expense', 1300000)]);
  const { remaining, drawable, ratios } = distribution(report.totals);
  assert.equal(remaining, 700000);
  assert.equal(drawable, true);
  assert.deepEqual(Object.values(ratios).map(n => (n * 100).toFixed(2)), ['100.00','33.33','43.33','23.33']);
  assert.equal(reportCsv(report).split('\r\n').at(-1), '2024-02-29,2024-02-29,30000.00,10000.00,13000.00,7000.00');
});

test('deficit, full allocation, negative allocation and unavailable shares', () => {
  for (const income of [0, -1]) {
    const result = distribution({ income, savings: 12, expense: 8 });
    assert.equal(result.drawable, false);
    assert.deepEqual(Object.values(result.ratios), [null, null, null, null]);
  }
  const deficit = distribution({ income: 50, savings: 20, expense: 40 });
  assert.equal(deficit.remaining, -10);
  assert.equal(deficit.ratios.remaining, -0.2);
  assert.equal(deficit.drawable, false);
  assert.equal(distribution({ income: 20, savings: 20, expense: 0 }).drawable, true);
  assert.equal(distribution({ income: 20, savings: -5, expense: 0 }).drawable, false);
});

test('calendar windows are contiguous with Monday weeks, leap days and exclusive ends', () => {
  for (const period of ['Daily','Weekly','Monthly','Yearly']) {
    const current = windows(now, period, 0);
    assert.equal(+windows(now, period, -1).at(-1).end, +current[0].start);
    if (period === 'Weekly') assert.equal(current[0].start.getDay(), 1);
    const entries = current.map(({ start }) => entry('income', 1, { timestamp: +start }));
    entries.push(entry('income', 100, { timestamp: +current.at(-1).end }));
    assert.equal(financialReport(entries, current, null).totals.income, current.length);
    assert.equal(financialReport(entries, current, 0).totals.income, 1);
  }
});

test('refunds, withdrawals, transfer fees and removed records', () => {
  const entries = [entry('transfer', 900, {fee: 5}), entry('expense', 120), entry('expense', -20),
    entry('savings', 40), entry('savings', -10), entry('savings', 100, {unfundedSavings: true}),
    entry('income', 400), entry('income', -50), entry('adjustment', -30, {reason: 'expense'})];
  assert.deepEqual(calculate(entries).totals, { income: 350, savings: 30, expense: 135, protected: 0 });
  assert.equal(calculate(entries.slice(1)).totals.expense, 130);
});

test('deposit and renewal count only new savings, not principal, imports or reversed postings', () => {
  const plans = [
    { id: 'first', events: [{ id: 'close', action: 'Renewed', cash: 1090 }] },
    { id: 'second', previous: 'first', events: [{ id: 'roll', action: 'Rollover' }] },
    { id: 'third', end: 'Cancelled', events: [{ id: 'cancel' }] },
    { id: 'fourth', events: [{ id: 'reverse', reversed: true }, { id: 'import', action: 'Import', principal: 700 }] },
  ];
  const deposit = entry('investment', -1000, {eventId: 'open'});
  const close = {eventId: 'close'};
  const rows = [deposit, deposit, entry('investment', 1000, close), entry('income', 100, close),
    entry('expense', 10, close), entry('investment', -1200, {eventId: 'roll'}),
    entry('investment', -500, {eventId: 'cancel'}), entry('investment', -300, {eventId: 'reverse'})];
  assert.deepEqual(calculate(rows, plans).totals, { income: 100, savings: 1110, expense: 10, protected: 0 });
});

test('saved balance adjustments remain reportable and editable without changing cash', () => {
  const { emptyLedger, restoreLedger, updateAdjustmentReason } = load('src/features/dashboard/ledger.ts');
  const old = entry('adjustment', -3500, { reason: 'unmatched', account: 'wallet', note: 'Count' });
  const restored = restoreLedger(JSON.stringify({ ...emptyLedger, entries: [old] }));
  assert.deepEqual(calculate(restored.entries).adjustments, [old]);
  const edited = updateAdjustmentReason(restored, restored.entries[0], 'lost');
  assert.equal(edited.balances, restored.balances);
  assert.deepEqual(calculate(edited.entries).adjustments, [{ ...old, reason: 'lost' }]);
  assert.throws(() => updateAdjustmentReason(restored, restored.entries[0], 'extra'));
});
