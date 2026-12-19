import { Feather } from '@react-native-vector-icons/feather';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { useLanguage } from '../i18n/LanguageProvider';
import { createThemedStyles, useAppTheme } from '../theme/AppThemeProvider';
import { dashboardType, typography } from '../theme/typography';
import { spendingPeriods, summarizeSpending } from './ledger';
import type { Ledger, SpendingPeriod } from './ledger';

const radius = 66;
const circumference = 2 * Math.PI * radius;

export function SpendingBreakdown({ entries, now }: { entries: Ledger['entries']; now: Date }) {
  const [period, setPeriod] = useState<SpendingPeriod>('This week');
  const [filterOpen, setFilterOpen] = useState(false);
  const { t, translateLabel, locale, dateLabel, monthLabel, yearLabel, formatAmount } = useLanguage();
  const { colors } = useAppTheme();
  const styles = useStyles();
  const { start, end, total, sections } = useMemo(() => summarizeSpending(entries, now, period), [entries, now, period]);
  const percentLabel = useMemo(() => new Intl.NumberFormat(locale, { style: 'percent' }), [locale]);
  const range = period === 'This week'
    ? `${dateLabel.format(start)} – ${dateLabel.format(new Date(end.getFullYear(), end.getMonth(), end.getDate() - 1))}`
    : period === 'This month' ? monthLabel.format(start)
      : period === 'This year' ? yearLabel.format(start.getFullYear()) : dateLabel.format(start);
  const segmentColors = [colors.primary, colors.chart.savings, colors.chart.other, colors.chart.income];

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.heading}>
          <Feather name="pie-chart" size={18} color={colors.primary} accessible={false} />
          <Text accessibilityRole="header" style={styles.title}>{t('Spending Breakdown')}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${t('Filter')}. ${t(period)}`}
          accessibilityState={{ expanded: filterOpen }}
          onPress={() => setFilterOpen((open) => !open)}
          style={({ pressed }) => [styles.filterButton, pressed && styles.pressed]}
        >
          <View style={styles.filterLabel}>
            <Text style={styles.periodLabel}>{t(period)}</Text>
            <Feather name={filterOpen ? 'chevron-up' : 'chevron-down'} size={14} color={colors.ink} accessible={false} />
          </View>
        </Pressable>
      </View>
      {filterOpen && (
        <View style={styles.filterMenu} onAccessibilityEscape={() => setFilterOpen(false)}>
          {spendingPeriods.map((choice) => (
            <Pressable
              key={choice}
              accessibilityRole="button"
              accessibilityState={{ selected: period === choice }}
              onPress={() => {
                setPeriod(choice);
                setFilterOpen(false);
              }}
              style={({ pressed }) => [styles.filterOption, pressed && styles.pressed]}
            >
              <Text style={styles.periodLabel}>{t(choice)}</Text>
              {period === choice && <Feather name="check" size={15} color={colors.primary} accessible={false} />}
            </Pressable>
          ))}
        </View>
      )}
      <Text style={[styles.detail, styles.centered]}>{t('Understand where your money goes')}</Text>
      <Text style={[styles.detail, styles.centered]}>{range}</Text>
      <View style={styles.chart}>
        <View style={styles.ring}>
          <Svg width="100%" height="100%" viewBox="0 0 160 160" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {sections.length === 0 && <Circle cx={80} cy={80} r={radius} fill="none" stroke={colors.cardDivider} strokeWidth={22} />}
            {sections.map(({ key, amount }, index) => {
              const length = amount / total * circumference;
              const offset = sections.slice(0, index).reduce((sum, section) => sum + section.amount, 0) / total * circumference;
              const gap = sections.length > 1 ? Math.min(3, length / 3) : 0;
              return (
                <Circle
                  key={key}
                  cx={80}
                  cy={80}
                  r={radius}
                  fill="none"
                  stroke={segmentColors[index]}
                  strokeWidth={22}
                  strokeDasharray={gap > 0 ? [length - gap, circumference] : undefined}
                  strokeDashoffset={-offset - gap / 2}
                  transform="rotate(-90 80 80)"
                />
              );
            })}
          </Svg>
          <View style={styles.center}>
            <Text style={styles.totalLabel}>{t('Total spent')}</Text>
            <Text style={styles.total} adjustsFontSizeToFit numberOfLines={1}>{formatAmount(total)}</Text>
          </View>
        </View>
        <View style={styles.legend}>
          {sections.length === 0 && <Text style={[styles.detail, styles.centered]}>{t('No expenses in this period.')}</Text>}
          {sections.map(({ key, label, amount, percent }, index) => (
            <View key={key} style={styles.row}>
              <View style={[styles.dot, { backgroundColor: segmentColors[index] }]} />
              <View style={styles.label}>
                <Text style={[styles.name, styles.centered]}>{translateLabel(label)}</Text>
                <Text style={[styles.detail, styles.centered]}>{formatAmount(amount)}</Text>
              </View>
              <Text style={styles.percent}>{percentLabel.format(percent / 100)}</Text>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

const useStyles = createThemedStyles((colors) => StyleSheet.create({
  card: {
    marginTop: 16, marginHorizontal: -12, gap: 9, paddingVertical: 15, paddingHorizontal: 12, borderRadius: 18,
    backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.cardDivider,
  },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginVertical: -7 },
  heading: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  title: { ...dashboardType.heading, color: colors.ink, flexShrink: 1, textAlign: 'center' },
  detail: { color: colors.muted, ...typography.caption },
  centered: { textAlign: 'center' },
  filterButton: { minHeight: 44, maxWidth: '48%', justifyContent: 'center' },
  filterLabel: {
    flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 26, paddingHorizontal: 8, paddingVertical: 3,
    borderWidth: 1, borderColor: colors.cardDivider, borderRadius: 7,
  },
  filterMenu: { alignSelf: 'flex-end', minWidth: 140, maxWidth: '100%', padding: 3, borderWidth: 1, borderColor: colors.cardDivider, borderRadius: 9 },
  filterOption: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 44, paddingHorizontal: 9 },
  pressed: { opacity: 0.7 },
  periodLabel: { color: colors.ink, ...typography.compact, flexShrink: 1 },
  chart: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 14 },
  ring: { width: 132, height: 132 },
  center: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 22 },
  totalLabel: { color: colors.muted, fontSize: 11, textAlign: 'center', maxWidth: '100%' },
  total: { ...dashboardType.amount, color: colors.primary, maxWidth: '100%', textAlign: 'center' },
  legend: { flexGrow: 1, flexBasis: 130, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  label: { flex: 1, minWidth: 0, gap: 2 },
  name: { ...dashboardType.label, color: colors.ink },
  percent: { ...dashboardType.percentage, color: colors.ink },
}));
