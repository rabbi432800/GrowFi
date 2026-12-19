import { pageContent, pageFrame, spacing } from '../theme/spacing';
import { Locked } from '../security/Locked';
import { Feather } from '@react-native-vector-icons/feather';
import { Link, router, useFocusEffect } from 'expo-router';
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ComponentRef, RefObject } from 'react';
import {
  Animated, AppState, FlatList, Image, Keyboard, Modal, Pressable, ScrollView, StyleSheet, Text,
  TextInput, useWindowDimensions, View,
} from 'react-native';
import type { ImageSourcePropType, LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { DreamDashboard } from '../dreams/Cards';
import { InvestmentCard } from '../investments/InvestmentCard';
import { expenseBudget } from '../budget/expenseCategories';
import { pocketMoneyId, summarizeBudget } from '../budget/budget';
import { useLanguage } from '../i18n/LanguageProvider';
import { PageHeader } from '../navigation/PageHeader';
import { BottomNavigationInset } from '../navigation/BottomNavigationInset';
import { SignatureCards } from '../signature/SignatureCards';
import { readPlan } from '../signature/plan';
import { createThemedStyles, useAppTheme } from '../theme/AppThemeProvider';
import { typography } from '../theme/typography';
import { surfaceRadius } from '../theme/palettes';
import { BottomSheet } from '../ui/BottomSheet';
import { GrowFiIcon } from '../ui/GrowFiIcon';
import { WealthOrbitLoader } from '../ui/WealthOrbitLoader';
import { LedgerState } from './LedgerState';
import { BalanceText } from './BalanceText';
import { ActivityDateFilter, activityDateLabel, type ActivityDates } from './ActivityDateFilter';
import { EntryFields, entryDetails } from './EntryFields';
import { ReportExport } from './ReportExport';
import { ReportMenu } from './ReportMenu';
import { ReportOverview } from './ReportOverview';
import { OpenProtectedChart, ProtectedSummary } from './ProtectedChart';
import { financialReport, reportEntries, windows, type Period } from './reportData';
import { DashboardCover } from './DashboardCover';
import { DashboardOverview } from './DashboardOverview';
import { DashboardPullGesture, dashboardCoverHeight, dashboardTopGap, useDashboardPull } from './DashboardPull';
import {
  adjustmentReasons, defaultBankType, isBank, normalizeDigits, parseAmount, recordEntry,
  recordTransfer, summarize, updateAdjustmentReason,
} from './ledger';
import { useAccounts } from './useAccounts';
import type { Account, Adjustment, AdjustmentReason, EntryKind, Ledger } from './ledger';
import { useLedger } from './LedgerProvider';
import { SpendingBreakdown } from './SpendingBreakdown';

const pageTitles = {
  dashboard: 'Dashboard',
  protected: 'Protected Money Log',
  cash: 'Accounts',
  reports: 'Reports',
  activity: 'Activity',
} as const;
const entryKinds = ['protected', 'savings', 'income', 'expense'] as const;
const adjustmentLabels = {
  unmatched: 'Unmatched',
  lost: 'Lost Money',
  expense: 'Missed Expense',
  extra: 'Extra Cash',
} as const;

type Editor =
  | { mode: 'balance' }
  | { mode: 'transfer' }
  | { mode: 'entry'; kind: EntryKind }
  | { mode: 'classify'; adjustment: Adjustment };

type ActivityEntry = Ledger['entries'][number];
type Detail = { screen: 'activity'; entry: ActivityEntry } | { screen: 'filters' };
const pageSizes = [10, 25, 50, 100, 'all'] as const;
type PageSize = typeof pageSizes[number];
const activityFilters = [
  { kind: 'all', label: 'All types', icon: 'grid' },
  ...entryKinds.map((kind) => ({ kind, label: entryDetails[kind].title, icon: entryDetails[kind].icon })),
  { kind: 'investment', label: 'Investment', icon: 'trending-up' },
  { kind: 'transfer', label: 'Transfer', icon: 'repeat' },
  { kind: 'adjustment', label: 'Adjustment', icon: 'sliders' },
] as const;
type ActivityFilter = (typeof activityFilters)[number]['kind'];
const detailTitles = { activity: 'Entry details', filters: 'Filter activity' } as const;

function activityDetails(entry: ActivityEntry) {
  if (entry.kind === 'investment') return { title: 'Investment', icon: 'trending-up' } as const;
  if (entry.kind === 'transfer') return { title: 'Transfer', icon: 'repeat' } as const;
  if (entry.kind === 'adjustment') return { title: adjustmentLabels[entry.reason], icon: 'sliders' } as const;
  if (entry.kind === 'savings' && entry.amount < 0) return { title: 'Savings withdrawal', icon: 'arrow-up-right' } as const;
  return entryDetails[entry.kind];
}

const editorTitles = {
  balance: 'Set account balance',
  transfer: 'Transfer money',
  entry: 'Add entry',
  classify: 'Update reason',
} as const;

function parseBalance(input: string) {
  const trimmed = input.trim();
  const negative = trimmed.startsWith('-');
  const value = parseAmount(negative ? trimmed.slice(1) : trimmed);
  return value === null ? null : negative ? -value : value;
}


type FinanceScreenProps =
  | { page: keyof typeof pageTitles; onCloseAction?: never; blurTarget?: never }
  | { page: 'entry' | 'set-balance'; onCloseAction: () => void; blurTarget?: RefObject<ComponentRef<typeof View> | null>; initialEntryKind?: EntryKind; initialCashAccount?: 'wallet' | 'stored' };

type CashBalance = Account | 'total';
const quickGap = 4;

export function FinanceScreen(props: FinanceScreenProps) {
  const { accounts, accountIds } = useAccounts();
  const { page, onCloseAction, blurTarget } = props;
  const styles = useStyles();
  const navigationInset = useContext(BottomNavigationInset);
  const { width, height, fontScale } = useWindowDimensions();
  const { left, right } = useSafeAreaInsets();
  const coverWidth = Math.max(1, Math.min(width - left - right, pageFrame.maxWidth));
  const singleColumn = coverWidth < 340 * Math.max(1, fontScale);
  const scrollHeader = height < 540 * Math.max(1, fontScale);
  const { mode, colors } = useAppTheme();
  const { t, language, locale, errorMessage, dateLabel, fullDateLabel, formatAmount, translateLabel, amountPlaceholder } = useLanguage();
  const { ledger, loadError, balanceVisible, showAccountBalances, retry, refreshLedger, toggleBalance, saveLedger } = useLedger();
  const [cashVisibility, setCashVisibility] = useState<Partial<Record<CashBalance, boolean>>>({});
  const openChart = useContext(OpenProtectedChart);
  const protectedLog = page === 'protected';
  const protectedEntries = useMemo(() => protectedLog ? ledger?.entries.filter(e => e.kind === 'protected') ?? [] : [], [protectedLog, ledger?.entries]);
  const isLog = page === 'activity' || protectedLog;
  // Preserve user names, references and notes even when they contain separators.
  const eventLabels = useMemo(() => {
    const labels = new Map<string, { suffix: string; action: string }>();
    if (isLog) {
      for (const plan of ledger?.investments ?? []) {
        for (const event of plan.events) {
          const suffix = [event.action, event.ref, event.note].filter(Boolean).join(' · ');
          labels.set(event.id, { suffix, action: event.action });
        }
      }
    }
    return labels;
  }, [isLog, ledger?.investments]);
  const standalone = page === 'entry' || page === 'set-balance';
  const [now, setNow] = useState(() => new Date());
  const [editor, setEditor] = useState<Editor | null>(
    page === 'entry' ? { mode: 'entry', kind: props.initialEntryKind ?? 'expense' } : page === 'set-balance' ? { mode: 'balance' } : null,
  );
  const [detail, setDetail] = useState<Detail | null>(null);
  const [activityScrolled, setActivityScrolled] = useState(false);
  const [quickRowWidth, setQuickRowWidth] = useState(0);
  const quickItemSize = { ...styles.quickAction, width: Math.max(54 * Math.max(1, fontScale), (quickRowWidth - 4 * quickGap) / 5) };
  const activityScroll = useRef<FlatList<ActivityEntry>>(null);
  const [pageSize, setPageSize] = useState<PageSize>(10);
  const [pageIndex, setPageIndex] = useState(0);
  const [search, setSearch] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [activityDate, setActivityDate] = useState<ActivityDates | null>(null);
  const [activityFilter, setActivityFilter] = useState<ActivityFilter>('all');
  const initialAccount = page === 'set-balance' ? props.initialCashAccount ?? 'wallet' : 'wallet';
  const [amount, setAmount] = useState(() => page === 'set-balance' && balanceVisible && ledger ? String(ledger.balances[initialAccount] / 100) : '');
  const [note, setNote] = useState('');
  const [budgetCategoryId, setBudgetCategoryId] = useState<string | null>(null);
  const [account, setAccount] = useState<Account>(initialAccount);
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

  const loggingExpense = editor?.mode === 'entry' && editor.kind === 'expense';
  const needsBudget = page === 'dashboard' || page === 'activity' || loggingExpense;
  const budget = useMemo(() => needsBudget ? expenseBudget(ledger?.budget, language) : null,
    [needsBudget, ledger?.budget, language]);

  async function save() {
    if (!ledger || !editor || saveInProgress.current) return;

    let nextLedger: Ledger;
    try {
      if (editor.mode === 'classify') {
        nextLedger = updateAdjustmentReason(ledger, editor.adjustment, reason);
      } else if (editor.mode === 'balance') {
        const value = parseBalance(amount);
        if (value === null) throw new Error('Enter a valid balance.');
        nextLedger = { ...ledger, balances: { ...ledger.balances, [account]: value } };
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
            ...(editor.kind === 'expense' ? {
              budgetCategoryId,
              categoryName: budget?.categories.find(({ id }) => id === budgetCategoryId)?.name,
            } : {}),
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
      if (isLog && editor.mode === 'entry') changePage(0);
      setNow(new Date());
      finishEditor();
    } catch {
      setFormError(t('Could not save this entry. Please try again.'));
    } finally {
      saveInProgress.current = false;
      setSaving(false);
    }
  }

  const dashboard = useMemo(() => {
    if (page !== 'dashboard' || !ledger || !budget) return null;
    const limit = ledger.budget === undefined || budget.useLegacyLimit ? readPlan(ledger.signature).monthlyBudget : 0;
    return { totals: summarize(ledger.entries, now), budget: summarizeBudget(ledger.entries, budget, now, limit) };
  }, [page, ledger, budget, now]);

  const balance = ledger?.balances.wallet ?? null;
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
        {page !== 'dashboard' && (
          <View style={styles.loadingHeading}><PageHeader title={t(pageTitles[page])} /></View>
        )}
        <View style={[styles.loading, { paddingBottom: 20 + navigationInset }]}>
          {<LedgerState failed={loadError} retry={retry} />}
        </View>
      </SafeAreaView>
    );
  }

  const loggingProtected = editor?.mode === 'entry' && editor.kind === 'protected';
  const sheetTitle = editor ? t(loggingProtected ? 'Log Protected Money' : editorTitles[editor.mode])
    : detail ? t(detailTitles[detail.screen]) : '';

  const searchTerm = normalizeDigits(search).trim().toLocaleLowerCase(locale);
  const hasFilter = activityFilter !== 'all' || activityDate !== null;
  const isFiltered = hasFilter || searchTerm.length > 0;
  const dateStart = activityDate?.from.getTime();
  const dateEnd = activityDate && new Date(activityDate.to.getFullYear(), activityDate.to.getMonth(), activityDate.to.getDate() + 1).getTime();
  const activeFilterLabel = activityFilters.find(({ kind }) => kind === activityFilter)?.label ?? 'All types';
  const categoryNames = new Map(page === 'activity' && budget
    ? budget.categories.map(({ id, name }) => [id, name] as const) : []);
  categoryNames.set(pocketMoneyId, t('Pocket Money'));
  function expenseCategory(entry: Ledger['entries'][number]) {
    return entry.kind === 'expense' && entry.budgetCategoryId
      ? categoryNames.get(entry.budgetCategoryId) ?? entry.categoryName : undefined;
  }
  function activityNote(entry: ActivityEntry) {
    const label = entry.eventId && eventLabels.get(entry.eventId);
    return label && entry.note.endsWith(label.suffix)
      ? entry.note.slice(0, -label.suffix.length) + translateLabel(label.action) + label.suffix.slice(label.action.length) : entry.note;
  }
  const logEntries = protectedLog ? protectedEntries : ledger.entries;
  const matches = !isLog ? [] : !searchTerm && !activityDate ? logEntries : logEntries.filter((entry) => {
    if (dateStart !== undefined && dateEnd !== null && (entry.timestamp < dateStart || entry.timestamp >= dateEnd)) return false;
    if (!searchTerm) return true;

    const names = entry.kind === 'transfer' ? [entry.from, entry.to] : entry.account ? [entry.account] : [];
    const searchable = [activityNote(entry), entry.note, expenseCategory(entry) ?? '', t(activityDetails(entry).title), formatAmount(entry.amount), String(entry.amount / 100), fullDateLabel.format(entry.timestamp)];
    for (const id of names) searchable.push(translateLabel(accounts[id].name), translateLabel(accounts[id].short));
    return normalizeDigits(searchable.join(' ')).toLocaleLowerCase(locale).includes(searchTerm);
  });
  const entries = activityFilter === 'all' ? matches : matches.filter(entry => entry.kind === activityFilter);
  const pageCount = pageSize === 'all' ? 1 : Math.max(1, Math.ceil(entries.length / pageSize));
  const currentPage = Math.min(pageIndex, pageCount - 1);
  const first = pageSize === 'all' ? 0 : currentPage * pageSize;
  const visibleEntries = pageSize === 'all' ? entries : entries.slice(first, first + pageSize);

  function changePage(index: number) {
    setPageIndex(index);
    activityScroll.current?.scrollToOffset({ offset: 0, animated: false });
  }

  function changeSearch(value: string) {
    setSearch(value);
    changePage(0);
  }

  const filtering = detail?.screen === 'filters';
  const counts = new Map<ActivityFilter, number>();
  if (filtering && !protectedLog) {
    counts.set('all', matches.length);
    for (const { kind } of matches) counts.set(kind, (counts.get(kind) ?? 0) + 1);
  }

  const sheet = (
    <BottomSheet
      visible={editor !== null || detail !== null}
      blurTarget={blurTarget}
      compact={editor?.mode === 'entry' || filtering}
      centered={editor?.mode === 'entry' || filtering}
      title={sheetTitle}
      breadcrumb={page === 'set-balance' && props.initialCashAccount ? ['Settings', 'Setup', 'Cash accounts'] : undefined}
      busy={saving}
      onClose={closeSheet}
      contentKey={editor?.mode ?? detail?.screen}
    >
      {editor ? (
        <>
          {editor.mode === 'entry' && (
            <EntryFields kind={editor.kind} saving={saving}
              onKind={protectedLog ? undefined : kind => { setEditor({ mode: 'entry', kind }); setFormError(''); }}
              amount={amount} onAmount={value => { setAmount(value); setFormError(''); }}
              account={account} onAccount={id => { setAccount(id); setFormError(''); }}
              categories={budget?.categories} category={budgetCategoryId} onCategory={setBudgetCategoryId}
              note={note} onNote={setNote} />
          )}
          {editor.mode !== 'classify' && editor.mode !== 'entry' && (
            <AccountPicker
              label={t(editor.mode === 'transfer' ? 'From account' : 'Account')}
              value={account}
              cashOnly={editor.mode === 'balance'}
              disabled={saving}
              onChange={(id) => {
                setAccount(id);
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
          {editor.mode !== 'classify' && editor.mode !== 'entry' && (
            <>
              <Text style={styles.fieldLabel}>
                {t(editor.mode === 'transfer' ? 'Amount received (৳)' : 'Amount (৳)')}
              </Text>
              <TextInput
                keyboardAppearance={mode}
                accessibilityLabel={t('Amount in taka')}
                keyboardType={editor.mode === 'balance' ? 'numbers-and-punctuation' : 'decimal-pad'}
                value={amount}
                onChangeText={(value) => {
                  setAmount(value);
                  setFormError('');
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
            <View style={styles.adjustmentSummary}>
              <Text style={styles.meta}>{translateLabel(accounts[editor.adjustment.account].name)} · {dateLabel.format(editor.adjustment.timestamp)}</Text>
              <Metric label={t('Difference')} value={editor.adjustment.amount} />
              <View style={styles.kindGroup}>
                {adjustmentReasons(editor.adjustment.amount).map((choice) => (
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
              <Text style={styles.fieldLabel}>{t('Note (optional)')}</Text>
              <TextInput
                keyboardAppearance={mode}
                accessibilityLabel={t('Optional note')}
                value={note}
                onChangeText={setNote}
                maxLength={100}
                editable={!saving}
                placeholder={t('e.g. Wallet refill')}
                placeholderTextColor={colors.muted}
                style={styles.input}
              />
            </>
          )}
          {editor.mode === 'balance' && page !== 'cash' && (
            <Pressable
              accessibilityRole="button"
              disabled={saving}
              accessibilityLabel={t('Accounts')}
              onPress={() => {
                finishEditor();
                router.push('/cash-bank');
              }}
              style={styles.secondaryButton}
            >
              <Text style={styles.closeText}>{t('Accounts')}</Text>
            </Pressable>
          )}
          {formError !== '' && <Text accessibilityRole="alert" style={styles.error}>{formError}</Text>}
          <Pressable
            accessibilityRole="button"
            disabled={saving}
            onPress={save}
            style={({ pressed }) => [styles.primaryButton, styles.saveButton, editor.mode === 'entry' && styles.entrySave,
              (saving || pressed) && styles.pressed]}
          >
            {editor.mode === 'entry' && !saving && <Feather name="check" size={18} color={colors.onPrimary} accessible={false} />}
            <Text style={styles.primaryText}>{t(saving ? 'Saving…' : 'Save')}</Text>
          </Pressable>
        </>
      ) : detail?.screen === 'activity' ? (
        <EntryDetails entry={detail.entry} note={activityNote(detail.entry)} />
      ) : filtering ? (
        <View style={styles.filterOptions}>
          <ActivityDateFilter value={activityDate} now={now}
            onSelect={date => { setActivityDate(date); changePage(0); setDetail(null); }}>
            {!protectedLog && activityFilters.map(({ kind, label, icon }) => {
              const selected = kind === activityFilter;
              const count = (counts.get(kind) ?? 0).toLocaleString(locale);
              return (
                <Pressable
                  key={kind}
                  accessibilityRole="button"
                  accessibilityLabel={t(label) + ', ' + count}
                  accessibilityState={{ selected }}
                  onPress={() => { setActivityFilter(kind); changePage(0); setDetail(null); }}
                  style={({ pressed }) => [styles.filterOption, selected && styles.filterSelected, pressed && styles.pressed]}
                >
                  <View style={[styles.filterIcon, selected && styles.filterIconSelected]}>
                    <Feather name={icon} size={16} color={selected ? colors.onPrimary : colors.ink} accessible={false} />
                  </View>
                  <Text style={styles.filterLabel}>{t(label)}</Text>
                  <Text style={styles.filterCount}>{count}</Text>
                  <View style={[styles.filterRadio, selected && styles.filterRadioSelected]}>
                    {selected && <Feather name="check" size={13} color={colors.onPrimary} accessible={false} />}
                  </View>
                </Pressable>
              );
            })}
          </ActivityDateFilter>
        </View>
      ) : null}
    </BottomSheet>
  );

  if (standalone) return sheet;

  const pageHeading = page !== 'dashboard' && (
    <View style={styles.pageHeading}>
      <PageHeader title={t(pageTitles[page])}>
        {protectedLog && (
          <Pressable accessibilityRole="button" accessibilityLabel={t('Reports')}
            style={styles.reportShortcut} onPress={() => openChart('Daily')}>
            <Feather name="bar-chart-2" size={20} color={colors.primary} />
          </Pressable>
        )}
        {page === 'reports' && <ReportMenu entries={ledger.entries} now={now} />}
      </PageHeader>
    </View>
  );

  const activityHeader = isLog ? (
    <View style={[styles.content, styles.activityHeader]}>
      {pageHeading}
      {protectedLog && <ProtectedSummary entries={protectedEntries} now={now}
        open={openChart} />}
      <View style={styles.searchToolbar}>
        <View style={[styles.searchField, searchFocused && styles.searchFocused]}>
          <Feather name="search" size={15} color={colors.muted} accessible={false} />
          <TextInput
            accessibilityLabel={t(protectedLog ? 'Search protected money' : 'Search activity')}
            placeholder={t(protectedLog ? 'Search protected money' : 'Search activity')}
            placeholderTextColor={colors.placeholder}
            autoCorrect={false}
            keyboardAppearance={mode}
            value={search}
            onChangeText={changeSearch}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setSearchFocused(false)}
            style={styles.searchInput}
          />
          {!!search && (
            <Pressable accessibilityRole="button" accessibilityLabel={t('Clear search')} onPress={() => changeSearch('')} style={styles.searchClear}>
              <Feather name="x" size={14} color={colors.muted} accessible={false} />
            </Pressable>
          )}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('Filter activity')}
          hitSlop={{ top: 4, bottom: 4 }}
          onPress={() => setDetail({ screen: 'filters' })}
          style={({ pressed }) => [styles.filterButton, pressed && styles.pressed]}
        >
          <Feather name="sliders" size={14} color={hasFilter ? colors.primary : colors.ink} accessible={false} />
          <Text style={styles.filterButtonText}>{t('Filter')}</Text>
        </Pressable>
      </View>
      <View style={styles.activityControls}>
        <View style={styles.activitySelection}>
          <Text style={[styles.meta, styles.filterName]}>{t(protectedLog ? 'Protected' : 'All types')}</Text>
          <PageSizeDropdown value={pageSize} onSelect={size => { setPageSize(size); changePage(0); }} />
        </View>
        <Pressable accessibilityRole="button" style={styles.compactAction}
          accessibilityLabel={t(protectedLog ? 'Add Protected Money' : 'Add entry')}
          onPress={() => openEditor({ mode: 'entry', kind: protectedLog ? 'protected' : 'expense' })}>
          <Feather name="plus" size={17} color={colors.ink} accessible={false} />
          <Text style={styles.closeText}>{t('Add entry')}</Text>
        </Pressable>
      </View>
      {hasFilter && (
        <View style={styles.appliedFilters}>
          {activityFilter !== 'all' && <Text style={styles.appliedFilter}>{t(activeFilterLabel)}</Text>}
          {activityDate && <Text style={styles.appliedFilter}>{activityDateLabel(activityDate, fullDateLabel)}</Text>}
        </View>
      )}
      {!scrollHeader && <ActivityHeaderEdge width={coverWidth} raised={activityScrolled} />}
    </View>
  ) : undefined;

  const scrollView = isLog ? (
    <FlatList
      ref={activityScroll}
      style={styles.activityScroll}
      contentContainerStyle={[styles.activityListContent, { paddingBottom: 36 + navigationInset }]}
      keyboardShouldPersistTaps="handled"
      onScroll={scrollHeader ? undefined : ({ nativeEvent }) => {
        const scrolled = nativeEvent.contentOffset.y > 1;
        if (scrolled !== activityScrolled) setActivityScrolled(scrolled);
      }}
      scrollEventThrottle={48}
      data={visibleEntries}
      keyExtractor={(entry, index) => `${entry.timestamp}-${first + index}`}
      ListHeaderComponent={scrollHeader ? activityHeader : undefined}
      ListEmptyComponent={
        <View style={styles.activity}>
          <Text style={styles.empty}>{t(isFiltered ? 'No matching entries.' : 'Your entries will appear here.')}</Text>
          {isFiltered && (
            <Pressable accessibilityRole="button" style={styles.resetFilters} onPress={() => {
              setActivityDate(null);
              setActivityFilter('all');
              changeSearch('');
            }}>
              <Text style={styles.closeText}>{t('Reset filters')}</Text>
            </Pressable>
          )}
        </View>
      }
      renderItem={({ item: entry, index }) => {
        const details = activityDetails(entry);
        const amount = entry.kind === 'expense' ? -entry.amount : entry.amount;
        const iconColor = {
          income: colors.icons.income, expense: colors.icons.expense, savings: colors.icons.pulse,
          investment: colors.primary, protected: colors.icons.income, transfer: colors.icons.transfer, adjustment: colors.icons.award,
        }[entry.kind];
        return (
          <Pressable
            accessibilityRole="button"
            onPress={() => setDetail({ screen: 'activity', entry })}
            style={({ pressed }) => [styles.activityRow, singleColumn && styles.stackedRow, index > 0 && styles.divider, pressed && styles.pressed]}
          >
            <View style={styles.activityMark} accessibilityElementsHidden importantForAccessibility="no">
              <Feather name={details.icon} color={iconColor} size={17} />
            </View>
            <View style={styles.activityDetails}>
              <Text style={styles.activityName} numberOfLines={2}>{activityNote(entry) || t(details.title)}</Text>
              <Text style={styles.meta}>{expenseCategory(entry) || t(details.title)} · {dateLabel.format(entry.timestamp)}</Text>
              {entry.kind === 'transfer' ? (
                <Text style={styles.meta}>{translateLabel(accounts[entry.from].short)} → {translateLabel(accounts[entry.to].short)}</Text>
              ) : entry.account && <Text style={styles.meta}>{translateLabel(accounts[entry.account].name)}</Text>}
            </View>
            <View style={[styles.entryValue, singleColumn && styles.stackedValue]}>
              <Text style={[styles.activityAmount, styles.entryAmount, amount < 0 && styles.negative, amount > 0 && (entry.kind === 'income' || entry.kind === 'protected' || entry.kind === 'savings') && styles.positive]}>
                {formatAmount(amount)}
              </Text>
              {entry.kind === 'transfer' && <Text style={styles.meta}>{t('Fee {amount}', { amount: formatAmount(entry.fee) })}</Text>}
            </View>
            {!singleColumn && <Feather name="chevron-right" size={15} color={colors.muted} accessible={false} />}
          </Pressable>
        );
      }}
      ListFooterComponent={pageCount > 1 ? (
        <View style={styles.pagination}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('Previous page')}
            disabled={currentPage === 0} onPress={() => changePage(currentPage - 1)}
            style={[styles.pageButton, currentPage === 0 && styles.pressed]}>
            <Feather name="chevron-left" size={20} color={colors.ink} accessible={false} />
          </Pressable>
          <Text accessibilityLiveRegion="polite" style={styles.pageNumber}>
            {t('Page {page} of {total}', { page: (currentPage + 1).toLocaleString(locale), total: pageCount.toLocaleString(locale) })}
          </Text>
          <Pressable accessibilityRole="button" accessibilityLabel={t('Next page')}
            disabled={currentPage === pageCount - 1} onPress={() => changePage(currentPage + 1)}
            style={[styles.pageButton, currentPage === pageCount - 1 && styles.pressed]}>
            <Feather name="chevron-right" size={20} color={colors.ink} accessible={false} />
          </Pressable>
        </View>
      ) : undefined}
    />
  ) : (
      <ScrollView
        contentContainerStyle={[styles.content, page === 'dashboard' && styles.dashboardContent,
          { paddingBottom: 36 + navigationInset }]}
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
        {pageHeading}

        {page === 'dashboard' && dashboard && (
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
                totals={dashboard.totals}
                budget={dashboard.budget}
                onOpenProtected={() => router.push('/protected-money')}
              >
                <ScrollView horizontal showsHorizontalScrollIndicator={false}
                  onLayout={({ nativeEvent }) => setQuickRowWidth(nativeEvent.layout.width)}
                  contentContainerStyle={styles.quickActions}>
                  <Pressable accessibilityRole="button" accessibilityLabel={t('Transfer money')} onPress={() => openEditor({ mode: 'transfer' })} style={({ pressed }) => [quickItemSize, pressed && styles.pressed]}>
                    <View style={styles.quickIcon}>
                      <GrowFiIcon name="transfer" size={20} color={colors.icons.dashboard.transfer} />
                    </View>
                    <Text style={styles.quickLabel}>{t('Transfer money')}</Text>
                  </Pressable>
                  <Link href="/loans" asChild>
                    <Pressable accessibilityLabel={t('Borrow & Lend')} style={quickItemSize}>
                      <View style={styles.quickIcon}>
                        <Feather name="users" size={20} color={colors.icons.dashboard.loans} accessible={false} />
                      </View>
                      <Text style={styles.quickLabel}>{t('Borrow & Lend')}</Text>
                    </Pressable>
                  </Link>
                  <Link href="/budget" asChild>
                    <Pressable accessibilityLabel={t('Set budget')} style={quickItemSize}>
                      <View style={styles.quickIcon}>
                        <Feather name="target" size={20} color={colors.primary} accessible={false} />
                      </View>
                      <Text style={styles.quickLabel}>{t('Set budget')}</Text>
                    </Pressable>
                  </Link>
                  <Link href="/expense-category" asChild>
                    <Pressable accessibilityLabel={t('Category')} style={quickItemSize}>
                      <View style={styles.quickIcon}>
                        <Feather name="tag" size={20} color={colors.icons.expense} accessible={false} />
                      </View>
                      <Text style={styles.quickLabel}>{t('Category')}</Text>
                    </Pressable>
                  </Link>
                  <Link href="/investments" asChild>
                    <Pressable accessibilityLabel={t('Savings')} style={quickItemSize}>
                      <View style={styles.quickIcon}>
                        <GrowFiIcon name="savings" size={20} color={mode === 'dark' ? '#F6A77A' : '#B95025'} />
                      </View>
                      <Text style={styles.quickLabel}>{t('Savings')}</Text>
                    </Pressable>
                  </Link>
                  <Link href="/dream-goals" asChild>
                    <Pressable accessibilityLabel={t('Dream Goal')} style={quickItemSize}>
                      <View style={styles.quickIcon}>
                        <Feather name="star" size={20} color={colors.primary} accessible={false} />
                      </View>
                      <Text style={styles.quickLabel}>{t('Dream Goal')}</Text>
                    </Pressable>
                  </Link>
                </ScrollView>
              </DashboardOverview>
              <DreamDashboard goals={ledger.dreams ?? []} visible={balanceVisible} />
              <InvestmentCard ledger={ledger} now={now} visible={balanceVisible} />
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

        {page === 'cash' && (
          <>
            <View style={styles.cashAccounts}>
              {accountIds.map((id) => {
                const name = translateLabel(accounts[id].name);
                const visible = cashBalanceVisible(id);
                const value = visible ? formatAmount(ledger.balances[id]) : null;
                const details = (
                  <>
                    <Text style={styles.activityName} numberOfLines={2}>{name}</Text>
                    {isBank(id) && <Text style={styles.meta}>{t(accounts[id].type ?? defaultBankType(id))}</Text>}
                    <Text style={styles.cashAmount} adjustsFontSizeToFit numberOfLines={1}>{value ?? '••••••'}</Text>
                  </>
                );

                return (
                  <View key={id} style={[styles.cashCell, singleColumn && styles.cashCellWide]}>
                    <View style={styles.cashCard}>
                      <View style={styles.cashCardHeader}>
                        <AccountIcon account={id} logo={accounts[id].logo} />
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
                      {isBank(id) ? <View style={styles.cashDetails}>{details}</View> : (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={t('Edit balance for {account}, {amount}', { account: name, amount: value ?? t('balance hidden') })}
                          onPress={() => openEditor({ mode: 'balance' }, id)}
                          style={({ pressed }) => [styles.cashDetails, pressed && styles.pressed]}
                        >
                          {details}
                        </Pressable>
                      )}
                    </View>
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
            <Link href="/reports" push asChild>
              <Pressable style={StyleSheet.flatten([styles.secondaryButton, styles.divider])}>
                <Text style={styles.closeText}>{t('View reports')}</Text>
              </Pressable>
            </Link>
          </>
        )}

        {page === 'reports' && (
          <PeriodReport
            ledger={ledger}
            now={now}
            onEditAdjustment={(adjustment) => openEditor({ mode: 'classify', adjustment })}
          />
        )}

      </ScrollView>
  );

  return (
    <SafeAreaView style={styles.screen} edges={['left', 'right']}>
      {!scrollHeader && activityHeader}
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

function ActivityHeaderEdge({ width, raised }: { width: number; raised: boolean }) {
  const { colors } = useAppTheme();
  const styles = useStyles();
  // Follow the dashboard's 14-point inverse corners with the shadow as well.
  const edge = `M0 14 A14 14 0 0 1 14 0 H${width - 14} A14 14 0 0 1 ${width} 14`;
  return (
    <View pointerEvents="none" accessible={false} style={styles.activityEdge}>
      <Svg width="100%" height={22} viewBox={`0 0 ${width} 22`} preserveAspectRatio="none">
        {[14, 10, 6, 3].map(size => (
          <Path key={size} d={edge} fill="none" stroke={colors.navigationShadow}
            strokeWidth={size} strokeOpacity={raised ? 0.24 : 0.15} />
        ))}
        <Path d={`${edge} V0 H0 Z`} fill={colors.background} />
      </Svg>
    </View>
  );
}

function PageSizeDropdown({ value, onSelect }: { value: PageSize; onSelect: (size: PageSize) => void }) {
  const locked = useContext(Locked);
  const { t, locale } = useLanguage();
  const { colors } = useAppTheme();
  const styles = useStyles();
  const trigger = useRef<ComponentRef<typeof View>>(null);
  const [anchor, setAnchor] = useState<{ x: number; y: number; height: number } | null>(null);
  const { width, height } = useWindowDimensions();
  const { top, bottom } = useSafeAreaInsets();
  const label = (size: PageSize) => size === 'all' ? t('All') : size.toLocaleString(locale);
  const below = anchor ? height - bottom - anchor.y - anchor.height - 8 : 0;
  const above = anchor ? anchor.y - top - 8 : 0;
  const openBelow = below >= 232 || below >= above;
  const close = () => setAnchor(null);

  return (
    <>
      <Pressable ref={trigger} accessibilityRole="button" accessibilityLabel={t('Per page')}
        accessibilityValue={{ text: label(value) }} accessibilityState={{ expanded: !!anchor }}
        hitSlop={{ top: 10, bottom: 10 }} style={styles.sizeTrigger} onPress={() => {
          Keyboard.dismiss();
          trigger.current?.measureInWindow((x, y, _, height) => setAnchor({ x, y, height }));
        }}>
        <Text style={styles.sizeText}>{label(value)}</Text>
        <Feather name={anchor ? 'chevron-up' : 'chevron-down'} size={12} color={colors.ink} accessible={false} />
      </Pressable>
      {anchor && (
        <Modal transparent statusBarTranslucent visible={!locked} onRequestClose={close}>
          <Pressable style={StyleSheet.absoluteFill} accessible={false} onPress={close} />
          <View style={[styles.sizeMenu, { left: Math.max(8, Math.min(anchor.x, width - 120)) }, openBelow
            ? { top: anchor.y + anchor.height + 3, maxHeight: below }
            : { bottom: height - anchor.y + 3, maxHeight: above }]}>
            <ScrollView>
              {pageSizes.map(size => (
                <Pressable key={size} accessibilityRole="button" accessibilityLabel={label(size)}
                  accessibilityState={{ selected: size === value }}
                  onPress={() => { close(); onSelect(size); }}
                  style={[styles.sizeOption, size === value && styles.sizeSelected]}>
                  <Text style={styles.sizeText}>{label(size)}</Text>
                  {size === value && <Feather name="check" size={16} color={colors.primary} accessible={false} />}
                </Pressable>
              ))}
            </ScrollView>
          </View>
        </Modal>
      )}
    </>
  );
}

function BalanceReport({ adjustments, onEdit }: {
  adjustments: Adjustment[];
  onEdit: (adjustment: Adjustment) => void;
}) {
  const { accounts } = useAccounts();
  const styles = useStyles();
  const { t, translateLabel, dateLabel, formatAmount } = useLanguage();
  return (
    <View style={styles.reportPanel}>
      <Text accessibilityRole="header" style={styles.reportHeading}>{t('Balance adjustments')}</Text>
      {adjustments.length === 0 && (
        <Text style={styles.reportCaption}>{t('No balance adjustments recorded for this period.')}</Text>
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
            <Text style={styles.reportCaption}>{translateLabel(accounts[entry.account].name)} · {dateLabel.format(entry.timestamp)}</Text>
            {!!entry.note && <Text style={styles.reportCaption}>{entry.note}</Text>}
          </View>
          <Text style={styles.activityAmount}>{formatAmount(entry.amount)} ›</Text>
        </Pressable>
      ))}
    </View>
  );
}

function EntryDetails({ entry, note }: { entry: ActivityEntry; note: string }) {
  const { accounts } = useAccounts();
  const styles = useStyles();
  const { t, translateLabel, formatAmount, fullDateLabel } = useLanguage();
  const details = activityDetails(entry);
  const rows = [
    { label: t('Type'), value: t(details.title) },
    { label: t('Date'), value: fullDateLabel.format(entry.timestamp) },
  ];

  if (entry.eventId) rows.push({ label: t('Investment'), value: entry.eventId });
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
      {!!note && <Text style={styles.detailNote}>{note}</Text>}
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

export function AccountIcon({ account, logo }: { account: Account; logo?: string }) {
  const styles = useStyles();
  const icon = logo ? { uri: logo } : bankIcons[account];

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
      ) : account.startsWith('bank-') ? (
        <Feather name="credit-card" size={20} color={styles.activityName.color} />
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

function AccountPicker({ label, value, disabled, onChange, cashOnly }: {
  cashOnly?: boolean;
  label: string;
  value: Account;
  disabled: boolean;
  onChange: (account: Account) => void;
}) {
  const { accounts, accountIds } = useAccounts();
  const styles = useStyles();
  const { translateLabel } = useLanguage();
  return (
    <>
      <Text style={styles.fieldLabel}>{label}</Text>
      <View style={styles.kindGroup}>
        {accountIds.filter((id) => !cashOnly || !isBank(id)).map((id) => (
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

function PeriodReport({ ledger, now, onEditAdjustment }: {
  ledger: Ledger;
  now: Date;
  onEditAdjustment: (adjustment: Adjustment) => void;
}) {
  const { accounts, accountIds } = useAccounts();
  const styles = useStyles();
  const { colors } = useAppTheme();
  const { t, formatAmount, translateLabel } = useLanguage();
  const [period, setPeriod] = useState<Period>('Daily');
  const [page, setPage] = useState(0);
  const [focus, setFocus] = useState<number | null>(null);
  const entries = useMemo(() => reportEntries(ledger), [ledger]);
  const ranges = useMemo(() => windows(now, period, page), [now, period, page]);
  const report = useMemo(() => financialReport(entries, ranges, focus), [entries, ranges, focus]);

  function move(step: number) {
    if (focus === null) setPage(page + step);
    else {
      const index = focus + step;
      if (index < 0 || index >= ranges.length) setPage(page + step);
      setFocus((index + ranges.length) % ranges.length);
    }
  }

  return (
    <View style={styles.reportsBody}>
      <ReportOverview report={report} period={period} focus={focus} select={setFocus}
        current={page === 0 && (focus === null || focus === ranges.length - 1)} move={move}
        change={choice => { setPeriod(choice); setFocus(null); setPage(0); }} />
      <Text accessibilityRole="header" style={styles.reportHeading}>{t('Report details')}</Text>
      <Link href="/investment-reports" asChild>
        <Pressable style={styles.investmentLink}>
          <Text style={styles.investmentLabel}>{t('Savings & Investments')} →</Text>
        </Pressable>
      </Link>
      <View style={styles.reportGrid}>
        <Link href="/protected-money" asChild>
          <Pressable
            accessibilityLabel={t('Protected Money Log')}
            style={StyleSheet.flatten([styles.reportMetric, styles.reportLink])}
          >
            <Metric compact label={t('Protected Money')} value={report.totals.protected} />
            <Feather name="chevron-right" size={17} color={colors.muted} accessible={false} />
          </Pressable>
        </Link>
        <ReportMetric label={t('Lost Money')} value={report.balance.lost} />
        <ReportMetric label={t('Transfer fees')} value={report.fees.total} />
        <ReportMetric label={t('Unmatched shortage')} value={report.balance.unmatchedShortage} />
        <ReportMetric label={t('Unmatched extra')} value={report.balance.unmatchedExtra} />
        <ReportMetric label={t('Extra Cash')} value={report.balance.extraCash} />
      </View>
      <View style={styles.reportPanel}>
        <Text accessibilityRole="header" style={styles.reportHeading}>{t('Fees by account')}</Text>
        <Text style={styles.reportCaption}>{t('Transfer fees are included in total cost.')}</Text>
        {report.fees.count === 0 && <Text style={styles.reportCaption}>{t('No transfer fees recorded for this period.')}</Text>}
        {accountIds.filter((id) => report.fees.byAccount[id] > 0).map((id) => (
          <View key={id} style={[styles.activityRow, styles.divider]}>
            <Text style={[styles.activityName, styles.activityDetails]}>{translateLabel(accounts[id].name)}</Text>
            <Text style={styles.activityAmount}>{formatAmount(report.fees.byAccount[id])}</Text>
          </View>
        ))}
      </View>
      <BalanceReport adjustments={report.adjustments} onEdit={onEditAdjustment} />
      <ReportExport report={report} />
    </View>
  );
}

function ReportMetric({ label, value }: { label: string; value: number }) {
  const styles = useStyles();
  return (
    <View style={styles.reportMetric}>
      <Metric compact label={label} value={value} />
    </View>
  );
}

function Metric({ label, value, compact }: { compact?: boolean; label: string; value: number }) {
  const styles = useStyles();
  const { formatAmount } = useLanguage();
  return (
    <View style={styles.metric}>
      <Text style={compact ? styles.reportCaption : styles.meta}>{label}</Text>
      <Text style={[styles.metricValue, compact && styles.reportValue]} adjustsFontSizeToFit numberOfLines={1}>
        {formatAmount(value)}
      </Text>
    </View>
  );
}

const useStyles = createThemedStyles((colors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 20 },
  content: { ...pageContent },
  dashboardHeader: { ...pageFrame },
  dashboardContent: { paddingHorizontal: 0, paddingTop: 0 },
  dashboardBody: { paddingHorizontal: spacing.page, paddingTop: dashboardTopGap },
  dashboardPullIndicator: { position: 'absolute', top: -16, left: 0, right: 0, height: 32,
    alignItems: 'center', justifyContent: 'center' },
  dashboardRefreshError: { color: colors.error, ...typography.caption, textAlign: 'center', marginBottom: 10 },
  pageHeading: { marginBottom: 10 },
  reportShortcut: { marginLeft: 'auto', minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  loadingHeading: { paddingHorizontal: spacing.page, paddingTop: spacing.page },
  investmentLink: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 12, backgroundColor: colors.cardDivider },
  investmentLabel: { color: colors.ink, fontSize: 12, fontWeight: '600' },
  reportsBody: { gap: 10 },
  reportPanel: { padding: 14, gap: 6, borderRadius: 14, borderWidth: 1, borderColor: colors.cardDivider, backgroundColor: colors.surface },
  reportHeading: { color: colors.ink, fontSize: 14, fontWeight: '600' },
  reportCaption: { color: colors.muted, fontSize: 12, fontWeight: '500' },
  reportValue: { fontSize: 16 },
  reportGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  reportMetric: { flexBasis: '47%', flexGrow: 1, minWidth: 0, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.cardDivider, backgroundColor: colors.surface },
  reportLink: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  meta: { color: colors.muted, ...typography.caption },
  balanceCard: { backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.cardDivider, borderRadius: surfaceRadius, paddingHorizontal: 18, paddingVertical: 10 },
  balanceHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  balanceLabel: { flexShrink: 1, color: colors.muted, ...typography.field },
  balanceAmount: { ...typography.amount, flexShrink: 1, color: colors.ink },
  metric: { flexShrink: 1, minWidth: 0, gap: 1 },
  metricValue: { ...typography.metric, color: colors.ink },
  positive: { color: colors.success },
  quickActions: { flexDirection: 'row', gap: quickGap },
  quickAction: { minHeight: 72, alignItems: 'center', justifyContent: 'flex-start', paddingVertical: 7, paddingHorizontal: 1, gap: 4, borderRadius: surfaceRadius, backgroundColor: colors.surface },
  quickIcon: { width: 28, height: 28, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  quickLabel: { alignSelf: 'stretch', color: colors.ink, fontSize: 11, fontWeight: '400', textAlign: 'center' },
  primaryButton: { marginTop: 12, minHeight: 50, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 16, backgroundColor: colors.primary, borderRadius: surfaceRadius },
  primaryText: { color: colors.onPrimary, ...typography.button },
  pressed: { opacity: 0.7 },
  activity: { marginHorizontal: spacing.page, backgroundColor: colors.surface, borderRadius: surfaceRadius, borderBottomWidth: 1, borderBottomColor: colors.cardDivider, paddingHorizontal: 12 },
  cashAccounts: { marginTop: 10, marginHorizontal: -5, flexDirection: 'row', flexWrap: 'wrap' },
  cashCell: { width: '50%', padding: 5 },
  cashCellWide: { width: '100%' },
  cashCard: {
    flexGrow: 1, minHeight: 148, paddingHorizontal: 12, paddingTop: 6, paddingBottom: 14,
    borderRadius: surfaceRadius, backgroundColor: colors.surface, borderBottomColor: colors.cardDivider, borderBottomWidth: 1,
  },
  cashCardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginRight: -8 },
  cashDetails: { flexGrow: 1, gap: 4, paddingTop: 6 },
  cashAmount: { ...typography.rowAmount, color: colors.ink, marginTop: 'auto', paddingTop: 8 },
  cashBalanceButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  activityHeader: { zIndex: 1, backgroundColor: colors.background },
  activityEdge: { position: 'absolute', left: 0, right: 0, bottom: -22, height: 22 },
  activityScroll: { flex: 1 },
  activityListContent: pageFrame,
  searchToolbar: { flexDirection: 'row', alignItems: 'stretch', gap: 7, paddingVertical: 4 },
  searchField: { flex: 1, minWidth: 0, minHeight: 36, alignItems: 'center', flexDirection: 'row', gap: 6,
    paddingHorizontal: 9, borderBottomWidth: 1, borderBottomColor: colors.ink + '26', backgroundColor: colors.surface },
  searchFocused: { borderBottomColor: colors.accent },
  searchInput: { flex: 1, minWidth: 0, minHeight: 34, paddingVertical: 0, color: colors.ink, ...typography.caption, outlineWidth: 0 },
  searchClear: { minWidth: 32, minHeight: 34, marginRight: -8, alignItems: 'center', justifyContent: 'center' },
  filterButton: { minHeight: 36, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 5,
    paddingHorizontal: 9 },
  filterButtonText: { fontSize: 12, fontWeight: '600', color: colors.ink },
  activitySelection: { flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: 6, flexShrink: 1 },
  filterName: { flexShrink: 1 },
  appliedFilters: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingBottom: 10 },
  appliedFilter: { maxWidth: '100%', paddingVertical: 5, paddingHorizontal: 9, borderRadius: 8, overflow: 'hidden',
    backgroundColor: colors.primary + '12', color: colors.ink, fontSize: 12, fontWeight: '500' },
  sizeTrigger: { minHeight: 26, minWidth: 44, paddingHorizontal: 6, flexDirection: 'row', alignItems: 'center',
    justifyContent: 'center', gap: 3, backgroundColor: colors.ink + '0C', borderRadius: 6 },
  sizeMenu: { position: 'absolute', width: 112, borderRadius: 13, overflow: 'hidden', backgroundColor: colors.surface,
    borderWidth: 1, borderColor: colors.cardDivider, boxShadow: `0px 6px 20px ${colors.sheetShadow}` },
  sizeOption: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14 },
  sizeSelected: { backgroundColor: colors.primary + '12' },
  sizeText: { color: colors.ink, fontWeight: '600', fontSize: 12 },
  pagination: { marginHorizontal: spacing.page, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 16, gap: 10 },
  pageButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: colors.ink + '0C' },
  pageNumber: { flexShrink: 1, fontWeight: '600', color: colors.ink, fontSize: 13, textAlign: 'center' },
  activityControls: { minHeight: 54, flexWrap: 'wrap', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  compactAction: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 4 },
  filterOptions: { gap: 5 },
  filterOption: { minHeight: 52, paddingHorizontal: 11, paddingVertical: 7, gap: 11, flexDirection: 'row',
    alignItems: 'center', borderRadius: 13, borderWidth: 1, borderColor: 'transparent' },
  filterSelected: { backgroundColor: colors.primary + '0F', borderColor: colors.primary + '75' },
  filterIcon: { height: 34, width: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.ink + '0E' },
  filterIconSelected: { backgroundColor: colors.primary },
  filterLabel: { color: colors.ink, fontSize: 14, fontWeight: '600', flex: 1 },
  filterCount: { color: colors.ink, opacity: 0.7, fontSize: 13, fontWeight: '500', fontVariant: ['tabular-nums'] },
  filterRadio: { width: 19, height: 19, borderRadius: 10, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1.5, borderColor: colors.ink + '40' },
  filterRadioSelected: { borderColor: colors.primary, backgroundColor: colors.primary },
  negative: { color: colors.error },
  resetFilters: { minHeight: 44, justifyContent: 'center' },
  empty: { paddingVertical: 16, color: colors.muted, ...typography.supporting },
  accountIcon: { width: 34, height: 34, borderRadius: surfaceRadius, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bankTile },
  bankIconImage: { width: 30, height: 30 },
  walletIconTile: { backgroundColor: colors.walletTile },
  walletIconBody: { width: 19, height: 13, borderRadius: 3, borderWidth: 1.5, borderColor: colors.stable, justifyContent: 'center', alignItems: 'flex-end' },
  walletIconClasp: { width: 7, height: 5, marginRight: -2, borderRadius: 2, backgroundColor: colors.stable },
  storedIconTile: { backgroundColor: colors.storedTile },
  storedIconBody: { width: 16, height: 12, borderWidth: 1.5, borderColor: colors.storedInk, borderRadius: 2, alignItems: 'center' },
  storedIconLid: { width: 19, height: 3, marginTop: -2, borderRadius: 1, backgroundColor: colors.storedInk },
  storedIconLabel: { width: 5, height: 1.5, marginTop: 3, backgroundColor: colors.storedInk },
  stackedRow: { flexWrap: 'wrap' },
  stackedValue: { width: '100%', maxWidth: '100%', paddingLeft: 46, alignItems: 'flex-start' },
  activityRow: { marginHorizontal: spacing.page, paddingHorizontal: spacing.group, backgroundColor: colors.surface, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  divider: { borderTopWidth: 1, borderTopColor: colors.cardDivider },
  activityMark: { width: 36, height: 36, borderRadius: surfaceRadius, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.control },
  activityDetails: { flex: 1, gap: 2 },
  activityName: { color: colors.ink, ...typography.label },
  activityAmount: { ...typography.rowAmount, color: colors.ink, maxWidth: '45%', textAlign: 'right' },
  entryValue: { maxWidth: '45%', alignItems: 'flex-end' },
  entryAmount: { maxWidth: '100%' },
  detailCard: { gap: 10, padding: 16, backgroundColor: colors.surface, borderRadius: surfaceRadius, borderBottomColor: colors.cardDivider, borderBottomWidth: 1 },
  detailAmount: { ...typography.prominentAmount, color: colors.ink },
  detailNote: { color: colors.ink, fontSize: 16, fontWeight: '600', marginBottom: 4 },
  detailLine: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 14, borderTopColor: colors.cardDivider, borderTopWidth: 1, paddingTop: 10 },
  detailValue: { flexShrink: 1, textAlign: 'right', color: colors.ink, fontSize: 14, fontWeight: '600' },
  secondaryButton: { minHeight: 44, justifyContent: 'center', alignItems: 'center', marginTop: 8 },
  closeText: { color: colors.accent, fontSize: 14, fontWeight: '600' },
  kindGroup: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 7, marginBottom: 4 },
  kindButton: { maxWidth: '100%', flexGrow: 1, alignItems: 'center', justifyContent: 'center', minHeight: 44, paddingHorizontal: 9, borderRadius: surfaceRadius, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  kindSelected: { backgroundColor: colors.hero, borderColor: colors.hero },
  kindText: { color: colors.ink, ...typography.field },
  kindTextSelected: { color: colors.heroText },
  fieldLabel: { color: colors.ink, ...typography.field, marginTop: 12, marginBottom: 4 },
  input: { minHeight: 50, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: surfaceRadius, color: colors.ink, fontSize: 16, paddingHorizontal: 14 },
  error: { color: colors.error, marginTop: 8 },
  adjustmentSummary: { marginTop: 12, gap: 4 },
  entrySave: { flexDirection: 'row', gap: 7, borderRadius: 14, marginTop: 20 },
  saveButton: { marginTop: 16 },
}));
