const assert = require('node:assert/strict');
const test = require('node:test');
const fixtures = require('./depositFixtures.cjs');
const load = require('./loadTypeScript.cjs').typescriptLoader();
const { emptyLedger, restoreLedger, recordEntry, recordTransfer, summarizeReport } = load('src/features/dashboard/ledger.ts');
const { calculatePulse, calculateSafeSpend } = load('src/features/signature/calculations.ts');
const { portfolio } = load('src/features/investments/portfolio.ts');
const { openInvestment, pay, reverse, settle } = load('src/features/investments/book.ts');
const { saveDream, allocate, available, balance, reconcile, planning, changeStatus, sources, status,
  overview, dreamReminders } = load('src/features/dreams/model.ts');
const { dreamCsv, growth } = load('src/features/dreams/analytics.ts');
const base = { ...emptyLedger, balances: { ...emptyLedger.balances, wallet: 100000, city: 40000 } };
const at = new Date(2024, 0, 31, 12).getTime();
const terms = { name: 'Books', category: 'Study', icon: 'book-open', start: '2024-01-31', due: '2024-04-30',
  target: 100000, monthly: 25000, reminders: true, priority: 'High', description: '', notes: '' };
const initial = amount => ({ amount, source: 'wallet' });
const add = (l, amount = 0, updates = {}, links = []) =>
  saveDream(l, { ...terms, ...updates }, links, amount ? initial(amount) : null, undefined, at);
const first = l => l.dreams[0];
const source = (l,id) => sources(l).find(s => s.id === id);
const worth = l => portfolio(l,'2024-01-31').worth;

test('legacy restore, goal round trip, no duplicate assets or ledger flows', () => {
  assert.deepEqual(restoreLedger(JSON.stringify(base)), base);
  const l = add(base, 25000);
  const next = allocate(l, first(l).id, 'city', 15000, 'Books', 'abc', at + 1);
  assert.deepEqual(restoreLedger(JSON.stringify(next)), next);
  assert.equal(balance(first(next)), 40000);
  assert.equal(worth(base), worth(next));
  assert.equal(next.entries, base.entries);
  assert.equal(next.balances, base.balances);
  assert.throws(() => allocate(next, first(l).id, 'wallet', 10, '', 'abc'));
  assert.throws(() => allocate(next, first(l).id, 'wallet', -25001));
  const released = allocate(next, first(l).id, 'wallet', -15000);
  assert.equal(balance(first(released)), 25000);
  assert.equal(first(released).history.at(-1).balance, 25000);
  assert.equal(summarizeReport(released.entries, new Date(0), new Date()).totals.income, 0);
});

test('overlapping direct and percentage reservations, live balances and archive', () => {
  const link = { source: 'wallet', bps: 5000 };
  const a = add(base, 20000, {}, [link]);
  assert.equal(balance(first(a)), 70000);
  assert.equal(available(a, source(a,'wallet')), 30000);
  assert.throws(() => add(a, 30001));
  assert.throws(() => add(a, 0, {}, [link]));
  assert.throws(() => add(base, 0, {}, [link, link]));
  assert.throws(() => add(base, 0, {}, [{ source: 'missing', bps: 100 }]));
  const b = add(a, 30000);
  const after = reconcile(recordTransfer(b, { kind: 'transfer', amount: 90000, fee: 0, from: 'wallet', to: 'city', timestamp: at, note: '' }));
  assert.equal(overview(after.dreams).allocated, 10000);
  assert.equal(reconcile(after), after);
  const archived = changeStatus(b, first(b).id, 'Archive');
  assert.equal(balance(first(archived)), 0);
  assert.equal(first(archived).history.at(-1).balance, 0);
  assert.equal(available(archived, source(archived,'wallet')), 70000);
  assert.equal(archived.balances, b.balances);
  assert.throws(() => allocate(archived, first(b).id, 'wallet', 100));
});

test('Bloom deposits and withdrawals fund a live share only once', () => {
  const l = add(base, 0, {}, [{ source:'bloom', bps:10000 }]);
  const entry = { kind:'savings', account:'wallet', note:'', amount:10000, timestamp:at };
  const funded = reconcile(recordEntry(l, entry));
  assert.equal(balance(first(funded)), 10000);
  assert.equal(worth(funded), worth(base));
  assert.throws(() => add(funded, 0, {}, [{ source:'bloom', bps:1 }]));
  const reduced = reconcile(recordEntry(funded, { ...entry, amount:-3000 }));
  assert.equal(balance(first(reduced)), 7000);
  assert.equal(first(reduced).history.at(-1).amount, -3000);
});

test('DPS reversal and FDR redemption affect principal only and never projected interest', () => {
  const plan = { name: 'Term', kind: 'FDR', bank: 'Local', opened: '2020-01-31', first: '2020-01-31', due: 31,
    amount: 20000, duration: 12, unit: 'Months', maturity: '2021-01-31', rate: 9.5, method: 'Simple',
    frequency: 'Monthly', payout: 'At maturity', timing: 'End', tax: 0, duty: 0, charges: 0, basis: 365,
    source: 'wallet', number: '', notes: '', nominee: '', reminder: null, autoRenew: false, documents: [] };
  const opened = openInvestment(base, plan);
  const fdr = opened.investments[0].id;
  const l = openInvestment(opened, { ...plan, kind:'DPS', name:'DPS' });
  const dps = l.investments.find(i => i.kind === 'DPS').id;
  const linked = add(l, 0, {}, [fdr,dps].map(id=>({ source:'plan:'+id, bps:5000 })));
  assert.equal(balance(first(linked)), 10000);
  assert.throws(() => allocate(linked, first(linked).id, 'plan:'+fdr, -100));
  const paid = reconcile(pay(linked,dps,{ amount:20000, fees:0, tax:0, index:0, account:'wallet', date:plan.first, ref:'', note:'' }));
  assert.equal(balance(first(paid)), 20000);
  const reversed = reconcile(reverse(paid,dps,paid.investments.find(i=>i.id===dps).events.at(-1).id,'Correction'));
  assert.equal(balance(first(reversed)),10000);
  const done = reconcile(settle(reversed,fdr,{ account:'city', date:plan.maturity, net:21900, interest:1900, tax:0, fees:0, ref:'', note:'' }));
  assert.equal(balance(first(done)),0);
  assert.equal(done.balances.city,61900);
});

test('per-goal capped weighted progress, milestones and completion', () => {
  const l = add(add(base, 40000, { target:20000 }), 30000, { target:80000 });
  assert.equal(overview(l.dreams).ratio,0.5);
  assert.equal(overview(l.dreams).remaining,50000);
  assert.equal(planning(first(l),'2024-01-31').extra,20000);
  assert.deepEqual(first(l).milestones.map(m=>m.level),[0,25,50,75,100]);
  assert.throws(()=>changeStatus(l,l.dreams[1].id,'Complete'));
  const done = changeStatus(l,first(l).id,'Complete');
  assert.ok(first(done).confirmed);
  const less = allocate(done,first(done).id,'wallet',-30000);
  assert.equal(status(first(less)),'Active');
  assert.equal(first(less).confirmed,false);
  assert.equal(first(allocate(less,first(less).id,'wallet',30000)).milestones.length,5);
});

test('calendar months, absent and expired deadlines, validation, growth history and CSV', () => {
  const l = add(base,25000);
  const result = planning(first(l),'2024-01-31');
  assert.equal(result.required,25000);
  assert.equal(result.eta,'2024-04-30');
  assert.equal(planning(first(l),'2024-05-01').required,null);
  const noPlan = planning(first(add(base,0,{ due:'', monthly:0 })),'2024-01-31');
  assert.equal(noPlan.required,null);
  assert.equal(noPlan.eta,null);
  assert.throws(()=>add(base,0,{target:0}));
  assert.throws(()=>add(base,0,{due:'2024-01-01'}));
  assert.throws(()=>add(base,0,{due:'2024-02-30'}));
  const next = allocate(l,first(l).id,'wallet',5000,'=SUM(1,2)','',at+86400000);
  for(const interval of ['Daily','Weekly','Monthly','Yearly']) {
    const series = growth(first(next),interval,new Date(at+86400000),0);
    assert.equal(series.at(-1).actual,30000);
    if(interval==='Monthly'||interval==='Daily')assert.equal(series.at(-2).actual,25000);
  }
  assert.match(dreamCsv(next.dreams),/"'=SUM\(1,2\)"/);
});

test('reminders are stable, unique and disabled while paused or opted out', () => {
  const l = add(base,25000);
  const rows = dreamReminders(l.dreams, at);
  assert.ok(rows.some(r=>r.id.endsWith(':stage:25')));
  assert.ok(rows.some(r=>r.id.includes(':missed:')));
  assert.ok(rows.some(r=>r.id.endsWith(':upcoming')));
  assert.equal(new Set(rows.map(r=>r.id)).size,rows.length);
  assert.deepEqual(dreamReminders(l.dreams,at),rows);
  assert.deepEqual(dreamReminders(changeStatus(l,first(l).id,'Pause').dreams,at),[]);
  assert.deepEqual(dreamReminders(add(base,0,{reminders:false}).dreams,at),[]);
});

test('partial withdrawal cannot silently release extra funds to an older reservation', () => {
  const linked = add(add(base, 50000), 0, {}, [{ source: 'wallet', bps: 5000 }]);
  const reduced = reconcile({ ...linked, balances: { ...linked.balances, wallet: 60000 } });
  const goal = reduced.dreams[1];
  assert.equal(balance(goal), 30000);
  assert.throws(() => allocate(reduced, goal.id, 'wallet', -5000), /partial withdrawal/);
  const next = allocate(reduced, goal.id, 'wallet', -25000);
  assert.equal(balance(next.dreams[1]), 5000);
  assert.equal(next.dreams[1].history.at(-1).amount, -25000);
});

test('a late payment only credits the following month with the excess', () => {
  const l = add(base);
  const now = new Date(2024, 2, 1, 8).getTime();
  function upcoming(amount) {
    const next = allocate(l, first(l).id, 'wallet', amount, '', '', now);
    return dreamReminders(next.dreams, now).map(row => row.id.split(':').slice(-2).join(':'));
  }
  assert.ok(!upcoming(25000).includes('missed:2024-02-29'));
  assert.ok(upcoming(25000).includes('due:2024-03-31'));
  assert.ok(!upcoming(50000).includes('due:2024-03-31'));
});

test('existing personal deposits fund the two existing dreams once, preserving other shares', () => {
  const { importDeposits2026, linkDepositGoals } = load('src/features/investments/deposits2026.ts');
  const imported = importDeposits2026(base, fixtures);
  assert.equal(linkDepositGoals(imported, fixtures, []).ledger, imported);
  const goals = add(add(imported, 5000, { name: 'Germany 🇩🇪', target: 5000000 }), 0,
    { name: 'Emergency Fund', target: 2400000 });
  const result = linkDepositGoals(goals, fixtures, []);
  const saved = restoreLedger(JSON.stringify(result.ledger));
  assert.deepEqual(saved.dreams.map(balance), [1005000, 1200000]);
  assert.equal(planning(saved.dreams[1], '2026-12-19').ratio, 0.5);
  assert.equal(worth(saved), worth(goals));
  assert.deepEqual(saved.entries, goals.entries);
  assert.equal(linkDepositGoals(saved, fixtures, []).ledger, saved);
  assert.equal(linkDepositGoals(goals, fixtures, result.linked).ledger, goals);
  const fdr = goals.investments.find(i => i.kind === 'FDR');
  const shared = add(goals, 0, {}, [{ source: 'plan:' + fdr.id, bps: 2500 }]);
  assert.deepEqual(linkDepositGoals(shared, fixtures, []).ledger.dreams.map(balance), [755000, 1200000, 250000]);
});

test('create only missing personal dreams and link imported principal on the first refresh', () => {
  const { importDeposits2026, addPersonalGoals, linkDepositGoals } = load('src/features/investments/deposits2026.ts');
  const deposits = importDeposits2026(base, fixtures);
  const targets = { germany: 30000000, emergency: 5000000 };
  const created = addPersonalGoals(deposits, targets);
  const { ledger } = linkDepositGoals(created, fixtures, []);
  assert.deepEqual(ledger.dreams.map(g => g.target), [targets.germany, targets.emergency]);
  assert.deepEqual(ledger.dreams.map(balance), [1000000, 1200000]);
  const pulse = calculatePulse(ledger, new Date());
  assert.equal(pulse.scores.reserve, 24);
  assert.deepEqual(pulse.emergencyFund, { amount: 1200000, target: 5000000 });
  assert.equal(addPersonalGoals(ledger, targets), ledger);
  const existing = add(deposits, 5000, { name: 'Germany trip' });
  const merged = addPersonalGoals(existing, targets);
  assert.equal(merged.dreams.length, 2);
  assert.equal(first(merged).id, first(existing).id);
  assert.equal(first(merged).target, targets.germany);
  assert.equal(balance(first(merged)), 5000);
  assert.deepEqual(ledger.dreams.map(g => (planning(g, '2026-12-19').ratio * 100).toFixed(2)), ['3.33', '24.00']);
  assert.deepEqual(ledger.dreams.map(g => g.allocations[0].source),
    ['FDR', 'DPS'].map(kind => 'plan:' + deposits.investments.find(i => i.kind === kind).id));
  assert.equal(worth(ledger), worth(deposits));
});

test('Pulse follows emergency savings and target changes without modifying SafeSpend or prior months', () => {
  const manual = { ...base, signature: { emergencyReserve: 10000, reserves: [{ date: '2024-01-01', amount: 8000 }] } };
  const goal = { ...terms, name: 'Rainy day', category: 'Emergency Fund' };
  const jan = add(manual, 25000, goal);
  const id = first(jan).id;
  const feb = new Date(2024, 1, 2, 10);
  const saved = allocate(jan, id, 'wallet', 15000, '', '', +feb);
  const edited = saveDream(saved, { ...goal, target: 80000 }, [], null, id, +feb + 1);
  const restored = restoreLedger(JSON.stringify(edited));
  const pulse = calculatePulse(restored, feb);
  assert.equal(pulse.scores.reserve, 50);
  assert.equal(pulse.history.at(-2).scores.reserve, 25);
  assert.deepEqual(calculateSafeSpend(restored, feb), calculateSafeSpend(manual, feb));
  const withdrawn = allocate(restored, id, 'wallet', -40000, '', '', +feb + 2);
  assert.equal(calculatePulse(withdrawn, feb).scores.reserve, 0);
  const archived = changeStatus(withdrawn, id, 'Archive', +feb + 3);
  assert.equal(calculatePulse(archived, feb).scores.reserve, 80);
  assert.equal(calculatePulse(archived, feb).history.at(-2).scores.reserve, 25);
});

test('Pulse combines separate emergency goals once, including paused funds, and caps progress', () => {
  const one = add(base, 50000, { name: 'Emergency Fund', target: 20000 });
  const two = add(one, 10000, { category: 'জরুরি তহবিল', target: 60000 });
  const paused = changeStatus(two, two.dreams[1].id, 'Pause', at);
  assert.equal(calculatePulse(paused, new Date(at)).scores.reserve, 75);
  assert.equal(calculatePulse(one, new Date(at)).scores.reserve, 100);
});
