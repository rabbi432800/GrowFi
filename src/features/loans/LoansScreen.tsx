import { Feather } from '@react-native-vector-icons/feather';
import { useContext, useMemo, useRef, useState } from 'react';
import {
  FlatList, Pressable, StyleSheet, Text,
  TextInput, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { normalizeDigits, parseAmount } from '../dashboard/ledger';
import { useLedger } from '../dashboard/LedgerProvider';
import { useLanguage } from '../i18n/LanguageProvider';
import { BottomNavigationInset } from '../navigation/BottomNavigationInset';
import { createThemedStyles, useAppTheme } from '../theme/AppThemeProvider';
import { typography } from '../theme/typography';
import { surfaceRadius } from '../theme/palettes';
import { BottomSheet } from '../ui/BottomSheet';
import { WealthOrbitLoader } from '../ui/WealthOrbitLoader';
import { addLoan, addLoanPayment, amountOutstanding, summarizeLoans, todayAsDate } from './loans';
import type { Loan, LoanDirection } from './loans';

const directions = ['lent', 'borrowed'] as const;
const directionLabels = { lent: 'Lent money', borrowed: 'Borrowed money' } as const;

type Form = { mode: 'loan'; direction: LoanDirection } | { mode: 'payment'; loan: Loan };

export function LoansScreen() {
  const styles = useStyles();
  const navigationInset = useContext(BottomNavigationInset);
  const { mode, colors } = useAppTheme();
  const { t, errorMessage, formatAmount, amountPlaceholder } = useLanguage();
  const { ledger, loadError, retry, saveLedger } = useLedger();
  const [form, setForm] = useState<Form | null>(null);
  const [person, setPerson] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const loans = ledger?.loans;
  const sortedLoans = useMemo(() => [...(loans ?? [])].sort((a, b) => b.date.localeCompare(a.date)), [loans]);

  function openForm(nextForm: Form) {
    setPerson('');
    setAmount('');
    setDate(todayAsDate());
    setError('');
    setForm(nextForm);
  }

  function closeForm() {
    if (!savingRef.current) setForm(null);
  }

  async function save() {
    if (!ledger || !form || savingRef.current) return;

    let updatedLoans: Loan[];
    try {
      const payment = { amount: parseAmount(amount) ?? 0, date: normalizeDigits(date.trim()) };
      updatedLoans = form.mode === 'loan'
        ? addLoan(ledger.loans, { ...payment, direction: form.direction, person })
        : addLoanPayment(ledger.loans, form.loan.id, payment);
    } catch (validationError) {
      setError(errorMessage(validationError, 'Check the details and try again.'));
      return;
    }

    savingRef.current = true;
    setSaving(true);
    setError('');
    try {
      await saveLedger({ ...ledger, loans: updatedLoans }, ledger);
      setForm(null);
    } catch {
      setError(t('Could not save this record. Please try again.'));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  if (!ledger) {
    return (
      <SafeAreaView style={[styles.screen, styles.loading, { paddingBottom: 20 + navigationInset }]} edges={['left', 'right']}>
        {loadError ? (
          <>
            <Text style={styles.sectionTitle}>{t('Could not load your records.')}</Text>
            <Pressable accessibilityRole="button" onPress={retry} style={styles.primaryButton}>
              <Text style={styles.primaryText}>{t('Try again')}</Text>
            </Pressable>
          </>
        ) : <WealthOrbitLoader text={t('Loading GrowFi…')} />}
      </SafeAreaView>
    );
  }

  const totals = summarizeLoans(ledger.loans);

  return (
    <SafeAreaView style={styles.screen} edges={['left', 'right']}>
      <FlatList
        data={sortedLoans}
        keyExtractor={(loan) => String(loan.id)}
        contentContainerStyle={[styles.content, { paddingBottom: 36 + navigationInset }]}
        ListHeaderComponent={(
          <View style={styles.header}>
            <Text accessibilityRole="header" style={styles.title}>{t('Borrow & Lend')}</Text>
            <View style={styles.totals}>
              <LoanTotal label={t('Total to receive')} amount={totals.receivable} />
              <LoanTotal label={t('Total to repay')} amount={totals.payable} payable />
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={t('Add loan')} onPress={() => openForm({ mode: 'loan', direction: 'lent' })} style={({ pressed }) => [styles.primaryButton, pressed && styles.disabled]}>
              <Feather name="plus" size={18} color={colors.onPrimary} accessible={false} />
              <Text style={styles.primaryText}>{t('Add loan')}</Text>
            </Pressable>
            <Text accessibilityRole="header" style={styles.sectionTitle}>{t('Loan history')}</Text>
          </View>
        )}
        ListEmptyComponent={<Text style={styles.muted}>{t('Your borrowed and lent money will appear here.')}</Text>}
        renderItem={({ item }) => <LoanCard loan={item} onRepay={() => openForm({ mode: 'payment', loan: item })} />}
      />

      <BottomSheet visible={form !== null} title={t(form?.mode === 'payment' ? 'Record repayment' : 'Add loan')} busy={saving} onClose={closeForm}>
        {form && (
          <>
            {form.mode === 'loan' && (
              <>
                <View style={styles.totals}>
                  {directions.map((direction) => (
                    <Pressable
                      key={direction}
                      accessibilityRole="button"
                      accessibilityState={{ selected: form.direction === direction }}
                      disabled={saving}
                      onPress={() => setForm({ mode: 'loan', direction })}
                      style={[styles.option, form.direction === direction && styles.selectedOption]}
                    >
                      <Text style={styles.optionText}>{t(directionLabels[direction])}</Text>
                    </Pressable>
                  ))}
                </View>
                <Text style={styles.fieldLabel}>{t(form.direction === 'lent' ? 'Lent to' : 'Borrowed from')}</Text>
                <TextInput keyboardAppearance={mode} placeholderTextColor={colors.muted} accessibilityLabel={t('Person’s name')} placeholder={t('Name')} autoCapitalize="words" value={person} onChangeText={setPerson} maxLength={80} editable={!saving} style={styles.input} />
              </>
            )}
            {form.mode === 'payment' && (
              <Text style={styles.muted}>{form.loan.person} · {t('{amount} remaining', { amount: formatAmount(amountOutstanding(form.loan)) })}</Text>
            )}
            <Text style={styles.fieldLabel}>{t('Amount (৳)')}</Text>
            <TextInput keyboardAppearance={mode} placeholderTextColor={colors.muted} accessibilityLabel={t('Amount in taka')} placeholder={amountPlaceholder} keyboardType="decimal-pad" value={amount} onChangeText={setAmount} maxLength={14} editable={!saving} style={styles.input} />
            <Text style={styles.fieldLabel}>{t('Date (YYYY-MM-DD)')}</Text>
            <TextInput keyboardAppearance={mode} placeholderTextColor={colors.muted} accessibilityLabel={t('Date in YYYY-MM-DD format')} placeholder={t('YYYY-MM-DD')} autoCorrect={false} value={date} onChangeText={setDate} maxLength={10} editable={!saving} style={styles.input} />
            {error !== '' && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
            <Pressable accessibilityRole="button" onPress={save} disabled={saving} style={[styles.primaryButton, styles.saveButton, saving && styles.disabled]}>
              <Text style={styles.primaryText}>{t(saving ? 'Saving…' : 'Save')}</Text>
            </Pressable>
          </>
        )}
      </BottomSheet>
    </SafeAreaView>
  );
}

function LoanTotal({ label, amount, payable }: { label: string; amount: number; payable?: boolean }) {
  const styles = useStyles();
  const { formatAmount } = useLanguage();
  const { colors } = useAppTheme();
  return (
    <View style={[styles.totalCard, payable && styles.payableCard]}>
      <Feather name={payable ? 'arrow-up-right' : 'arrow-down-left'} size={18} color={colors.ink} style={styles.totalIcon} accessible={false} />
      <Text style={[styles.muted, styles.totalLabel]}>{label}</Text>
      <Text adjustsFontSizeToFit numberOfLines={1} style={styles.totalAmount}>{formatAmount(amount)}</Text>
    </View>
  );
}

function LoanCard({ loan, onRepay }: { loan: Loan; onRepay: () => void }) {
  const styles = useStyles();
  const { t, formatAmount, formatLoanDate } = useLanguage();
  const outstanding = amountOutstanding(loan);
  return (
    <View style={styles.loanCard}>
      <View style={styles.row}>
        <View style={styles.loanDetails}>
          <Text style={styles.sectionTitle}>{loan.person}</Text>
          <Text style={styles.muted}>{t(directionLabels[loan.direction])} · {formatLoanDate(loan.date)}</Text>
        </View>
        <Text style={styles.amount}>{formatAmount(loan.amount)}</Text>
      </View>
      <Text style={styles.muted}>{outstanding === 0 ? t('Settled') : t('{amount} remaining', { amount: formatAmount(outstanding) })}</Text>
      {loan.payments.map((payment, index) => (
        <View key={`${payment.date}-${index}`} style={[styles.row, styles.paymentRow]}>
          <Text style={[styles.muted, styles.loanDetails]}>{t(loan.direction === 'lent' ? 'Received' : 'Repaid')} · {formatLoanDate(payment.date)}</Text>
          <Text style={styles.amount}>{formatAmount(payment.amount)}</Text>
        </View>
      ))}
      {outstanding > 0 && (
        <Pressable accessibilityRole="button" accessibilityLabel={t('Record repayment for {person}', { person: loan.person })} onPress={onRepay} style={styles.textButton}>
          <Text style={styles.link}>{t('Record repayment')}</Text>
        </Pressable>
      )}
    </View>
  );
}

const useStyles = createThemedStyles((colors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  loading: { alignItems: 'center', justifyContent: 'center', gap: 16, padding: 20 },
  content: { width: '100%', maxWidth: 560, alignSelf: 'center', padding: 20 },
  header: { gap: 15, marginBottom: 12 },
  title: { ...typography.screenTitle, color: colors.ink },
  sectionTitle: { ...typography.sectionTitle, color: colors.ink, flexShrink: 1 },
  totals: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  totalCard: { flex: 1, minWidth: 130, gap: 8, padding: 16, borderRadius: surfaceRadius, backgroundColor: colors.receivable, borderBottomWidth: 1, borderBottomColor: colors.cardDivider },
  payableCard: { backgroundColor: colors.payable },
  totalIcon: { alignSelf: 'center' },
  totalLabel: { textAlign: 'center' },
  totalAmount: { ...typography.amount, color: colors.ink, textAlign: 'center' },
  muted: { color: colors.muted, fontSize: 14 },
  primaryButton: { minHeight: 50, flexDirection: 'row', gap: 8, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 12, borderRadius: surfaceRadius, backgroundColor: colors.primary },
  primaryText: { color: colors.onPrimary, fontSize: 15, fontWeight: '700', textAlign: 'center' },
  loanCard: { gap: 8, padding: 16, borderRadius: surfaceRadius, borderBottomWidth: 1, borderBottomColor: colors.cardDivider, backgroundColor: colors.surface, marginBottom: 10 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  loanDetails: { flex: 1, minWidth: 0, gap: 3 },
  amount: { ...typography.rowAmount, color: colors.ink, maxWidth: '46%', textAlign: 'right' },
  paymentRow: { borderTopWidth: 1, borderTopColor: colors.cardDivider, paddingTop: 8 },
  textButton: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  link: { color: colors.accent, fontWeight: '700', fontSize: 14 },
  option: { flex: 1, minWidth: 112, minHeight: 44, justifyContent: 'center', paddingHorizontal: 8, borderRadius: surfaceRadius, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  optionText: { color: colors.ink, fontSize: 16, fontWeight: '800', textAlign: 'center' },
  selectedOption: { backgroundColor: colors.selected, borderColor: colors.accent },
  fieldLabel: { color: colors.ink, fontSize: 14, fontWeight: '700', marginTop: 12, marginBottom: 4 },
  input: { minHeight: 50, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: surfaceRadius, color: colors.ink, fontSize: 16, paddingHorizontal: 14 },
  error: { color: colors.error, marginTop: 8 },
  saveButton: { marginTop: 16 },
  disabled: { opacity: 0.6 },
}));
