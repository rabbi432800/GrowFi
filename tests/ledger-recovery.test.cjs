const test = require('node:test');
const assert = require('node:assert/strict');
const { typescriptLoader } = require('./loadTypeScript.cjs');

function setup() {
  const files = new Map();
  const notices = [];
  const notify = event => notices.push(event);
  const storage = {
    getItem: async key => files.get(key) ?? null,
    setItem: async (key, raw) => { files.set(key, raw); },
    multiRemove: async keys => keys.forEach(key => files.delete(key)),
  };
  const load = typescriptLoader({ '@react-native-async-storage/async-storage': storage });
  const { storageKeys: keys, removeStoredData } = load('src/features/appStorage.ts');
  const { readLedger, persistLedger } = load('src/features/dashboard/ledgerStorage.ts');
  const { emptyLedger, restoreLedger } = load('src/features/dashboard/ledger.ts');
  const ledger = { ...emptyLedger, balances: { ...emptyLedger.balances, wallet: -2000, stored: 55500 } };
  return { files, notices, storage, keys, ledger, emptyLedger, removeStoredData, restoreLedger, load,
    read: () => readLedger(notify), save: value => persistLedger(value, notify) };
}

test('clean install, legacy migration and first recovery copy', async () => {
  const { read, emptyLedger, files, keys, notices } = setup();
  assert.deepEqual(await read(), emptyLedger);
  assert.equal(files.size, 0);
  const legacy = '{"balance":503,"entries":[]}';
  files.set(keys.ledger, legacy);
  assert.equal((await read()).balances.wallet, 503);
  assert.equal(files.get(keys.recovery), legacy);
  assert.deepEqual(notices, []);
});

test('malformed primary is preserved and the latest validated copy restores exactly once', async () => {
  const { ledger, save, read, files, keys, notices } = setup();
  await save(ledger);
  const updated = { ...ledger, balances: { ...ledger.balances, wallet: 4230 } };
  await save(updated);
  files.set(keys.ledger, '{"balances":');
  assert.deepEqual(await read(), updated);
  assert.equal(files.get(keys.damaged), '{"balances":');
  assert.deepEqual(await read(), updated);
  assert.deepEqual(notices, ['recovered']);
  files.delete(keys.ledger);
  assert.deepEqual(await read(), updated);
  assert.deepEqual(notices, ['recovered', 'recovered']);
});

test('invalid data is refused on save and reload without replacing good records', async () => {
  const { ledger, save, files, keys, restoreLedger, load } = setup();
  const { importDeposits2026, addPersonalGoals, linkDepositGoals } = load('src/features/investments/deposits2026.ts');
  const plans = require('./depositFixtures.cjs');
  const goals = addPersonalGoals(importDeposits2026(ledger, plans), { germany: 2000000, emergency: 1500000 });
  const linked = linkDepositGoals(goals, plans, []).ledger;
  await save(linked);
  const copy = files.get(keys.recovery);
  assert.equal(restoreLedger(copy).dreams[1].history[0].balance, 1200000);
  for (const invalid of [
    { balances: { wallet: '55' } }, { balances: { wallet: 2.5 } }, { entries: null }, { loans: [{}] },
    { entries: [{ kind: 'transfer', timestamp: 1, amount: 1, fee: 0, note: '', from: 'bad', to: 'city' }] },
    { budget: { categories: [{ id: 'x', name: 'Food', limit: -1 }] } },
    { signature: { reserves: [{ date: '2026-02-30', amount: 10 }] } },
    { investments: [{ ...linked.investments[0], events: [] }] },
    { dreams: [{ ...linked.dreams[0], target: 0 }] },
    { dreams: [{ ...linked.dreams[0], allocations: [] }] },
  ]) {
    const corrupted = { ...linked, ...invalid };
    await assert.rejects(save(corrupted));
    assert.throws(() => restoreLedger(JSON.stringify(corrupted)));
    assert.equal(files.get(keys.ledger), copy);
    assert.equal(files.get(keys.recovery), copy);
  }
});

test('bad copies and transient read errors do not trigger a reset or overwrite', async () => {
  const { read, files, keys, storage, notices, ledger } = setup();
  files.set(keys.ledger, 'broken');
  await assert.rejects(read());
  files.set(keys.recovery, '{"entries":[]}');
  await assert.rejects(read());
  files.set(keys.recovery, JSON.stringify(ledger));
  const before = new Map(files);
  storage.setItem = async () => { throw Error('Disk full'); };
  await assert.rejects(read(), /Disk full/);
  storage.getItem = async () => { throw Error('Storage unavailable'); };
  await assert.rejects(read(), /Storage unavailable/);
  assert.deepEqual(files, before);
  assert.deepEqual(notices, []);
});

test('a failed recovery write warns without duplicating a committed entry and heals on read', async () => {
  const { read, save, files, keys, storage, ledger, notices } = setup();
  await save(ledger);
  const updated = { ...ledger, entries: [{ kind: 'protected', amount: 100, timestamp: 1, note: 'Tea' }] };
  const write = storage.setItem;
  storage.setItem = async (key, raw) => {
    if (key === keys.recovery) throw Error('Disk full');
    await write(key, raw);
  };
  await save(updated);
  assert.deepEqual(notices, ['unprotected']);
  assert.equal(files.get(keys.recovery), JSON.stringify(ledger));
  storage.setItem = write;
  assert.deepEqual(await read(), updated);
  assert.equal(files.get(keys.recovery), JSON.stringify(updated));
  storage.setItem = async () => { throw Error('Primary failed'); };
  await assert.rejects(save(ledger), /Primary failed/);
  assert.deepEqual(await read(), updated);
});

test('both resets clear all recovery data so erased records never reappear', async () => {
  const { read, save, files, keys, ledger, emptyLedger, removeStoredData } = setup();
  for (const scope of ['finance', 'all']) {
    await save(ledger);
    files.set(keys.profileName, 'Test');
    files.set(keys.damaged, 'broken');
    await removeStoredData(scope);
    assert.equal(files.has(keys.profileName), scope === 'finance');
    assert.equal(files.has(keys.damaged), false);
    assert.deepEqual(await read(), emptyLedger);
  }
});
