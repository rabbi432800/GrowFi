import { router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import type { Ledger } from '../dashboard/ledger';
import { DashboardCardHeader, goalPercent, useDreamStyles } from '../dreams/Cards';
import { useLanguage } from '../i18n/LanguageProvider';
import { dateKey } from '../signature/plan';
import { ProgressBar, useReducedMotion } from '../signature/SignatureMotion';
import { useAppTheme } from '../theme/AppThemeProvider';
import { day, months, principal } from './model';
import { portfolio } from './portfolio';

const icons = {
  FDR: 'M1 8L12 2 23 8V10H1ZM4 11H7V18H4ZM10.5 11H13.5V18H10.5ZM17 11H20V18H17ZM2 19H22V22H2Z',
  DPS: 'M3 5C3 1 21 1 21 5S3 9 3 5ZM3 8C7 11 17 11 21 8V12C21 16 3 16 3 12ZM3 15C7 18 17 18 21 15V19C21 23 3 23 3 19Z',
};

export function InvestmentCard({ ledger, now, visible }: { ledger: Ledger; now: Date; visible: boolean }) {
  const { t, formatAmount, formatLoanDate, locale } = useLanguage();
  const s = useDreamStyles();
  const { colors } = useAppTheme();
  const reduced = useReducedMotion();
  const date = dateKey(now);
  const data = useMemo(() => visible && ledger.investments?.length ? portfolio(ledger, date) : null, [visible, ledger, date]);
  const next = data?.upcoming.find(row => row.i.kind === 'DPS');
  const plans = useMemo(() => (ledger.investments ?? []).filter(i => !i.end && !i.archived)
    .sort((a, b) => a.maturity.localeCompare(b.maturity)), [ledger.investments]);

  return <View style={[s.card, s.dashboard]}>
    <DashboardCardHeader title={t('Savings & Investments')} href="/investments" />
    {plans.map(i => {
      const saved = principal(i);
      const dps = i.kind === 'DPS';
      const target = i.amount * months(i);
      const elapsed = day(date) - day(i.opened);
      const duration = day(i.maturity) - day(i.opened);
      const pct = goalPercent(dps ? saved / target : Math.max(0, elapsed) / Math.max(1, duration));
      const caption = dps ? t('Deposited') : t('Matures') + ' · ' + formatLoanDate(i.maturity);
      const amount = visible ? formatAmount(saved) + (dps ? ' / ' + formatAmount(target) : '') : '';
      return <Pressable key={i.id} accessibilityRole="link"
        onPress={() => router.push({ pathname: '/investment', params: { id: i.id, action: 'details' } })}
        style={({ pressed }) => [s.row, s.goalRow, pressed && s.dim]}>
        <Svg width={28} height={28} viewBox="0 0 24 24" accessible={false}>
          <Path d={icons[i.kind]} fill={colors.primary} />
        </Svg>
        <View style={s.flex}>
          <View style={s.row}>
            <Text style={[s.dashboardLabel, s.flex]} numberOfLines={2}>{i.name}</Text>
            <Text style={s.dashboardPercentage}>{pct.toLocaleString(locale)}%</Text>
          </View>
          <ProgressBar value={pct} color={colors.primary} track="#F5A3C755" animate={reduced === false} label={i.name} />
          {visible && <Text style={s.caption}>{caption} · {amount}</Text>}
        </View>
      </Pressable>;
    })}
    {!plans.length && <Text style={s.caption}>DPS · FDR</Text>}
    {data && !!plans.length && <View style={s.separator}>
      <View style={s.between}>
        <Text style={s.dashboardLabel}>{t('Active')} · {data.active.length.toLocaleString(locale)}</Text>
        <Text style={s.dashboardLabel}>{t('Total')} · {formatAmount(data.total)}</Text>
      </View>
      <Text style={s.caption}>{t('Estimated remaining profit')} · {formatAmount(data.profit)}</Text>
      {plans[0].kind === 'DPS' && <Text style={s.caption}>{t('Nearest maturity')} · {formatLoanDate(plans[0].maturity)}</Text>}
      {next && <Text style={s.caption}>{t('Next DPS')} · {formatLoanDate(next.date)}</Text>}
    </View>}
  </View>;
}
