import { Feather } from '@react-native-vector-icons/feather';
import { createContext, useMemo, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';

import { useLanguage } from '../i18n/LanguageProvider';
import { createThemedStyles, useAppTheme } from '../theme/AppThemeProvider';
import { dashboardType, typography } from '../theme/typography';
import { summarizeProtectedMoney, type Ledger } from './ledger';
import { periods, windows, type Period } from './reportData';
import { useTabSwipe } from './useTabSwipe';

export const OpenProtectedChart = createContext<(period: Period) => void>(() => {});

type Props = { entries: Ledger['entries']; now: Date };
const labels = ['Today', 'This week', 'This month'] as const;

export function ProtectedSummary({ entries, now, open }: Props & { open: (period: Period) => void }) {
  const s = useStyles();
  const { t, formatAmount } = useLanguage();
  const { fontScale, width } = useWindowDimensions();
  const stacked = width / fontScale < 275;
  const totals = useMemo(() => labels.map((_, index) => {
    const [range] = windows(now, periods[index], 0, 1);
    return summarizeProtectedMoney(entries, range.start, range.end).total;
  }), [entries, now]);
  return <View style={[s.summary, stacked && s.stack]}>
    {labels.map((label, i) => (
      <Pressable key={label} accessibilityRole="button" onPress={() => open(periods[i])}
        style={[s.cell, stacked ? s.inline : s.column, !stacked && i > 0 && s.divider]}>
        <Text style={s.label}>{t(label)}</Text>
        <Text style={s.amount} numberOfLines={1} adjustsFontSizeToFit>{formatAmount(totals[i])}</Text>
      </Pressable>
    ))}
  </View>;
}

export function ProtectedChart({ entries, now, initial, children }: Props & {
  initial: Period;
  children: (summary: ReturnType<typeof summarizeProtectedMoney>) => ReactNode;
}) {
  const { t, locale, fullDateLabel, monthLabel, formatAmount } = useLanguage();
  const { colors } = useAppTheme();
  const s = useStyles();
  const [byPurpose, setByPurpose] = useState(false);
  const swipe = useTabSwipe(setByPurpose);
  const [period, setPeriod] = useState(initial);
  const [page, setPage] = useState(0);
  const [point, setPoint] = useState<number | null>(null);
  const bars = useMemo(() => windows(now, period, page, period === 'Monthly' ? 6 : undefined)
    .map(range => ({ ...range, ...summarizeProtectedMoney(entries, range.start, range.end) })), [entries, now, period, page]);
  const selected = bars[point ?? bars.length - 1];
  const max = Math.max(1, ...bars.map(b => b.total));
  const canGoBack = entries.some(e => e.timestamp < (byPurpose ? selected : bars[0]).start.getTime());
  const canGoForward = page < 0 || (byPurpose && selected !== bars[bars.length - 1]);
  function move(direction: -1 | 1) {
    const next = (point ?? bars.length - 1) + direction;
    if (byPurpose && next >= 0 && next < bars.length) {
      setPoint(next);
    } else {
      setPage(page + direction);
      setPoint(byPurpose && direction === 1 ? 0 : null);
    }
  }
  const short = new Intl.DateTimeFormat(locale, period === 'Yearly' ? { year: 'numeric' }
    : period === 'Monthly' ? { month: 'short' } : { day: 'numeric', month: 'numeric' });
  function describe(bar: typeof selected) {
    if (period === 'Monthly') return monthLabel.format(bar.start);
    if (period === 'Yearly') return short.format(bar.start);
    const start = fullDateLabel.format(bar.start);
    return period === 'Weekly' ? start + ' – ' + fullDateLabel.format(new Date(+bar.end - 1)) : start;
  }
  return (
    <GestureHandlerRootView style={{ flexGrow: 0 }}>
      <GestureDetector gesture={swipe} touchAction="pan-y">
        <View style={s.panel}>
          <View accessibilityRole="tablist" style={s.views}>
            {(['By time', 'By purpose'] as const).map((label, index) => {
              const active = byPurpose === (index === 1);
              return <Pressable key={label} accessibilityRole="tab" accessibilityLabel={t(label)}
                accessibilityState={{ selected: active }} onPress={() => setByPurpose(index === 1)}
                style={[s.viewTab, active && s.underlined]}>
                <Text style={[s.viewText, active && s.highlight]}>{t(label)}</Text>
              </Pressable>;
            })}
          </View>
          <View accessibilityRole="tablist" style={s.tabs}>
            {periods.map(item => <Pressable key={item} accessibilityRole="tab" accessibilityState={{ selected: item === period }}
              style={s.tabTarget} onPress={() => { setPeriod(item); setPage(0); setPoint(null); }}>
              <View style={[s.tab, item === period && s.active]}>
                <Text style={[s.label, item === period && s.selectedTab]}>{t(item)}</Text>
              </View>
            </Pressable>)}
          </View>
          <View style={s.navigation}>
            <Pressable accessibilityRole="button" accessibilityLabel={t('Previous period')} disabled={!canGoBack}
              style={s.arrow} onPress={() => { move(-1); }}>
              <Feather name="chevron-left" size={16} color={canGoBack ? colors.ink : colors.cardDivider} />
            </Pressable>
            <Text style={s.date} accessibilityLiveRegion="polite">{describe(selected)}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={t('Next period')} disabled={!canGoForward}
              style={s.arrow} onPress={() => { move(1); }}>
              <Feather name="chevron-right" size={16} color={canGoForward ? colors.ink : colors.cardDivider} />
            </Pressable>
          </View>
          {!byPurpose && (
            <View style={s.chart}>
              {bars.map((bar, i) => <Pressable key={+bar.start} accessibilityRole="button"
                accessibilityState={{ selected: bar === selected }} accessibilityLabel={describe(bar) + ', ' + formatAmount(bar.total)}
                style={s.column} onPress={() => setPoint(i)}>
                <View style={s.track}>
                  <View style={[s.bar, { height: bar.total ? Math.max(3, 120 * bar.total / max) : 0 }, bar === selected && s.active]} />
                </View>
                <Text style={[s.label, bar === selected && s.highlight]} numberOfLines={1} adjustsFontSizeToFit>{short.format(bar.start)}</Text>
              </Pressable>)}
            </View>
          )}
          {children(selected)}
          <PurposeBars key={period + ':' + selected.start.getTime() + ':' + byPurpose}
            summary={selected} preview={byPurpose ? 3 : 0} />
        </View>
      </GestureDetector>
    </GestureHandlerRootView>
  );
}

function PurposeBars({ summary, preview }: { summary: ReturnType<typeof summarizeProtectedMoney>; preview: number }) {
  const [expanded, setExpanded] = useState<'preview' | 'all'>('preview');
  const showAll = expanded === 'all';
  const { t, formatAmount, locale } = useLanguage();
  const s = useStyles();
  const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 });
  const { colors } = useAppTheme();
  if (!summary.purposes.length) return null;
  const items = showAll ? summary.purposes : summary.purposes.slice(0, preview);
  return <View style={s.purposes}>
    {items.map(({ label, amount }) => {
      const share = summary.total ? amount / summary.total : 0;
      return <View key={label} style={s.purpose} accessible>
        <View style={s.purposeHeader}>
          <Text style={s.purposeName}>{label || t('No purpose recorded')}</Text>
          <Text style={s.share}>{percent.format(share)}</Text>
          <Text style={s.amount}>{formatAmount(amount)}</Text>
        </View>
        <View style={s.rail}>
          <View style={[s.fill, { width: `${share * 100}%` }]} />
        </View>
      </View>;
    })}
    {summary.purposes.length > preview && (
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: showAll }}
        accessibilityLabel={t(showAll ? 'Show less' : 'Show all')}
        onPress={() => setExpanded(showAll ? 'preview' : 'all')} style={s.more}>
        <Text style={s.highlight}>{t(showAll ? 'Show less' : 'Show all')} ({summary.purposes.length.toLocaleString(locale)})</Text>
        <Feather name={showAll ? 'chevron-up' : 'chevron-down'} size={16} color={colors.primary} />
      </Pressable>
    )}
  </View>;
}

const useStyles = createThemedStyles(c => StyleSheet.create({
  panel: { gap: 14 },
  views: { flexDirection: 'row', gap: 20, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: c.cardDivider },
  viewTab: { flexShrink: 1, justifyContent: 'center', minHeight: 44, borderBottomWidth: 2, borderBottomColor: 'transparent' },
  underlined: { borderBottomColor: c.primary },
  viewText: { ...dashboardType.heading, fontWeight: '400', color: c.muted },
  more: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', minHeight: 44, gap: 5 },
  purposes: { gap: 12 },
  purpose: { gap: 6 },
  purposeHeader: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  purposeName: { ...dashboardType.label, color: c.ink, flexGrow: 1, flexBasis: '35%' },
  share: { ...dashboardType.percentage, color: c.muted },
  rail: { height: 8, borderRadius: 4, backgroundColor: c.control },
  fill: { height: 8, borderRadius: 4, backgroundColor: c.primary },
  summary: { flexDirection: 'row', backgroundColor: c.surface, borderRadius: 14, paddingVertical: 10, marginBottom: 12 },
  stack: { flexDirection: 'column', paddingVertical: 2 },
  cell: { minHeight: 44, paddingHorizontal: 5 },
  inline: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12 },
  column: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 5 },
  divider: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: c.cardDivider },
  label: { color: c.muted, ...typography.compact, textAlign: 'center' },
  amount: { ...dashboardType.amount, fontSize: 15, color: c.ink, maxWidth: '100%', flexShrink: 1 },
  tabs: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 4, marginVertical: -7 },
  tabTarget: { minHeight: 44, minWidth: 48, justifyContent: 'center' },
  tab: { paddingHorizontal: 9, minHeight: 30, justifyContent: 'center', borderRadius: 7, backgroundColor: c.control },
  navigation: { flexDirection: 'row', alignItems: 'center', marginVertical: -5 },
  arrow: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  date: { ...dashboardType.label, color: c.ink, flex: 1, textAlign: 'center' },
  chart: { flexDirection: 'row', gap: 3 },
  track: { height: 120, width: '56%', maxWidth: 32, borderRadius: 6, backgroundColor: c.control, justifyContent: 'flex-end' },
  bar: { backgroundColor: c.primary + '65', borderRadius: 6 },
  active: { backgroundColor: c.primary },
  selectedTab: { color: c.onPrimary, fontWeight: '600' },
  highlight: { color: c.primary, fontWeight: '600' },
}));
