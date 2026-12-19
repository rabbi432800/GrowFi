import { useState } from 'react';
import { Switch, Text, View } from 'react-native';

import { useAccounts } from '../dashboard/useAccounts';
import { normalizeDigits, parseAmount } from '../dashboard/ledger';
import { useAppTheme } from '../theme/AppThemeProvider';
import { Action, Field, Panel, useSignatureStyles } from './SignatureDetails';
import { useSignatureText } from './copy';
import { dateKey, dayNumber, standardPulseWeights, validWeights } from './plan';
import type { Account } from '../dashboard/ledger';
import type { PulseMetric, SignaturePlan } from './plan';

export function PlanPreferences({ mode, plan, busy, onSave, linkedFund = false }: {
  linkedFund?: boolean;
  mode: 'safe' | 'pulse'; plan: SignaturePlan; busy: boolean; onSave: (next: SignaturePlan) => Promise<boolean>;
}) {
  const { accounts, accountIds } = useAccounts();
  const styles = useSignatureStyles();
  const { colors } = useAppTheme();
  const { say, t, translateLabel } = useSignatureText();
  const [income, setIncome] = useState(plan.incomeDate);
  const [payday, setPayday] = useState(plan.monthlyPayday ? String(plan.monthlyPayday) : '');
  const [end, setEnd] = useState(plan.budgetEnd);
  const [reserve, setReserve] = useState(plan.emergencyReserve ? String(plan.emergencyReserve / 100) : '');
  const [excluded, setExcluded] = useState<Account[]>(plan.excludedAccounts);
  const [outside, setOutside] = useState(plan.reserveOutsideLiquid);
  const [budget, setBudget] = useState(plan.monthlyBudget ? String(plan.monthlyBudget / 100) : '');
  const [savings, setSavings] = useState(plan.monthlySavingsTarget ? String(plan.monthlySavingsTarget / 100) : '');
  const previousReserve = [...plan.reserves].sort((a, b) => b.date.localeCompare(a.date))[0];
  const [fund, setFund] = useState(previousReserve === undefined ? '' : String(previousReserve.amount / 100));
  const keys = Object.keys(standardPulseWeights) as PulseMetric[];
  const [weights, setWeights] = useState(keys.map((key) => plan.pulseWeights[key]).join(', '));
  const [error, setError] = useState(false);

  function submit() {
    const today = dateKey(new Date());
    const reserveValue = linkedFund ? plan.emergencyReserve : parseAmount(reserve.trim() || '0');
    const incomeDate = normalizeDigits(income.trim());
    const budgetEnd = normalizeDigits(end.trim());
    const monthlyPayday = Number(normalizeDigits(payday.trim()));
    if (reserveValue === null || (mode === 'safe' && [incomeDate, budgetEnd].some((date) =>
      date !== '' && (dayNumber(date) === null || date < today))) ||
      (mode === 'safe' && (!Number.isInteger(monthlyPayday) || monthlyPayday < 0 || monthlyPayday > 31))) {
      setError(true);
      return;
    }
    setError(false);
    if (mode === 'safe') {
      void onSave({ ...plan, incomeDate, monthlyPayday, budgetEnd, emergencyReserve: reserveValue, reserveOutsideLiquid: outside, excludedAccounts: excluded });
      return;
    }

    const monthlyBudget = parseAmount(budget.trim() || '0');
    const monthlySavingsTarget = parseAmount(savings.trim() || '0');
    const amount = linkedFund || fund.trim() === '' ? undefined : parseAmount(fund.trim());
    const values = normalizeDigits(weights).split(',').map((value) => Number(value.trim()));
    if (monthlyBudget === null || monthlySavingsTarget === null || amount === null || !validWeights(values)) {
      setError(true);
      return;
    }
    const reserves = amount === undefined || amount === previousReserve?.amount
      ? plan.reserves : [...plan.reserves.filter((snapshot) => snapshot.date !== today), { date: today, amount }];
    const pulseWeights = Object.fromEntries(keys.map((key, index) => [key, values[index]])) as SignaturePlan['pulseWeights'];
    void onSave({ ...plan, emergencyReserve: reserveValue, monthlyBudget, monthlySavingsTarget, reserves, pulseWeights });
  }

  return (
    <Panel title={say('Edit preferences')}>
      {mode === 'safe' ? (
        <>
          <Field label={say('Next expected income')} date value={income} onChange={setIncome} />
          <Field label={say('Monthly payday (optional)')} numeric value={payday} onChange={setPayday} />
          <Field label={say('Budget end date')} date value={end} onChange={setEnd} />
          <Text style={styles.muted}>{say('Same-day budgeting')}</Text>
        </>
      ) : (
        <>
          <Field label={say('Monthly spending budget')} numeric value={budget} onChange={setBudget} />
          <Field label={say('Monthly savings target')} numeric value={savings} onChange={setSavings} />
          {linkedFund ? <Text style={styles.muted}>{say('Emergency fund synced from Dream Goals')}</Text>
            : <Field label={say('Emergency fund balance')} numeric value={fund} onChange={setFund} />}
          <Field label={say('Pulse scoring weights')} value={weights} onChange={setWeights} />
          <Text style={styles.muted}>{say('Enter five positive weights totaling 100')}</Text>
        </>
      )}
      {!linkedFund && <Field label={say(mode === 'safe' ? 'Emergency reserve' : 'Emergency target')} numeric value={reserve} onChange={setReserve} />}
      {mode === 'safe' && (
        <>
          <Text style={styles.muted}>{say('Exclude locked or inaccessible accounts')}</Text>
          {accountIds.map((id) => (
            <View key={id} style={styles.line}>
              <Text style={styles.lineLabel}>{translateLabel(accounts[id].name)}</Text>
              <Switch accessibilityLabel={translateLabel(accounts[id].name)} value={excluded.includes(id)}
                trackColor={{ true: colors.selected }} onValueChange={(selected) => setExcluded((current) =>
                  selected ? [...current, id] : current.filter((item) => item !== id))} />
            </View>
          ))}
          <View style={styles.line}>
            <Text style={styles.lineLabel}>{say('Reserve held outside liquid accounts')}</Text>
            <Switch accessibilityLabel={say('Reserve held outside liquid accounts')} value={outside}
              onValueChange={setOutside} trackColor={{ true: colors.selected }} />
          </View>
          <Text style={styles.muted}>{say('Avoid counting your reserve twice')}</Text>
        </>
      )}
      {error && <Text accessibilityRole="alert" style={styles.warning}>{say('Enter valid amounts and dates')}</Text>}
      <Action label={t(busy ? 'Saving…' : 'Save')} onPress={submit} disabled={busy} />
    </Panel>
  );
}
