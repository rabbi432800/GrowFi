import { Feather } from '@react-native-vector-icons/feather';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { FinanceScreen } from '../dashboard/FinanceScreen';
import { useAccounts } from '../dashboard/useAccounts';
import { normalizeDigits, parseAmount, recordEntry } from '../dashboard/ledger';
import type { Account, Ledger } from '../dashboard/ledger';
import { useAppTheme } from '../theme/AppThemeProvider';
import { BottomSheet } from '../ui/BottomSheet';
import { Action, Field, Panel, SignatureScreen, useSignatureStyles, useSignatureTime, ValueRow } from './SignatureDetails';
import { ProgressBar } from './SignatureMotion';
import { SavingsGarden, stages } from './SavingsGarden';
import { gardenProgress } from './calculations';
import { useSignatureText } from './copy';
import { validMilestones } from './plan';
import { usePlanSave } from './usePlanSave';

export function BloomDetailsScreen() {
  const [info, setInfo] = useState(false);
  const [gardenVisible, setGardenVisible] = useState(true);
  const { say } = useSignatureText();
  const styles = useSignatureStyles();

  return (
    <SignatureScreen title="GrowFi Bloom" onInfo={() => setInfo(true)}
      onScroll={({ nativeEvent }) => setGardenVisible(nativeEvent.contentOffset.y < 240)}>
      {(ledger) => (
        <>
          <BloomContent ledger={ledger} gardenVisible={gardenVisible} />
          <BottomSheet visible={info} title={say('How Bloom grows')} onClose={() => setInfo(false)}>
            <Text style={styles.body}>{say('Bloom explanation')}</Text>
          </BottomSheet>
        </>
      )}
    </SignatureScreen>
  );
}

function BloomContent({ ledger, gardenVisible }: { ledger: Ledger; gardenVisible: boolean }) {
  const { accounts, accountIds } = useAccounts();
  const { colors } = useAppTheme();
  const styles = useSignatureStyles();
  const { say, t, translateLabel, formatAmount, number } = useSignatureText();
  const { motion } = useSignatureTime();
  const { plan, busy, failed, save, commit } = usePlanSave(ledger);
  const progress = gardenProgress(ledger, plan);
  const [adding, setAdding] = useState(false);
  const [withdraw, setWithdraw] = useState(false);
  const [destination, setDestination] = useState<Account>('wallet');
  const [amount, setAmount] = useState('');
  const [withdrawError, setWithdrawError] = useState(false);
  const [goalForm, setGoalForm] = useState<{ id?: string; name: string; target: string } | null>(null);
  const [editingMilestones, setEditingMilestones] = useState(false);
  const [milestones, setMilestones] = useState(plan.milestones.join(', '));
  const [invalid, setInvalid] = useState(false);
  const [coin, setCoin] = useState<number | null>(null);
  const [achievement, setAchievement] = useState<number | null>(null);
  const [activity, setActivity] = useState(() => {
    const unseen = plan.earned.filter((level) => !plan.seenAchievements.includes(level));
    return { saved: progress.saved, earned: plan.earned, deposit: 0, award: unseen.length ? 1 : 0, lastBadge: Math.max(0, ...unseen) };
  });
  if (progress.saved !== activity.saved || plan.earned.join(',') !== activity.earned.join(',')) {
    const newlyEarned = plan.earned.filter((stage) => !activity.earned.includes(stage));
    setActivity({
      saved: progress.saved, earned: plan.earned,
      deposit: progress.saved > activity.saved ? activity.deposit + 1 : activity.deposit,
      award: newlyEarned.length ? activity.award + 1 : activity.award,
      lastBadge: newlyEarned.length ? Math.max(...newlyEarned) : activity.lastBadge,
    });
  }

  useEffect(() => {
    if (!activity.lastBadge || adding) return;
    const timer = setTimeout(() => {
      setAchievement(activity.lastBadge);
      setActivity((current) => ({ ...current, lastBadge: 0 }));
    }, motion ? 1_450 : 0);
    return () => clearTimeout(timer);
  }, [activity.lastBadge, adding, motion]);

  async function saveGoal() {
    if (!goalForm) return;
    const target = parseAmount(goalForm.target.trim());
    const name = goalForm.name.trim();
    if (!target || !name) { setInvalid(true); return; }
    const goal = { id: goalForm.id ?? String(Date.now()), name, target };
    setInvalid(false);
    const goals = goalForm.id ? plan.goals.map((item) => item.id === goal.id ? goal : item) : [...plan.goals, goal];
    if (await save({ ...plan, goals })) setGoalForm(null);
  }

  async function saveMilestones() {
    const values = normalizeDigits(milestones).split(',').map((part) => Number(part.trim()));
    if (!validMilestones(values)) { setInvalid(true); return; }
    setInvalid(false);
    if (await save({ ...plan, milestones: values })) setEditingMilestones(false);
  }

  async function withdrawSavings() {
    const cents = parseAmount(amount.trim());
    if (!cents || cents > progress.saved) { setWithdrawError(true); return; }
    setWithdrawError(false);
    if (await commit(recordEntry(ledger, {
      kind: 'savings', amount: -cents, account: destination, note: '', timestamp: Date.now(),
    }))) {
      setWithdraw(false);
      setAmount('');
    }
  }

  const status = !progress.target ? say('Set a savings goal') : progress.next === null ? say('All milestones reached')
    : say('{n}% to next level', number(progress.percent));

  function closeAchievement() {
    setAchievement(null);
    void save({ ...plan, seenAchievements: [...new Set([...plan.seenAchievements, ...plan.earned])] });
  }

  return (
    <>
      <Panel>
        <View style={styles.heroCenter}>
          <SavingsGarden level={progress.earnedLevel} size={218} animate={Boolean(motion && gardenVisible && !adding)}
            idle interactive award={activity.award} deposit={activity.deposit} onCoin={setCoin} />
          <Text accessibilityRole="header" style={styles.title}>{say(stages[progress.earnedLevel - 1])}</Text>
          <Text style={styles.muted}>{say('Level {n}', number(progress.earnedLevel))}</Text>
        </View>
      </Panel>
      <Panel title={say('Savings progress')}>
        <ValueRow label={say('Total tracked savings')} value={formatAmount(progress.saved)} />
        <ValueRow label={say('Next milestone')} value={progress.next === null ? '—' : formatAmount(progress.next)} />
        <ValueRow label={say('Still needed')} value={progress.next === null ? '—' : formatAmount(progress.remaining)} />
        <ProgressBar value={progress.percent} color={colors.primary} track={colors.ink} animate={motion} label={status} />
        <Text style={styles.muted}>{status}</Text>
        <Action label={say('Add Savings')} onPress={() => setAdding(true)} />
        {progress.saved > 0 && <Action label={say('Withdraw savings')} onPress={() => { setWithdraw(true); setWithdrawError(false); }} secondary />}
      </Panel>
      <Panel title={say('Active savings goals')}>
        {plan.goals.map((goal) => (
          <View key={goal.id} style={styles.inset}>
            <ValueRow label={goal.name} value={formatAmount(goal.target)} />
            <Action label={say('Edit preferences')} onPress={() => { setInvalid(false); setGoalForm({ ...goal, target: String(goal.target / 100) }); }} secondary />
          </View>
        ))}
        {goalForm ? (
          <>
            <Field label={say('Goal name')} value={goalForm.name} onChange={(name) => setGoalForm({ ...goalForm, name })} />
            <Field label={say('Amount')} numeric value={goalForm.target} onChange={(target) => setGoalForm({ ...goalForm, target })} />
            <Action label={t(busy ? 'Saving…' : 'Save')} onPress={() => void saveGoal()} disabled={busy} />
            {goalForm.id && <Action label={say('Remove')} onPress={async () => {
              if (await save({ ...plan, goals: plan.goals.filter((goal) => goal.id !== goalForm.id) })) setGoalForm(null);
            }} disabled={busy} secondary />}
            <Action label={t('Cancel')} onPress={() => { setGoalForm(null); setInvalid(false); }} secondary />
          </>
        ) : <Action label={say('Add a savings goal')} onPress={() => { setInvalid(false); setGoalForm({ name: '', target: '' }); }} secondary />}
        {invalid && goalForm && <Text accessibilityRole="alert" style={styles.warning}>{say('Enter valid amounts and dates')}</Text>}
      </Panel>
      <Panel title={say('Growth journey')}>
        {stages.map((stage, index) => (
          <ValueRow key={stage} label={`${say('Level {n}', number(index + 1))} · ${say(stage)}`}
            value={index === 0 ? formatAmount(0) : progress.thresholds[index - 1] === undefined ? '—' : formatAmount(progress.thresholds[index - 1])} />
        ))}
        {editingMilestones ? (
          <>
            <Field label={say('Milestone percentages')} value={milestones} onChange={setMilestones} />
            <Text style={invalid ? styles.warning : styles.muted}>{say('Enter six increasing percentages ending at 100')}</Text>
            <Action label={t(busy ? 'Saving…' : 'Save')} disabled={busy} onPress={() => void saveMilestones()} />
          </>
        ) : <Action label={say('Edit growth milestones')} onPress={() => { setInvalid(false); setMilestones(plan.milestones.join(', ')); setEditingMilestones(true); }} secondary />}
      </Panel>
      <Panel title={say('Unlocked achievements')}>
        {plan.earned.length === 0 && <Text style={styles.muted}>{say('No achievements yet')}</Text>}
        {plan.earned.map((level) => (
          <View key={level} style={styles.line}>
            <Feather name="award" size={19} color={colors.icons.award} accessible={false} />
            <Text style={styles.lineLabel}>{say(stages[level - 1])} · {say('Level {n}', number(level))}</Text>
          </View>
        ))}
      </Panel>
      <Panel title={say('Upcoming milestones')}>
        {progress.thresholds.slice(progress.level - 1).map((threshold, index) => (
          <ValueRow key={`${threshold}-${index}`} label={say(stages[index + progress.level])} value={formatAmount(threshold)} />
        ))}
        {progress.next === null && <Text style={styles.muted}>{status}</Text>}
      </Panel>
      {failed && <Text accessibilityRole="alert" style={styles.warning}>{say('Could not save changes. Try again.')}</Text>}
      {adding && <FinanceScreen page="entry" initialEntryKind="savings" onCloseAction={() => setAdding(false)} />}
      <BottomSheet visible={withdraw} title={say('Withdraw savings')} onClose={() => setWithdraw(false)} busy={busy}>
        <Field label={say('Amount')} numeric value={amount} onChange={setAmount} />
        <Text style={styles.muted}>{say('Into account')}</Text>
        {accountIds.map((id) => (
          <Pressable key={id} accessibilityRole="button" accessibilityState={{ selected: destination === id }}
            onPress={() => setDestination(id)} style={styles.inset}>
            <Text style={styles.body}>{destination === id ? '✓ ' : ''}{translateLabel(accounts[id].name)}</Text>
          </Pressable>
        ))}
        {withdrawError && <Text accessibilityRole="alert" style={styles.warning}>{say('Withdrawal exceeds tracked savings')}</Text>}
        {failed && <Text accessibilityRole="alert" style={styles.warning}>{say('Could not save changes. Try again.')}</Text>}
        <Action label={t(busy ? 'Saving…' : 'Save')} disabled={busy} onPress={() => void withdrawSavings()} />
      </BottomSheet>
      <BottomSheet visible={coin !== null} title={say('Current milestone')} onClose={() => setCoin(null)}>
        {coin !== null && <ValueRow label={say(stages[coin - 1])} value={progress.thresholds[coin - 2] === undefined ? '—' : formatAmount(progress.thresholds[coin - 2])} />}
      </BottomSheet>
      <BottomSheet visible={achievement !== null} title={say('Achievement unlocked')} onClose={closeAchievement} centered>
        {achievement !== null && <View style={styles.heroCenter}>
          <Feather name="award" size={42} color={colors.icons.award} accessible={false} />
          <Text style={styles.title}>{say(stages[achievement - 1])}</Text>
          <Text style={styles.muted}>{say('Level {n}', number(achievement))}</Text>
        </View>}
      </BottomSheet>
    </>
  );
}
