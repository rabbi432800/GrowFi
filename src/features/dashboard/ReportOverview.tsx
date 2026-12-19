import { Feather } from '@react-native-vector-icons/feather';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { useLanguage } from '../i18n/LanguageProvider';
import { createThemedStyles, useAppTheme } from '../theme/AppThemeProvider';
import { distribution, periods, type Amounts, type financialReport, type Period } from './reportData';

type Report = ReturnType<typeof financialReport>;
type Category = keyof Amounts;
const series = ['income', 'savings', 'expense'] as const;
const slices = ['savings', 'expense', 'remaining'] as const;
const labels = { income: 'Income', savings: 'Savings', expense: 'Expense', remaining: 'Remaining' } as const;
const icons = { income: 'arrow-down-left', savings: 'target', expense: 'arrow-up-right' } as const;

function Icon({ category }: { category: Category }) {
  const { colors } = useAppTheme();
  const palette = colors.chart;
  return (
    <View style={[base.icon, { backgroundColor: palette[category] }]}>
      <Feather name={icons[category]} size={14} color={category === 'expense' ? colors.onPrimary : colors.surface} />
    </View>
  );
}

export function ReportOverview({ report, period, change, move, current, focus, select }: {
  report: Report;
  period: Period;
  change: (period: Period) => void;
  move: (step: number) => void;
  current: boolean;
  focus: number | null;
  select: (index: number | null) => void;
}) {
  const s = useStyles();
  const { colors } = useAppTheme();
  const { t, formatAmount, fullDateLabel, monthLabel, yearLabel } = useLanguage();
  const { width, fontScale } = useWindowDimensions();
  const { start, end, totals } = report;
  const last = new Date(end.getTime() - 1);
  const date = (day: Date) => period === 'Yearly' ? yearLabel.format(day.getFullYear())
    : period === 'Monthly' ? monthLabel.format(day) : fullDateLabel.format(day);
  const range = date(start) === date(last) ? date(start) : date(start) + ' – ' + date(last);
  const wideText = width / fontScale < 325;
  const key = period + start.getTime() + ':' + end.getTime();
  return (
    <>
      <View style={s.tabs}>
        {periods.map(item => (
          <Pressable key={item} accessibilityRole="tab" accessibilityState={{ selected: item === period }}
            style={[base.tab, wideText && base.half]} onPress={() => change(item)}>
            <Text style={[s.tabText, item === period && s.active]}>{t(item)}</Text>
          </Pressable>
        ))}
      </View>
      <View style={base.navigation}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('Previous period')} onPress={() => move(-1)} style={base.arrow}>
          <Feather name="chevron-left" color={colors.ink} size={19} />
        </Pressable>
        <Text style={[s.label, base.center]}>{range}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={t('Next period')} disabled={current}
          onPress={() => move(1)} style={[base.arrow, current && base.disabled]}>
          <Feather name="chevron-right" color={colors.ink} size={19} />
        </Pressable>
      </View>
      <View style={[base.row, wideText && base.stack]}>
        {series.map(category => (
          <View key={category} style={[s.card, base.summary, wideText && base.horizontal]}>
            <Icon category={category} />
            <Text style={s.small}>{t(labels[category])}</Text>
            <Text numberOfLines={1} adjustsFontSizeToFit style={[s.value, wideText && base.grow]}>{formatAmount(totals[category])}</Text>
          </View>
        ))}
      </View>
      <BarGraph key={key} report={report} period={period} select={select} focused={focus !== null} />
      <Distribution totals={totals} />
    </>
  );
}

const chartHeight = 152;
function BarGraph({ report, period, select, focused }: {
  report: Report; period: Period; select: (index: number | null) => void; focused: boolean;
}) {
  const s = useStyles();
  const { t, locale, dateLabel, yearLabel, formatAmount } = useLanguage();
  const { colors: { chart: palette } } = useAppTheme();
  const { fontScale } = useWindowDimensions();
  const [tip, setTip] = useState<{ index: number; category: Category } | null>(null);
  const [fade] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const transition = Animated.timing(fade, { toValue: 1, duration: 280, useNativeDriver: true });
    transition.start();
    return () => transition.stop();
  }, [fade]);
  const month = useMemo(() => new Intl.DateTimeFormat(locale, { month: 'short' }), [locale]);
  const compact = useMemo(() => new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 2 }), [locale]);
  const { groups } = report;
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [plotWidth, setPlotWidth] = useState(0);
  const minimumWidth = Math.max(72, 64 * fontScale);
  const visible = Math.max(1, Math.min(groups.length, Math.floor(plotWidth / minimumWidth)));
  const groupWidth = plotWidth ? plotWidth / visible : minimumWidth;
  const dates = groups.map(({ start }) => period === 'Monthly' ? month.format(start)
    : period === 'Yearly' ? yearLabel.format(start.getFullYear()) : dateLabel.format(start));
  const values = groups.flatMap(group => series.map(category => group[category]));
  const high = Math.max(0, ...values);
  const low = Math.min(0, ...values);
  const target = Math.max(1, (high - low) / 4);
  const power = 10 ** Math.floor(Math.log10(target));
  const step = ([1, 2, 5, 10].find(n => n * power >= target) ?? 10) * power;
  const empty = high === 0 && low === 0;
  const top = empty ? 1 : Math.ceil(high / step);
  const bottom = Math.floor(low / step);
  const ticks = empty ? [0] : Array.from({ length: top - bottom + 1 }, (_, i) => (top - i) * step);
  const height = empty ? 42 : chartHeight;
  const scale = height / ((top - bottom) * step);
  const zero = top * step * scale;
  return (
    <View style={s.card}>
      <Text accessibilityRole="header" style={s.heading}>{t('Financial overview')}</Text>
      <View style={base.legend}>
        {series.map(category => (
          <Pressable key={category} onPress={() => setTip({ category, index: tip?.index ?? groups.length - 1 })}
            accessibilityRole="button" style={base.legendItem}>
            <View style={[base.dot, { backgroundColor: palette[category] }]} />
            <Text style={s.small}>{t(labels[category])}</Text>
          </Pressable>
        ))}
      </View>
      {empty && <Text style={s.small}>{t('No amounts to compare for this period.')}</Text>}
      {tip && (
        <Pressable accessibilityRole="button" accessibilityLiveRegion="polite" onPress={() => setTip(null)}
          style={[s.tooltip, { borderLeftColor: palette[tip.category] }]}>
          <Text style={s.small}>{dates[tip.index]} · {t(labels[tip.category])}</Text>
          <Text style={s.label}>{formatAmount(groups[tip.index][tip.category])}  ×</Text>
        </Pressable>
      )}
      <View style={[base.plot, empty && base.emptyPlot]}>
        <View style={[base.axis, { width: 50 * fontScale, height }]}>
          {ticks.map(value => (
            <Text key={value} numberOfLines={1} adjustsFontSizeToFit style={[s.tick, { top: zero - value * scale - 7 * fontScale }]}>
              {Math.abs(value) >= 100000 ? '৳' + compact.format(value / 100) : formatAmount(value)}
            </Text>
          ))}
        </View>
        <View style={base.grow} onLayout={event => setPlotWidth(event.nativeEvent.layout.width)}>
          {ticks.map(value => (
            <View key={value} style={[s.line, { top: zero - value * scale }, value === 0 && s.baseline]} />
          ))}
          <ScrollView ref={scroll} horizontal showsHorizontalScrollIndicator={false}
            onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })}
            snapToInterval={groupWidth} decelerationRate="fast"
            contentContainerStyle={base.scroller}>
            {groups.map((group, index) => (
              <View key={group.start.getTime()} style={[base.group, { width: groupWidth }]}>
                <Animated.View style={[base.bars, { height, opacity: fade.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1] }),
                  transform: [{ translateY: fade.interpolate({
                  inputRange: [0, 1], outputRange: [6, 0],
                }) }] }]}>
                  {series.map(category => {
                    const amount = group[category];
                    const selected = tip?.index === index && tip.category === category;
                    return (
                      <Pressable key={category} accessibilityRole="button" accessibilityState={{ selected }}
                        accessibilityLabel={dates[index] + ', ' + t(labels[category]) + ', ' + formatAmount(amount)}
                        style={[base.barTarget, { height }]} onPress={() => setTip(selected ? null : { category, index })}>
                        <View style={[base.bar, {
                          backgroundColor: palette[category], opacity: tip && !selected ? 0.48 : 1,
                          height: Math.abs(amount) * scale, top: zero - Math.max(0, amount) * scale,
                        }]} />
                      </Pressable>
                    );
                  })}
                </Animated.View>
                <Pressable accessibilityRole="button" style={base.dateButton} onPress={() => select(focused ? null : index)}>
                  <Text style={s.small}>{dates[index]}</Text>
                  {focused && <Text style={s.label}>{t('Show all')}</Text>}
                </Pressable>
              </View>
            ))}
          </ScrollView>
        </View>
      </View>
      <View style={base.legendItem}>
        {visible < groups.length && <Feather name="chevrons-left" size={14} color={s.heading.color} />}
        <Text style={s.small}>{t('Tap a bar for its amount or a date to focus.')}</Text>
      </View>
    </View>
  );
}

function Distribution({ totals }: { totals: Amounts }) {
  const s = useStyles();
  const { colors } = useAppTheme();
  const palette = colors.chart;
  const { t, locale, formatAmount } = useLanguage();
  const { remaining, ratios, drawable } = distribution(totals);
  const amounts = { ...totals, remaining };
  const percent = useMemo(() => new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 2 }), [locale]);
  const percentage = (ratio: number | null) => ratio === null ? '—' : percent.format(ratio);
  const circumference = 2 * Math.PI * 65;
  const status = remaining < 0 ? t('Deficit of {amount}', { amount: formatAmount(-remaining) })
    : remaining > 0 ? t('{amount} available to allocate', { amount: formatAmount(remaining) })
    : totals.income > 0 ? t('Income fully allocated') : t('No income to allocate');
  return (
    <>
      <View style={s.card}>
        <Text accessibilityRole="header" style={s.heading}>{t('Income Distribution')}</Text>
        {drawable ? (
          <>
            <View style={base.strip}>
              {slices.map(k => <View key={k} style={{ flex: ratios[k] ?? 0, backgroundColor: palette[k] }} />)}
            </View>
            <View style={base.ring}>
              <Svg width={164} height={164} viewBox="0 0 164 164">
                {slices.map((k, i) => {
                  const offset = slices.slice(0, i).reduce((sum, key) => sum + (ratios[key] ?? 0), 0);
                  const length = circumference * (ratios[k] ?? 0);
                  return length > 0 && (
                    <Circle key={k} cx={82} cy={82} r={65} strokeWidth={19} fill="none" stroke={palette[k]}
                      strokeDasharray={[length, circumference - length]} strokeDashoffset={-offset * circumference}
                      transform="rotate(-90 82 82)" />
                  );
                })}
              </Svg>
              <View style={[StyleSheet.absoluteFill, base.middle]}>
                <Text adjustsFontSizeToFit numberOfLines={1} style={s.percent}>{percentage(ratios.income)}</Text>
                <Text adjustsFontSizeToFit numberOfLines={1} style={s.small}>{t('Total income')}</Text>
              </View>
            </View>
          </>
        ) : (
          <Text style={s.small}>{totals.income <= 0 ? t('Percentages require positive income.')
            : t('Negative amounts are shown in the breakdown only.')}</Text>
        )}
        {(['income', ...slices] as const).map(k => (
          <View key={k} style={s.detail}>
            <View style={base.legendItem}>
              <View style={[base.dot, { backgroundColor: palette[k] }]} />
              <Text style={s.label}>{t(k === 'income' ? 'Total income' : labels[k])}</Text>
            </View>
            <Text style={[s.label, base.right]}>{formatAmount(amounts[k])}</Text>
            <Text style={[s.badge, { backgroundColor: palette[k],
              color: k === 'expense' ? colors.onPrimary : colors.surface }]}>{percentage(ratios[k])}</Text>
          </View>
        ))}
      </View>
      <View style={[s.card, s.remaining]}>
        <Text accessibilityRole="header" style={s.heading}>{t('Remaining Income')}</Text>
        <View style={base.legend}>
          <Text style={s.percent}>{formatAmount(remaining)}</Text>
          <Text style={s.badge}>{percentage(ratios.remaining)}</Text>
        </View>
        <View style={base.legendItem}>
          <Feather name={remaining < 0 ? 'alert-triangle' : 'info'} size={16}
            color={remaining < 0 ? palette.expense : colors.ink} />
          <Text style={s.label}>{status}</Text>
        </View>
      </View>
    </>
  );
}

const base = StyleSheet.create({
  tabsRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  tab: { flexGrow: 1, flexBasis: '25%', minHeight: 44, justifyContent: 'center', padding: 2 },
  half: { flexBasis: '50%' },
  navigation: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  arrow: { width: 44, height: 44, justifyContent: 'center', alignItems: 'center' },
  disabled: { opacity: 0.3 },
  center: { textAlign: 'center', flex: 1 },
  row: { flexDirection: 'row', gap: 7 },
  stack: { flexDirection: 'column' },
  summary: { flexGrow: 1, flexBasis: '30%', padding: 10, gap: 6 },
  horizontal: { flexBasis: 'auto', flexDirection: 'row', alignItems: 'center' },
  grow: { flex: 1, minWidth: 0 },
  icon: { width: 24, height: 24, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, alignItems: 'center' },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  dot: { width: 10, height: 10, borderRadius: 3 },
  emptyPlot: { marginTop: 0 },
  plot: { flexDirection: 'row', marginTop: 10 },
  axis: { minWidth: 50, marginRight: 6, alignItems: 'flex-end' },
  scroller: { flexGrow: 1 },
  group: { alignItems: 'center' },
  bars: { flexDirection: 'row' },
  barTarget: { width: 22, alignItems: 'center' },
  bar: { width: 17, borderRadius: 5 },
  dateButton: { minHeight: 44, justifyContent: 'center', alignItems: 'center', alignSelf: 'stretch' },
  strip: { height: 9, borderRadius: 5, overflow: 'hidden', flexDirection: 'row' },
  ring: { alignSelf: 'center', width: 164, height: 164 },
  middle: { justifyContent: 'center', alignItems: 'center', paddingHorizontal: 31 },
  right: { marginLeft: 'auto', textAlign: 'right' },
});

const useStyles = createThemedStyles(colors => StyleSheet.create({
  active: { color: colors.onPrimary, backgroundColor: colors.chart.expense },
  badge: { backgroundColor: colors.chart.remaining, color: colors.surface, borderRadius: 7, paddingVertical: 4,
    paddingHorizontal: 6, fontSize: 13, fontWeight: '600', minWidth: 68, textAlign: 'center' },
  remaining: { borderLeftWidth: 4, borderLeftColor: colors.chart.remaining },
  tabs: { ...base.tabsRow, borderRadius: 14, backgroundColor: colors.cardDivider, padding: 2 },
  tabText: { fontWeight: '600', fontSize: 12, color: colors.ink, textAlign: 'center', paddingVertical: 9, borderRadius: 11, overflow: 'hidden' },
  card: { borderRadius: 16, borderWidth: 1, borderColor: colors.cardDivider, backgroundColor: colors.surface, padding: 14, gap: 12 },
  heading: { fontWeight: '600', fontSize: 16, color: colors.ink },
  value: { fontWeight: '600', fontSize: 16, color: colors.ink, fontVariant: ['tabular-nums'] },
  percent: { fontWeight: '700', fontSize: 22, color: colors.ink, flexShrink: 1 },
  label: { fontWeight: '600', fontSize: 13, color: colors.ink, flexShrink: 1, fontVariant: ['tabular-nums'] },
  small: { fontSize: 12, color: colors.ink, opacity: 0.78, flexShrink: 1 },
  tooltip: { ...base.tabsRow, justifyContent: 'space-between', padding: 10, gap: 5, backgroundColor: colors.cardDivider, borderLeftWidth: 4, borderRadius: 8 },
  detail: { ...base.tabsRow, gap: 8, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.cardDivider, paddingTop: 10 },
  tick: { position: 'absolute', width: '100%', textAlign: 'right', fontSize: 11, lineHeight: 15, color: colors.ink, opacity: 0.75 },
  line: { position: 'absolute', width: '100%', height: 1, backgroundColor: colors.cardDivider },
  baseline: { backgroundColor: colors.ink, opacity: 0.3 },
}));
