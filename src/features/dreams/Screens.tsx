import { Feather } from '@react-native-vector-icons/feather';
import { useLocalSearchParams } from 'expo-router';
import { useContext, useState } from 'react';
import { Image, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useLedger } from '../dashboard/LedgerProvider';
import type { Ledger } from '../dashboard/ledger';
import { exportFile } from '../dashboard/ReportExport';
import { useLanguage } from '../i18n/LanguageProvider';
import { BottomNavigationInset } from '../navigation/BottomNavigationInset';
import { PageHeader } from '../navigation/PageHeader';
import { dateKey } from '../signature/plan';
import { Action, useSignatureTime, ValueRow } from '../signature/SignatureDetails';
import { ProgressBar, PulseGauge, PulseIconMotion } from '../signature/SignatureMotion';
import { useAppTheme } from '../theme/AppThemeProvider';
import { BottomSheet } from '../ui/BottomSheet';
import { LedgerState } from '../dashboard/LedgerState';
import { dreamCsv } from './analytics';
import { DreamCard, goalPercent, useDreamStyles } from './Cards';
import { AllocationForm, Choices, DreamForm, useDreamSave } from './Forms';
import { GrowthChart } from './GrowthChart';
import { changeStatus, overview, planning, sources, stages, status, statuses, type Dream } from './model';

function Screen({ detail = false }: { detail?: boolean }) {
  const { ledger, retry, loadError, reminderError } = useLedger();
  const s = useDreamStyles();
  const { t, translateLabel: text } = useLanguage();
  const { id, create } = useLocalSearchParams<{ id?: string; create?: string }>();
  const inset = useContext(BottomNavigationInset);
  const goal = ledger?.dreams?.find(g => g.id === id);
  return <SafeAreaView edges={['left', 'right']} style={s.screen}>
    <View style={s.header}><PageHeader title={detail ? t('Dream Goal') : t('Dream Goals')} /></View>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[s.content, { paddingBottom: 30 + inset }]}>
      {reminderError && ledger?.dreams?.some(g => g.reminders && !g.archived) &&
        <Text style={s.error}>{text('Check notification permissions on this device.')}</Text>}
      {!ledger ? <LedgerState failed={loadError} retry={retry} />
        : detail ? goal ? <Details key={goal.id} ledger={ledger} goal={goal} /> : <Text style={s.caption}>{text('Goal not found')}</Text>
        : <Goals ledger={ledger} create={create === '1'} />}
    </ScrollView>
  </SafeAreaView>;
}

export function DreamGoalsScreen() { return <Screen />; }
export function DreamDetailsScreen() { return <Screen detail />; }

function Goals({ ledger, create }: { ledger: Ledger; create: boolean }) {
  const { translateLabel: text, formatAmount: money, locale } = useLanguage();
  const { motion } = useSignatureTime();
  const [adding, setAdding] = useState(create);
  const [filter, setFilter] = useState<typeof statuses[number]>('All');
  const save = useDreamSave(ledger, () => { setAdding(false); setFilter('All'); });
  const goals = ledger.dreams ?? [];
  const summary = overview(goals);
  const s = useDreamStyles();
  const shown = goals.filter(g => filter === 'All' || status(g) === filter);
  const pct = goalPercent(summary.ratio);
  return <>
    <View style={s.hero}>
      <View style={s.between}>
        <Text style={s.white}>{text('Total allocated savings')}</Text>
        <Text style={s.white}>{pct.toLocaleString(locale)}%</Text>
      </View>
      <Text style={s.big}>{money(summary.allocated)}</Text>
      <ProgressBar label={text('Dream Goals')} value={pct} color="#E2136E" track="#F5A3C7" animate={motion} />
      <View style={s.between}>
        <Text style={s.white}>{text('Target amount')} · {money(summary.target)}</Text>
        <Text style={s.white}>{text('Remaining')} · {money(summary.remaining)}</Text>
      </View>
    </View>
    <View style={s.row}>
      {([['Total', summary.count], ['Active', summary.active], ['Completed', summary.completed]] as const).map(([label, count]) =>
        <View key={label} style={[s.card, s.flex, s.center]}>
          <Text style={s.heading}>{count.toLocaleString(locale)}</Text>
          <Text style={s.caption}>{text(label)}</Text>
        </View>)}
    </View>
    <Action label={text('Add new dream goal')} onPress={() => { save.setError(''); setAdding(true); }} />
    <Choices values={statuses} value={filter} select={setFilter} />
    {!shown.length && <View style={[s.card, s.center]}>
      <Feather name="star" color="#E2136E" size={32} />
      <Text style={s.caption}>{text(goals.length ? 'No goals in this view' : 'Dream it. Save for it. Achieve it.')}</Text>
      {!!goals.length && <Action secondary label={text('Reset filters')} onPress={() => setFilter('All')} />}
    </View>}
    {shown.map(g => <DreamCard key={g.id} goal={g} />)}
    {!!goals.length && <Export goals={goals} />}
    <BottomSheet title={text('Add new dream goal')} visible={adding} busy={save.busy} onClose={() => setAdding(false)}>
      {adding && <DreamForm ledger={ledger} save={save} />}
    </BottomSheet>
  </>;
}

function Export({ goals }: { goals: Dream[] }) {
  const { translateLabel: text } = useLanguage();
  const [error, setError] = useState(false);
  const s = useDreamStyles();
  return <>
    <Action secondary label={text('Export CSV')} onPress={async () => {
      setError(false);
      try { await exportFile(dreamCsv(goals)); } catch { setError(true); }
    }} />
    {error && <Text style={s.error}>{text('Could not export report. Please try again.')}</Text>}
  </>;
}

const milestoneLabels = ['Dream Started', 'First Milestone', 'Halfway There', 'Almost There', 'Dream Achieved'];
const actions = { add: 'Add savings', withdraw: 'Withdraw savings', edit: 'Edit goal', archive: 'Archive goal', complete: 'Mark as completed' };

function Details({ goal, ledger }: { goal: Dream; ledger: Ledger }) {
  const { translateLabel: text, formatAmount: money, formatLoanDate: date, locale } = useLanguage();
  const { colors } = useAppTheme();
  const { now, motion } = useSignatureTime();
  const [panel, setPanel] = useState<keyof typeof actions | null>(null);
  const save = useDreamSave(ledger, () => setPanel(null));
  const open = (item: keyof typeof actions) => { save.setError(''); setPanel(item); };
  const s = useDreamStyles();
  const p = planning(goal, dateKey(now));
  const pool = sources(ledger);
  const locked = goal.allocations.reduce((sum, a) => sum + (a.source.startsWith('plan:') ? a.funded : 0), 0);
  const pct = goalPercent(p.ratio);
  const state = status(goal);
  const amountRows = [
    ['Target amount', money(goal.target)], ['Remaining', money(p.remaining)],
    ['Withdrawable', money(p.saved - locked)], ['Locked', money(locked)],
  ];
  const planRows = [
    ['Start date', date(goal.start)], ['Target date', goal.due ? date(goal.due) : text('No deadline')],
    ['Remaining days', p.days === null ? '—' : Math.max(0, p.days).toLocaleString(locale)],
    ['Planned monthly savings', money(goal.monthly)], ['Required monthly savings', p.required === null ? '—' : money(p.required)],
    ['Estimated completion', p.eta ? date(p.eta) : '—'], ['Priority', text(goal.priority)],
  ];
  return <>
    {goal.cover ? <Image source={{ uri: goal.cover }} style={s.cover} /> :
      <View style={s.iconCover}>
        <View style={s.orbit} />
        <View style={s.innerOrbit} />
        <Feather name={goal.icon} color="#FFFFFF" size={42} />
      </View>}
    <View style={s.row}>
      <View style={s.flex}>
        <Text style={s.heading}>{goal.name}</Text>
        <Text style={s.emphasis}>{text(goal.category)} · {text(state)}</Text>
      </View>
      {!goal.archived && <Action secondary label={text(actions.edit)} onPress={() => open('edit')} />}
    </View>
    {!!goal.description && <Text style={s.caption}>{goal.description}</Text>}
    <View style={[s.card, s.soft]}>
      <View style={s.row}>
        <PulseGauge score={Math.floor(pct)} color={colors.primary} track="#F5A3C755" animate={motion}
          formatter={v => v.toLocaleString(locale) + '%'} ink={colors.ink} muted={colors.muted} />
        <View style={s.flex}>
          <Text style={s.caption}>{text('Total saved')}</Text>
          <Text style={s.heading}>{money(p.saved)}</Text>
          {state === 'Active' && <Text style={s.emphasis}>{text(p.pace)}</Text>}
          <Text style={s.caption}>{(p.ratio * 100).toLocaleString(locale, { maximumFractionDigits: 2 })}% · {text('Total funded')}</Text>
        </View>
      </View>
      <ProgressBar value={pct} color={colors.primary} track="#F5A3C755" animate={motion} label={goal.name} />
      {amountRows.map(([label, value]) => <ValueRow key={label} label={text(label)} value={value} />)}
      {!!p.extra && <ValueRow label={text('Above target')} value={money(p.extra)} />}
    </View>
    {!goal.archived && <>
      {!goal.paused && <View style={s.row}>
        <View style={s.flex}><Action label={text(actions.add)} onPress={() => open('add')} /></View>
        {p.saved > locked && <View style={s.flex}><Action secondary label={text(actions.withdraw)} onPress={() => open('withdraw')} /></View>}
      </View>}
      {state === 'Completed' && !goal.confirmed && <Action label={text(actions.complete)} onPress={() => open('complete')} />}
      {(state !== 'Completed' || goal.paused) && <Action secondary disabled={save.busy} label={text(goal.paused ? 'Resume goal' : 'Pause goal')}
        onPress={() => void save.commit(() => changeStatus(ledger, goal.id, goal.paused ? 'Resume' : 'Pause'))} />}
      {!panel && !!save.error && <Text style={s.error}>{text(save.error)}</Text>}
    </>}
    <View style={s.card}>
      <Text style={s.title}>{text('Financial planning')}</Text>
      {planRows.map(([label, value]) => <ValueRow key={label} label={text(label)} value={value} />)}
      <ValueRow label={text('Goal reminders')} value={text(goal.reminders && !goal.paused && !goal.archived ? 'On' : 'Off')} />
      <Text style={s.title}>{text('Linked savings')}</Text>
      {!goal.allocations.length && <Text style={s.caption}>{text('No allocations')}</Text>}
      {goal.allocations.map(a => {
        const item = pool.find(src => src.id === a.source);
        return <View style={s.separator} key={a.source}>
          <ValueRow label={text(item?.name ?? a.source)} value={money(a.funded)} />
          <Text style={s.caption}>{[a.fixed ? money(a.fixed) : '', a.bps ? a.bps / 100 + '%' : '',
            text(!item ? 'Source closed' : item.locked ? 'Locked' : 'Liquid')].filter(Boolean).join(' · ')}</Text>
        </View>;
      })}
      {!!goal.notes && <Text style={s.caption}>{goal.notes}</Text>}
    </View>
    <View style={s.card}>
      <Text style={s.title}>{text('Milestones')}</Text>
      {stages.map((level, index) => {
        const reached = goal.milestones.find(m => m.level === level);
        return <View key={level} style={s.row}>
          <PulseIconMotion animate={!!motion && !!reached} score={reached ? level : null}>
            <Feather name={reached ? 'check-circle' : 'circle'} size={18} color={reached ? colors.primary : colors.chart.remaining} />
          </PulseIconMotion>
          <Text style={[s.bold, s.flex]}>{level}% · {text(milestoneLabels[index])}</Text>
          {reached && <Text style={s.caption}>{date(dateKey(new Date(reached.at)))}</Text>}
        </View>;
      })}
    </View>
    <GrowthChart goal={goal} now={now} />
    <View style={s.card}>
      <Text style={s.title}>{text('Savings history')}</Text>
      {!goal.history.length && <Text style={s.caption}>{text('No allocations')}</Text>}
      {[...goal.history].reverse().map((row, i) => <View key={i} style={s.separator}>
        <ValueRow label={text(row.type)} value={money(row.amount)} />
        <Text style={s.caption}>{date(dateKey(new Date(row.at)))} · {text(row.source)}</Text>
        <Text selectable style={s.caption}>#{row.ref}</Text>
        {!!row.note && <Text style={s.caption}>{text(row.note)}</Text>}
        <ValueRow label={text('Goal balance')} value={money(row.balance)} />
      </View>)}
    </View>
    <Export goals={[goal]} />
    {!goal.archived && <Action secondary label={text(actions.archive)} onPress={() => open('archive')} />}
    <BottomSheet visible={!!panel} busy={save.busy} title={panel ? text(actions[panel]) : ''} onClose={() => setPanel(null)}>
      {panel === 'edit' && <DreamForm ledger={ledger} goal={goal} save={save} />}
      {(panel === 'add' || panel === 'withdraw') && <AllocationForm ledger={ledger} goal={goal} save={save} withdraw={panel === 'withdraw'} />}
      {(panel === 'archive' || panel === 'complete') && <View style={{ gap: 16 }}>
        <Text style={s.caption}>{text(panel === 'archive' ? 'Archiving releases all allocations and keeps the history. This cannot be undone.'
          : 'Keep this achievement and its funding history.')}</Text>
        {!!save.error && <Text style={s.error}>{text(save.error)}</Text>}
        <Action label={text(actions[panel])} disabled={save.busy} onPress={() =>
          void save.commit(() => changeStatus(ledger, goal.id, panel === 'archive' ? 'Archive' : 'Complete'))} />
      </View>}
    </BottomSheet>
  </>;
}
