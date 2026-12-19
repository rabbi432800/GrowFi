import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { normalizeDigits } from '../dashboard/ledger';
import type { Ledger } from '../dashboard/ledger';
import { useAccounts } from '../dashboard/useAccounts';
import { useLanguage } from '../i18n/LanguageProvider';
import { Action, Field, Panel, SignatureScreen, useSignatureStyles, useSignatureTime } from '../signature/SignatureDetails';
import { dateKey, dayNumber } from '../signature/plan';
import { useAppTheme } from '../theme/AppThemeProvider';
import { Choice, Money } from './controls';
import { demoLedger } from './demo';
import { estimate } from './model';
import { report } from './reports';
import type { Filters } from './reports';
import { Distribution } from './Screens';

const empty: Filters = { start: '', end: '', status: '', kind: '', bank: '', source: '' };
function Series({ title, data }: { title: string; data: Map<string, number> }) {
  const { t } = useLanguage();
  const { colors } = useAppTheme();
  const s = useSignatureStyles();
  const max = Math.max(1, ...data.values());
  return <Panel title={title}>
    {!data.size && <Text style={s.muted}>{t('No matching activity.')}</Text>}
    {Array.from(data, ([key, value]) => <View key={key} style={s.field}>
      <Money label={key} value={value} />
      <View style={{ height: 5, borderRadius: 4, width: `${Math.max(0, value / max * 100)}%`, backgroundColor: colors.primary }} />
    </View>)}
  </Panel>;
}
function Reports({ ledger, demo = false }: { ledger: Ledger; demo?: boolean }) {
  const { formatLoanDate, t, translateLabel: tr } = useLanguage();
  const [filters, setFilters] = useState(empty);
  const [show, setShow] = useState(false);
  const { accounts, accountIds } = useAccounts();
  const s = useSignatureStyles();
  const now = dateKey(useSignatureTime().now);
  const items = ledger.investments ?? [];
  const { start, end } = filters;
  const valid = (!start || dayNumber(start) !== null) && (!end || dayNumber(end) !== null) && !(end && start && end < start);
  const r = report(items, filters, now);
  const all = (v: string) => v ? (demo ? tr(v) : v) : t('All');
  return <>
    {demo && <Text style={s.warning}>{t('Demo · Read only')}</Text>}
    <Action secondary label={tr(show ? 'Hide filters' : 'Filter reports')} onPress={() => setShow(!show)} />
    {show && <Panel title={t('Filters')}>
      <Field label={t('From')} date value={start} onChange={start => setFilters({ ...filters, start: normalizeDigits(start) })} />
      <Field label={t('Through')} date value={end} onChange={end => setFilters({ ...filters, end: normalizeDigits(end) })} />
      <Choice label={t('Type')} options={['', 'DPS', 'FDR']} value={filters.kind} display={all} onChange={kind => setFilters({ ...filters, kind })} />
      <Choice label={t('Institution')} options={['', ...new Set(items.map(i => i.bank))]} value={filters.bank} display={all} onChange={bank => setFilters({ ...filters, bank })} />
      <Choice label={t('Status')} options={['', 'Active', 'Matured', 'Redeemed', 'Completed', 'Renewed', 'Closed Early', 'Cancelled']}
        value={filters.status} display={v => tr(all(v))} onChange={status => setFilters({ ...filters, status })} />
      {!demo && <Choice label={t('Funding account')} options={['', ...accountIds]} value={filters.source}
        display={id => id ? tr(accounts[id].name) : t('All')} onChange={source => setFilters({ ...filters, source })} />}
      <Action secondary label={t('Reset filters')} onPress={() => setFilters(empty)} />
    </Panel>}
    {!valid ? <Text style={s.warning}>{t('Check the date range (YYYY-MM-DD).')}</Text> : <>
      <Panel title={t('Interest & costs')}>
        <Text style={s.muted}>{t('Balances through the end date. Income and contributions use payment dates. Projections use maturity dates.')}</Text>
        <Money label={t('Expected unpaid interest')} value={r.totals.expected} />
        <Money label={t('Actual interest')} value={r.totals.interest} />
        <Money label={t('Tax')} value={r.totals.tax} />
        <Money label={t('Fees & penalties')} value={r.totals.fees} />
      </Panel>
      <Distribution dps={r.totals.DPS} fdr={r.totals.FDR} />
      <Series title={t('By institution')} data={r.institutions} />
      <Series title={t('Monthly contributions')} data={r.monthly} />
      <Series title={t('Yearly contributions')} data={r.yearly} />
      <Series title={t('Invested principal over time')} data={r.growth} />
      <Panel title={t('Maturity timeline')}>
        {!r.timeline.length && <Text style={s.muted}>{t('No matching maturities.')}</Text>}
        {r.timeline.map(i => <Money key={i.id} label={formatLoanDate(i.maturity) + ' · ' + (demo ? tr(i.name) : i.name)} value={estimate(i, i, now).net} />)}
      </Panel>
      <Panel title={t('Payments & deductions')}>
        {!r.events.length && <Text style={s.muted}>{t('No matching activity.')}</Text>}
        {r.events.map(({ i, e }) => <View key={e.id} style={s.inset}>
          <Text style={s.body}>{formatLoanDate(e.date)} · {demo ? tr(i.name) : i.name} · {tr(e.action)}</Text>
          <Text style={s.muted}>{demo ? tr(i.bank) : tr(accounts[e.account].name)} · {e.ref || e.id}</Text>
          {!!e.principal && <Money label={t('Principal change')} value={e.principal} />}
          {!!e.interest && <Money label={t('Interest')} value={e.interest} />}
          {!!e.tax && <Money label={t('Tax')} value={e.tax} />}
          {!!e.fees && <Money label={t('Deductions')} value={e.fees} />}
        </View>)}
      </Panel>
    </>}
  </>;
}
export function ReportScreen() {
  const demo = useLocalSearchParams<{ demo?: string }>().demo === '1';
  return <SignatureScreen title={'Investment reports'}
    preview={demo ? <Reports ledger={demoLedger(dateKey(new Date()))} demo /> : undefined}>
    {ledger => <Reports ledger={ledger} />}
  </SignatureScreen>;
}
