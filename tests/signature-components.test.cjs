const assert = require('node:assert/strict');
const test = require('node:test');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { typescriptLoader } = require('./loadTypeScript.cjs');

const { translate, isMessage, locales } = typescriptLoader()('src/features/i18n/messages.ts');
function setup({ dimensions = { width: 390, height: 844, fontScale: 1 }, language = 'en', periodControl, hasHistory = false, params = {}, visible, loadError = false, mode = 'light', hasLedger = true }) {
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
    ...(periodControl && { react: { ...React, useState: initial => [
      periodControl.state?.get(initial) ?? initial, value => { (periodControl.state ??= new Map()).set(initial, value); },
    ] } }),
    'expo-image-picker': {},
    './AboutGrowFi': { AboutGrowFi: () => null },
    './CreatorSection': { CreatorSection: () => null },
    '../brand': { creator: { name: 'Test', links: { github: 'https://github.com/example' } } },
    'react-native': { Image: wrap('image-placeholder'), TextInput: wrap('input-placeholder'), Pressable, Text: wrap('span'), View: wrap('div'), ScrollView: wrap('main'),
      FlatList: ({ data, renderItem, keyExtractor, ListHeaderComponent, ListFooterComponent, ListEmptyComponent }) =>
        React.createElement('section', null, ListHeaderComponent, data.length ? data.map((item, index) =>
          React.createElement(React.Fragment, { key: keyExtractor(item, index) }, renderItem({ item, index }))) : ListEmptyComponent, ListFooterComponent),
      StyleSheet: { absoluteFill: {}, create: (styles) => styles, flatten: (styles) => Object.assign({}, ...styles) },
      useWindowDimensions: () => dimensions, Animated: { ...animated, event: () => ({}) }, Platform: { OS: 'android' }, AppState: {} },
    'react-native-safe-area-context': { SafeAreaView: wrap('main'), useSafeAreaInsets: () => ({ left: 0, right: 0 }) },
    'react-native-gesture-handler': { GestureDetector: wrap('div'), GestureHandlerRootView: wrap('div'),
      useNativeGesture: () => ({}), usePanGesture: config => { if (periodControl) periodControl.swipe = config.onDeactivate; return {}; }, useSimultaneousGestures: () => ({}) },
    '@react-native-vector-icons/feather': { Feather: () => null },
    'expo-router': {
      useLocalSearchParams: () => params,
      Link: ({ href, asChild, children }) => {
        if (asChild) assert.ok(!Array.isArray(children.props.style), 'Expo Router Slot requires a flattened child style');
        return React.createElement('a', { href }, children);
      },
      router: { canGoBack: () => hasHistory, back: () => navigated.push('back'), replace: route => navigated.push(route),
        push: (route) => navigated.push(route), navigate: (route) => navigated.push(route) }, useIsFocused: () => false, useFocusEffect: () => {},
    },
    'react-native-svg': { __esModule: true, default: wrap('svg'), Circle: () => null,
      Ellipse: () => null, G: wrap('g'), Path: () => null },
    '../theme/AppThemeProvider': { useAppTheme: () => ({ mode, colors }), createThemedStyles: (fn) => () => fn(colors) },
    '../ui/WealthOrbitLoader': { WealthOrbitLoader: ({ text, size }) => React.createElement('span', { 'data-orbit-size': size }, text) },
    '../ui/BottomSheet': { BottomSheet: ({ visible, children }) => visible ? children : null },
    './DashboardCover': { DashboardCover: ({ balance, balanceVisible }) => balanceVisible ? React.createElement('span', { 'data-wallet': balance }) : null },
    './SpendingBreakdown': { SpendingBreakdown: () => null },
    '../i18n/LanguageProvider': { useLanguage: () => ({
      translateLabel: label => isMessage(label) ? translate(language, label) : label,
      language, locale: locales[language], t: (label, values) => translate(language, label, values),
      formatLoanDate: value => new Date(value + 'T12:00:00').toLocaleDateString(locales[language]),
      dateLabel: new Intl.DateTimeFormat('en-GB'),
      fullDateLabel: new Intl.DateTimeFormat('en-GB'),
      monthLabel: new Intl.DateTimeFormat('en-BD', { month: 'long', year: 'numeric' }),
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

test('Dashboard has one Set budget link in the quick actions below the period tabs', () => {
  const { load } = setup({ visible: true });
  const { FinanceScreen } = load('src/features/dashboard/FinanceScreen.tsx');
  const html = renderToStaticMarkup(React.createElement(FinanceScreen, { page: 'dashboard' }));
  assert.equal((html.match(/href="\/budget"/g) ?? []).length, 1);
  assert.equal((html.match(/>Set budget</g) ?? []).length, 1);
  assert.match(html, /href="\/expense-category".*>Category</);
  assert.match(html, /Transfer money.*href="\/investments".*>Savings</);
  assert.match(html, /Today.*This month.*Available budget.*Quick Menu.*Transfer money.*Borrow &amp; Lend.*href="\/budget".*Set budget/);
  assert.equal((html.match(/100%<\/span><span>Available budget<\/span>/g) ?? []).length, 1);
  assert.match(html, /৳0\.00<\/span><span>Income<\/span>/);
  assert.doesNotMatch(html, /Income minus expenses/);
  assert.equal((html.match(/data-orbit-size="28"/g) ?? []).length, 1);
});

test('Protected Money Log shares activity controls and only lists protected entries', () => {
  const { load, ledger, buttons } = setup({ visible: true });
  const { FinanceScreen } = load('src/features/dashboard/FinanceScreen.tsx');
  const timestamp = Date.now();
  ledger.entries.push(
    { kind: 'expense', amount: 2400, note: 'Paid lunch', timestamp, account: 'wallet' },
    { kind: 'protected', amount: 3500, note: 'Skipped coffee', timestamp },
  );
  const log = renderToStaticMarkup(React.createElement(FinanceScreen, { page: 'protected' }));
  assert.match(log, /Protected Money Log.*Filter.*Per page.*Add entry.*Skipped coffee.*৳35.00/);
  assert.doesNotMatch(log, /Paid lunch|All types/);
  assert.ok(buttons.some(b => b.label === 'Add Protected Money'));
  assert.ok(buttons.some(b => b.label === 'Reports'));
  const activity = renderToStaticMarkup(React.createElement(FinanceScreen, { page: 'activity' }));
  assert.match(activity, /All types.*Paid lunch.*Skipped coffee/);
});

test('dashboard defaults to today and switches one budget panel by tab or swipe', () => {
  const periodControl = {};
  const { load, ledger, buttons } = setup({ visible: true, periodControl });
  const { DashboardOverview } = load('src/features/dashboard/DashboardOverview.tsx');
  const { summarize } = load('src/features/dashboard/ledger.ts');
  const { pocketMoneyId, summarizeBudget } = load('src/features/budget/budget.ts');
  const now = new Date(2026, 7, 20, 12);
  const entries = [...ledger.entries, { kind: 'expense', amount: 500, timestamp: +now, budgetCategoryId: pocketMoneyId }];
  const budget = summarizeBudget(entries, { categories: [], pocket: { Today: 2_000, 'This week': 5_000, 'This month': 10_000 } }, now);
  const render = () => renderToStaticMarkup(React.createElement(DashboardOverview, {
    totals: summarize(entries, now), budget, onOpenProtected() {},
  }));
  const daily = render();
  assert.match(daily, /75%<\/span><span>Available budget/);
  assert.doesNotMatch(daily, /95%|Income minus expenses/);
  buttons.find(b => b.role === 'tab' && b.label === 'This month').onPress();
  const monthly = render();
  assert.match(monthly, /95%<\/span><span>Available budget/);
  assert.doesNotMatch(monthly, /75%/);
  periodControl.swipe({ translationX: 55, canceled: true });
  assert.equal(render(), monthly);
  periodControl.swipe({ translationX: 55 });
  assert.equal(render(), daily);
  periodControl.swipe({ translationX: -55 });
  assert.equal(render(), monthly);
  buttons.find(b => b.role === 'tab' && b.label === 'Today').onPress();
  assert.equal(render(), daily);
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

test('custom categories appear in the category editor and only on expense entries', () => {
  const { load, ledger } = setup({ visible: true });
  ledger.budget = { categories: [{ id: 'bus', name: 'Bus fare', limit: 0 }] };
  const { default: Categories } = load('src/app/expense-category.tsx');
  const { FinanceScreen } = load('src/features/dashboard/FinanceScreen.tsx');
  const page = renderToStaticMarkup(React.createElement(Categories));
  assert.match(page, /Expense Category.*Bus fare.*No limit.*Food/);
  assert.doesNotMatch(page, /input-placeholder|Remove category|Add category/);
  const entry = (initialEntryKind) => renderToStaticMarkup(React.createElement(FinanceScreen, {
    page: 'entry', initialEntryKind, onCloseAction() {},
  }));
  assert.match(entry('expense'), /Expense Category.*Bus fare/);
  assert.doesNotMatch(entry('income'), /Bus fare/);
});

test('dashboard current balance excludes bank, mobile and stored cash', () => {
  const { load, ledger } = setup({ visible: true });
  const { FinanceScreen } = load('src/features/dashboard/FinanceScreen.tsx');
  Object.assign(ledger.balances, { city: 50000, bkash: 20000, stored: 10000 });
  for (const wallet of [123456, 0, -100]) {
    ledger.balances.wallet = wallet;
    const html = renderToStaticMarkup(React.createElement(FinanceScreen, { page: 'dashboard' }));
    assert.ok(html.includes(`data-wallet="${wallet}"`));
  }
});

test('custom banks appear in cash accounts and the expense account picker', () => {
  const { load, ledger } = setup({ visible: true });
  ledger.banks = { 'bank-1': { name: 'Test Bank' } };
  ledger.balances['bank-1'] = 2000;
  const { FinanceScreen } = load('src/features/dashboard/FinanceScreen.tsx');
  const cash = renderToStaticMarkup(React.createElement(FinanceScreen, { page: 'cash' }));
  assert.match(cash, /Test Bank/);
  assert.doesNotMatch(cash, /Add bank|Edit bank|Cash &amp; Bank/);
  const entry = renderToStaticMarkup(React.createElement(FinanceScreen, { page: 'entry', onCloseAction() {} }));
  assert.match(entry, /Test Bank/);
});

test('bank editing shows name and type, with no amount control', () => {
  const { load, ledger } = setup({ visible: true });
  const { BankEditor } = load('src/features/dashboard/BankEditor.tsx');
  const edit = renderToStaticMarkup(React.createElement(BankEditor, { ledger, id: 'city', onClose() {} }));
  assert.match(edit, /Bank name.*Account type.*Savings account.*Current account/);
  assert.doesNotMatch(edit, /Opening balance/);
  assert.equal((edit.match(/<input-placeholder/g) ?? []).length, 1);
  const { FinanceScreen } = load('src/features/dashboard/FinanceScreen.tsx');
  const direct = renderToStaticMarkup(React.createElement(FinanceScreen, { page: 'set-balance', onCloseAction() {} }));
  assert.doesNotMatch(direct, /City Bank|DBBL|bKash/);
  assert.match(direct, /Wallet/);
});

test('Setup manages both banks and categories while Budget only edits limits', () => {
  const { load, ledger, buttons, navigated } = setup({ visible: true });
  ledger.banks = { 'bank-1': { name: 'Salary bank' } };
  ledger.balances['bank-1'] = 2000;
  ledger.budget = { categories: [{ id: 'bus', name: 'Bus fare', limit: 0 }] };
  const Setup = load('src/app/setup.tsx').default;
  const html = renderToStaticMarkup(React.createElement(Setup));
  buttons.find(button => button.label === 'Back').onPress();
  assert.deepEqual(navigated, ['/profile']);
  assert.match(html, /Setup.*Banks.*Add bank.*Edit bank.*Salary bank.*Cash accounts.*Wallet.*Stored.*Expense Category.*Add category.*Bus fare/);
  const Budget = load('src/app/budget.tsx').default;
  const budget = renderToStaticMarkup(React.createElement(Budget));
  assert.match(budget, /Bus fare.*Monthly limit/);
  assert.doesNotMatch(budget, /Add category|Remove category|Category name/);
});

test('Accounts shortcut closes the setup balance editor and opens Accounts', () => {
  const { load, buttons, navigated } = setup({ visible: true });
  const { FinanceScreen } = load('src/features/dashboard/FinanceScreen.tsx');
  let closed = false;
  renderToStaticMarkup(React.createElement(FinanceScreen, {
    page: 'set-balance', initialCashAccount: 'stored', onCloseAction() { closed = true; },
  }));
  assert.ok(!buttons.some(({ label }) => label === 'Balance Check'));
  buttons.find(({ label }) => label === 'Accounts').onPress();
  assert.equal(closed, true);
  assert.deepEqual(navigated, ['/cash-bank']);
});

test('investment overview, calculator, details, payment and reports render with the privacy gate', () => {
  for (const visible of [true, false]) {
    const params = { kind: 'DPS', action: 'calculator' };
    const { load, ledger } = setup({ visible, params, mode: 'dark' });
    const { openInvestment } = load('src/features/investments/book.ts');
    const created = openInvestment(ledger, {
      name: 'Private deposit', bank: 'Institution', number: '', source: 'wallet', kind: 'DPS', amount: 500000,
      opened: '2020-01-01', maturity: '2023-01-01', first: '2020-01-01', due: 1, rate: 8, tax: 0, duty: 0,
      charges: 0, duration: 36, unit: 'Months', method: 'Compound', frequency: 'Monthly', basis: 365,
      payout: 'At maturity', timing: 'End', reminder: null, autoRenew: false, notes: '', nominee: '', documents: [],
    });
    ledger.investments = created.investments;
    const render = name => renderToStaticMarkup(React.createElement(load('src/app/' + name + '.tsx').default));
    const overview = render('investments');
    assert.equal(overview.includes('Private deposit'), visible);
    assert.doesNotMatch(overview, /Add DPS|Add FDR/);
    assert.equal(render('investment').includes('Annual interest'), visible);
    params.id = ledger.investments[0].id;
    params.action = 'details';
    assert.equal(render('investment').includes('Installment schedule'), visible);
    params.action = 'pay';
    params.index = '0';
    assert.equal(render('investment').includes('Pay installment'), visible);
    assert.equal(render('investment-reports').includes('By institution'), visible);
  }
});

test('demo details have no live payment or edit controls', () => {
  const { load } = setup({ visible: true, params: { id: 'demo-DPS', action: 'edit' } });
  const html = renderToStaticMarkup(React.createElement(load('src/app/investment.tsx').default));
  assert.match(html, /Demo · Read only.*Sample DPS.*6\.50%/);
  assert.doesNotMatch(html, /Edit information|Pay installment|Reverse transaction|Save changes/);
});

test('Savings shows the two demo plans when empty even with real balances hidden', () => {
  const { load, ledger } = setup({ visible: false });
  const screen = load('src/app/investments.tsx').default;
  const html = renderToStaticMarkup(React.createElement(screen));
  assert.match(html, /Demo · Read only.*Example Bank · DPS.*6\.50%.*Example Bank · FDR.*7\.00%/s);
  assert.doesNotMatch(html, /1234\.56/);
  assert.equal(ledger.investments, undefined);
});

test('Back uses navigation history before the fallback destination', () => {
  for (const route of ['setup', 'budget', 'expense-category', 'cash-bank', 'activity', 'protected-money', 'about', 'privacy']) {
    const { load, buttons, navigated } = setup({ hasHistory: true, visible: true });
    renderToStaticMarkup(React.createElement(load('src/app/' + route + '.tsx').default));
    const back = buttons.filter(button => button.label === 'Back');
    assert.equal(back.length, 1, route);
    back[0].onPress();
    assert.deepEqual(navigated, ['back'], route);
  }
});

test('protected summary and chart agree across a Monday week and year boundary', () => {
  const { load, buttons } = setup({ visible: true });
  const { ProtectedChart, ProtectedSummary } = load('src/features/dashboard/ProtectedChart.tsx');
  const now = new Date(2025, 0, 2, 12);
  const entries = [[2, 100], [1, 200], [-1, 400], [-2, 800]].map(([day, amount]) => ({
    kind: 'protected', note: 'Coffee', timestamp: +new Date(2025, 0, day), amount,
  }));
  entries.push({ kind: 'expense', timestamp: +now, amount: 1200, note: 'Lunch' });
  const opened = [];
  const summary = renderToStaticMarkup(React.createElement(ProtectedSummary, {
    entries, now, open: period => opened.push(period),
  }));
  assert.match(summary, /Today.*৳1\.00.*This week.*৳7\.00.*This month.*৳3\.00/);
  buttons.forEach(button => button.onPress());
  assert.deepEqual(opened, ['Daily', 'Weekly', 'Monthly']);
  for (const [initial, expected] of Object.entries({ Daily: 100, Weekly: 700, Monthly: 300, Yearly: 300 })) {
    const chart = renderToStaticMarkup(React.createElement(ProtectedChart, {
      entries, now, initial, children: selected => {
        assert.equal(selected.total, expected);
        assert.deepEqual(selected.purposes, [{ label: 'Coffee', amount: expected }]);
        return null;
      },
    }));
    assert.match(chart, /Daily.*Weekly.*Monthly.*Yearly/);
  }
});

test('protected charts switch by tab and swipe while retaining the selected day', () => {
  const periodControl = {};
  const { load, buttons } = setup({ visible: true, periodControl });
  const { ProtectedChart } = load('src/features/dashboard/ProtectedChart.tsx');
  const now = new Date(2026, 11, 19, 12);
  const entries = [['Coffee', 100], ['coffee', 200], ['Bus', 100]].map(([note, amount]) => ({
    kind: 'protected', note, amount, timestamp: +new Date(2026, 11, 18, 12),
  }));
  const render = () => {
    buttons.length = 0;
    return renderToStaticMarkup(React.createElement(ProtectedChart, {
      entries, now, initial: 'Daily', children: summary => 'Total ' + summary.total,
    }));
  };
  assert.match(render(), /By time.*By purpose.*Total 0/);
  buttons.find(b => b.label?.includes('৳4.00')).onPress();
  buttons.find(b => b.label === 'By purpose').onPress();
  const breakdown = render();
  assert.match(breakdown, /Total 400.*Coffee.*75%.*৳3.00.*Bus.*25%.*৳1.00/);
  periodControl.swipe({ translationX: 60 });
  const time = render();
  assert.match(time, /Total 400/);
  assert.doesNotMatch(time, /Coffee/);
  periodControl.swipe({ translationX: -60 });
  assert.equal(render(), breakdown);
});

test('protected purpose preview expands and collapses without changing the selected total', () => {
  const periodControl = {};
  const { load, buttons } = setup({ visible: true, periodControl });
  const { ProtectedChart } = load('src/features/dashboard/ProtectedChart.tsx');
  const now = new Date(2026, 11, 19, 12);
  const entries = ['Coffee', 'Bus', 'Snacks', 'Taxi'].map((note, i) => ({
    kind: 'protected', note, amount: 400 - i * 100, timestamp: +now,
  }));
  const render = () => {
    buttons.length = 0;
    return renderToStaticMarkup(React.createElement(ProtectedChart, {
      entries, now, initial: 'Weekly', children: summary => 'Total ' + summary.total,
    }));
  };
  render();
  buttons.find(b => b.label === 'By purpose').onPress();
  const preview = render();
  assert.match(preview, /Total 1000.*Coffee.*Bus.*Snacks.*Show all/);
  assert.doesNotMatch(preview, /Taxi/);
  buttons.find(b => b.label === 'Show all').onPress();
  assert.match(render(), /Total 1000.*Taxi.*10%.*৳1.00.*Show less/);
  buttons.find(b => b.label === 'Show less').onPress();
  assert.equal(render(), preview);
});

test('DPS calculator and reports use the selected language throughout', () => {
  for (const [language, rate, institution] of [['bn', 'বার্ষিক সুদ', 'প্রতিষ্ঠান অনুযায়ী'], ['de', 'Jahreszins', 'Nach Institut']]) {
    const { load } = setup({ visible: true, language, params: { kind: 'DPS', action: 'calculator' } });
    const render = name => renderToStaticMarkup(React.createElement(load('src/app/' + name + '.tsx').default));
    const calculator = render('investment');
    assert.ok(calculator.includes(rate));
    assert.doesNotMatch(calculator, /Annual interest|First installment|\{kind\}/);
    const report = render('investment-reports');
    assert.ok(report.includes(institution));
    assert.doesNotMatch(report, /By institution|Filter reports|No matching activity/);
  }
});

test('privacy policy is readable offline in every language and returns to settings', () => {
  for (const [language, heading] of [['en', 'Backups and sharing'], ['bn', 'ব্যাকআপ ও শেয়ার'], ['de', 'Sicherungen und Weitergabe']]) {
    const { load, buttons, navigated } = setup({ language, visible: false, hasLedger: false });
    const html = renderToStaticMarkup(React.createElement(load('src/app/privacy.tsx').default));
    assert.ok(html.includes(heading));
    assert.match(html, /JSON.*CSV/);
    assert.doesNotMatch(html, /\{date\}/);
    buttons.find(button => button.label === translate(language, 'Back')).onPress();
    assert.deepEqual(navigated, ['/profile']);
  }
});

test('ledger loading and retry are mutually exclusive in each language', () => {
  for (const [language, loading, failure, retryLabel] of [
    ['en', 'Loading GrowFi…', 'Could not load your records.', 'Try again'],
    ['bn', 'GrowFi লোড হচ্ছে…', 'আপনার হিসাব লোড করা যায়নি।', 'আবার চেষ্টা করুন'],
    ['de', 'GrowFi wird geladen…', 'Deine Einträge konnten nicht geladen werden.', 'Erneut versuchen'],
  ]) {
    const { load, buttons } = setup({ language });
    const { LedgerState } = load('src/features/dashboard/LedgerState.tsx');
    let attempts = 0;
    const render = failed => renderToStaticMarkup(React.createElement(LedgerState, {
      failed, retry: () => { attempts++; },
    }));
    assert.ok(render(false).includes(loading));
    assert.equal(buttons.length, 0);
    const html = render(true);
    assert.ok(html.includes(failure) && html.includes(retryLabel));
    assert.ok(!html.includes(loading));
    assert.equal(buttons.length, 1);
    assert.equal(attempts, 0);
    buttons[0].onPress();
    assert.equal(attempts, 1);
  }
});

test('activity keeps controls, empty feedback and pagination on short and scaled screens', () => {
  for (const dimensions of [
    { width: 320, height: 640, fontScale: 1 },
    { width: 720, height: 360, fontScale: 1 },
    { width: 390, height: 800, fontScale: 1.6 },
  ]) {
    const { load, ledger } = setup({ visible: true, dimensions });
    const { FinanceScreen } = load('src/features/dashboard/FinanceScreen.tsx');
    const render = () => renderToStaticMarkup(React.createElement(FinanceScreen, { page: 'activity' }));
    assert.match(render(), /All types.*Your entries will appear here/);
    for (let i = 0; i < 11; i++) {
      ledger.entries.push({ kind: 'income', amount: 500, note: 'Payment ' + i, timestamp: Date.now(), account: 'wallet' });
    }
    const html = render();
    assert.match(html, /All types.*Payment 0.*Payment 9.*Page 1 of 2/);
    assert.doesNotMatch(html, /Payment 10|Your entries will appear here/);
    assert.equal(html.split('All types').length, 2);
  }
});
