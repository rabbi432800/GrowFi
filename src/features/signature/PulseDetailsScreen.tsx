import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { Ledger } from '../dashboard/ledger';
import { useAppTheme } from '../theme/AppThemeProvider';
import { Action, Panel, SignatureScreen, useSignatureStyles, useSignatureTime, ValueRow } from './SignatureDetails';
import { ProgressBar, PulseGauge } from './SignatureMotion';
import { PulseStatus } from './SignatureCards';
import { calculatePulse } from './calculations';
import { useSignatureText } from './copy';
import type { SignatureMessage } from './copy';
import { PlanPreferences } from './PlanPreferences';
import type { PulseMetric } from './plan';
import { usePlanSave } from './usePlanSave';

const metrics: { id: PulseMetric; label: SignatureMessage; formula: SignatureMessage; suggestion: SignatureMessage }[] = [
  { id: 'savings', label: 'Savings consistency', formula: 'Savings formula', suggestion: 'Review your savings target and contribution weeks' },
  { id: 'budget', label: 'Budget discipline', formula: 'Budget formula', suggestion: 'Review expenses against your monthly budget' },
  { id: 'ratio', label: 'Expense-to-income ratio', formula: 'Ratio formula', suggestion: 'Record income and expenses to complete your picture' },
  { id: 'reserve', label: 'Emergency fund progress', formula: 'Reserve formula', suggestion: 'Record your current emergency fund balance' },
  { id: 'obligations', label: 'On-time payments', formula: 'Obligation formula', suggestion: 'Check due dates for unpaid bills' },
];

export function PulseDetailsScreen() {
  return <SignatureScreen title="GrowFi Pulse">{(ledger) => <PulseContent ledger={ledger} />}</SignatureScreen>;
}

function PulseContent({ ledger }: { ledger: Ledger }) {
  const { say, number, locale, formatAmount } = useSignatureText();
  const styles = useSignatureStyles();
  const { colors } = useAppTheme();
  const { now, motion } = useSignatureTime();
  const { plan, busy, save, failed } = usePlanSave(ledger);
  const [editing, setEditing] = useState(false);
  const pulse = useMemo(() => calculatePulse(ledger, now), [ledger, now]);
  const month = new Intl.DateTimeFormat(locale, { month: 'short' });
  const score = pulse.score;
  const suggestions = metrics.filter(({ id }) => (pulse.scores[id] ?? 0) < 60 && (pulse.scores[id] !== null || id === 'ratio' || (id === 'reserve' && plan.emergencyReserve > 0)));
  const fallback: SignatureMessage = plan.monthlyBudget === 0 || plan.monthlySavingsTarget === 0
    ? 'Record a monthly budget or savings target' : 'Review the five scoring categories below';

  return (
    <>
      <Panel>
        {score === null ? <Text accessibilityRole="header" style={styles.title}>{say('Insufficient data')}</Text> : (
          <View accessible accessibilityLabel={`GrowFi Pulse ${number(score)} / ${number(100)}`} style={styles.heroCenter}>
            <PulseGauge score={score} size={142} color={colors.primary} track={colors.ink}
              animate={motion} formatter={number} ink={colors.ink} muted={colors.muted} />
            <PulseStatus score={score} />
          </View>
        )}
        <Text style={styles.muted}>{pulse.change === null ? say('No comparable prior score')
          : say('Same period last month: {n} points', `${pulse.change > 0 ? '+' : ''}${number(pulse.change)}`)}</Text>
        <Text style={styles.muted}>{say('Wellness indicator, not a credit score')}</Text>
      </Panel>
      <Panel title={say('Financial health history')}>
        <View style={chart.row}>
          {pulse.history.map((period) => (
            <View key={period.start.getTime()} accessibilityLabel={`${month.format(period.start)}. ${period.score === null ? say('Insufficient data') : number(period.score)}`} accessible
              style={chart.column}>
              <Text style={styles.muted} maxFontSizeMultiplier={1.25}>{period.score === null ? '—' : number(period.score)}</Text>
              <View style={[chart.track, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                {period.score !== null && <View style={{ height: `${period.score}%`, backgroundColor: colors.primary, borderRadius: 4 }} />}
              </View>
              <Text style={styles.muted} maxFontSizeMultiplier={1.25} numberOfLines={1} adjustsFontSizeToFit>{month.format(period.start)}</Text>
            </View>
          ))}
        </View>
        <Text style={styles.muted}>{say('Pulse period explanation')}</Text>
      </Panel>
      <Panel title={say('Score components')}>
        {metrics.map(({ id, label }, index) => (
          <View key={id} style={styles.inset}>
            <ValueRow label={say(label)} value={pulse.scores[id] === null ? say('Insufficient data') : `${number(pulse.scores[id])} / 100`} />
            {id === 'reserve' && pulse.emergencyFund && (
              <ValueRow label={say('Dream Goals')} value={formatAmount(pulse.emergencyFund.amount) + ' / ' + formatAmount(pulse.emergencyFund.target)} />
            )}
            {pulse.scores[id] !== null && <ProgressBar label={say(label)} value={pulse.scores[id]} track={colors.ink}
              color={colors.primary} animate={motion} delay={index * 60} />}
          </View>
        ))}
        {(suggestions.length ? suggestions.map(({ id, suggestion }) =>
          id === 'reserve' && pulse.emergencyFund ? 'Add savings to your emergency fund in Dream Goals' as const : suggestion).slice(0, 3) : [fallback]).map((key) =>
          <Text key={key} style={styles.body}>• {say(key)}</Text>)}
      </Panel>
      <Panel title={say('How your score is calculated')}>
        <Text style={styles.body}>{say('Pulse coverage explanation')}</Text>
        {metrics.map(({ id, label, formula }) => (
          <View key={id} style={styles.inset}>
            <ValueRow label={say(label)} value={`${number(plan.pulseWeights[id])}%`} />
            <Text style={styles.muted}>{say(id === 'reserve' && pulse.emergencyFund ? 'Emergency fund synced from Dream Goals' : formula)}</Text>
          </View>
        ))}
      </Panel>
      {editing ? <PlanPreferences mode="pulse" linkedFund={!!pulse.emergencyFund} plan={plan} busy={busy} onSave={async (next) => {
        const ok = await save(next);
        if (ok) setEditing(false);
        return ok;
      }} /> : <Action label={say('Edit preferences')} onPress={() => setEditing(true)} secondary />}
      {failed && <Text accessibilityRole="alert" style={styles.warning}>{say('Could not save changes. Try again.')}</Text>}
    </>
  );
}

const chart = StyleSheet.create({
  row: { flexDirection: 'row', gap: 5, alignItems: 'flex-end' },
  column: { flex: 1, alignItems: 'center', minWidth: 0, gap: 4 },
  track: { height: 77, width: '65%', maxWidth: 23, borderRadius: 5, borderWidth: StyleSheet.hairlineWidth, justifyContent: 'flex-end' },
});
