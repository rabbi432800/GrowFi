import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';

import { normalizeDigits, parseAmount } from '../dashboard/ledger';
import type { Ledger } from '../dashboard/ledger';
import { useAppTheme } from '../theme/AppThemeProvider';
import { Action, Field, Panel, SignatureScreen, useSignatureStyles, useSignatureTime, ValueRow } from './SignatureDetails';
import { useAnimatedNumber } from './SignatureMotion';
import { usePulseColors } from './SignatureCards';
import { calculateSafeSpend, spendingHistory } from './calculations';
import { useSignatureText } from './copy';
import { dateKey, dayNumber } from './plan';
import { PlanPreferences } from './PlanPreferences';
import { usePlanSave } from './usePlanSave';

export function SafeSpendDetailsScreen() {
  return <SignatureScreen title="GrowFi SafeSpend">{(ledger) => <SafeSpendContent ledger={ledger} />}</SignatureScreen>;
}

function SafeSpendContent({ ledger }: { ledger: Ledger }) {
  const { say, formatAmount, number, dateLabel, t } = useSignatureText();
  const styles = useSignatureStyles();
  const { colors } = useAppTheme();
  const palette = usePulseColors();
  const { now, motion } = useSignatureTime();
  const { plan, save, busy, failed } = usePlanSave(ledger);
  const { safe, history } = useMemo(() => ({
    safe: calculateSafeSpend(ledger, now), history: spendingHistory(ledger, now),
  }), [ledger, now]);
  const amount = useAnimatedNumber(safe.daily ?? 0, 520, motion);
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [due, setDue] = useState('');
  const [cost, setCost] = useState('');
  const [payment, setPayment] = useState<{ id: string; date: string } | null>(null);
  const [invalid, setInvalid] = useState(false);
  const today = dateKey(now);
  const maxSpend = Math.max(1, ...history.map((day) => day.total));
  const tone = safe.status === 'negative' ? palette.attention : safe.status === 'low' ? palette.improving : palette.healthy;

  async function addBill() {
    const cents = parseAmount(cost.trim());
    const date = normalizeDigits(due.trim());
    const label = name.trim();
    if (!label || !cents || dayNumber(date) === null ||
      plan.obligations.some((bill) => bill.label.toLowerCase() === label.toLowerCase() && bill.due === date && bill.amount === cents)) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    if (await save({ ...plan, obligations: [...plan.obligations, { id: String(Date.now()), label, due: date, amount: cents }] })) {
      setName(''); setCost(''); setDue(''); setAdding(false);
    }
  }

  async function payBill() {
    if (!payment) return;
    const paidOn = normalizeDigits(payment.date.trim());
    if (dayNumber(paidOn) === null || paidOn > today) { setInvalid(true); return; }
    setInvalid(false);
    if (await save({ ...plan, obligations: plan.obligations.map((bill) => bill.id === payment.id ? { ...bill, paidOn } : bill) })) setPayment(null);
  }

  return (
    <>
      <Panel title={say('Estimated allowance')}>
        <Text style={[styles.amount, { color: tone }]} accessibilityLabel={safe.daily === null ? say(safe.days === null ? 'Set a budgeting period' : 'Insufficient data') : formatAmount(safe.daily)}>
          {safe.daily === null ? '—' : formatAmount(amount)}
        </Text>
        {safe.days === null ? <Action label={say('Set a budgeting period')} onPress={() => setEditing(true)} /> : (
          <>
            {safe.status !== 'positive' && <Text style={{ color: tone }}>{say(safe.status === 'negative' ? 'Over budget' : 'Low allowance')}</Text>}
            {safe.available === null && <Text style={styles.muted}>{say('Insufficient data')}</Text>}
            <ValueRow label={say('Remaining days')} value={number(safe.days)} />
            {safe.income ? <ValueRow label={say('Next expected income')} value={safe.income} /> : <ValueRow label={say('Budget end date')} value={safe.end} />}
          </>
        )}
      </Panel>
      {editing ? <PlanPreferences mode="safe" plan={plan} busy={busy} onSave={async (next) => {
        const ok = await save(next);
        if (ok) setEditing(false);
        return ok;
      }} /> : <Action label={say('Edit preferences')} onPress={() => setEditing(true)} secondary />}
      <Panel title={say('Calculation breakdown')}>
        <ValueRow label={say('Eligible liquid balance')} value={safe.liquid === null ? '—' : formatAmount(safe.liquid)} />
        <ValueRow label={say('Unpaid essential bills')} value={formatAmount(safe.billTotal)} />
        <ValueRow label={say('Unfunded savings commitments')} value={formatAmount(safe.commitments)} />
        <ValueRow label={say('Emergency reserve')} value={formatAmount(safe.reserve)} />
        <ValueRow label={say('Available spending funds')} value={safe.available === null ? '—' : formatAmount(safe.available)} />
        <Text style={styles.muted}>{say('Spending estimate explanation')}</Text>
      </Panel>
      <Panel title={say('Unpaid essential bills')}>
        {safe.bills.length === 0 && <Text style={styles.muted}>{say('No unpaid bills in this period')}</Text>}
        {[...plan.obligations].sort((left, right) => left.due.localeCompare(right.due)).map((bill) => (
          <View key={bill.id} style={styles.inset}>
            <ValueRow label={bill.label} value={formatAmount(bill.amount)} />
            <Text style={styles.muted}>{bill.due}{bill.paidOn ? ` · ${say('Paid')} ${bill.paidOn}` : bill.due < today ? ` · ${say('Overdue')}` : ''}</Text>
            {payment?.id === bill.id ? (
              <>
                <Field label={say('Payment date (YYYY-MM-DD)')} date value={payment.date} onChange={(date) => setPayment({ id: bill.id, date })} />
                <Action label={say('Payment already recorded')} onPress={() => void payBill()} disabled={busy} />
                <Action label={t('Cancel')} onPress={() => { setPayment(null); setInvalid(false); }} secondary />
              </>
            ) : bill.paidOn ? (
              <Action label={say('Mark unpaid')} onPress={() => void save({ ...plan, obligations: plan.obligations.map((item) =>
                item.id === bill.id ? { ...item, paidOn: undefined } : item) })} disabled={busy} secondary />
            ) : <Action label={say('Mark paid')} onPress={() => { setInvalid(false); setPayment({ id: bill.id, date: today }); }} secondary />}
            {!bill.paidOn && payment?.id !== bill.id && <Action label={say('Remove')} secondary disabled={busy}
              onPress={() => void save({ ...plan, obligations: plan.obligations.filter((item) => item.id !== bill.id) })} />}
          </View>
        ))}
        {adding ? (
          <>
            <Field label={say('Bill name')} value={name} onChange={setName} />
            <Field label={say('Due date (YYYY-MM-DD)')} date value={due} onChange={setDue} />
            <Field label={say('Amount')} numeric value={cost} onChange={setCost} />
            <Action label={t(busy ? 'Saving…' : 'Save')} disabled={busy} onPress={() => void addBill()} />
          </>
        ) : <Action label={say('Add a bill')} secondary onPress={() => { setAdding(true); setInvalid(false); }} />}
        {invalid && <Text style={styles.warning} accessibilityRole="alert">{say('Enter valid amounts and dates')}</Text>}
        {failed && <Text style={styles.warning} accessibilityRole="alert">{say('Could not save changes. Try again.')}</Text>}
      </Panel>
      <Panel title={say('Daily spending history')}>
        {history.every(({ total }) => total === 0) && <Text style={styles.muted}>{say('No recorded spending')}</Text>}
        {history.map((day) => (
          <View key={dateKey(day.date)} style={{ gap: 4 }}>
            <ValueRow label={dateLabel.format(day.date)} value={formatAmount(day.total)} />
            <View style={{ height: 4, borderRadius: 4, backgroundColor: colors.ink, overflow: 'hidden' }}>
              <View style={{ width: `${day.total * 100 / maxSpend}%`, height: '100%', backgroundColor: colors.accent }} />
            </View>
          </View>
        ))}
      </Panel>
    </>
  );
}
