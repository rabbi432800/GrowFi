const assert = require('node:assert/strict');
const test = require('node:test');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { typescriptLoader } = require('./loadTypeScript.cjs');

function setup({ visible, loadError = false, mode = 'light', hasLedger = true }) {
  const buttons = [];
  const navigated = [];
  const { palettes } = typescriptLoader()('src/features/theme/palettes.ts');
  const colors = palettes[mode];
  const wrap = (tag) => ({ children }) => React.createElement(tag, null, children);
  const animated = {
    Value: class { interpolate(config) { return { ...config, interpolate: this.interpolate }; } },
    multiply: () => ({ interpolate: animated.Value.prototype.interpolate }), View: wrap('div'),
  };
  const Pressable = ({ children, accessibilityLabel, accessibilityRole, onPress }) => {
    buttons.push({ label: accessibilityLabel, role: accessibilityRole, onPress });
    return React.createElement('button', { 'aria-label': accessibilityLabel }, children);
  };
  const ledger = { balances: { stored: 0, wallet: 123_456, city: 0, dbbl: 0, bkash: 0 }, entries: [], loans: [],
    signature: { incomeDate: '2026-08-25' } };
  const mocks = {
    'react-native': { Pressable, Text: wrap('span'), View: wrap('div'), ScrollView: wrap('main'),
      StyleSheet: { absoluteFill: {}, create: (styles) => styles, flatten: (styles) => Object.assign({}, ...styles) },
      useWindowDimensions: () => ({ width: 390, fontScale: 1 }), Animated: { ...animated, event: () => ({}) }, Platform: { OS: 'android' }, AppState: {} },
    'react-native-safe-area-context': { SafeAreaView: wrap('main'), useSafeAreaInsets: () => ({ left: 0, right: 0 }) },
    'react-native-gesture-handler': { GestureDetector: wrap('div'), GestureHandlerRootView: wrap('div'),
      useNativeGesture: () => ({}), usePanGesture: () => ({}), useSimultaneousGestures: () => ({}) },
    '@react-native-vector-icons/feather': { Feather: () => null },
    'expo-router': {
      Link: ({ href, asChild, children }) => {
        if (asChild) assert.ok(!Array.isArray(children.props.style), 'Expo Router Slot requires a flattened child style');
        return React.createElement('a', { href }, children);
      },
      router: { push: (route) => navigated.push(route) }, useIsFocused: () => false, useFocusEffect: () => {},
    },
    'react-native-svg': { __esModule: true, default: wrap('svg'), Circle: () => null,
      Ellipse: () => null, G: wrap('g'), Path: () => null },
    '../theme/AppThemeProvider': { useAppTheme: () => ({ mode, colors }), createThemedStyles: (fn) => () => fn(colors) },
    '../ui/WealthOrbitLoader': { WealthOrbitLoader: ({ text, size }) => React.createElement('span', { 'data-orbit-size': size }, text) },
    '../ui/BottomSheet': { BottomSheet: () => null },
    './DashboardCover': { DashboardCover: () => null },
    './SpendingBreakdown': { SpendingBreakdown: () => null },
    '../i18n/LanguageProvider': { useLanguage: () => ({
      language: 'en', locale: 'en-BD', t: (label) => label,
      formatAmount: (paisa) => `৳${(paisa / 100).toFixed(2)}`,
    }) },
    '../dashboard/LedgerProvider': { useLedger: () => ({ ledger: hasLedger ? ledger : null, loadError, balanceVisible: visible, toggleBalance() {}, retry() {} }) },
    './LedgerProvider': { useLedger: () => ({ ledger, balanceVisible: visible }) },
  };
  const load = typescriptLoader(mocks);
  return { load, buttons, ledger, navigated };
}

test('all dashboard cards route independently and only visible cards expose an allowance', () => {
  for (const visible of [false, true]) {
    const { load, ledger, buttons, navigated } = setup({ visible });
    const { SignatureCards } = load('src/features/signature/SignatureCards.tsx');
    const now = new Date(2026, 7, 20, 12);
    const html = renderToStaticMarkup(React.createElement(SignatureCards, { ledger, now, visible, inViewport: false }));
    const links = buttons.filter((item) => item.role === 'link');
    assert.equal(links.length, 3);
    links.forEach(({ onPress }) => onPress());
    assert.deepEqual(navigated, ['/safe-spend', '/pulse', '/bloom']);
    if (visible) {
      assert.match(html, /aria-label="GrowFi SafeSpend\. ৳246\.91"/);
      assert.match(html, /Insufficient data/);
    } else {
      assert.doesNotMatch(html, /246\.91|1234\.56|Level 1/);
      assert.match(html, /Hidden/);
    }
  }
});

test('Dashboard has one Set budget link in the quick actions between the summary sections', () => {
  const { load } = setup({ visible: true });
  const { FinanceScreen } = load('src/features/dashboard/FinanceScreen.tsx');
  const html = renderToStaticMarkup(React.createElement(FinanceScreen, { page: 'dashboard' }));
  assert.equal((html.match(/href="\/budget"/g) ?? []).length, 1);
  assert.equal((html.match(/>Set budget</g) ?? []).length, 1);
  assert.match(html, /Today.*Available budget.*Transfer money.*Borrow &amp; Lend.*href="\/budget".*Set budget.*This month.*Available budget/);
  assert.equal((html.match(/100%<\/span><span>Available budget<\/span>/g) ?? []).length, 2);
  assert.match(html, /৳0\.00<\/span><span>Total income<\/span>/);
  assert.doesNotMatch(html, /Income minus expenses/);
  assert.equal((html.match(/data-orbit-size="28"/g) ?? []).length, 1);
});

test('Dashboard shows the available budget as a percentage when limits are set', () => {
  const { load, ledger } = setup({ visible: true });
  const { DashboardOverview } = load('src/features/dashboard/DashboardOverview.tsx');
  const { summarize } = load('src/features/dashboard/ledger.ts');
  const { pocketMoneyId, summarizeBudget } = load('src/features/budget/budget.ts');
  const now = new Date(2026, 7, 20, 12);
  const entries = [...ledger.entries, { kind: 'expense', amount: 500, timestamp: +now, budgetCategoryId: pocketMoneyId }];
  const budget = summarizeBudget(entries, { categories: [], pocket: { Today: 2_000, 'This week': 5_000, 'This month': 10_000 } }, now);
  const html = renderToStaticMarkup(React.createElement(DashboardOverview, {
    totals: summarize(entries, now), budget, onOpenProtected() {},
  }));
  assert.match(html, /75%<\/span><span>Available budget<\/span>.*95%<\/span><span>Available budget<\/span>/);
  assert.doesNotMatch(html, /Income minus expenses/);
});

test('details use the shared loading, error and privacy gate before rendering financial children', () => {
  for (const scenario of [
    { visible: true, hasLedger: false, expected: /Loading GrowFi/, protectedContent: false },
    { visible: true, hasLedger: false, loadError: true, expected: /Try again/, protectedContent: false },
    { visible: false, mode: 'dark', expected: /Reveal financial details/, protectedContent: false },
    { visible: true, mode: 'dark', expected: /Hide financial details/, protectedContent: true },
  ]) {
    const { load } = setup(scenario);
    const { SignatureScreen } = load('src/features/signature/SignatureDetails.tsx');
    let called = false;
    const html = renderToStaticMarkup(React.createElement(SignatureScreen, { title: 'GrowFi Bloom',
      children: () => { called = true; return React.createElement('span', null, 'PRIVATE 1234.56'); },
    }));
    assert.match(html, scenario.expected);
    assert.equal(called, scenario.protectedContent);
    assert.equal(html.includes('PRIVATE 1234.56'), scenario.protectedContent);
  }
});
