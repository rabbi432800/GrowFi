import { pageFrame, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';
import { Feather } from '@react-native-vector-icons/feather';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import type { Ledger } from '../dashboard/ledger';
import { useLedger } from '../dashboard/LedgerProvider';
import { useAccounts } from '../dashboard/useAccounts';
import { useLanguage } from '../i18n/LanguageProvider';
import { Action, Panel, SignatureScreen, useSignatureStyles, useSignatureTime, ValueRow } from '../signature/SignatureDetails';
import { dateKey } from '../signature/plan';
import { useAppTheme } from '../theme/AppThemeProvider';
import { archive, cancelRegistration, settle } from './book';
import { Choice, Commit, Money, Progress } from './controls';
import { demoLedger } from './demo';
import { openDocument } from './files';
import { day, estimate, live, principal, received, schedule, status } from './model';
import type { Investment, Kind } from './model';
import { portfolio } from './portfolio';
import { PlanForm } from './PlanForm';
import { CloseForm, PaymentForm, ReverseForm } from './Transactions';

function go(id: string, action = 'details', index = 0, event = '') {
  router.push({ pathname: '/investment', params: { id, action, index: String(index), event } });
}
function add(kind: Kind, action = 'create') {
  router.push({ pathname: '/investment', params: { action, kind } });
}
export function Distribution({ dps, fdr }: { dps: number; fdr: number }) {
  const { t, locale } = useLanguage();
  const { colors } = useAppTheme();
  const total = dps + fdr;
  const pct = total ? Math.round(100 * dps / total) : 0;
  return <Panel title={t('Investment distribution')}>
    <View style={{ flexDirection: 'row', height: 14, borderRadius: 7, overflow: 'hidden', backgroundColor: colors.control }}>
      {total > 0 && <>
        <View style={{ flex: dps / total, backgroundColor: colors.primary }} />
        <View style={{ flex: fdr / total, backgroundColor: colors.icons.income }} />
      </>}
    </View>
    <Money label={'DPS · ' + pct.toLocaleString(locale) + '%'} value={dps} />
    <Money label={'FDR · ' + (total ? 100 - pct : 0).toLocaleString(locale) + '%'} value={fdr} />
  </Panel>;
}

const grid = StyleSheet.create({
  rows: { flexDirection: 'row', flexWrap: 'wrap', columnGap: '3%', rowGap: 12 },
  tile: { width: '48.5%', minWidth: 0 },
  wide: { width: '100%' },
  card: { borderWidth: 1, borderRadius: 16, padding: spacing.card, gap: spacing.group },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  title: { flexShrink: 1, ...typography.sectionTitle },
  label: { ...typography.caption, flexShrink: 1 },
  number: { ...typography.rowAmount, flexShrink: 1 },
  track: { flexDirection: 'row', height: 8, borderRadius: 4, overflow: 'hidden' },
  dots: { width: 8, height: 8, borderRadius: 4 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 58, paddingVertical: 8 },
  link: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 10, paddingHorizontal: 5 },
  metric: { justifyContent: 'space-between', gap: 4, minHeight: 52 },
  amount: { fontSize: 18, fontVariant: ['tabular-nums'] },
  bottom: { marginTop: 'auto', gap: 8 },
});

function TimelineRow({ name, caption, detail, alert, onPress }: {
  name: string; caption: string; detail: string; alert?: boolean; onPress: () => void;
}) {
  const { colors } = useAppTheme();
  const s = useSignatureStyles();
  return <Pressable accessibilityRole="button" onPress={onPress}
    style={({ pressed }) => [grid.row, { borderTopColor: colors.cardDivider, borderTopWidth: StyleSheet.hairlineWidth }, pressed && s.pressed]}>
    <View style={{ flex: 1, gap: 3 }}>
      <Text numberOfLines={2} style={[grid.number, { color: colors.ink }]}>{name}</Text>
      <Text style={[grid.label, { color: alert ? colors.icons.expense : colors.ink, opacity: alert ? 1 : 0.68 }]}>{caption}</Text>
    </View>
    <Text style={[grid.number, { color: colors.ink, maxWidth: '44%', textAlign: 'right' }]}>{detail}</Text>
    <Feather name="chevron-right" size={16} color={colors.ink} accessible={false} />
  </Pressable>;
}

function Overview({ ledger, demo, setDemo }: { ledger: Ledger; demo: boolean; setDemo: (value: boolean) => void }) {
  const { formatAmount, locale, t, translateLabel: tr } = useLanguage();
  const [tab, setTab] = useState('Overview');
  const [archived, setArchived] = useState(false);
  const { reminderError } = useLedger();
  const s = useSignatureStyles();
  const count = useMemo(() => new Intl.NumberFormat(locale), [locale]);
  const now = dateKey(useSignatureTime().now);
  const p = useMemo(() => portfolio(ledger, now), [ledger, now]);
  const list = (ledger.investments ?? []).filter(i => i.kind === tab && !!i.archived === archived);
  const overview = tab === 'Overview';
  const { width, fontScale } = useWindowDimensions();
  const columnWidth = (Math.min(width, pageFrame.maxWidth) - 2 * spacing.page) * 0.485 - 2 * (spacing.card + 1);
  const narrow = width < 340 || fontScale >= 1.4;
  const fit = (value: number, max = 18) => Math.min(max,
    Math.floor(columnWidth / (formatAmount(value).length * 0.57 * fontScale)));
  const tile = narrow || fit(p.total) < 14 ? grid.wide : grid.tile;
  const { colors, mode } = useAppTheme();
  const card = [grid.card, { borderColor: colors.cardDivider, backgroundColor: colors.surface }];
  const labelStyle = [grid.label, { color: colors.ink, opacity: 0.68 }];
  const numberStyle = [grid.number, { color: colors.ink }];
  const divider = [grid.divider, { borderTopColor: colors.cardDivider }];
  const dpsShare = p.total ? p.dps / p.total : 0;
  const date = useMemo(() => new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' }), [locale]);
  const displayDate = (key: string) => date.format(new Date(key + 'T12:00:00'));
  const metrics = [
    ['Total invested', p.total], ['Projected net maturity', p.net],
    ['Estimated interest due', p.pending], ['Realized net profit', p.realized],
  ] as const;
  const assets = [
    ['Cash & bank accounts', p.cash], ['Funded savings', p.savings],
    ['Invested principal', p.total], ['Receivables', p.receivable],
    ['Total assets', p.assets], ['Liabilities', p.payable],
  ] as const;
  const metricTile = narrow || metrics.some(([, value]) => fit(value) < 14) ? grid.wide : grid.tile;
  const assetTile = narrow || assets.some(([, value]) => fit(value) < 14) ? grid.wide : grid.tile;
  return <>
    <Choice compact options={['Overview', 'DPS', 'FDR']} value={tab} onChange={setTab} />
    {(overview || demo) && <View style={grid.top}>
      <Text style={labelStyle}>{t(demo ? 'Demo · Read only' : 'My investments')}</Text>
      <Pressable accessibilityRole="button" style={grid.link} onPress={() => { setDemo(!demo); setArchived(false); }}>
        <Text style={[grid.number, { color: colors.primary }]}>{t(demo ? 'Exit demo' : 'View demo')}</Text>
      </Pressable>
    </View>}
    {!demo && reminderError && <Text style={s.warning}>{t('Device reminders could not sync. Check permissions and reopen the app.')}</Text>}
    {demo && overview && <View style={card}>
      {ledger.investments?.map(i => (
        <TimelineRow key={i.id} name={tr(i.bank) + ' · ' + i.kind}
          caption={displayDate(i.opened) + ' · ' + (i.kind === 'DPS' ? count.format(12) + ' ' + t('Months') : count.format(1) + ' ' + t('Year'))}
          detail={formatAmount(i.amount) + (i.kind === 'DPS' ? ' / ' + t('Month') : '') + '\n' + i.rate.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%'}
          onPress={() => go(i.id)} />
      ))}
    </View>}
    {overview && <View style={[card, { backgroundColor: colors.primary + (mode === 'dark' ? '17' : '09') }]}>
      <View style={grid.rows}>
        {metrics.map(([label, value], index) => (
          <View key={label} style={[metricTile, grid.metric]}>
            <Text style={labelStyle}>{tr(label)}</Text>
            <Text style={[s.amount, grid.amount, index === 0 && { color: colors.primary, fontSize: 22 },
              metricTile === grid.tile && { fontSize: fit(value, index === 0 ? 22 : 18) },
              index === 3 && value !== 0 && { color: value > 0 ? colors.icons.income : colors.icons.expense }]}
              numberOfLines={1} adjustsFontSizeToFit>{formatAmount(value)}</Text>
          </View>
        ))}
      </View>
      <View style={[divider, { gap: 8 }]}>
        <View style={grid.top}>
          {(['DPS', 'FDR'] as const).map(kind => (
            <View key={kind} style={grid.inline}>
              <View style={[grid.dots, { backgroundColor: kind === 'DPS' ? colors.primary : colors.icons.pulse }]} />
              <Text style={numberStyle}>{kind} · {count.format(p.total ? kind === 'DPS' ? Math.round(dpsShare * 100) : 100 - Math.round(dpsShare * 100) : 0)}%</Text>
            </View>
          ))}
        </View>
        <View style={[grid.track, { backgroundColor: colors.cardDivider }]}>
          {p.total > 0 && <>
            <View style={{ width: `${dpsShare * 100}%`, backgroundColor: colors.primary }} />
            <View style={{ flex: 1, backgroundColor: colors.icons.pulse }} />
          </>}
        </View>
      </View>
    </View>}
    <View style={grid.rows}>
      {(['DPS', 'FDR'] as const).filter(k => overview || k === tab).map(kind => {
        const accent = kind === 'DPS' ? colors.primary : colors.icons.pulse;
        const counts = p.counts[kind];
        const balance = kind === 'DPS' ? p.dps : p.fdr;
        return <View key={kind} style={[card, overview ? tile : grid.wide]}>
          <View style={grid.top}>
            <View style={grid.inline}>
              <Feather name={kind === 'DPS' ? 'calendar' : 'lock'} color={accent} size={17} accessible={false} />
              <Text accessibilityRole="header" style={[grid.title, { color: colors.ink }]}>{kind}</Text>
            </View>
            <Text style={labelStyle}>{t('Total')} {count.format(counts.Total)}</Text>
          </View>
          <View style={s.field}>
            <Text style={labelStyle}>{tr(kind === 'DPS' ? 'Deposits' : 'Principal')}</Text>
            <Text style={[s.amount, grid.amount, overview && tile === grid.tile && { fontSize: fit(balance) }]} numberOfLines={1} adjustsFontSizeToFit>
              {formatAmount(balance)}
            </Text>
          </View>
          <View style={[divider, { gap: 8 }]}>
            {(['Active', 'Matured', 'Closed', 'Cancelled', 'Renewed'] as const).map(state =>
              state === 'Renewed' && kind === 'DPS' ? null : (
                <View key={state} style={grid.top}>
                  <Text style={labelStyle}>{t(state)}</Text>
                  <Text style={[numberStyle, state === 'Active' && { color: colors.icons.income }]}>{count.format(counts[state])}</Text>
                </View>
              ))}
          </View>
          <View style={grid.bottom}>
            {!overview && !demo && <Action label={t('Add {kind}', { kind })} onPress={() => add(kind)} />}
            <Pressable accessibilityRole="button" accessibilityLabel={t('{kind} calculator', { kind })} onPress={() => add(kind, 'calculator')}
              style={({ pressed }) => [grid.link, { backgroundColor: accent + '14' }, pressed && s.pressed]}>
              <Feather name="percent" size={14} color={accent} accessible={false} />
              <Text style={numberStyle}>{t('Calculator')}</Text>
            </Pressable>
          </View>
        </View>;
      })}
    </View>
    <Pressable accessibilityRole="button" onPress={() => router.push(demo ? '/investment-reports?demo=1' : '/investment-reports')}
      style={({ pressed }) => [grid.top, card, pressed && s.pressed]}>
      <View style={grid.inline}>
        <Feather name="bar-chart-2" size={18} color={colors.primary} accessible={false} />
        <Text style={numberStyle}>{t('Investment reports')}</Text>
      </View>
      <Feather name="arrow-up-right" size={17} color={colors.primary} accessible={false} />
    </Pressable>
    {overview ? <>
      <View style={card}>
        <Text accessibilityRole="header" style={s.title}>{t('Installments & interest')}</Text>
        {!p.upcoming.length && <Text style={labelStyle}>{t('No pending payments.')}</Text>}
        {p.upcoming.slice(0, 6).map(r => <TimelineRow key={r.i.id + r.index} name={demo ? tr(r.i.name) : r.i.name}
          caption={displayDate(r.date) + ' · ' + (tr(r.overdue ? 'Overdue' : r.state))} alert={r.overdue}
          detail={r.remaining ? formatAmount(r.remaining) : t('Interest')} onPress={() => go(r.i.id, demo ? 'details' : 'pay', r.index)} />)}
      </View>
      <View style={card}>
        <Text accessibilityRole="header" style={s.title}>{t('Maturity timeline')}</Text>
        {!p.open.length && <Text style={labelStyle}>{t('No upcoming maturities.')}</Text>}
        {p.open.map(i => <TimelineRow key={i.id} name={demo ? tr(i.name) : i.name} caption={i.kind + ' · ' + (demo ? tr(i.bank) : i.bank)}
          detail={displayDate(i.maturity)} onPress={() => go(i.id)} />)}
      </View>
      <View style={card}>
        <View style={grid.top}>
          <Text accessibilityRole="header" style={s.title}>{t('Net worth')}</Text>
          <Text style={[s.amount, grid.amount]} numberOfLines={1} adjustsFontSizeToFit>{formatAmount(p.worth)}</Text>
        </View>
        <View style={[grid.rows, divider]}>
          {assets.map(([label, value]) => (
            <View key={label} style={[assetTile, s.field, { justifyContent: 'space-between' }]}>
              <Text style={labelStyle}>{tr(label)}</Text>
              <Text style={numberStyle} numberOfLines={1} adjustsFontSizeToFit>{formatAmount(value)}</Text>
            </View>
          ))}
        </View>
      </View>
      <View style={card}>
        <Text accessibilityRole="header" style={s.title}>{t('Recent activity')}</Text>
        {!p.history.length && <Text style={labelStyle}>{t('No investment activity yet.')}</Text>}
        {p.history.slice(0, 6).map(({ i, e }) => <TimelineRow key={e.id} name={demo ? tr(i.name) : i.name}
          caption={displayDate(e.date) + ' · ' + tr(e.action)} detail={formatAmount(e.action === 'Import' ? e.principal : e.cash)}
          onPress={() => go(i.id)} />)}
      </View>
    </> : <>
      {!demo && <Action secondary label={tr(archived ? 'Show current records' : 'Show archived')} onPress={() => setArchived(!archived)} />}
      {!list.length && <Text style={s.muted}>{t('No records in this view.')}</Text>}
      <View style={grid.rows}>
        {list.map(i => (
          <View key={i.id} style={[card, tile]}>
            <Text style={s.title} numberOfLines={2}>{demo ? tr(i.name) : i.name}</Text>
            <Text style={s.muted}>{demo ? tr(i.bank) : i.bank} · {tr(status(i, now))}</Text>
            <Text style={labelStyle}>{i.rate.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}% · {i.duration.toLocaleString(locale)} {tr(i.duration === 1 ? i.unit.slice(0, -1) : i.unit)}</Text>
            <View style={grid.bottom}>
              <Text style={s.muted}>{t('Invested')}</Text>
              <Text style={[s.amount, grid.amount, tile === grid.tile && { fontSize: fit(principal(i)) }]} numberOfLines={1} adjustsFontSizeToFit>{formatAmount(principal(i))}</Text>
              <Text style={s.muted}>{t('Maturity ·')} {displayDate(i.maturity)}</Text>
              <Action label={t('View details')} secondary onPress={() => go(i.id)} />
            </View>
          </View>
        ))}
      </View>
    </>}
  </>;
}
export function InvestmentsScreen() {
  const { ledger } = useLedger();
  const [preview, setPreview] = useState<boolean>();
  const demo = preview ?? !ledger?.investments?.length;
  const now = dateKey(useSignatureTime().now);
  const sample = useMemo(() => demo ? demoLedger(now) : null, [demo, now]);
  return <SignatureScreen title={'Savings & Investments'}
    preview={sample ? <Overview ledger={sample} demo setDemo={setPreview} /> : undefined}>
    {real => <Overview ledger={real} demo={false} setDemo={setPreview} />}
  </SignatureScreen>;
}

function Details({ item: i, ledger }: { item: Investment; ledger: Ledger }) {
  const { formatLoanDate, formatAmount, locale, t, translateLabel: tr } = useLanguage();
  const s = useSignatureStyles();
  const { accounts } = useAccounts();
  const now = dateKey(useSignatureTime().now);
  const [count, setCount] = useState(12);
  const [error, setError] = useState('');
  const q = estimate(i, i, now);
  const rows = schedule(i, now);
  const payments = live(i);
  const pending = rows.filter(row => !row.closed);
  const paid = rows.filter(row => row.state === 'Paid').length;
  const waived = rows.filter(row => row.state === 'Waived').length;
  const demo = i.id.startsWith('demo-');
  const dps = i.kind === 'DPS';
  const days = day(i.maturity) - day(i.opened);
  const remaining = Math.max(0, day(i.maturity) - day(now));
  const previous = i.previous;
  const next = payments.find(e => e.action === 'Renewed')?.linked;
  const name = (id: Investment['source']) => demo ? tr(i.bank) : Object.hasOwn(ledger.banks ?? {}, id) ? accounts[id].name : tr(accounts[id].name);
  return <>
    {demo && <Text style={s.warning}>{t('Demo · Read only')}</Text>}
    <Panel title={demo ? tr(i.name) : i.name}>
      <Text style={s.muted}>{i.kind} · {demo ? tr(i.bank) : i.bank} · {tr(status(i, now))} {i.archived && '· ' + t('Archived')}</Text>
      <Text style={s.amount}>{formatAmount(principal(i))}</Text>
      {i.number && <ValueRow label={t('Certificate / account')} value={i.number} />}
      <Money label={tr(dps ? 'Monthly installment' : 'Original principal')} value={i.amount} />
      <ValueRow label={t('Annual rate')} value={i.rate.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '% · ' + tr(i.method)} />
      <ValueRow label={t('Opening date')} value={formatLoanDate(i.opened)} />
      <ValueRow label={t('Maturity')} value={formatLoanDate(i.maturity)} />
      <ValueRow label={t('Tenure')} value={i.duration.toLocaleString(locale) + ' ' + tr(i.duration === 1 ? i.unit.slice(0, -1) : i.unit)} />
      {!i.end && <Progress label={t('Days left') + ' · ' + remaining.toLocaleString(locale)} fraction={1 - remaining / days} />}
      <ValueRow label={t('Interest')} value={i.method === 'Compound' ? t('Compounding') + ' · ' + tr(i.frequency) : t('Simple')} />
      <ValueRow label={tr(dps ? 'Deposit timing' : 'Payout')} value={tr(dps ? i.timing : i.payout)} />
      <ValueRow label={t('Source')} value={name(i.source)} />
      <ValueRow label={t('Auto-renew preference')} value={tr(i.autoRenew ? 'Yes' : 'No')} />
      <ValueRow label={t('Reminders')} value={i.reminder === null ? t('Off') : i.reminder ? i.reminder.toLocaleString(locale) + ' ' + t('Days before + due date') : t('Due date')} />
      {!!i.nominee && <ValueRow label={t('Nominee')} value={i.nominee} />}
      {!!i.notes && <Text style={s.body}>{demo ? tr(i.notes) : i.notes}</Text>}
      {i.documents.map((doc, index) => <Action key={index} secondary label={doc.name}
        onPress={() => void openDocument(doc).catch(() => setError('Document unavailable.'))} />)}
      {!!error && <Text style={s.warning}>{tr(error)}</Text>}
      {!!previous && <Action secondary label={t('Previous cycle')} onPress={() => go(previous)} />}
      {!!next && <Action secondary label={t('Next cycle')} onPress={() => go(next)} />}
    </Panel>
    {dps && <Panel title={t('Installments')}>
      <Progress label={t('Paid') + ' · ' + paid.toLocaleString(locale) + ' / ' + rows.length.toLocaleString(locale)} fraction={(paid + waived) / rows.length} />
      {!!waived && <ValueRow label={t('Waived')} value={waived.toLocaleString(locale)} />}
      <Money label={t('Total deposited')} value={payments.reduce((v, e) => v + Math.max(0, e.principal), 0)} />
      {!i.end && <>
        <ValueRow label={t('Pending')} value={pending.length.toLocaleString(locale)} />
        <ValueRow label={t('Overdue')} value={pending.filter(r => r.overdue).length.toLocaleString(locale)} />
        <Money label={t('Remaining deposits')} value={pending.reduce((sum, r) => sum + r.remaining, 0)} />
        <ValueRow label={t('Next installment')} value={pending[0] ? formatLoanDate(pending[0].date) : '—'} />
      </>}
    </Panel>}
    <Panel title={t('Earnings')}>
      <Money label={t('Interest received')} value={received(i)} />
      <Money label={t('Actual deductions')} value={payments.reduce((v, e) => v + e.fees + e.tax, 0)} />
      {!i.end && <>
        <Money label={t('Estimated accrued, unpaid')} value={q.accrued} />
        <Money label={t('Estimated gross interest')} value={q.interest} />
        <Money label={t('Expected gross value')} value={q.gross} />
        <Money label={t('Estimated tax')} value={q.tax} />
        <Money label={t('Estimated deductions')} value={q.deductions} />
        <Money label={t('Net due at maturity')} value={q.net} />
      </>}
    </Panel>
    {demo ? null : !i.end ? <Panel title={t('Manage')}>
      {!!pending.length && <Action label={tr(dps ? 'Pay next installment' : 'Record interest')} onPress={() => go(i.id, 'pay', pending[0].index)} />}
      <Action secondary label={t('Edit information')} onPress={() => go(i.id, 'edit')} />
      {principal(i) > 0 && <Action secondary label={tr(remaining ? 'Close early' : dps ? 'Receive maturity' : 'Redeem FDR')} onPress={() => go(i.id, 'close')} />}
      {!remaining && !dps && <Action label={t('Renew FDR')} onPress={() => go(i.id, 'renew')} />}
      {(payments.length === 1 || !principal(i)) && !previous && <Commit ledger={ledger}
        label={tr(payments[0].action === 'Import' ? 'Cancel import' : 'Cancel registration')}
        build={() => payments.length === 1 ? cancelRegistration(ledger, i.id) : settle(ledger, i.id, {
          date: now, account: i.source, interest: 0, tax: 0, fees: 0, net: 0, ref: '', note: '',
        }, undefined, true)} />}
    </Panel> : !i.archived && <Commit ledger={ledger} label={t('Archive')} build={() => archive(ledger, i.id)} />}
    {!!rows.length && <Panel title={tr(dps ? 'Installment schedule' : 'Interest schedule')}>
      {rows.slice(0, count).map(r => {
        const due = dps ? i.amount : Math.round(q.interest * (day(r.date) - day(rows[r.index - 1]?.date ?? i.opened)) / days);
        return <View key={r.index} style={s.inset}>
          <ValueRow label={'#' + (r.index + 1) + ' · ' + formatLoanDate(r.date)} value={tr(i.end && !r.closed ? 'Closed' : r.state)} />
          <Money label={tr(dps ? 'Expected' : 'Estimated')} value={due} />
          {!dps && r.closed && !r.paid ? <Text style={s.muted}>{t('Included in imported interest')}</Text> : <Money label={t('Paid')} value={r.paid} />}
          {payments.filter(e => e.parts.some(part => part.index === r.index)).map(e => <Text key={e.id} style={s.muted}>
            {e.action === 'Import' ? t('Imported') : formatLoanDate(e.date)} · {name(e.account)} · {e.ref || e.id}
          </Text>)}
          {!demo && !i.end && !r.closed && <Action label={tr(dps ? 'Pay installment' : 'Receive interest')} secondary onPress={() => go(i.id, 'pay', r.index)} />}
        </View>;
      })}
      {count < rows.length && <Action label={t('Show more')} secondary onPress={() => setCount(count + 24)} />}
    </Panel>}
    <Panel title={t('Transaction history')}>
      {i.events.slice().reverse().map(e => <View style={s.inset} key={e.id}>
        <Text style={s.title}>{tr(e.action)}{e.reversed && ' · ' + t('Reversed')}</Text>
        <Text style={s.muted}>{formatLoanDate(e.date)} · {name(e.account)} · {e.ref || e.id}</Text>
        {!!e.principal && <Money label={t('Principal change')} value={e.principal} />}
        {!!e.interest && <Money label={t('Interest')} value={e.interest} />}
        {!!e.tax && <Money label={t('Tax')} value={e.tax} />}
        {!!e.fees && <Money label={t('Fees & penalties')} value={e.fees} />}
        <Money label={t('Cash movement')} value={e.cash} />
        {!!e.note && <Text style={s.body}>{e.note}</Text>}
        {e.reversed && <Text style={s.muted}>{e.reversed.reason}</Text>}
        {!demo && !i.end && !e.reversed && ['Installment', 'Interest', 'Waive'].includes(e.action) && <>
          {e.action !== 'Waive' && <Action secondary label={t('Correct payment')} onPress={() => go(i.id, 'correct', e.parts[0].index, e.id)} />}
          <Action secondary label={t('Reverse')} onPress={() => go(i.id, 'reverse', 0, e.id)} />
        </>}
      </View>)}
      {i.revisions.map(r => <Text key={r.at} style={s.muted}>{t('Previous terms ·')} {r.before.name} · {r.before.rate}% · {formatLoanDate(r.before.maturity)}</Text>)}
    </Panel>
  </>;
}

export function InvestmentScreen() {
  const { t } = useLanguage();
  const { id, action, kind, index, event } = useLocalSearchParams<{ id: string; action: string; kind: Kind; index: string; event: string }>();
  if (id?.startsWith('demo-')) {
    const sample = demoLedger(dateKey(new Date()));
    const item = sample.investments?.find(i => i.id === id);
    return <SignatureScreen title={'Investment details'}
      preview={item ? <Details item={item} ledger={sample} /> : <Panel title={t('Investment not found')} />}>
      {() => null}
    </SignatureScreen>;
  }
  return <SignatureScreen title={action === 'calculator' ? 'Investment calculator' : 'Investment details'}>{ledger => {
    if (action === 'create' || action === 'calculator') return <PlanForm ledger={ledger} kind={kind === 'FDR' ? 'FDR' : 'DPS'} calculator={action === 'calculator'} />;
    const item = ledger.investments?.find(i => i.id === id);
    if (!item) return <Panel title={t('Investment not found')} />;
    const props = { ledger, item };
    if (action === 'edit') return <PlanForm ledger={ledger} kind={item.kind} original={item} />;
    if (action === 'pay' || action === 'correct') return <PaymentForm {...props} index={Number(index)} correction={event} />;
    if (action === 'reverse') return <ReverseForm {...props} eventId={event} />;
    if (action === 'close' || action === 'renew') return <CloseForm {...props} renew={action === 'renew'} />;
    return <Details {...props} />;
  }}</SignatureScreen>;
}
