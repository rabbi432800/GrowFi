const test = require('node:test');
const assert = require('node:assert/strict');
const { typescriptLoader } = require('./loadTypeScript.cjs');

function setup() {
  const values = new Map();
  const state = { files: new Map(), folder: {}, staged: false };
  const platform = { OS: 'android' };
  const load = typescriptLoader({
    'react-native': { Platform: platform },
    '@react-native-async-storage/async-storage': {
      getItem: async key => values.get(key) ?? null,
      multiSet: async pairs => {
        for (const [key, value] of pairs) {
          values.set(key, value);
          if (state.fail) { state.fail = false; throw new Error('Storage full'); }
        }
      },
      multiRemove: async keys => keys.forEach(k => values.delete(k)),
      multiGet: async keys => keys.map(key => [key, values.get(key) ?? null]),
    },
    'expo-file-system': {
      Directory: class {
        static async pickDirectoryAsync() { return state.folder; }
        create() {}
      },
      Paths: { document: 'docs', cache: 'cache' },
      File: class {
        constructor(...parts) { this.name = parts.at(-1); }
        get exists() { return state.files.has(this.name); }
        async base64() { return state.files.get(this.name); }
        create() { state.staged = true; }
        async write(chunk, { append, encoding }) {
          if (encoding === 'base64') return state.files.set(this.name, chunk);
          this.data = append ? this.data + chunk : chunk; }
        async copy(folder) { assert.equal(folder, state.folder); state.result = this.data; }
        delete() { state.files.delete(this.name); state.staged = false; }
      },
    },
  });
  const { storageKeys: keys } = load('src/features/appStorage.ts');
  const { emptyLedger, restoreLedger } = load('src/features/dashboard/ledger.ts');
  const { importDeposits2026 } = load('src/features/investments/deposits2026.ts');
  const ledger = importDeposits2026(emptyLedger, structuredClone(require('./depositFixtures.cjs')));
  return { platform, state, values, keys, ledger, restoreLedger, ...load('src/features/backup/restoreBackup.ts'), ...load('src/features/backup/exportBackup.ts') };
}

test('backup preserves settings and historical attachments once, excluding recovery data', async () => {
  const { state, values, keys, ledger, restoreLedger, exportBackup } = setup();
  const plan = ledger.investments[0];
  const doc = { name: 'A.pdf', uri: '12-A.pdf' };
  plan.documents = [doc];
  plan.revisions = [{ at: 1, before: { ...require('./depositFixtures.cjs')[0],
    documents: [doc, { name: 'B.pdf', uri: '13-B.pdf' }] } }];
  state.files.set(doc.uri, 'YQ==');
  state.files.set('13-B.pdf', 'Yg==');
  values.set(keys.profileName, 'Test');
  values.set(keys.damaged, 'excluded');
  values.set(keys.ledger, JSON.stringify(ledger));
  assert.equal(await exportBackup(), 'saved');
  assert.equal(state.staged, false);
  const backup = JSON.parse(state.result);
  assert.equal(backup.version, 1);
  assert.equal(backup.settings.profileName, 'Test');
  assert.ok(!state.result.includes('excluded'));
  assert.deepEqual(backup.ledger, restoreLedger(values.get(keys.ledger)));
  assert.deepEqual(backup.attachments, [{ name: doc.uri, base64: 'YQ==' }, { name: '13-B.pdf', base64: 'Yg==' }]);
});

test('missing documents, damaged ledger and cancellation leave no published backup', async () => {
  const { state, values, keys, ledger, exportBackup, MissingDocument } = setup();
  ledger.investments[0].documents = [{ name: 'Lost', uri: '1-Lost.pdf' }];
  values.set(keys.ledger, JSON.stringify(ledger));
  await assert.rejects(exportBackup(), MissingDocument);
  values.set(keys.ledger, '{');
  await assert.rejects(exportBackup());
  state.folder = null;
  assert.equal(await exportBackup(), null);
  assert.equal(state.staged, false);
  assert.equal(state.result, undefined);
});

test('native restore preserves originals, rolls back a partial write and supports retry and web import', async () => {
  const { platform, state, values, keys, ledger, exportBackup, parseBackup, restoreBackup } = setup();
  ledger.investments[0].documents = [{ name: 'A.pdf', uri: '12-A.pdf' }];
  state.files.set('12-A.pdf', 'YQ==');
  values.set(keys.ledger, JSON.stringify(ledger));
  values.set(keys.language, 'bn');
  await exportBackup();
  const preview = parseBackup(state.result);
  state.files.set('12-A.pdf', 'Yg==');
  values.set(keys.ledger, 'previous');
  values.set(keys.profileName, 'Original');
  values.set(keys.damaged, 'damaged');
  const before = new Map(values);
  state.fail = true;
  await assert.rejects(restoreBackup(preview), /Storage full/);
  assert.deepEqual(values, before);
  assert.deepEqual([...state.files], [['12-A.pdf', 'Yg==']]);
  await restoreBackup(preview);
  const uri = () => JSON.parse(values.get(keys.ledger)).investments[0].documents[0].uri;
  assert.equal(state.files.get(uri()), 'YQ==');
  assert.equal(state.files.get('12-A.pdf'), 'Yg==');
  assert.equal(values.get(keys.recovery), values.get(keys.ledger));
  assert.equal(values.get(keys.language), 'bn');
  assert.ok(!values.has(keys.profileName) && !values.has(keys.damaged));
  platform.OS = 'web';
  await restoreBackup(preview);
  assert.equal(uri(), 'data:application/pdf;base64,YQ==');
});

test('reject invalid settings, records, versions and broken or unsafe attachments before writing', async () => {
  const { state, values, keys, ledger, exportBackup, parseBackup } = setup();
  values.set(keys.ledger, JSON.stringify(ledger));
  await exportBackup();
  for (const change of [
    x => x.version++,
    x => x.settings.theme = 'unknown',
    x => x.ledger.balances.wallet = 0.2,
    x => x.attachments.push({ name: '1-file', base64: 'YQ==' }),
    ...['12-missing.pdf', '../other', 'data:text/html;base64,YQ=='].map(uri =>
      x => x.ledger.investments[0].documents.push({ name: 'doc', uri })),
  ]) {
    const data = JSON.parse(state.result);
    change(data);
    assert.throws(() => parseBackup(JSON.stringify(data)));
  }
  assert.equal(values.size, 1);
});
