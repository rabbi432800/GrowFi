const test = require('node:test');
const assert = require('node:assert/strict');
const { typescriptLoader } = require('./loadTypeScript.cjs');

function setup() {
  const storage = new Map();
  const files = new Map();
  class Directory {
    exists = true;
    list() { return [...files.keys()].map(name => ({ name })); }
    create() {}
    delete() { files.clear(); }
  }
  class File {
    constructor(...parts) { this.name = parts.at(-1); }
    get exists() { return files.has(this.name); }
    create() { files.set(this.name, ''); }
    async text() { return files.get(this.name); }
    async write(chunk, { append }) {
      files.set(this.name, (append ? files.get(this.name) : '') + chunk);
    }
    async move(target) {
      files.set(target.name, await this.text());
      this.delete();
    }
    delete() { files.delete(this.name); }
  }
  const load = typescriptLoader({
    'react-native': { Platform: { OS: 'android' } },
    '@react-native-async-storage/async-storage': {
      getItem: async key => storage.get(key) ?? null,
      multiGet: async keys => keys.map(key => [key, storage.get(key) ?? null]),
    },
    'expo-file-system': { Directory, File, Paths: { document: 'documents' } },
  });
  const { storageKeys } = load('src/features/appStorage.ts');
  const { emptyLedger } = load('src/features/dashboard/ledger.ts');
  const { dailyBackups, readDailyBackup, clearDailyBackups } = load('src/features/backup/automatic.ts');
  const run = (day, enabled = true) => dailyBackups(enabled, new Date(2026, 11, day, 0, 1));
  function save(amount) {
    storage.set(storageKeys.ledger, JSON.stringify({ ...emptyLedger, balances: { ...emptyLedger.balances, wallet: amount } }));
  }
  return { files, run, save, readDailyBackup, clearDailyBackups, storage, storageKeys };
}

test('first snapshot per active local day survives edits, failed rotation and recovery mode', async () => {
  const { files, run, save, readDailyBackup, clearDailyBackups, storage, storageKeys } = setup();
  assert.deepEqual((await run(1)).days, []);
  save(100);
  await Promise.all([run(1), run(1)]);
  save(200);
  await run(1);
  assert.equal((await readDailyBackup('2026-12-01')).ledger.balances.wallet, 100);
  await run(3);
  await run(7);
  storage.set(storageKeys.ledger, '{');
  assert.equal((await run(10)).failed, true);
  assert.equal(files.size, 3);
  assert.equal(files.has('pending.tmp'), false);
  save(500);
  assert.deepEqual((await run(10, false)).days, ['2026-12-07', '2026-12-03', '2026-12-01']);
  assert.deepEqual((await run(10)).days, ['2026-12-10', '2026-12-07', '2026-12-03']);
  assert.equal((await readDailyBackup('2026-12-10')).ledger.balances.wallet, 500);
  await assert.rejects(readDailyBackup('../other'));
  await clearDailyBackups();
  assert.equal(files.size, 0);
});
