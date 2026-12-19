const assert = require('node:assert/strict');
const test = require('node:test');
const { typescriptLoader } = require('./loadTypeScript.cjs');

const load = typescriptLoader();
const { emptyLedger, recordEntry, recordTransfer, restoreLedger, summarizeReport } = load('src/features/dashboard/ledger.ts');
const { awardMilestones, calculatePulse, calculateSafeSpend, gardenProgress, scoreBand, spendingHistory, weightedScore } = load('src/features/signature/calculations.ts');
const { defaultPlan, dayNumber, readPlan, validMilestones, validWeights } = load('src/features/signature/plan.ts');
const date = (day) => new Date(2026, 7, day, 12);
function ledgerWith(wallet, signature = defaultPlan) {
  return { ...emptyLedger, balances: { ...emptyLedger.balances, wallet }, signature };
}

test('legacy records restore without finance feature data; new plans round-trip alongside records', () => {
  assert.equal(restoreLedger('{"balance":320,"entries":[]}').balances.wallet, 320);
  assert.deepEqual(readPlan(restoreLedger(null).signature), defaultPlan);
  const record = ledgerWith(25_000, { ...defaultPlan, incomeDate: '2026-08-21', earned: [2, 3] });
  assert.deepEqual(restoreLedger(JSON.stringify(record)), record);
  assert.equal(dayNumber('2026-02-30'), null);
  assert.equal(dayNumber('2024-02-29') !== null, true);
  assert.equal(validMilestones([10, 20, 30, 40, 40, 100]), false);
  assert.equal(validWeights([30, 25, 20, 15, 11]), false);
  assert.deepEqual(readPlan({ ...defaultPlan, earned: [2, 2, 10], emergencyReserve: -1 }).earned, [2]);
});

test('SafeSpend excludes locked balances and paid or out-of-period bills and floors to whole paisa', () => {
  let ledger = ledgerWith(50_000, {
    ...defaultPlan, incomeDate: '2026-08-21', excludedAccounts: ['stored'], emergencyReserve: 5_000,
    goals: [{ id: 'g', name: 'Bike', target: 10_000 }],
    obligations: [
      { id: 'a', label: 'Rent', amount: 2_000, due: '2026-08-17' },
      { id: 'b', label: 'Power', amount: 2_000, due: '2026-08-25' },
      { id: 'c', label: 'Phone', amount: 1_000, due: '2026-08-19', paidOn: '2026-08-18' },
    ],
  });
  ledger.balances.stored = 80_000;
  ledger = recordEntry(ledger, { kind: 'savings', amount: 4_001, account: 'wallet', timestamp: date(18).getTime(), note: '' });
  const result = calculateSafeSpend(ledger, date(18));
  assert.equal(result.liquid, 45_999);
  assert.equal(result.billTotal, 2_000);
  assert.equal(result.commitments, 5_999);
  assert.equal(result.available, 33_000);
  assert.equal(result.daily, 11_000);
  const thirds = calculateSafeSpend(ledgerWith(100, { ...defaultPlan, incomeDate: '2026-08-21' }), date(18));
  assert.equal(thirds.daily, 33);
});

test('SafeSpend handles irregular or same-day income, missing dates, and negative funds', () => {
  assert.equal(calculateSafeSpend(ledgerWith(0), date(19)).daily, null);
  const plan = { ...defaultPlan, incomeDate: '2026-08-18', budgetEnd: '2026-08-20', emergencyReserve: 4_000, reserveOutsideLiquid: true };
  assert.equal(calculateSafeSpend(ledgerWith(1_000, plan), date(18)).days, 1);
  assert.equal(calculateSafeSpend(ledgerWith(1_000, plan), date(19)).available, 1_000);
  assert.equal(calculateSafeSpend(ledgerWith(-10, plan), date(19)).daily, 0);
  assert.equal(calculateSafeSpend(ledgerWith(-10, plan), date(19)).status, 'negative');
});

test('recurring income clamps to shorter months and an explicit next income date takes priority', () => {
  const day = new Date(2026, 1, 24, 12);
  const plan = { ...defaultPlan, monthlyPayday: 31, budgetEnd: '2026-03-12' };
  assert.equal(calculateSafeSpend(ledgerWith(5_000, plan), day).income, '2026-02-28');
  assert.equal(calculateSafeSpend(ledgerWith(5_000, { ...plan, incomeDate: '2026-03-03' }), day).income, '2026-03-03');
  assert.equal(calculateSafeSpend(ledgerWith(NaN, plan), day).daily, null);
});

test('Pulse normalizes the available weights, rejects sparse data and zero-income ratios', () => {
  const metrics = { savings: 80, budget: 60, ratio: null, reserve: null, obligations: null };
  assert.equal(weightedScore(metrics).score, 71);
  assert.equal(weightedScore({ ...metrics, budget: null }).score, null);
  assert.equal(weightedScore(metrics, { savings: 40, budget: 20, ratio: 20, reserve: 15, obligations: 5 }).score, 73);
  let ledger = recordEntry(ledgerWith(1_000, { ...defaultPlan, monthlyBudget: 1_000 }), {
    kind: 'expense', amount: 80, account: 'wallet', timestamp: date(4).getTime(), note: '',
  });
  assert.equal(calculatePulse(ledger, date(5)).scores.ratio, null);
  assert.equal(calculatePulse(ledger, date(5)).score, null);
  ledger = recordEntry(ledger, { kind: 'income', amount: 400, account: 'wallet', timestamp: date(4).getTime(), note: '' });
  assert.equal(calculatePulse(ledger, date(5)).scores.ratio, 80);
  assert.equal(calculatePulse(ledger, date(5)).score, 91);
  assert.equal(scoreBand(39), 'attention');
  assert.equal(scoreBand(40), 'improving');
  assert.equal(scoreBand(60), 'stable');
  assert.equal(scoreBand(80), 'healthy');
});

test('Pulse compares equal elapsed days on common evidence and includes late and unpaid obligations', () => {
  const plan = {
    ...defaultPlan, monthlyBudget: 40_000, emergencyReserve: 500,
    reserves: [{ date: '2026-08-01', amount: 250 }],
    obligations: [
      { id: '1', label: 'A', amount: 50, due: '2026-08-01', paidOn: '2026-08-01' },
      { id: '2', label: 'B', amount: 50, due: '2026-08-02', paidOn: '2026-08-04' },
      { id: '3', label: 'C', amount: 50, due: '2026-08-03' },
    ],
  };
  let ledger = ledgerWith(1000, plan);
  for (const [month, day, kind, amount] of [
    [6, 1, 'income', 1000], [6, 1, 'expense', 200], [6, 28, 'expense', 800],
    [7, 1, 'income', 1000], [7, 1, 'expense', 200],
  ]) ledger = recordEntry(ledger, { kind, amount, account: 'wallet', note: '', timestamp: new Date(2026, month, day, 12).getTime() });
  const result = calculatePulse(ledger, date(5));
  assert.equal(result.change, 0);
  assert.equal(result.scores.reserve, 50);
  assert.equal(result.scores.obligations, 33);
  assert.equal(result.history.length, 6);
  assert.equal(result.history.at(-2).scores.ratio, 0);
});

test('Bloom ignores transfers and unfunded savings, records withdrawals, and preserves unique awards', () => {
  const plan = { ...defaultPlan, goals: [{ id: 'g', name: 'Bike', target: 1_000 }] };
  let ledger = ledgerWith(10_000, plan);
  const timestamp = date(9).getTime();
  ledger = recordTransfer(ledger, { kind: 'transfer', amount: 500, fee: 25, from: 'wallet', to: 'stored', timestamp, note: '' });
  assert.equal(gardenProgress(ledger).saved, 0);
  const unfunded = recordEntry(ledger, { kind: 'savings', amount: 999, account: 'city', timestamp, note: '' });
  assert.equal(gardenProgress(unfunded).saved, 0);
  ledger = awardMilestones(recordEntry(ledger, { kind: 'savings', amount: 450, account: 'wallet', timestamp, note: '' }));
  assert.deepEqual(ledger.signature.earned, [2, 3, 4]);
  const withdrawn = awardMilestones(recordEntry(ledger, { kind: 'savings', amount: -400, account: 'wallet', timestamp, note: '' }));
  assert.equal(gardenProgress(withdrawn).earnedLevel, 4);
  assert.equal(gardenProgress(withdrawn).saved, 50);
  assert.deepEqual(withdrawn.signature.earned, [2, 3, 4]);
  assert.equal(withdrawn.balances.wallet - ledger.balances.wallet, 400);
  assert.equal(summarizeReport(withdrawn.entries, date(8), date(12)).totals.savings, 50);
  const redeposited = awardMilestones(recordEntry(withdrawn, { kind: 'savings', amount: 400, account: 'wallet', timestamp, note: '' }));
  assert.deepEqual(redeposited.signature.earned, [2, 3, 4]);
  assert.equal(spendingHistory(redeposited, date(9)).at(-1).total, 25);
  assert.equal(awardMilestones(redeposited), redeposited);
});

test('custom bank metadata, transfers, fees and exclusions survive changes and reloads', () => {
  const { saveBank, accountList } = load('src/features/dashboard/ledger.ts');
  const logo = 'data:image/png;base64,AAAA';
  const created = saveBank(ledgerWith(1000), { name: '  Test Bank ', logo }, 5000);
  const ledger = restoreLedger(JSON.stringify(created));
  const id = Object.keys(ledger.banks)[0];
  assert.deepEqual(ledger.banks[id], { name: 'Test Bank', logo });
  assert.equal(accountList(ledger.banks).accounts[id].short, 'Test Bank');
  assert.throws(() => saveBank(ledger, { name: 'test bank' }, 0));
  assert.throws(() => saveBank(ledger, { name: 'City Bank' }, 0));
  assert.throws(() => saveBank(ledger, { name: 'Other Bank' }, -1));
  assert.equal(calculateSafeSpend(ledger, date(12)).liquid, 6000);
  assert.equal(calculateSafeSpend({ ...ledger, signature: { ...defaultPlan, excludedAccounts: [id] } }, date(12)).liquid, 1000);
  const moved = recordTransfer(ledger, {
    kind: 'transfer', from: id, to: 'wallet', amount: 500, fee: 10, timestamp: +date(12), note: '',
  });
  const edited = saveBank(moved, { name: 'New name' }, 0, id);
  assert.equal(edited.balances[id], 4490);
  assert.equal(edited.balances.wallet, 1500);
  assert.equal(edited.banks[id].logo, undefined);
  assert.equal(summarizeReport(edited.entries, date(11), date(13)).fees.byAccount[id], 10);
});

test('editing a built-in bank preserves the balance and does not duplicate accounts', () => {
  const { saveBank, accountList } = load('src/features/dashboard/ledger.ts');
  const ledger = ledgerWith(50);
  ledger.balances.city = 2500;
  const bank = { name: 'Salary', type: 'Current account' };
  const edited = restoreLedger(JSON.stringify(saveBank(ledger, bank, 999, 'city')));
  assert.deepEqual(edited.balances, ledger.balances);
  assert.deepEqual(edited.banks.city, bank);
  assert.equal(accountList(edited.banks).accountIds.filter((id) => id === 'city').length, 1);
  assert.equal(calculateSafeSpend(edited, date(1)).liquid, 2550);
});
