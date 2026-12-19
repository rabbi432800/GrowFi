const test = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { typescriptLoader } = require('./loadTypeScript.cjs');

function setup() {
  const data = new Map();
  const storage = {
    getAllKeys: async () => [...data.keys()],
    setItem: async (key, value) => data.set(key, value),
    multiRemove: async keys => keys.forEach(key => data.delete(key)),
  };
  const load = typescriptLoader({ '@react-native-async-storage/async-storage': storage });
  return { data, ...load('src/features/appStorage.ts'), ...load('src/features/guide/guideStorage.ts') };
}

test('guide opens on a clean install, stays dismissed after finance reset and returns after full reset', async () => {
  const { data, storageKeys, shouldShowGuide, dismissGuide, removeStoredData } = setup();
  data.set('unrelated', 'test');
  assert.equal(await shouldShowGuide(), true);
  for (const key of [storageKeys.ledger, storageKeys.damaged, storageKeys.recovery, storageKeys.profileName, storageKeys.theme]) {
    data.set(key, 'existing');
    assert.equal(await shouldShowGuide(), false);
    data.delete(key);
  }
  await dismissGuide();
  assert.equal(await shouldShowGuide(), false);
  await removeStoredData('finance');
  assert.equal(await shouldShowGuide(), false);
  await removeStoredData('all');
  assert.equal(await shouldShowGuide(), true);
});

test('guide supports language selection, skip, back and finish in all three languages', async () => {
  const { translate, locales } = typescriptLoader()('src/features/i18n/messages.ts');
  for (const language of Object.keys(locales)) {
    let index = 0, closed = 0, saved = 0, selected;
    const buttons = [];
    const wrap = ({ children }) => React.createElement('div', null, children);
    const load = typescriptLoader({
      react: { ...React, useState: value => value === 0 ? [index, next => { index = next; }] : React.useState(value) },
      'react-native': { Text: wrap, View: wrap, StyleSheet: { create: value => value },
        Pressable: props => { buttons.push(props.onPress); return wrap(props); } },
      '@react-native-vector-icons/feather': { Feather: () => null },
      '../dashboard/LedgerProvider': {}, '../dashboard/ledger': {},
      '../ui/BottomSheet': { BottomSheet: wrap },
      '../theme/AppThemeProvider': { useAppTheme: () => ({ colors: {} }), createThemedStyles: () => () => ({}) },
      './guideStorage': { dismissGuide: async () => { saved++; } },
      '../i18n/LanguageProvider': { useLanguage: () => ({ language, locale: locales[language],
        t: key => translate(language, key), changeLanguage: async code => { selected = code; } }) },
    });
    const { UserGuide } = load('src/features/guide/UserGuide.tsx');
    function render() {
      buttons.length = 0;
      return renderToStaticMarkup(React.createElement(UserGuide, { onClose: () => { closed++; } }));
    }
    assert.ok(render().includes(translate(language, 'Welcome to GrowFi')));
    await buttons[0]();
    assert.equal(selected, 'bn');
    buttons.at(-2)();
    assert.equal(closed, 1);
    render();
    buttons.at(-1)();
    assert.ok(render().includes(translate(language, 'Set your starting balance')));
    buttons.at(-2)();
    assert.equal(index, 0);
    for (let i = 0; i < 4; i++) { render(); buttons.at(-1)(); }
    assert.ok(render().includes(translate(language, 'Get started')));
    buttons.at(-1)();
    assert.equal(closed, 2);
    assert.equal(saved, 2);
  }
});
