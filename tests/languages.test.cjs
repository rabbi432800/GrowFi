const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const { typescriptLoader } = require('./loadTypeScript.cjs');
const load = typescriptLoader();
const { translate } = load('src/features/i18n/messages.ts');

test('Bengali and German messages preserve every interpolation variable', () => {
  const variables = text => (text.match(/\{\w+\}/g) || []).sort();
  for (const [file, name] of [['i18n/messages.ts', 'messages'], ['signature/copy.ts', 'copy']]) {
    const source = fs.readFileSync(path.join(__dirname, '../src/features', file), 'utf8');
    const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest);
    const table = tree.statements.filter(ts.isVariableStatement).flatMap(s => s.declarationList.declarations)
      .find(d => d.name.text === name).initializer;
    let rows = 0;
    function check(node) {
      if (ts.isPropertyAssignment(node) && ts.isArrayLiteralExpression(node.initializer)) {
        const key = node.name.text;
        const pair = node.initializer.elements;
        assert.equal(pair.length, 2);
        for (const value of pair) {
          const text = value.text ?? translate('bn', key);
          assert.ok(text.trim(), key);
          assert.deepEqual(variables(text), variables(key), key);
        }
        rows++;
      }
      ts.forEachChild(node, check);
    }
    check(table);
    assert.ok(rows > 100);
  }
});

test('reminder language changes preserve identifiers, dates and user-entered goal names', () => {
  const { dreamReminders } = load('src/features/dreams/model.ts');
  const now = new Date('2026-01-01T12:00:00').getTime();
  const goals = [{ id: 'g', name: 'Interest · my goal', reminders: true, due: '2026-02-15',
    target: 50000, allocations: [], milestones: [], history: [] }];
  const english = dreamReminders(goals, now);
  assert.equal(english.length, 2);
  for (const lang of ['bn', 'de']) {
    const rows = dreamReminders(goals, now, lang);
    assert.equal(rows.length, english.length);
    rows.forEach(({ id, at, body }, index) => {
      assert.equal(id, english[index].id);
      assert.equal(at, english[index].at);
      assert.ok(body.startsWith(goals[0].name));
      assert.notEqual(body, english[index].body);
    });
  }
  assert.equal(translate('bn', 'Add {kind}', { kind: 'DPS' }), 'DPS যোগ করুন');
  assert.equal(translate('de', 'Add {kind}', { kind: 'FDR' }), 'FDR hinzufügen');
});

test('deposit notifications keep their original schedule when translated', () => {
  const { reminders } = load('src/features/investments/portfolio.ts');
  const { demoLedger } = load('src/features/investments/demo.ts');
  const plans = demoLedger('2026-12-01').investments.map(item => ({ ...item, reminder: 1 }));
  const english = reminders(plans, 0);
  assert.ok(english.length);
  for (const language of ['bn', 'de']) {
    const localized = reminders(plans, 0, language);
    assert.deepEqual(localized.map(({ id, at }) => [id, at]), english.map(({ id, at }) => [id, at]));
    localized.forEach((row, index) => assert.notEqual(row.body, english[index].body));
  }
});
