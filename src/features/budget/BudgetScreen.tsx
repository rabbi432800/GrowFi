import { Feather } from '@react-native-vector-icons/feather';
import { Link } from 'expo-router';
import { useContext, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { parseAmount } from '../dashboard/ledger';
import type { Ledger } from '../dashboard/ledger';
import { useLedger } from '../dashboard/LedgerProvider';
import { useLanguage } from '../i18n/LanguageProvider';
import { BottomNavigationInset } from '../navigation/BottomNavigationInset';
import { Action, Field, Panel, useSignatureStyles, useSignatureTime, ValueRow } from '../signature/SignatureDetails';
import { readPlan } from '../signature/plan';
import { useAppTheme } from '../theme/AppThemeProvider';
import { WealthOrbitLoader } from '../ui/WealthOrbitLoader';
import { budgetNameKey, plannedMonthlyBudget, readBudget, summarizeBudget } from './budget';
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

let nextCategoryId = 0;

export function BudgetScreen() {
  const styles = useSignatureStyles();
  const bottom = useContext(BottomNavigationInset);
  const { colors } = useAppTheme();
  const { t } = useLanguage();
  const { ledger, loadError, retry } = useLedger();

  return (
    <SafeAreaView style={styles.screen} edges={['left', 'right']}>
      <View style={styles.toolbar}>
        <Link href="/" dismissTo asChild>
          <Pressable accessibilityLabel={t('Dashboard')} style={styles.iconButton}>
            <Feather name="arrow-left" size={22} color={colors.ink} accessible={false} />
          </Pressable>
        </Link>
        <Text accessibilityRole="header" style={styles.screenTitle}>{t('Budget')}</Text>
      </View>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: 24 + bottom }]}
        keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        {ledger ? <BudgetForm ledger={ledger} /> : loadError ? (
          <Panel>
            <Text accessibilityRole="alert" style={styles.warning}>{t('Could not load your records.')}</Text>
            <Action label={t('Try again')} onPress={retry} />
          </Panel>
        ) : <WealthOrbitLoader text={t('Loading GrowFi…')} />}
      </ScrollView>
    </SafeAreaView>
  );
}

function BudgetForm({ ledger }: { ledger: Ledger }) {
  const styles = useSignatureStyles();
  const { colors } = useAppTheme();
  const { t, formatAmount, locale } = useLanguage();
  const { saveLedger } = useLedger();
  const { now } = useSignatureTime();
  const plan = useMemo(() => readBudget(ledger.budget), [ledger.budget]);
  const legacyMonthlyLimit = ledger.budget === undefined ? readPlan(ledger.signature).monthlyBudget : 0;
  const summary = useMemo(
    () => summarizeBudget(ledger.entries, plan, now, legacyMonthlyLimit),
    [ledger.entries, plan, now, legacyMonthlyLimit],
  );
  const percentFormatter = useMemo(() => new Intl.NumberFormat(locale, { style: 'percent' }), [locale]);
  const [categories, setCategories] = useState<CategoryDraft[]>(() => plan.categories.map((item) => ({
    ...item, limit: inputAmount(item.limit),
  })));
  const [pocket, setPocket] = useState(() => ({
    Today: inputAmount(plan.pocket.Today),
    'This week': inputAmount(plan.pocket['This week']),
    'This month': inputAmount(plan.pocket['This month']),
  }));
  const [status, setStatus] = useState<'invalid' | 'failed' | 'saved' | null>(null);
  const [saving, setSaving] = useState(false);
  const writing = useRef(false);

  function updateCategory(id: string, changes: Partial<Pick<CategoryDraft, 'name' | 'limit'>>) {
    setStatus(null);
    setCategories((current) => current.map((item) => item.id === id ? { ...item, ...changes } : item));
  }

  function availability(balance: { remaining: number; percent: number | null }) {
    return balance.percent === null ? t('Budget not set') : t('{amount} · {percent} left', {
      amount: formatAmount(balance.remaining), percent: percentFormatter.format(balance.percent / 100),
    });
  }

  async function save() {
    if (writing.current) return;
    const names = new Set<string>();
    const limits = {
      Today: parseAmount(pocket.Today.trim() || '0'),
      'This week': parseAmount(pocket['This week'].trim() || '0'),
      'This month': parseAmount(pocket['This month'].trim() || '0'),
    };
    if (limits.Today === null || limits['This week'] === null || limits['This month'] === null) {
      setStatus('invalid');
      return;
    }
    const next: BudgetPlan = { categories: [], pocket: {
      Today: limits.Today, 'This week': limits['This week'], 'This month': limits['This month'],
    } };
    for (const category of categories) {
      const name = category.name.trim().replace(/\s+/g, ' ');
      const key = budgetNameKey(name);
      const limit = parseAmount(category.limit);
      if (!name || !limit || names.has(key)) {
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

    writing.current = true;
    setSaving(true);
    setStatus(null);
    try {
      await saveLedger({ ...ledger, budget: next }, ledger);
      setStatus('saved');
    } catch {
      setStatus('failed');
    } finally {
      writing.current = false;
      setSaving(false);
    }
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
              <View style={formStyles.categoryHeader}>
                <Text style={[styles.title, formStyles.categoryTitle]}>{name.trim() || t('New category')}</Text>
                <Pressable accessibilityRole="button" accessibilityLabel={t('Remove category')}
                  disabled={saving} style={styles.iconButton} onPress={() => {
                    setStatus(null);
                    setCategories((current) => current.filter((category) => category.id !== id));
                  }}>
                  <Feather name="trash-2" size={18} color={colors.error} accessible={false} />
                </Pressable>
              </View>
              <Field label={t('Category name')} value={name} editable={!saving} onChange={(value) => updateCategory(id, { name: value })} />
              <Field label={t('Monthly limit (৳)')} numeric value={limit} editable={!saving}
                onChange={(value) => updateCategory(id, { limit: value })} />
              {saved && <ValueRow label={t('Available budget')} value={availability(saved)} />}
            </View>
          );
        })}
        <Action label={t('Add category')} secondary disabled={saving} onPress={() => {
          const id = `category-${Date.now()}-${nextCategoryId++}`;
          setStatus(null);
          setCategories((current) => [...current, { id, name: '', limit: '' }]);
        }} />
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
          {t(status === 'saved' ? 'Budget saved.' : status === 'failed' ? 'Could not save the budget. Please try again.'
            : 'Use unique category names and valid amounts. Category limits must be greater than zero.')}
        </Text>
      )}
      <Action label={t(saving ? 'Saving…' : 'Save budget')} disabled={saving} onPress={() => void save()} />
    </>
  );
}

const formStyles = StyleSheet.create({
  categoryHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  categoryTitle: { flexShrink: 1 },
});
