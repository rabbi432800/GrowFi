import { Feather } from '@react-native-vector-icons/feather';
import { useContext, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BankEditor } from '../dashboard/BankEditor';
import { AccountIcon, FinanceScreen } from '../dashboard/FinanceScreen';
import { useAccounts } from '../dashboard/useAccounts';
import { defaultBankType, isBank, parseAmount } from '../dashboard/ledger';
import type { BankId, Ledger } from '../dashboard/ledger';
import { useLedger } from '../dashboard/LedgerProvider';
import { useLanguage } from '../i18n/LanguageProvider';
import { BackButton } from '../navigation/PageHeader';
import { BottomNavigationInset } from '../navigation/BottomNavigationInset';
import { Action, Field, Panel, useSignatureStyles, useSignatureTime, ValueRow } from '../signature/SignatureDetails';
import { readPlan } from '../signature/plan';
import { useAppTheme } from '../theme/AppThemeProvider';
import { BottomSheet } from '../ui/BottomSheet';
import { LedgerState } from '../dashboard/LedgerState';
import { budgetNameKey, plannedMonthlyBudget, summarizeBudget } from './budget';
import { expenseBudget } from './expenseCategories';
import type { BudgetPlan } from './budget';

const limitLabels = {
  Today: 'Daily limit (৳)',
  'This week': 'Weekly limit (৳)',
  'This month': 'Monthly limit (৳)',
} as const;

type CategoryDraft = { id: string; name: string; limit: string };

function inputAmount(amount: number) {
  return amount > 0 ? String(amount / 100) : '';
}

const categoryIcons = new Map<string, React.ComponentProps<typeof Feather>['name']>([
  ['default-food', 'coffee'], ['default-groceries', 'shopping-cart'], ['default-transport', 'truck'],
  ['default-rent', 'home'], ['default-utilities', 'zap'], ['default-phone', 'wifi'],
  ['default-health', 'heart'], ['default-education', 'book-open'], ['default-shopping', 'shopping-bag'],
  ['default-entertainment', 'film'],
]);

let nextCategoryId = 0;

type ScreenMode = 'budget' | 'categories' | 'setup';

export function BudgetScreen({ mode = 'budget' }: { mode?: ScreenMode }) {
  const styles = useSignatureStyles();
  const bottom = useContext(BottomNavigationInset);
  const { t } = useLanguage();
  const { ledger, loadError, retry } = useLedger();

  return (
    <SafeAreaView style={styles.screen} edges={['left', 'right']}>
      <View style={styles.toolbar}>
        <BackButton fallback={mode === 'setup' ? '/profile' : '/'} />
        <Text accessibilityRole="header" style={styles.screenTitle}>{t(mode === 'setup' ? 'Setup' : mode === 'categories' ? 'Expense Category' : 'Budget')}</Text>
      </View>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: 24 + bottom }]}
        keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        {ledger ? <BudgetForm ledger={ledger} mode={mode} /> : <LedgerState failed={loadError} retry={retry} />}
      </ScrollView>
    </SafeAreaView>
  );
}

function AccountSetup({ ledger }: { ledger: Ledger }) {
  const { accounts, accountIds } = useAccounts();
  const { t, translateLabel } = useLanguage();
  const styles = useSignatureStyles();
  const { colors } = useAppTheme();
  const [editor, setEditor] = useState<BankId | 'new' | null>(null);
  const [cash, setCash] = useState<'wallet' | 'stored' | null>(null);
  const banks = accountIds.filter(isBank);
  return (
    <>
      <View style={formStyles.categoryHeader}>
        <Text accessibilityRole="header" style={[styles.title, formStyles.categoryTitle]}>{t('Banks')} · {banks.length}</Text>
        <Pressable accessibilityRole="button" onPress={() => setEditor('new')} style={formStyles.add}>
          <Feather name="plus" size={18} color={colors.primary} accessible={false} />
          <Text style={[formStyles.addText, { color: colors.primary }]}>{t('Add bank')}</Text>
        </Pressable>
      </View>
      <View style={[styles.panel, formStyles.list]}>
        {banks.map((id, index) => {
          const bank = accounts[id];
          const name = translateLabel(bank.name);
          return (
            <Pressable key={id} accessibilityRole="button" accessibilityLabel={t('Edit bank {name}', { name })}
              onPress={() => setEditor(id)} style={({ pressed }) => [formStyles.row, index > 0 && {
                borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.cardDivider,
              }, pressed && styles.pressed]}>
              <AccountIcon account={id} logo={bank.logo} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.body, formStyles.addText]}>{name}</Text>
                <Text style={styles.muted}>{t(bank.type ?? defaultBankType(id))}</Text>
              </View>
              <Feather name="edit-2" size={15} color={colors.primary} accessible={false} />
            </Pressable>
          );
        })}
      </View>
      <Text accessibilityRole="header" style={styles.title}>{t('Cash accounts')}</Text>
      <View style={[styles.panel, formStyles.list]}>
        {(['wallet', 'stored'] as const).map((id, index) => (
          <Pressable key={id} accessibilityRole="button" accessibilityHint={t('Set account balance')}
            onPress={() => setCash(id)} style={({ pressed }) => [formStyles.row, index > 0 && {
              borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.cardDivider,
            }, pressed && styles.pressed]}>
            <AccountIcon account={id} />
            <Text style={[styles.body, formStyles.name]}>{translateLabel(accounts[id].name)}</Text>
            <Feather name="edit-2" size={15} color={colors.primary} accessible={false} />
          </Pressable>
        ))}
      </View>
      {cash && <FinanceScreen page="set-balance" initialCashAccount={cash} onCloseAction={() => setCash(null)} />}
      {editor && <BankEditor ledger={ledger} id={editor === 'new' ? undefined : editor} onClose={() => setEditor(null)} />}
    </>
  );
}

function BudgetForm({ ledger, mode }: { ledger: Ledger; mode: ScreenMode }) {
  const setup = mode === 'setup';
  const styles = useSignatureStyles();
  const { colors } = useAppTheme();
  const { t, formatAmount, locale, language } = useLanguage();
  const { saveLedger } = useLedger();
  const { now } = useSignatureTime();
  const plan = useMemo(() => expenseBudget(ledger.budget, language), [ledger.budget, language]);
  const legacyMonthlyLimit = ledger.budget === undefined || plan.useLegacyLimit ? readPlan(ledger.signature).monthlyBudget : 0;
  const summary = useMemo(
    () => summarizeBudget(ledger.entries, plan, now, legacyMonthlyLimit),
    [ledger.entries, plan, now, legacyMonthlyLimit],
  );
  const percentFormatter = useMemo(() => new Intl.NumberFormat(locale, { style: 'percent' }), [locale]);
  const [limitsById, setLimitsById] = useState<Record<string, string>>({});
  const categories = plan.categories.map((item) => ({
    ...item, limit: limitsById[item.id] ?? inputAmount(item.limit),
  }));
  const [draft, setDraft] = useState<CategoryDraft | null>(null);
  const [removing, setRemoving] = useState(false);
  const [pocket, setPocket] = useState(() => ({
    Today: inputAmount(plan.pocket.Today),
    'This week': inputAmount(plan.pocket['This week']),
    'This month': inputAmount(plan.pocket['This month']),
  }));
  const [status, setStatus] = useState<'invalid' | 'failed' | 'saved' | null>(null);
  const [saving, setSaving] = useState(false);
  const writing = useRef(false);

  function availability(balance: { remaining: number; percent: number | null }) {
    return balance.percent === null ? t('Budget not set') : t('{amount} · {percent} left', {
      amount: formatAmount(balance.remaining), percent: percentFormatter.format(balance.percent / 100),
    });
  }

  async function save(items = categories) {
    if (writing.current) return;
    const names = new Set<string>();
    const reserved = new Set(['Pocket Money', 'Uncategorized', t('Pocket Money'), t('Uncategorized')].map(budgetNameKey));
    const limits = setup ? plan.pocket : {
      Today: parseAmount(pocket.Today.trim() || '0'),
      'This week': parseAmount(pocket['This week'].trim() || '0'),
      'This month': parseAmount(pocket['This month'].trim() || '0'),
    };
    if (limits.Today === null || limits['This week'] === null || limits['This month'] === null) {
      setStatus('invalid');
      return;
    }
    const next: BudgetPlan = { defaultsApplied: true, categories: [], pocket: {
      Today: limits.Today, 'This week': limits['This week'], 'This month': limits['This month'],
    } };
    for (const category of items) {
      const name = category.name.trim().replace(/\s+/g, ' ');
      const key = budgetNameKey(name);
      const limit = parseAmount(category.limit.trim() || '0');
      if (!name || limit === null || names.has(key) || (reserved.has(key) && !plan.categories.some(
        (item) => item.id === category.id && budgetNameKey(item.name) === key
      ))) {
        setStatus('invalid');
        return;
      }
      names.add(key);
      next.categories.push({ id: category.id, name, limit });
    }
    if (!Number.isSafeInteger(plannedMonthlyBudget(next))) {
      setStatus('invalid');
      return;
    }

    if (setup && (ledger.budget === undefined || plan.useLegacyLimit) && !plannedMonthlyBudget(next)) {
      next.useLegacyLimit = true;
    }
    writing.current = true;
    setSaving(true);
    setStatus(null);
    try {
      await saveLedger({ ...ledger, budget: next }, ledger);
      setDraft(null);
      setStatus('saved');
    } catch {
      setStatus('failed');
    } finally {
      writing.current = false;
      setSaving(false);
    }
  }

  if (mode !== 'budget') {
    const items = categories;
    const editing = draft && items.find(({ id }) => id === draft.id);
    function open(item: CategoryDraft) {
      setStatus(null);
      setRemoving(false);
      setDraft(item);
    }

    return (
      <>
        {setup && <AccountSetup ledger={ledger} />}
        <View style={formStyles.categoryHeader}>
          <Text accessibilityRole="header" style={[styles.title, formStyles.categoryTitle]}>
            {t(setup ? 'Expense Category' : 'Expense types')} · {items.length}
          </Text>
          {setup && <Pressable accessibilityRole="button" onPress={() => open({
            id: `category-${Date.now()}-${nextCategoryId++}`, name: '', limit: '',
          })} style={formStyles.add}>
            <Feather name="plus" size={18} color={colors.primary} accessible={false} />
            <Text style={[formStyles.addText, { color: colors.primary }]}>{t('Add category')}</Text>
          </Pressable>}
        </View>
        <View style={[styles.panel, formStyles.list]}>
          {items.length === 0 && <Text style={styles.muted}>{t(setup ? 'Save a category to select it when adding an expense.' : 'No categories yet.')}</Text>}
          {items.length > 0 && (
            <View style={[formStyles.columns, setup && { paddingRight: 25 }]}>
              <Text style={[styles.muted, formStyles.categoryTitle]}>{t('Category name')}</Text>
              <Text style={[styles.muted, formStyles.limit]}>{t('Monthly limit (৳)')}</Text>
            </View>
          )}
          {items.map((item, index) => {
            const limit = plan.categories[index].limit;
            const row = [formStyles.row, index > 0 && {
              borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.cardDivider,
            }];
            const content = (
              <>
                <Feather name={categoryIcons.get(item.id) ?? 'tag'} size={19} color={colors.primary} accessible={false} />
                <Text style={[styles.body, formStyles.name]}>{item.name}</Text>
                <Text style={[limit ? styles.body : styles.muted, formStyles.limit]}>
                  {limit ? formatAmount(limit) : t('No limit')}
                </Text>
              </>
            );
            return setup ? (
              <Pressable key={item.id} accessibilityRole="button" accessibilityHint={t('Edit category')}
                onPress={() => open(item)} style={({ pressed }) => [...row, pressed && styles.pressed]}>
                {content}
                <Feather name="edit-2" size={15} color={colors.primary} accessible={false} />
              </Pressable>
            ) : <View key={item.id} style={row}>{content}</View>;
          })}
        </View>
        {setup && <BottomSheet breadcrumb={['Settings', 'Setup', 'Category']} visible={!!draft} busy={saving} onClose={() => setDraft(null)}
          title={t(removing ? 'Remove category' : editing ? 'Edit category' : 'New category')}>
          {draft && (removing ? (
            <>
              <Text style={styles.body}>{t('Remove {name}? Past expenses will be kept.', { name: editing?.name ?? draft.name })}</Text>
              <Action label={t('Remove category')} disabled={saving}
                onPress={() => void save(items.filter((item) => item.id !== draft.id))} />
              <Action label={t('Cancel')} disabled={saving} secondary onPress={() => setRemoving(false)} />
            </>
          ) : (
            <>
              <Field label={t('Category name')} value={draft.name} editable={!saving}
                onChange={(name) => { setStatus(null); setDraft({ ...draft, name }); }} />
              <Field label={t('Monthly limit (৳, optional)')} numeric value={draft.limit} editable={!saving}
                onChange={(limit) => { setStatus(null); setDraft({ ...draft, limit }); }} />
              <Action label={t(saving ? 'Saving…' : 'Save')} disabled={saving}
                onPress={() => void save(editing ? items.map((item) => item.id === draft.id ? draft : item) : [...items, draft])} />
              {editing && (
                <Pressable accessibilityRole="button" disabled={saving} style={formStyles.remove}
                  onPress={() => { setStatus(null); setRemoving(true); }}>
                  <Text style={{ color: colors.error }}>{t('Remove category')}</Text>
                </Pressable>
              )}
            </>
          ))}
          {(status === 'invalid' || status === 'failed') && (
            <Text accessibilityRole="alert" style={styles.warning}>
              {t(status === 'failed' ? 'Could not save changes. Please try again.'
                : 'Use unique category names and valid amounts. Leave limits blank if unused.')}
            </Text>
          )}
        </BottomSheet>}
      </>
    );
  }

  return (
    <>
      <Panel title={t('Monthly budget total')}>
        <Text style={styles.amount}>{formatAmount(summary.monthly.limit)}</Text>
        <ValueRow label={t('Total spent')} value={formatAmount(summary.monthly.spent)} />
        <ValueRow label={t('Available budget')} value={availability(summary.monthly)} />
      </Panel>
      <Panel title={t('Monthly categories')}>
        {categories.map(({ id, name, limit }) => {
          const saved = summary.categories.find((category) => category.id === id);
          return (
            <View key={id} style={styles.inset}>
              <Text style={styles.title}>{name}</Text>
              <Field label={t('Monthly limit (৳, optional)')} numeric value={limit} editable={!saving}
                onChange={(value) => {
                  setStatus(null);
                  setLimitsById((current) => ({ ...current, [id]: value }));
                }} />
              {saved && saved.limit > 0 && <ValueRow label={t('Available budget')} value={availability(saved)} />}
            </View>
          );
        })}
      </Panel>
      <Panel title={t('Pocket Money')}>
        {summary.pocket.map((balance) => (
          <View key={balance.period} style={styles.inset}>
            <Field label={t(limitLabels[balance.period])} numeric value={pocket[balance.period]} editable={!saving} onChange={(value) => {
              setStatus(null);
              setPocket((current) => ({ ...current, [balance.period]: value }));
            }} />
            <ValueRow label={t('Available budget')} value={availability(balance)} />
          </View>
        ))}
        <Text style={styles.muted}>{t('Choose Pocket Money when logging an expense to count it toward these limits.')}</Text>
      </Panel>
      {status && (
        <Text accessibilityRole="alert" style={status === 'saved' ? styles.body : styles.warning}>
          {status === 'saved' ? t('Budget saved.')
            : status === 'failed' ? t('Could not save changes. Please try again.')
            : t('Use unique category names and valid amounts. Leave limits blank if unused.')}
        </Text>
      )}
      <Action label={t(saving ? 'Saving…' : 'Save budget')} disabled={saving} onPress={() => void save()} />
    </>
  );
}

const formStyles = StyleSheet.create({
  columns: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10 },
  list: { gap: 0, paddingVertical: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56, paddingVertical: 12 },
  name: { flex: 1, fontWeight: '600', fontSize: 15 },
  limit: { maxWidth: '42%', textAlign: 'right', fontVariant: ['tabular-nums'] },
  add: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44, maxWidth: '55%' },
  addText: { fontWeight: '600', flexShrink: 1 },
  remove: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  categoryHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  categoryTitle: { flexShrink: 1 },
});
