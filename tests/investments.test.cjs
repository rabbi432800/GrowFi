const assert = require('node:assert/strict');
const test = require('node:test');
const fixtures = require('./depositFixtures.cjs');
const { typescriptLoader } = require('./loadTypeScript.cjs');
const load = typescriptLoader();
const inv = name => load('src/features/investments/' + name + '.ts');
const { estimate, schedule, status, maturity, principal, month, plusDays, today } = inv('model');
const { openInvestment, pay, reverse, settle, archive, editInvestment } = inv('book');
const { portfolio, reminders } = inv('portfolio');
const { report } = inv('reports');
const { emptyLedger, restoreLedger, summarizeReport } = load('src/features/dashboard/ledger.ts');
const { calculateSafeSpend } = load('src/features/signature/calculations.ts');
const ledger = { ...emptyLedger, balances: { ...emptyLedger.balances, wallet: 50000000 } };
const fdr = { name: 'Term', kind: 'FDR', bank: 'Local', opened: '2020-01-31', first: '2020-01-31', due: 31,
  amount: 10000000, duration: 12, unit: 'Months', maturity: '2021-01-31', rate: 9.5, method: 'Simple',
  frequency: 'Monthly', payout: 'At maturity', timing: 'End', tax: 0, duty: 0, charges: 0, basis: 365,
  source: 'wallet', number: '', notes: '', nominee: '', reminder: 3, autoRenew: false, documents: [] };
const dps = { ...fdr, name: 'Goal', kind: 'DPS', amount: 500000, duration: 36, rate: 8, method: 'Compound', maturity: '2023-01-31' };
const payment = { amount: 500000, fees: 0, tax: 0, index: 0, account: 'wallet', date: '2020-01-31', ref: '', note: '' };
const settlement = { account: 'city', date: fdr.maturity, net: 10950000, interest: 950000, tax: 0, fees: 0, ref: '', note: '' };
const first = l => l.investments[0];
const totals = l => summarizeReport(l.entries, new Date(2019, 0), new Date(2025, 0)).totals;
const worth = l => portfolio(l, today()).worth;
const filters = { kind: '', status: '', bank: '', source: '', start: '', end: '' };
test('monthly annuity, annuity due, zero rate and confirmed quote', () => {
  const r = 0.08 / 12;
  const fv = 500000 * ((1 + r) ** 36 - 1) / r;
  assert.equal(estimate(dps).net, Math.round(fv));
  assert.equal(estimate({ ...dps, timing: 'Beginning' }).net, Math.round(fv * (1 + r)));
  assert.equal(estimate({ ...dps, rate: 0 }).net, 18000000);
  assert.equal(estimate({ ...dps, override: 19000000 }).net, 19000000);
});
test('FDR simple, compound, tax, expenses, day count, invalid inputs', () => {
  assert.equal(estimate(fdr).interest, 950000);
  assert.equal(estimate({ ...fdr, tax: 10, duty: 200, charges: 300 }).profit, 854500);
  assert.equal(estimate({ ...fdr, method: 'Compound' }).net, Math.round(fdr.amount * (1 + 0.095 / 12) ** 12));
  const days = { ...fdr, unit: 'Days', duration: 180, basis: 360 };
  assert.equal(estimate({ ...days, maturity: maturity(days) }).interest, 475000);
  for (const changes of [{ duration: 0 }, { rate: -1 }, { amount: 0 }, { amount: 1.1 }, { maturity: '2021-02-29' }, { tax: 101 }, { source: 'missing' }]) {
    assert.throws(() => openInvestment(ledger, { ...fdr, ...changes }));
  }
});
test('legacy migration, imports, duplicate prevention, round trip with linked documents', () => {
  const old = restoreLedger('{"balance":500,"entries":[]}');
  const imported = openInvestment(old, { ...fdr, documents: [{ name: 'receipt', uri: 'a.pdf' }] }, true);
  const both = openInvestment(imported, dps, true, 3);
  assert.equal(both.balances.wallet, 500);
  assert.equal(both.entries.length, 0);
  assert.equal(principal(first(both)), 1500000);
  assert.equal(worth(both), 11500500);
  assert.throws(() => openInvestment(both, dps, true, 3));
  assert.deepEqual(restoreLedger(JSON.stringify(both)), both);
});
test('partial, overdue, advance, multiple payments, linked costs and reversals', () => {
  const opened = openInvestment(ledger, dps);
  const id = first(opened).id;
  const partial = pay(opened, id, { ...payment, amount: 200000, fees: 500, ref: 'receipt' });
  const rows = schedule(first(partial), '2020-03-31');
  assert.equal(rows.length, 36);
  assert.equal(rows[0].state, 'Partially Paid');
  assert.equal(rows[0].overdue, true);
  assert.equal(rows[1].date, '2020-02-29');
  assert.equal(rows[1].state, 'Overdue');
  assert.equal(rows[2].state, 'Due');
  assert.equal(rows[3].state, 'Upcoming');
  assert.equal(totals(partial).expense, 500);
  assert.equal(worth(partial), worth(ledger) - 500);
  assert.throws(() => pay(partial, id, payment));
  assert.throws(() => pay(partial, id, { ...payment, amount: 10, ref: 'receipt' }));
  const multi = pay(partial, id, { ...payment, multiple: true, amount: 1300000 });
  assert.equal(principal(first(multi)), 1500000);
  assert.throws(() => pay(multi, id, payment));
  const waived = pay(multi, id, { ...payment, index: 3, amount: 0 }, true);
  assert.equal(schedule(first(waived), today())[3].state, 'Waived');
  assert.equal(estimate(first(waived), first(waived)).base, 17500000);
  const reversed = reverse(multi, id, first(multi).events.at(-1).id, 'Mistake');
  assert.deepEqual(reversed.balances, partial.balances);
  assert.deepEqual(reversed.entries, partial.entries);
  assert.equal(schedule(first(reversed), today())[0].remaining, 300000);
  assert.throws(() => reverse(reversed, id, first(multi).events.at(-1).id, 'Again'));
});
test('funding is an asset transfer and maturity records only realized profit', () => {
  const opened = openInvestment(ledger, fdr);
  const id = first(opened).id;
  assert.equal(worth(opened), worth(ledger));
  assert.equal(calculateSafeSpend(opened, new Date()).liquid, ledger.balances.wallet - fdr.amount);
  assert.equal(totals(opened).expense, 0);
  assert.equal(totals(opened).income, 0);
  assert.equal(status(first(opened), fdr.maturity), 'Matured');
  const closed = settle(opened, id, settlement);
  assert.equal(closed.balances.city, settlement.net);
  assert.equal(totals(closed).income, 950000);
  assert.equal(worth(closed), worth(ledger) + 950000);
  assert.throws(() => settle(closed, id, settlement));
  assert.equal(first(archive(closed, id)).archived, true);
  assert.throws(() => openInvestment(emptyLedger, fdr));
  assert.throws(() => openInvestment(ledger, { ...fdr, amount: 50000001 }));
});
test('periodic receipts reduce remaining interest, reversal restores estimate', () => {
  const opened = openInvestment(ledger, { ...fdr, payout: 'Monthly' });
  const id = first(opened).id;
  const row = { ...payment, account: 'city', date: '2020-02-29', amount: 80000, tax: 8000 };
  const paid = pay(opened, id, row);
  assert.equal(schedule(first(paid), today()).length, 12);
  assert.equal(estimate(first(paid), first(paid)).pending, 870000);
  assert.equal(paid.balances.city, 72000);
  assert.throws(() => pay(paid, id, row));
  const closed = settle(paid, id, { ...settlement, interest: 870000, net: 10870000 });
  assert.equal(totals(closed).income, 950000);
  assert.equal(totals(closed).expense, 8000);
  assert.deepEqual(reverse(paid, id, first(paid).events.at(-1).id, 'Wrong').balances, opened.balances);
});
test('DPS maturity, early penalties and cancellation', () => {
  const full = openInvestment(ledger, dps, true, 36);
  const closed = settle(full, first(full).id, { ...settlement, date: dps.maturity, net: 18950000 });
  assert.equal(first(closed).end, 'Completed');
  const early = openInvestment(ledger, fdr);
  const s = { ...settlement, date: '2020-10-10', interest: 0, fees: 10000, net: 9990000 };
  const paid = settle(early, first(early).id, s);
  assert.equal(first(paid).end, 'Closed Early');
  assert.equal(worth(paid), worth(ledger) - 10000);
  assert.throws(() => settle(early, first(early).id, { ...s, net: 12 }));
  const empty = openInvestment(ledger, dps);
  assert.equal(first(settle(empty, first(empty).id, { ...s, net: 0, fees: 0 }, undefined, true)).end, 'Cancelled');
});
test('renewals preserve both cycles and cash; insufficient top-up leaves original intact', () => {
  const opened = openInvestment(ledger, fdr);
  const id = first(opened).id;
  const cycle = { ...fdr, opened: fdr.maturity, maturity: '2022-01-31', rate: 8, source: 'city' };
  for (const amount of [10000000, 10950000, 8000000]) {
    const next = settle(opened, id, settlement, { ...cycle, amount });
    assert.equal(first(next).previous, id);
    assert.equal(next.investments[1].end, 'Renewed');
    assert.equal(next.balances.city, settlement.net - amount);
    assert.equal(worth(next), worth(opened) + 950000);
    assert.equal(report(next.investments, filters, today()).yearly.size, 1);
  }
  assert.throws(() => settle(opened, id, settlement, { ...cycle, amount: 20000000 }));
  assert.equal(first(opened).end, undefined);
});
test('filtered reports and safe edits', () => {
  const opened = openInvestment(ledger, dps);
  const id = first(opened).id;
  const paid = pay(opened, id, payment);
  const edited = editInvestment(paid, id, { ...dps, name: 'Updated', rate: 5 });
  assert.equal(first(edited).revisions.length, 1);
  assert.throws(() => editInvestment(paid, id, { ...dps, amount: 12 }));
  const r = report(edited.investments, { ...filters, start: '2020-01-01', end: '2020-02-01', kind: 'DPS', source: 'wallet' }, today());
  assert.equal(r.monthly.get('2020-01'), 500000);
  assert.equal(r.institutions.get('Local'), 500000);
  assert.equal(report(edited.investments, { ...filters, kind: 'FDR' }, today()).events.length, 0);
});
test('reminder IDs are stable and unique; paid, waived and settled items disappear', () => {
  const now = new Date('2020-01-01T00:00:00').getTime();
  const opened = openInvestment(ledger, dps);
  const list = reminders(opened.investments, now);
  assert.deepEqual(list, reminders(opened.investments, now));
  assert.equal(new Set(list.map(r => r.id)).size, list.length);
  assert.equal(list[0].at, new Date('2020-01-28T09:00:00').getTime());
  assert.equal(list[2].at, new Date('2020-02-01T09:00:00').getTime());
  const paid = pay(opened, first(opened).id, payment);
  assert.equal(reminders(paid.investments, now)[0].at, new Date('2020-02-26T09:00:00').getTime());
  const f = openInvestment(ledger, { ...fdr, payout: 'Quarterly', autoRenew: true });
  assert.ok(reminders(f.investments, now).some(r => r.body.includes('renewal')));
  assert.ok(reminders(f.investments, now).some(r => r.body.includes('payout')));
  assert.deepEqual(reminders(settle(f, first(f).id, settlement).investments, now), []);
  assert.equal(month('2020-01-31', 1), '2020-02-29');
  assert.equal(plusDays('2020-02-29', 1), '2020-03-01');
});

test('historical payouts are not posted twice, cancellation undoes only original funding', () => {
  const { cancelRegistration } = inv('book');
  const imported = openInvestment(ledger, { ...fdr, payout: 'Monthly' }, true, 3, 220000, 1000);
  assert.equal(imported.entries.length, 0);
  assert.equal(estimate(first(imported), first(imported)).pending, 730000);
  assert.equal(schedule(first(imported), today()).filter(r => r.closed).length, 3);
  const removed = cancelRegistration(imported, first(imported).id);
  assert.equal(worth(removed), worth(ledger));
  assert.deepEqual(removed.balances, ledger.balances);
  const created = openInvestment(ledger, fdr);
  const cancelled = cancelRegistration(created, first(created).id);
  assert.deepEqual(cancelled.balances, ledger.balances);
  assert.equal(first(cancelled).end, 'Cancelled');
  assert.throws(() => cancelRegistration(cancelled, first(cancelled).id));
});

test('device scheduler keeps unrelated notifications, deduplicates and cancels on payment or reset', async () => {
  const scheduled = new Map([['other-app-feature', { identifier: 'other-app-feature' }]]);
  let created = 0;
  const api = {
    SchedulableTriggerInputTypes: { DATE: 'date' },
    setNotificationHandler() {},
    requestPermissionsAsync: async () => ({ granted: true }),
    getPermissionsAsync: async () => ({ granted: true }),
    scheduleNotificationAsync: async r => { created++; scheduled.set(r.identifier, r); },
    getAllScheduledNotificationsAsync: async () => [...scheduled.values()],
    cancelScheduledNotificationAsync: async id => scheduled.delete(id),
  };
  const { permit, syncReminders } = typescriptLoader({
    'react-native': { Platform: { OS: 'ios' } }, 'expo-notifications': api,
  })('src/features/investments/notifications.ts');
  await permit();
  const opened = today();
  const item = { ...dps, opened, due: 1, first: plusDays(opened, 7), maturity: month(opened, 37) };
  const l = openInvestment(ledger, item);
  await Promise.all([syncReminders(l.investments), syncReminders(l.investments)]);
  assert.equal(created, 60);
  assert.ok([...scheduled.keys()].some(id => id.includes(item.first)));
  const paid = pay(l, first(l).id, { ...payment, date: opened });
  await syncReminders(paid.investments);
  assert.ok(![...scheduled.keys()].some(id => id.includes(item.first)));
  await syncReminders([]);
  assert.deepEqual([...scheduled.keys()], ['other-app-feature']);
});

test('overview counts each investment cycle once, including archived closures and pending maturities', () => {
  const { investmentCounts } = inv('portfolio');
  const counts = investmentCounts([
    dps, { ...dps, end: 'Completed', archived: true }, { ...dps, end: 'Closed Early' },
    { ...dps, end: 'Cancelled' }, fdr, { ...fdr, end: 'Renewed' }, { ...fdr, end: 'Redeemed' },
  ], fdr.maturity);
  assert.deepEqual(counts.DPS, { Total: 4, Active: 1, Matured: 0, Closed: 2, Cancelled: 1, Renewed: 0 });
  assert.deepEqual(counts.FDR, { Total: 3, Active: 0, Matured: 1, Closed: 1, Cancelled: 0, Renewed: 1 });
});

test('the default startup path never seeds a new ledger or changes existing data', async () => {
  const { applyLocalImport } = inv('localDeposits');
  assert.equal(await applyLocalImport(emptyLedger), emptyLedger);
  assert.equal(await applyLocalImport(ledger), ledger);
});

test('demo uses fictional rolling plans and isolated state with no local records', () => {

  const { demoLedger } = inv('demo');
  const sample = demoLedger('2026-12-19');
  const [d, f] = sample.investments;
  assert.deepEqual(sample.investments.map(i => i.bank), ['Example Bank', 'Example Bank']);
  assert.equal(d.rate, 6.5);
  assert.equal(d.amount, 250000);
  assert.equal(d.maturity, '2027-07-05');
  assert.equal(schedule(d, '2026-12-19').length, 12);
  assert.equal(principal(d), 1500000);
  assert.equal(principal(demoLedger('2027-02-04').investments[0]), 1250000);
  assert.equal(f.maturity, '2027-07-05');
  assert.equal(estimate(f).net, 2140000);
  assert.equal(portfolio(sample, '2026-12-19').total, 3500000);
  assert.equal(emptyLedger.investments, undefined);
  assert.deepEqual(reminders(sample.investments, 0), []);
  d.documents.push({ name: 'sample', uri: 'demo' });
  assert.deepEqual(demoLedger('2026-12-19').investments[0].documents, []);
});

test('historical imports persist installments and fixed principal once without cash movements', () => {
  const { importDeposits2026 } = inv('deposits2026');
  const original = openInvestment(ledger, fdr);
  const saved = restoreLedger(JSON.stringify(importDeposits2026(original, fixtures)));
  const [d, f, old] = saved.investments;
  assert.equal(old.id, first(original).id);
  assert.equal(d.source, fixtures[1].source);
  assert.equal(f.source, fixtures[0].source);
  assert.equal(schedule(d, '2026-12-19').filter(r => r.state === 'Paid').length, 12);
  assert.equal(principal(d) + principal(f), 2200000);
  assert.equal(f.events[0].action, 'Import');
  assert.equal(d.events[0].action, 'Import');
  assert.deepEqual(saved.entries, original.entries);
  assert.deepEqual(saved.balances, original.balances);
  assert.equal(importDeposits2026(saved, fixtures), saved);
  const partiallySaved = { ...saved, investments: [f, old] };
  assert.equal(importDeposits2026(partiallySaved, fixtures).investments.length, 3);
});
