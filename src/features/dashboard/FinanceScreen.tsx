import { Feather } from '@react-native-vector-icons/feather';
import { Link, useFocusEffect } from 'expo-router';
import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { ComponentRef, RefObject } from 'react';
import {
  Animated, AppState, Image, Pressable, ScrollView, StyleSheet, Text,
  TextInput, useWindowDimensions, View,
} from 'react-native';
import type { ImageSourcePropType, LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { pocketMoneyId, readBudget, summarizeBudget } from '../budget/budget';
import { useLanguage } from '../i18n/LanguageProvider';
import { BottomNavigationInset } from '../navigation/BottomNavigationInset';
import { SignatureCards } from '../signature/SignatureCards';
import { readPlan } from '../signature/plan';
import { createThemedStyles, useAppTheme } from '../theme/AppThemeProvider';
import { typography } from '../theme/typography';
import { surfaceRadius } from '../theme/palettes';
import { BottomSheet } from '../ui/BottomSheet';
import { GrowFiIcon } from '../ui/GrowFiIcon';
import { WealthOrbitLoader } from '../ui/WealthOrbitLoader';
import { BalanceText } from './BalanceText';
import { DashboardCover } from './DashboardCover';
import { DashboardOverview } from './DashboardOverview';
import { DashboardPullGesture, dashboardCoverHeight, dashboardTopGap, useDashboardPull } from './DashboardPull';
import {
  accountIds, accounts, adjustmentReasons, normalizeDigits, parseAmount, recordAdjustment, recordEntry,
  recordTransfer, summarize, summarizeProtectedMoney, summarizeReport, updateAdjustmentReason,
} from './ledger';
import type { Account, Adjustment, AdjustmentReason, EntryKind, Ledger } from './ledger';
import { useLedger } from './LedgerProvider';
import { SpendingBreakdown } from './SpendingBreakdown';

const pageTitles = {
  dashboard: 'Dashboard',
  protected: 'Protected Money',
  cash: 'Cash & Bank',
  reports: 'Reports',
  activity: 'Activity',
} as const;
const entryKinds = ['protected', 'savings', 'income', 'expense'] as const;
const entryDetails = {
  income: { title: 'Income', icon: 'arrow-down-left', placeholder: 'e.g. Salary' },
  expense: { title: 'Expense', icon: 'arrow-up-right', placeholder: 'e.g. Lunch' },
  savings: { title: 'Savings', icon: 'target', placeholder: 'e.g. Emergency fund' },
  protected: { title: 'Protected', icon: 'shield', placeholder: 'e.g. Skipped takeaway' },
} as const;

const adjustmentLabels = {
  unmatched: 'Unmatched',
  lost: 'Lost Money',
  expense: 'Missed Expense',
  extra: 'Extra Cash',
} as const;

type Editor =
  | { mode: 'balance' }
  | { mode: 'transfer' }
  | { mode: 'check' }
  | { mode: 'entry'; kind: EntryKind }
  | { mode: 'classify'; adjustment: Adjustment };

type ActivityEntry = Ledger['entries'][number];
type Detail = { screen: 'protected' } | { screen: 'activity'; entry: ActivityEntry } | { screen: 'filters' };
const activityFilters = [
  { kind: 'all', label: 'All types' },
  ...entryKinds.map((kind) => ({ kind, label: entryDetails[kind].title })),
  { kind: 'transfer', label: 'Transfer' },
  { kind: 'adjustment', label: 'Adjustment' },
] as const;
type ActivityFilter = (typeof activityFilters)[number]['kind'];
const detailTitles = { protected: 'Protected Money Log', activity: 'Entry details', filters: 'Filter activity' } as const;

function activityDetails(entry: ActivityEntry) {
  if (entry.kind === 'transfer') return { title: 'Transfer', icon: 'repeat' } as const;
  if (entry.kind === 'adjustment') return { title: adjustmentLabels[entry.reason], icon: 'sliders' } as const;
  if (entry.kind === 'savings' && entry.amount < 0) return { title: 'Savings withdrawal', icon: 'arrow-up-right' } as const;
  return entryDetails[entry.kind];
}

const editorTitles = {
  balance: 'Set account balance',
  transfer: 'Transfer money',
  check: 'Balance Check',
  entry: 'Add entry',
  classify: 'Update reason',
} as const;

function parseBalance(input: string) {
  const trimmed = input.trim();
  const negative = trimmed.startsWith('-');
  const value = parseAmount(negative ? trimmed.slice(1) : trimmed);
  return value === null ? null : negative ? -value : value;
}
type ReportPeriod = 'Monthly' | 'Yearly';
type CashBalance = Account | 'total';

type FinanceScreenProps =
  | { page: keyof typeof pageTitles; onCloseAction?: never; blurTarget?: never }
  | { page: 'entry' | 'set-balance'; onCloseAction: () => void; blurTarget?: RefObject<ComponentRef<typeof View> | null>; initialEntryKind?: EntryKind };

export function FinanceScreen(props: FinanceScreenProps) {
  const { page, onCloseAction, blurTarget } = props;
  const styles = useStyles();
  const navigationInset = useContext(BottomNavigationInset);
  const { width } = useWindowDimensions();
  const { left, right } = useSafeAreaInsets();
  const coverWidth = Math.max(1, Math.min(width - left - right, 560));
  const { mode, colors } = useAppTheme();
  const { t, locale, errorMessage, dateLabel, fullDateLabel, formatAmount, translateLabel, amountPlaceholder } = useLanguage();
  const { ledger, loadError, balanceVisible, showAccountBalances, retry, refreshLedger, toggleBalance, saveLedger } = useLedger();
  const [cashVisibility, setCashVisibility] = useState<Partial<Record<CashBalance, boolean>>>({});
  const standalone = page === 'entry' || page === 'set-balance';
  const [now, setNow] = useState(() => new Date());
  const [editor, setEditor] = useState<Editor | null>(
    page === 'entry' ? { mode: 'entry', kind: props.initialEntryKind ?? 'expense' } : page === 'set-balance' ? { mode: 'balance' } : null,
  );
  const [detail, setDetail] = useState<Detail | null>(null);
  const [search, setSearch] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [activityFilter, setActivityFilter] = useState<ActivityFilter>('all');
  const [amount, setAmount] = useState(() => page === 'set-balance' && balanceVisible && ledger ? String(ledger.balances.wallet / 100) : '');
  const [note, setNote] = useState('');
  const [budgetCategoryId, setBudgetCategoryId] = useState<string | null>(null);
  const [account, setAccount] = useState<Account>('wallet');
  const [destination, setDestination] = useState<Account>('wallet');
  const [fee, setFee] = useState('');
  const [reason, setReason] = useState<AdjustmentReason>('unmatched');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const saveInProgress = useRef(false);
  const [signaturesVisible, setSignaturesVisible] = useState(false);
  const [pullDragging, setPullDragging] = useState(false);
  const [canPull, setCanPull] = useState(true);
  const dashboardViewport = useRef({ y: 0, height: 0, cardsY: Infinity, cardsHeight: 0 });
  const dashboardPull = useDashboardPull(async () => {
    await refreshLedger();
    setNow(new Date());
  }, coverWidth);

  useFocusEffect(useCallback(() => {
    if (page === 'cash') return () => setCashVisibility({});
  }, [page]));

  function cashBalanceVisible(id: CashBalance) {
    return cashVisibility[id] ?? (showAccountBalances === true);
  }

  function toggleCashBalance(id: CashBalance) {
    setCashVisibility((current) => ({
      ...current,
      [id]: !(current[id] ?? (showAccountBalances === true)),
    }));
  }

  function editorBalanceVisible(id: Account) {
    return page === 'cash' ? cashBalanceVisible(id) : balanceVisible;
  }

  function updateSignatureVisibility() {
    const { y, height, cardsY, cardsHeight } = dashboardViewport.current;
    setSignaturesVisible(cardsY + 30 < y + height - navigationInset && cardsY + cardsHeight > y + dashboardCoverHeight);
  }

  function onDashboardScroll({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) {
    const wasAtTop = dashboardViewport.current.y <= 1;
    dashboardViewport.current.y = nativeEvent.contentOffset.y;
    const atTop = nativeEvent.contentOffset.y <= 1;
    if (wasAtTop !== atTop) setCanPull(atTop);
    dashboardViewport.current.height = nativeEvent.layoutMeasurement.height;
    updateSignatureVisibility();
  }

  function onSignatureLayout({ nativeEvent }: LayoutChangeEvent) {
    dashboardViewport.current.cardsY = dashboardCoverHeight + nativeEvent.layout.y;
    dashboardViewport.current.cardsHeight = nativeEvent.layout.height;
    updateSignatureVisibility();
  }

  useEffect(() => {
    if (standalone) return;
    const timer = setInterval(() => setNow(new Date()), 60_000);
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') setNow(new Date());
    });
    return () => {
      clearInterval(timer);
      appState.remove();
    };
  }, [standalone]);

  function openEditor(nextEditor: Editor, source?: Account) {
    const selected = source ?? (nextEditor.mode === 'transfer' ? 'stored' : 'wallet');
    setAccount(selected);
    setDestination(selected === 'wallet' ? 'stored' : 'wallet');
    setAmount(nextEditor.mode === 'balance' && editorBalanceVisible(selected) && ledger ? String(ledger.balances[selected] / 100) : '');
    setNote('');
    setBudgetCategoryId(null);
    setFee('');
    setReason(nextEditor.mode === 'classify' ? nextEditor.adjustment.reason : 'unmatched');
    setFormError('');
    setEditor(nextEditor);
  }

  function closeSheet() {
    if (saveInProgress.current) return;
    if (editor) finishEditor();
    else setDetail(null);
  }

  function finishEditor() {
    if (onCloseAction) onCloseAction();
    else setEditor(null);
  }

  async function save() {
    if (!ledger || !editor || saveInProgress.current) return;

    let nextLedger: Ledger;
    try {
      if (editor.mode === 'classify') {
        nextLedger = updateAdjustmentReason(ledger, editor.adjustment, reason);
      } else if (editor.mode === 'balance' || editor.mode === 'check') {
        const value = parseBalance(amount);
        if (value === null) throw new Error('Enter a valid balance.');
        nextLedger = editor.mode === 'check'
          ? recordAdjustment(ledger, account, value, reason, note.trim(), Date.now())
          : { ...ledger, balances: { ...ledger.balances, [account]: value } };
      } else {
        const value = parseAmount(amount);
        if (!value) throw new Error('Enter an amount greater than zero.');
        const activity = { amount: value, note: note.trim(), timestamp: Date.now() };
        if (editor.mode === 'transfer') {
          const feeAmount = fee.trim() === '' ? 0 : parseAmount(fee);
          if (feeAmount === null) throw new Error('Enter a valid fee or leave it blank.');
          nextLedger = recordTransfer(ledger, { ...activity, kind: 'transfer', from: account, to: destination, fee: feeAmount });
        } else {
          nextLedger = recordEntry(ledger, {
            ...activity, kind: editor.kind, account: editor.kind === 'protected' ? undefined : account,
            ...(editor.kind === 'expense' ? { budgetCategoryId } : {}),
          });
        }
      }
    } catch (error) {
      setFormError(errorMessage(error, 'Could not prepare this entry.'));
      return;
    }

    saveInProgress.current = true;
    setSaving(true);
    setFormError('');
    try {
      await saveLedger(nextLedger, ledger);
      setNow(new Date());
      finishEditor();
    } catch {
      setFormError(t('Could not save this entry. Please try again.'));
    } finally {
      saveInProgress.current = false;
      setSaving(false);
    }
  }

  const balance = ledger ? accountIds.reduce((total, id) => total + ledger.balances[id], 0) : null;
  const dashboardHeader = page === 'dashboard' && (
    <View style={styles.dashboardHeader}>
      <DashboardCover date={now} balance={balance} balanceVisible={balanceVisible}
        onToggleBalance={toggleBalance} pullDistance={dashboardPull.distance}
        width={coverWidth} extraHeight={dashboardPull.extraCoverHeight} />
    </View>
  );

  if (!ledger || balance === null) {
    if (standalone) return null;
    return (
      <SafeAreaView style={styles.screen} edges={['left', 'right']}>
        {dashboardHeader}
        <View style={[styles.loading, { paddingBottom: 20 + navigationInset }]}>
          {loadError ? (
            <>
              <Text style={styles.sectionTitle}>{t('Could not load your records.')}</Text>
              <Pressable accessibilityRole="button" style={styles.primaryButton} onPress={retry}>
                <Text style={styles.primaryText}>{t('Try again')}</Text>
              </Pressable>
            </>
          ) : <WealthOrbitLoader text={t('Loading GrowFi…')} />}
        </View>
      </SafeAreaView>
    );
  }

  const actual = editor?.mode === 'check' ? parseBalance(amount) : null;
  const difference = editor?.mode === 'classify'
    ? editor.adjustment.amount
    : actual === null ? null : actual - ledger.balances[account];
  const saveDisabled = saving || (editor?.mode === 'check' && (difference === null || difference === 0));
  const loggingProtected = editor?.mode === 'entry' && editor.kind === 'protected';
  const loggingExpense = editor?.mode === 'entry' && editor.kind === 'expense';
  const budget = page === 'dashboard' || loggingExpense ? readBudget(ledger.budget) : null;
  const sheetTitle = editor ? t(loggingProtected ? 'Log Protected Money' : editorTitles[editor.mode])
    : detail ? t(detailTitles[detail.screen]) : '';

  const sheet = (
    <BottomSheet
      visible={editor !== null || detail !== null}
      blurTarget={blurTarget}
      centered={editor?.mode === 'entry'}
      title={sheetTitle}
      busy={saving}
      onClose={closeSheet}
      contentKey={editor?.mode ?? detail?.screen}
    >
      {editor ? (
        <>
          {editor.mode === 'entry' && (
            <View style={styles.kindGroup}>
              {entryKinds.map((kind) => (
                <Pressable
                  key={kind}
                  accessibilityRole="button"
                  accessibilityState={{ selected: editor.kind === kind }}
                  disabled={saving}
                  onPress={() => { setEditor({ mode: 'entry', kind }); setFormError(''); }}
                  style={[styles.kindButton, editor.kind === kind && styles.kindSelected]}
                >
                  <Text style={[styles.kindText, editor.kind === kind && styles.kindTextSelected]}>{t(entryDetails[kind].title)}</Text>
                </Pressable>
              ))}
            </View>
          )}
          {editor.mode !== 'classify' && !loggingProtected && (
            <AccountPicker
              label={t(editor.mode === 'entry' && editor.kind === 'income' ? 'Into account'
                : editor.mode === 'transfer' || editor.mode === 'entry' ? 'From account' : 'Account')}
              value={account}
              disabled={saving}
              onChange={(id) => {
                setAccount(id);
                if (editor.mode === 'check') setReason('unmatched');
                if (editor.mode === 'balance') setAmount(editorBalanceVisible(id) ? String(ledger.balances[id] / 100) : '');
                setFormError('');
              }}
            />
          )}
          {editor.mode === 'transfer' && (
            <AccountPicker
              label={t('To account')}
              value={destination}
              disabled={saving}
              onChange={(id) => { setDestination(id); setFormError(''); }}
            />
          )}
          {editor.mode === 'check' && (
            <Text style={styles.meta}>{t('Recorded balance {amount}', { amount: formatAmount(ledger.balances[account]) })}</Text>
          )}
          {editor.mode !== 'classify' && (
            <>
              <Text style={styles.fieldLabel}>
                {t(editor.mode === 'transfer' ? 'Amount received (৳)' : editor.mode === 'check' ? 'Actual balance (৳)' : 'Amount (৳)')}
              </Text>
              <TextInput
                keyboardAppearance={mode}
                accessibilityLabel={t(editor.mode === 'check' ? 'Actual balance in taka' : 'Amount in taka')}
                keyboardType={editor.mode === 'balance' || editor.mode === 'check' ? 'numbers-and-punctuation' : 'decimal-pad'}
                value={amount}
                onChangeText={(value) => {
                  setAmount(value);
                  setFormError('');
                  if (editor.mode === 'check') {
                    const parsed = parseBalance(value);
                    if (parsed === null || !adjustmentReasons(parsed - ledger.balances[account]).includes(reason)) {
                      setReason('unmatched');
                    }
                  }
                }}
                editable={!saving}
                maxLength={14}
                placeholder={amountPlaceholder}
                placeholderTextColor={colors.muted}
                style={styles.input}
              />
            </>
          )}
          {editor.mode === 'classify' && (
            <Text style={styles.meta}>{translateLabel(accounts[editor.adjustment.account].name)} · {dateLabel.format(editor.adjustment.timestamp)}</Text>
          )}
          {difference !== null && (
            <View style={styles.adjustmentSummary}>
              <Metric label={t('Difference')} value={difference} />
              {difference === 0 ? (
                <Text style={styles.meta}>{t('The balances match.')}</Text>
              ) : (
                <View style={styles.kindGroup}>
                  {adjustmentReasons(difference).map((choice) => (
                    <Pressable
                      key={choice}
                      accessibilityRole="button"
                      accessibilityState={{ selected: reason === choice }}
                      style={[styles.kindButton, reason === choice && styles.kindSelected]}
                      disabled={saving}
                      onPress={() => { setReason(choice); setFormError(''); }}
                    >
                      <Text style={[styles.kindText, reason === choice && styles.kindTextSelected]}>{t(adjustmentLabels[choice])}</Text>
                    </Pressable>
                  ))}
                </View>
              )}
            </View>
          )}
          {editor.mode === 'transfer' && (
            <>
              <Text style={styles.fieldLabel}>{t('Transfer fee (৳, optional)')}</Text>
              <TextInput
                keyboardAppearance={mode}
                accessibilityLabel={t('Transfer fee in taka')}
                editable={!saving}
                keyboardType="decimal-pad"
                maxLength={12}
                onChangeText={(value) => { setFee(value); setFormError(''); }}
                placeholder={amountPlaceholder}
                placeholderTextColor={colors.muted}
                style={styles.input}
                value={fee}
              />
              <Text style={styles.meta}>{t('The fee is charged to the sending account.')}</Text>
            </>
          )}
          {loggingExpense && budget && (
            <View>
              <Text style={styles.fieldLabel}>{t('Budget category')}</Text>
              <View style={styles.kindGroup}>
                {[
                  { id: null, name: t('Uncategorized') },
                  { id: pocketMoneyId, name: t('Pocket Money') },
                  ...budget.categories,
                ].map(({ id, name }) => (
                  <Pressable
                    key={id ?? 'uncategorized'}
                    accessibilityRole="button"
                    accessibilityState={{ selected: budgetCategoryId === id }}
                    disabled={saving}
                    onPress={() => setBudgetCategoryId(id)}
                    style={[styles.kindButton, budgetCategoryId === id && styles.kindSelected]}
                  >
                    <Text style={[styles.kindText, budgetCategoryId === id && styles.kindTextSelected]}>{name}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          )}
          {editor.mode !== 'balance' && editor.mode !== 'classify' && (
            <>
              <Text style={styles.fieldLabel}>{t(loggingProtected ? 'Purpose (optional)' : 'Note (optional)')}</Text>
              <TextInput
                keyboardAppearance={mode}
                accessibilityLabel={t(loggingProtected ? 'Optional purpose' : 'Optional note')}
                value={note}
                onChangeText={setNote}
                maxLength={100}
                editable={!saving}
                placeholder={t(editor.mode === 'transfer' ? 'e.g. Wallet refill' : editor.mode === 'entry' ? entryDetails[editor.kind].placeholder : 'e.g. Counted cash at home')}
                placeholderTextColor={colors.muted}
                style={styles.input}
              />
            </>
          )}
          {editor.mode === 'balance' && (
            <Pressable
              accessibilityRole="button"
              disabled={saving}
              onPress={() => openEditor({ mode: 'check' }, account)}
              style={styles.secondaryButton}
            >
              <Text style={styles.closeText}>{t('Balance Check')}</Text>
            </Pressable>
          )}
          {formError !== '' && <Text accessibilityRole="alert" style={styles.error}>{formError}</Text>}
          <Pressable
            accessibilityRole="button"
            disabled={saveDisabled}
            onPress={save}
            style={[styles.primaryButton, styles.saveButton, saveDisabled && styles.pressed]}
          >
            <Text style={styles.primaryText}>{t(saving ? 'Saving…' : editor.mode === 'check' ? 'Save adjustment' : 'Save')}</Text>
          </Pressable>
        </>
      ) : detail?.screen === 'protected' ? (
        <ProtectedMoneyReport entries={ledger.entries} now={now} onAdd={() => openEditor({ mode: 'entry', kind: 'protected' })} />
      ) : detail?.screen === 'activity' ? (
        <EntryDetails entry={detail.entry} />
      ) : detail?.screen === 'filters' ? (
        <View style={styles.filterOptions}>
          {activityFilters.map(({ kind, label }) => (
            <Pressable
              key={kind}
              accessibilityRole="button"
              accessibilityState={{ selected: kind === activityFilter }}
              onPress={() => { setActivityFilter(kind); setDetail(null); }}
              style={styles.filterOption}
            >
              <Text style={styles.activityName}>{t(label)}</Text>
              {kind === activityFilter && <Feather name="check" size={19} color={colors.primary} accessible={false} />}
            </Pressable>
          ))}
        </View>
      ) : null}
    </BottomSheet>
  );

  if (standalone) return sheet;

  const totals = summarize(ledger.entries, now);
  const searchTerm = normalizeDigits(search).trim().toLocaleLowerCase(locale);
  const isFiltered = activityFilter !== 'all' || searchTerm.length > 0;
  const activeFilterLabel = activityFilters.find(({ kind }) => kind === activityFilter)?.label ?? 'All types';
  const entries = page === 'activity' ? ledger.entries.filter((entry) => {
    if (activityFilter !== 'all' && activityFilter !== entry.kind) return false;
    if (!searchTerm) return true;

    const names = entry.kind === 'transfer' ? [entry.from, entry.to] : entry.account ? [entry.account] : [];
    const searchable = [entry.note, t(activityDetails(entry).title), formatAmount(entry.amount), String(entry.amount / 100), fullDateLabel.format(entry.timestamp)];
    for (const id of names) searchable.push(translateLabel(accounts[id].name), translateLabel(accounts[id].short));
    return normalizeDigits(searchable.join(' ')).toLocaleLowerCase(locale).includes(searchTerm);
  }) : [];
  const scrollView = (
      <ScrollView
        contentContainerStyle={[styles.content, page === 'dashboard' && styles.dashboardContent, { paddingBottom: 36 + navigationInset }]}
        stickyHeaderIndices={page === 'dashboard' ? [0] : undefined}
        removeClippedSubviews={page === 'dashboard' ? false : undefined}
        bounces={page !== 'dashboard'}
        scrollEnabled={page !== 'dashboard' || (!pullDragging && dashboardPull.phase !== 'refreshing')}
        onLayout={page === 'dashboard' ? ({ nativeEvent }) => {
          dashboardViewport.current.height = nativeEvent.layout.height;
          updateSignatureVisibility();
        } : undefined}
        onScroll={page === 'dashboard' ? onDashboardScroll : undefined}
        scrollEventThrottle={48}
        accessibilityActions={page === 'dashboard' ? [{ name: 'refresh', label: t('Refresh dashboard') }] : undefined}
        onAccessibilityAction={page === 'dashboard' ? ({ nativeEvent }) => {
          if (nativeEvent.actionName === 'refresh') void dashboardPull.refresh();
        } : undefined}
        keyboardShouldPersistTaps="handled"
      >
        {dashboardHeader}
        {page === 'protected' && (
          <Link href="/" dismissTo asChild>
            <Pressable style={styles.backLink}>
              <Text style={styles.closeText}>‹ {t('Dashboard')}</Text>
            </Pressable>
          </Link>
        )}
        {page !== 'dashboard' && (
          <View style={styles.topBar}>
            <Text accessibilityRole="header" style={styles.title}>{t(pageTitles[page])}</Text>
          </View>
        )}

        {page === 'dashboard' && budget && (
          <Animated.View style={{ transform: [{ translateY: dashboardPull.contentOffset }] }}>
            <Animated.View style={[styles.dashboardPullIndicator, { transform: [{ translateY: dashboardPull.indicatorOffset }] }]}
              pointerEvents="none" accessible={dashboardPull.phase === 'refreshing'}
              accessibilityRole={dashboardPull.phase === 'refreshing' ? 'progressbar' : undefined}
              accessibilityLabel={dashboardPull.phase === 'refreshing' ? t('Refreshing dashboard…') : undefined}>
              <Animated.View style={{ opacity: dashboardPull.iconOpacity, transform: [{ scale: dashboardPull.iconScale }] }}>
                <WealthOrbitLoader size={28} speed={2.5} accessible={false}
                  animate={pullDragging || dashboardPull.phase === 'refreshing'} />
              </Animated.View>
            </Animated.View>
            <View style={styles.dashboardBody}>
              {dashboardPull.phase === 'failed' && (
                <Text accessibilityRole="alert" style={styles.dashboardRefreshError}>{t('Could not refresh the dashboard. Pull to try again.')}</Text>
              )}
              <DashboardOverview
                totals={totals}
                budget={summarizeBudget(ledger.entries, budget, now,
                  ledger.budget === undefined ? readPlan(ledger.signature).monthlyBudget : 0)}
                onOpenProtected={() => setDetail({ screen: 'protected' })}
              >
                <View style={styles.quickActions}>
                  <Pressable accessibilityRole="button" accessibilityLabel={t('Transfer money')} onPress={() => openEditor({ mode: 'transfer' })} style={({ pressed }) => [styles.quickAction, pressed && styles.pressed]}>
                    <View style={[styles.quickIcon, styles.transferIcon]}>
                      <GrowFiIcon name="transfer" size={22} color={colors.icons.dashboard.transfer} />
                    </View>
                    <Text style={styles.quickLabel}>{t('Transfer money')}</Text>
                  </Pressable>
                  <Link href="/loans" asChild>
                    <Pressable accessibilityLabel={t('Borrow & Lend')} style={styles.quickAction}>
                      <View style={[styles.quickIcon, styles.loansIcon]}>
                        <Feather name="users" size={22} color={colors.icons.dashboard.loans} accessible={false} />
                      </View>
                      <Text style={styles.quickLabel}>{t('Borrow & Lend')}</Text>
                    </Pressable>
                  </Link>
                  <Link href="/budget" asChild>
                    <Pressable accessibilityLabel={t('Set budget')} style={styles.quickAction}>
                      <View style={[styles.quickIcon, styles.budgetIcon]}>
                        <Feather name="target" size={22} color={colors.primary} accessible={false} />
                      </View>
                      <Text style={styles.quickLabel}>{t('Set budget')}</Text>
                    </Pressable>
                  </Link>
                </View>
              </DashboardOverview>
              <SpendingBreakdown entries={ledger.entries} now={now} />
            </View>
            <SignatureCards ledger={ledger} now={now} visible={balanceVisible} inViewport={signaturesVisible} onLayout={onSignatureLayout} />
          </Animated.View>
        )}

        {page === 'cash' && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={cashBalanceVisible('total')
              ? `${t('Current balance')}, ${formatAmount(balance)}. ${t('Hide current balance')}`
              : t('Show current balance')}
            accessibilityState={{ expanded: cashBalanceVisible('total') }}
            onPress={() => toggleCashBalance('total')}
            style={styles.balanceCard}
          >
            <Text style={styles.balanceLabel}>{t('Current balance')}</Text>
            <View style={styles.balanceHeader}>
              <BalanceText visible={cashBalanceVisible('total')} amount={formatAmount(balance)} placeholder="••••••" style={styles.balanceAmount} />
              <CashBalanceEye visible={cashBalanceVisible('total')} />
            </View>
          </Pressable>
        )}

        {page === 'protected' && (
          <ProtectedMoneyReport
            entries={ledger.entries}
            now={now}
            onAdd={() => openEditor({ mode: 'entry', kind: 'protected' })}
          />
        )}

        {page === 'cash' && (
          <>
            <View style={[styles.activity, styles.cashAccounts]}>
              {accountIds.map((id, index) => {
                const name = translateLabel(accounts[id].name);
                const visible = cashBalanceVisible(id);
                const value = visible ? formatAmount(ledger.balances[id]) : null;

                return (
                  <View key={id} style={[styles.cashAccountRow, index > 0 && styles.divider]}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t('Edit balance for {account}, {amount}', { account: name, amount: value ?? t('balance hidden') })}
                      onPress={() => openEditor({ mode: 'balance' }, id)}
                      style={({ pressed }) => [styles.activityRow, styles.cashAccountEdit, pressed && styles.pressed]}
                    >
                      <AccountIcon account={id} />
                      <Text style={[styles.activityName, styles.activityDetails]} numberOfLines={2}>{name}</Text>
                      <Text style={styles.activityAmount} adjustsFontSizeToFit numberOfLines={1}>{value ?? '••••••'}</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t(visible ? 'Hide balance for {account}' : 'Show balance for {account}', { account: name })}
                      accessibilityState={{ expanded: visible }}
                      onPress={() => toggleCashBalance(id)}
                      style={({ pressed }) => [styles.cashBalanceButton, pressed && styles.pressed]}
                    >
                      <CashBalanceEye visible={visible} />
                    </Pressable>
                  </View>
                );
              })}
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => openEditor({ mode: 'transfer' })}
              style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
            >
              <Text style={styles.primaryText}>⇄ {t('Transfer money')}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => openEditor({ mode: 'check' })}
              style={[styles.secondaryButton, styles.divider]}
            >
              <Text style={styles.closeText}>{t('Balance Check')}</Text>
            </Pressable>
            <Link href="/reports" replace asChild>
              <Pressable style={StyleSheet.flatten([styles.secondaryButton, styles.divider])}>
                <Text style={styles.closeText}>{t('View reports')}</Text>
              </Pressable>
            </Link>
          </>
        )}

        {page === 'reports' && (
          <PeriodReport
            entries={ledger.entries}
            now={now}
            onEditAdjustment={(adjustment) => openEditor({ mode: 'classify', adjustment })}
          />
        )}

        {page === 'activity' && (
          <>
            <View style={styles.searchToolbar}>
              <View style={[styles.searchField, searchFocused && styles.searchFocused]}>
                <Feather name="search" size={18} color={colors.muted} accessible={false} />
                <TextInput
                  accessibilityLabel={t('Search activity')}
                  placeholder={t('Search activity')}
                  placeholderTextColor={colors.muted}
                  autoCorrect={false}
                  keyboardAppearance={mode}
                  value={search}
                  onChangeText={setSearch}
                  onFocus={() => setSearchFocused(true)}
                  onBlur={() => setSearchFocused(false)}
                  style={styles.searchInput}
                />
                {!!search && (
                  <Pressable accessibilityRole="button" accessibilityLabel={t('Clear search')} onPress={() => setSearch('')} style={styles.searchClear}>
                    <Feather name="x" size={17} color={colors.muted} accessible={false} />
                  </Pressable>
                )}
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('Filter activity')}
                onPress={() => setDetail({ screen: 'filters' })}
                style={({ pressed }) => [styles.filterButton, pressed && styles.pressed]}
              >
                <Feather name="sliders" size={17} color={activityFilter !== 'all' ? colors.primary : colors.ink} accessible={false} />
                <Text style={styles.activityName}>{t('Filter')}</Text>
              </Pressable>
            </View>
            <View style={styles.activityControls}>
              <Text style={styles.meta}>{t(activeFilterLabel)}</Text>
              <Pressable accessibilityRole="button" style={styles.compactAction} onPress={() => openEditor({ mode: 'entry', kind: 'expense' })}>
                <Feather name="plus" size={17} color={colors.ink} accessible={false} />
                <Text style={styles.closeText}>{t('Add entry')}</Text>
              </Pressable>
            </View>
            <View style={styles.activity}>
              {entries.length === 0 && <Text style={styles.empty}>{t(isFiltered ? 'No matching entries.' : 'Your entries will appear here.')}</Text>}
              {entries.map((entry, index) => {
                const details = activityDetails(entry);
                const amount = entry.kind === 'expense' ? -entry.amount : entry.amount;
                const iconColor = {
                  income: colors.icons.income, expense: colors.icons.expense, savings: colors.icons.pulse,
                  protected: colors.icons.income, transfer: colors.icons.transfer, adjustment: colors.icons.award,
                }[entry.kind];
                return (
                  <Pressable
                    key={`${entry.timestamp}-${index}`}
                    accessibilityRole="button"
                    onPress={() => setDetail({ screen: 'activity', entry })}
                    style={({ pressed }) => [styles.activityRow, index > 0 && styles.divider, pressed && styles.pressed]}
                  >
                    <View style={styles.activityMark} accessibilityElementsHidden importantForAccessibility="no">
                      <Feather name={details.icon} color={iconColor} size={17} />
                    </View>
                    <View style={styles.activityDetails}>
                      <Text style={styles.activityName} numberOfLines={2}>{entry.note || t(details.title)}</Text>
                      <Text style={styles.meta}>{t(details.title)} · {dateLabel.format(entry.timestamp)}</Text>
                      {entry.kind === 'transfer' ? (
                        <Text style={styles.meta}>{translateLabel(accounts[entry.from].short)} → {translateLabel(accounts[entry.to].short)}</Text>
                      ) : entry.account && <Text style={styles.meta}>{translateLabel(accounts[entry.account].name)}</Text>}
                    </View>
                    <View style={styles.entryValue}>
                      <Text style={[styles.activityAmount, styles.entryAmount, amount < 0 && styles.negative, amount > 0 && (entry.kind === 'income' || entry.kind === 'protected' || entry.kind === 'savings') && styles.positive]}>
                        {formatAmount(amount)}
                      </Text>
                      {entry.kind === 'transfer' && <Text style={styles.meta}>{t('Fee {amount}', { amount: formatAmount(entry.fee) })}</Text>}
                    </View>
                    <Feather name="chevron-right" size={15} color={colors.muted} accessible={false} />
                  </Pressable>
                );
              })}
            </View>
          </>
        )}
      </ScrollView>
  );

  return (
    <SafeAreaView style={styles.screen} edges={['left', 'right']}>
      {page === 'dashboard' ? (
        <DashboardPullGesture viewport={dashboardViewport} disabled={(!canPull && !pullDragging) || dashboardPull.phase === 'refreshing'}
          translation={dashboardPull.translation} onBeginPull={dashboardPull.begin}
          onPull={dashboardPull.move} onRelease={dashboardPull.release} onDraggingChange={setPullDragging}>
          {scrollView}
        </DashboardPullGesture>
      ) : scrollView}

      {sheet}
    </SafeAreaView>
  );
}

function BalanceReport({ adjustments, onEdit }: {
  adjustments: Adjustment[];
  onEdit: (adjustment: Adjustment) => void;
}) {
  const styles = useStyles();
  const { t, translateLabel, dateLabel, formatAmount } = useLanguage();
  return (
    <View style={styles.report}>
      <Text accessibilityRole="header" style={styles.sectionTitle}>{t('Balance adjustments')}</Text>
      {adjustments.length === 0 && (
        <Text style={styles.meta}>{t('No balance adjustments recorded for this period.')}</Text>
      )}
      {adjustments.map((entry, index) => (
        <Pressable
          key={`${entry.timestamp}-${index}`}
          accessibilityRole="button"
          accessibilityLabel={t('Update reason for {account}, {reason}, {amount}', {
            account: translateLabel(accounts[entry.account].name),
            reason: t(adjustmentLabels[entry.reason]),
            amount: formatAmount(entry.amount),
          })}
          onPress={() => onEdit(entry)}
          style={({ pressed }) => [styles.activityRow, styles.divider, pressed && styles.pressed]}
        >
          <View style={styles.activityDetails}>
            <Text style={styles.activityName}>{t(adjustmentLabels[entry.reason])}</Text>
            <Text style={styles.meta}>{translateLabel(accounts[entry.account].name)} · {dateLabel.format(entry.timestamp)}</Text>
            {!!entry.note && <Text style={styles.meta}>{entry.note}</Text>}
          </View>
          <Text style={styles.activityAmount}>{formatAmount(entry.amount)} ›</Text>
        </Pressable>
      ))}
    </View>
  );
}

function EntryDetails({ entry }: { entry: ActivityEntry }) {
  const styles = useStyles();
  const { t, translateLabel, formatAmount, fullDateLabel } = useLanguage();
  const details = activityDetails(entry);
  const rows = [
    { label: t('Type'), value: t(details.title) },
    { label: t('Date'), value: fullDateLabel.format(entry.timestamp) },
  ];

  if (entry.kind === 'transfer') {
    rows.push(
      { label: t('From account'), value: translateLabel(accounts[entry.from].name) },
      { label: t('To account'), value: translateLabel(accounts[entry.to].name) },
    );
    if (entry.fee > 0) rows.push({ label: t('Transfer fees'), value: formatAmount(entry.fee) });
  } else if (entry.account) {
    rows.push({ label: t('Account'), value: translateLabel(accounts[entry.account].name) });
  }

  return (
    <View style={styles.detailCard}>
      <Text style={styles.detailAmount} adjustsFontSizeToFit numberOfLines={1}>
        {formatAmount(entry.kind === 'expense' ? -entry.amount : entry.amount)}
      </Text>
      {!!entry.note && <Text style={styles.detailNote}>{entry.note}</Text>}
      {rows.map(({ label, value }) => (
        <View key={label} style={styles.detailLine}>
          <Text style={styles.meta}>{label}</Text>
          <Text style={styles.detailValue}>{value}</Text>
        </View>
      ))}
    </View>
  );
}

const bankIcons: Partial<Record<Account, ImageSourcePropType>> = {
  city: require('../../../assets/city-bank.png'),
  dbbl: require('../../../assets/dbbl.png'),
  bkash: require('../../../assets/bkash.png'),
};

function CashBalanceEye({ visible }: { visible: boolean }) {
  const { colors } = useAppTheme();
  return <Feather name={visible ? 'eye-off' : 'eye'} size={18} color={visible ? colors.primary : colors.ink} accessible={false} />;
}

function AccountIcon({ account }: { account: Account }) {
  const styles = useStyles();
  const icon = bankIcons[account];

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.accountIcon,
        account === 'wallet' && styles.walletIconTile,
        account === 'stored' && styles.storedIconTile,
      ]}
    >
      {icon ? (
        <Image style={styles.bankIconImage} resizeMode="contain" source={icon} />
      ) : account === 'wallet' ? (
        <View style={styles.walletIconBody}>
          <View style={styles.walletIconClasp} />
        </View>
      ) : (
        <View style={styles.storedIconBody}>
          <View style={styles.storedIconLid} />
          <View style={styles.storedIconLabel} />
        </View>
      )}
    </View>
  );
}

function AccountPicker({ label, value, disabled, onChange }: {
  label: string;
  value: Account;
  disabled: boolean;
  onChange: (account: Account) => void;
}) {
  const styles = useStyles();
  const { translateLabel } = useLanguage();
  return (
    <>
      <Text style={styles.fieldLabel}>{label}</Text>
      <View style={styles.kindGroup}>
        {accountIds.map((id) => (
          <Pressable
            key={id}
            accessibilityRole="button"
            accessibilityLabel={`${label}, ${translateLabel(accounts[id].name)}`}
            accessibilityState={{ selected: value === id }}
            disabled={disabled}
            onPress={() => onChange(id)}
            style={[styles.kindButton, value === id && styles.kindSelected]}
          >
            <Text style={[styles.kindText, value === id && styles.kindTextSelected]}>{translateLabel(accounts[id].short)}</Text>
          </Pressable>
        ))}
      </View>
    </>
  );
}

function ProtectedMoneyReport({ entries, now, onAdd }: {
  entries: Ledger['entries'];
  now: Date;
  onAdd: () => void;
}) {
  const styles = useStyles();
  const { t, monthLabel } = useLanguage();
  const [monthOffset, setMonthOffset] = useState(0);
  const year = now.getFullYear();
  const month = now.getMonth();
  const day = now.getDate();
  const monthStart = new Date(year, month + monthOffset, 1);
  const today = summarizeProtectedMoney(entries, new Date(year, month, day), new Date(year, month, day + 1));
  const monthly = summarizeProtectedMoney(entries, monthStart, new Date(year, month + monthOffset + 1, 1));

  return (
    <View style={styles.reportList}>
      <Text style={styles.meta}>{t('Track what you keep by skipping purchases, then set that money aside to grow your savings.')}</Text>
      <View style={styles.report}>
        <Text accessibilityRole="header" style={styles.sectionTitle}>{t('Today’s purposes')}</Text>
        <ProtectedBreakdown summary={today} emptyMessage={t('No Protected Money logged today.')} />
        <Pressable accessibilityRole="button" onPress={onAdd} style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}>
          <Text style={styles.primaryText}>+ {t('Add Protected Money')}</Text>
        </Pressable>
      </View>
      <View style={styles.report}>
        <Text accessibilityRole="header" style={styles.sectionTitle}>{t('Monthly report')}</Text>
        <ReportPeriodSelector label={monthLabel.format(monthStart)} unit="month" offset={monthOffset} onChange={setMonthOffset} />
        <ProtectedBreakdown summary={monthly} emptyMessage={t('No Protected Money logged this month.')} />
      </View>
    </View>
  );
}

function ProtectedBreakdown({ summary, emptyMessage }: {
  summary: ReturnType<typeof summarizeProtectedMoney>;
  emptyMessage: string;
}) {
  const styles = useStyles();
  const { t, formatAmount } = useLanguage();
  return (
    <>
      <Metric label={t('Total protected')} value={summary.total} savings />
      {summary.purposes.length === 0 && <Text style={styles.meta}>{emptyMessage}</Text>}
      {summary.purposes.map(({ label, amount }) => (
        <View key={label} style={[styles.activityRow, styles.divider]}>
          <Text style={[styles.activityName, styles.activityDetails]}>{label || t('No purpose recorded')}</Text>
          <Text style={[styles.activityAmount, styles.positive]}>{formatAmount(amount)}</Text>
        </View>
      ))}
    </>
  );
}

function ReportPeriodSelector({ label, unit, offset, onChange }: {
  label: string | number;
  unit: 'month' | 'year';
  offset: number;
  onChange: (offset: number) => void;
}) {
  const styles = useStyles();
  const { t } = useLanguage();
  return (
    <View style={styles.reportPeriod}>
      <Pressable accessibilityRole="button" accessibilityLabel={t(unit === 'month' ? 'Previous month' : 'Previous year')} onPress={() => onChange(offset - 1)} style={styles.reportArrow}>
        <Text style={styles.sectionTitle}>‹</Text>
      </Pressable>
      <Text style={styles.reportPeriodLabel}>{label}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={t(unit === 'month' ? 'Next month' : 'Next year')} disabled={offset === 0} onPress={() => onChange(offset + 1)} style={[styles.reportArrow, offset === 0 && styles.pressed]}>
        <Text style={styles.sectionTitle}>›</Text>
      </Pressable>
    </View>
  );
}

function PeriodReport({ entries, now, onEditAdjustment }: {
  entries: Ledger['entries'];
  now: Date;
  onEditAdjustment: (adjustment: Adjustment) => void;
}) {
  const styles = useStyles();
  const { colors } = useAppTheme();
  const { t, monthLabel, yearLabel, formatAmount, translateLabel } = useLanguage();
  const [period, setPeriod] = useState<ReportPeriod>('Monthly');
  const [offset, setOffset] = useState(0);
  const monthly = period === 'Monthly';
  const year = now.getFullYear() + (monthly ? 0 : offset);
  const month = monthly ? now.getMonth() + offset : 0;
  const start = new Date(year, month, 1);
  const end = monthly ? new Date(year, month + 1, 1) : new Date(year + 1, 0, 1);
  const report = summarizeReport(entries, start, end);

  return (
    <View style={styles.reportList}>
      <View style={styles.report}>
        <View style={styles.kindGroup}>
          {(['Monthly', 'Yearly'] as const).map((choice) => (
            <Pressable
              key={choice}
              accessibilityRole="button"
              accessibilityState={{ selected: period === choice }}
              onPress={() => { setPeriod(choice); setOffset(0); }}
              style={[styles.kindButton, period === choice && styles.kindSelected]}
            >
              <Text style={[styles.kindText, period === choice && styles.kindTextSelected]}>{t(choice)}</Text>
            </Pressable>
          ))}
        </View>
        <ReportPeriodSelector label={monthly ? monthLabel.format(start) : yearLabel.format(year)} unit={monthly ? 'month' : 'year'} offset={offset} onChange={setOffset} />
      </View>
      <View style={styles.reportGrid}>
        <Link href="/protected-money" asChild>
          <Pressable
            accessibilityLabel={t('Protected Money Log')}
            style={StyleSheet.flatten([styles.reportMetric, styles.reportMetricEmphasized, styles.reportLink])}
          >
            <Metric label={t('Protected Money')} value={report.totals.protected} savings />
            <Feather name="chevron-right" size={17} color={colors.muted} accessible={false} />
          </Pressable>
        </Link>
        <ReportMetric label={t('Savings')} value={report.totals.savings} positive emphasized />
        <ReportMetric label={t('Total income')} value={report.totals.income} positive />
        <ReportMetric label={t('Total cost')} value={report.totals.expense} />
        <ReportMetric label={t('Lost Money')} value={report.balance.lost} />
        <ReportMetric label={t('Transfer fees')} value={report.fees.total} />
        <ReportMetric label={t('Unmatched shortage')} value={report.balance.unmatchedShortage} />
        <ReportMetric label={t('Unmatched extra')} value={report.balance.unmatchedExtra} />
        <ReportMetric label={t('Extra Cash')} value={report.balance.extraCash} />
      </View>
      <View style={styles.report}>
        <Text accessibilityRole="header" style={styles.sectionTitle}>{t('Fees by account')}</Text>
        <Text style={styles.meta}>{t('Transfer fees are included in total cost.')}</Text>
        {report.fees.count === 0 && <Text style={styles.meta}>{t('No transfer fees recorded for this period.')}</Text>}
        {accountIds.filter((id) => report.fees.byAccount[id] > 0).map((id) => (
          <View key={id} style={[styles.activityRow, styles.divider]}>
            <Text style={[styles.activityName, styles.activityDetails]}>{translateLabel(accounts[id].name)}</Text>
            <Text style={styles.activityAmount}>{formatAmount(report.fees.byAccount[id])}</Text>
          </View>
        ))}
      </View>
      <BalanceReport adjustments={report.adjustments} onEdit={onEditAdjustment} />
    </View>
  );
}

function ReportMetric({ label, value, positive, emphasized }: { label: string; value: number; positive?: boolean; emphasized?: boolean }) {
  const styles = useStyles();
  return (
    <View style={[styles.reportMetric, emphasized && styles.reportMetricEmphasized]}>
      <Metric label={label} value={value} savings={positive} />
    </View>
  );
}

function Metric({ label, value, savings }: { label: string; value: number; savings?: boolean }) {
  const styles = useStyles();
  const { formatAmount } = useLanguage();
  return (
    <View style={styles.metric}>
      <Text style={styles.meta}>{label}</Text>
      <Text style={[styles.metricValue, savings && styles.positive]} adjustsFontSizeToFit numberOfLines={1}>
        {formatAmount(value)}
      </Text>
    </View>
  );
}

const useStyles = createThemedStyles((colors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 20 },
  content: { width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: 20, paddingTop: 20 },
  dashboardHeader: { width: '100%', maxWidth: 560, alignSelf: 'center' },
  dashboardContent: { paddingHorizontal: 0, paddingTop: 0 },
  dashboardBody: { paddingHorizontal: 20, paddingTop: dashboardTopGap },
  dashboardPullIndicator: { position: 'absolute', top: -16, left: 0, right: 0, height: 32,
    alignItems: 'center', justifyContent: 'center' },
  dashboardRefreshError: { color: colors.error, fontSize: 13, textAlign: 'center', marginBottom: 10 },
  backLink: { alignSelf: 'flex-start', justifyContent: 'center', minHeight: 44 },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 18 },
  title: { ...typography.screenTitle, color: colors.ink },
  reportList: { gap: 14 },
  reportGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  reportMetric: { flexBasis: '47%', flexGrow: 1, minWidth: 0, padding: 13, borderRadius: surfaceRadius, borderBottomWidth: 1, borderBottomColor: colors.cardDivider, backgroundColor: colors.surface },
  reportMetricEmphasized: { backgroundColor: colors.highlighted },
  reportLink: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  sectionTitle: { ...typography.sectionTitle, color: colors.ink, flexShrink: 1 },
  meta: { color: colors.muted, fontSize: 13, fontWeight: '600' },
  balanceCard: { backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.cardDivider, borderRadius: surfaceRadius, paddingHorizontal: 18, paddingVertical: 10 },
  balanceHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  balanceLabel: { flexShrink: 1, color: colors.muted, fontSize: 14, fontWeight: '600' },
  balanceAmount: { ...typography.amount, flexShrink: 1, color: colors.ink },
  metric: { flexShrink: 1, minWidth: 0, gap: 1 },
  metricValue: { ...typography.metric, color: colors.ink },
  positive: { color: colors.success },
  quickActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  quickAction: { flexBasis: '29%', flexGrow: 1, minWidth: 0, alignItems: 'center', justifyContent: 'center', padding: 10, gap: 8, borderRadius: surfaceRadius, backgroundColor: colors.surface, borderBottomColor: colors.cardDivider, borderBottomWidth: 1 },
  quickIcon: { width: 38, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  transferIcon: { backgroundColor: `${colors.icons.dashboard.transfer}18` },
  loansIcon: { backgroundColor: `${colors.icons.dashboard.loans}18` },
  budgetIcon: { backgroundColor: `${colors.primary}18` },
  quickLabel: { alignSelf: 'stretch', color: colors.ink, fontSize: 13, fontWeight: '700', textAlign: 'center' },
  primaryButton: { marginTop: 12, minHeight: 50, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 16, backgroundColor: colors.primary, borderRadius: surfaceRadius },
  primaryText: { color: colors.onPrimary, fontSize: 15, fontWeight: '700', textAlign: 'center' },
  pressed: { opacity: 0.7 },
  activity: { backgroundColor: colors.surface, borderRadius: surfaceRadius, borderBottomWidth: 1, borderBottomColor: colors.cardDivider, paddingHorizontal: 12 },
  cashAccounts: { marginTop: 14 },
  cashAccountRow: { flexDirection: 'row', alignItems: 'center' },
  cashAccountEdit: { flex: 1, minWidth: 0 },
  cashBalanceButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  searchToolbar: { flexDirection: 'row', alignItems: 'stretch', gap: 8 },
  searchField: { flex: 1, minWidth: 0, minHeight: 48, alignItems: 'center', flexDirection: 'row', gap: 7, paddingHorizontal: 10, borderRadius: surfaceRadius, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  searchFocused: { borderColor: colors.accent },
  searchInput: { flex: 1, minWidth: 0, minHeight: 44, color: colors.ink, fontSize: 14, outlineWidth: 0 },
  searchClear: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  filterButton: { minHeight: 48, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, paddingHorizontal: 10, borderRadius: surfaceRadius, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  activityControls: { minHeight: 54, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  compactAction: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 4 },
  filterOptions: { gap: 7 },
  filterOption: { minHeight: 48, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderRadius: surfaceRadius, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  negative: { color: colors.error },
  empty: { paddingVertical: 16, color: colors.muted, fontSize: 14 },
  accountIcon: { width: 34, height: 34, borderRadius: surfaceRadius, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bankTile },
  bankIconImage: { width: 30, height: 30 },
  walletIconTile: { backgroundColor: colors.walletTile },
  walletIconBody: { width: 19, height: 13, borderRadius: 3, borderWidth: 1.5, borderColor: colors.stable, justifyContent: 'center', alignItems: 'flex-end' },
  walletIconClasp: { width: 7, height: 5, marginRight: -2, borderRadius: 2, backgroundColor: colors.stable },
  storedIconTile: { backgroundColor: colors.storedTile },
  storedIconBody: { width: 16, height: 12, borderWidth: 1.5, borderColor: colors.storedInk, borderRadius: 2, alignItems: 'center' },
  storedIconLid: { width: 19, height: 3, marginTop: -2, borderRadius: 1, backgroundColor: colors.storedInk },
  storedIconLabel: { width: 5, height: 1.5, marginTop: 3, backgroundColor: colors.storedInk },
  activityRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  divider: { borderTopWidth: 1, borderTopColor: colors.cardDivider },
  activityMark: { width: 36, height: 36, borderRadius: surfaceRadius, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.control },
  activityDetails: { flex: 1, gap: 2 },
  activityName: { color: colors.ink, fontSize: 14, fontWeight: '700' },
  activityAmount: { ...typography.rowAmount, color: colors.ink, maxWidth: '45%', textAlign: 'right' },
  entryValue: { maxWidth: '45%', alignItems: 'flex-end' },
  entryAmount: { maxWidth: '100%' },
  detailCard: { gap: 10, padding: 16, backgroundColor: colors.surface, borderRadius: surfaceRadius, borderBottomColor: colors.cardDivider, borderBottomWidth: 1 },
  detailAmount: { ...typography.prominentAmount, color: colors.ink },
  detailNote: { color: colors.ink, fontSize: 16, fontWeight: '600', marginBottom: 4 },
  detailLine: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 14, borderTopColor: colors.cardDivider, borderTopWidth: 1, paddingTop: 10 },
  detailValue: { flexShrink: 1, textAlign: 'right', color: colors.ink, fontSize: 14, fontWeight: '600' },
  secondaryButton: { minHeight: 44, justifyContent: 'center', alignItems: 'center', marginTop: 8 },
  report: { borderRadius: surfaceRadius, padding: 14, gap: 8, backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.cardDivider },
  reportPeriod: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  reportPeriodLabel: { ...typography.cardTitle, flexShrink: 1, color: colors.ink, textAlign: 'center' },
  reportArrow: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'center' },
  closeButton: { minHeight: 44, paddingLeft: 10, justifyContent: 'center' },
  closeText: { color: colors.accent, fontSize: 14, fontWeight: '700' },
  kindGroup: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 7, marginBottom: 4 },
  kindButton: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', minHeight: 44, paddingHorizontal: 9, borderRadius: surfaceRadius, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  kindSelected: { backgroundColor: colors.hero, borderColor: colors.hero },
  kindText: { color: colors.ink, fontWeight: '700' },
  kindTextSelected: { color: colors.heroText },
  fieldLabel: { color: colors.ink, fontSize: 14, fontWeight: '700', marginTop: 12, marginBottom: 4 },
  input: { minHeight: 50, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: surfaceRadius, color: colors.ink, fontSize: 16, paddingHorizontal: 14 },
  error: { color: colors.error, marginTop: 8 },
  adjustmentSummary: { marginTop: 12, gap: 4 },
  saveButton: { marginTop: 16 },
}));
