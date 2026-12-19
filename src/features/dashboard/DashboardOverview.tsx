import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { pageFrame, spacing } from '../theme/spacing';
import { Feather } from '@react-native-vector-icons/feather';
import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';

import type { summarizeBudget } from '../budget/budget';
import { useLanguage } from '../i18n/LanguageProvider';
import { createThemedStyles, useAppTheme } from '../theme/AppThemeProvider';
import { dashboardType, typography } from '../theme/typography';
import { useTabSwipe } from './useTabSwipe';
import type { summarize } from './ledger';

type BudgetSummary = ReturnType<typeof summarizeBudget>;

export function DashboardOverview({ totals, budget, onOpenProtected, children }: {
  totals: ReturnType<typeof summarize>;
  budget: BudgetSummary;
  onOpenProtected: () => void;
  children: ReactNode;
}) {
  const { t } = useLanguage();
  const { width, fontScale } = useWindowDimensions();
  const { left, right } = useSafeAreaInsets();
  const styles = useStyles();
  const availableWidth = Math.min(pageFrame.maxWidth, width - left - right);
  const twoColumns = fontScale >= 1.5 || availableWidth < 344 * Math.max(1, fontScale);
  const [dailyPocket, weeklyPocket, monthlyPocket] = budget.pocket;
  const [period, setPeriod] = useState<'Today' | 'This month'>('Today');
  const today = period === 'Today';
  const swipe = useTabSwipe(second => setPeriod(second ? 'This month' : 'Today'));
  return (
    <View style={styles.overview}>
      <GestureDetector gesture={swipe} touchAction="pan-y">
        <View style={styles.sectionCard}>
          <View accessibilityRole="tablist" style={styles.tabs}>
            {(['Today', 'This month'] as const).map(item => (
              <Pressable key={item} accessibilityRole="tab" accessibilityLabel={t(item)}
                accessibilityState={{ selected: period === item }} onPress={() => setPeriod(item)}
                style={[styles.tab, period === item && styles.selectedTab]}>
                <Text style={[styles.tabText, period === item && styles.selectedText]}>{t(item)}</Text>
              </Pressable>
            ))}
          </View>
          <OverviewSection
            label={period}
            totals={today ? totals.today : totals.month}
            budget={today ? dailyPocket : budget.monthly}
            pocket={today ? weeklyPocket : monthlyPocket}
            twoColumns={twoColumns}
            onOpenProtected={onOpenProtected}
          />
        </View>
      </GestureDetector>
      <View style={styles.quickMenu}>
        <Text accessibilityRole="header" style={styles.quickHeading}>{t('Quick Menu')}</Text>
        {children}
      </View>
    </View>
  );
}

function OverviewSection({ label, totals, budget, pocket, twoColumns, onOpenProtected }: {
  label: 'Today' | 'This month';
  totals: ReturnType<typeof summarize>['today'];
  budget: BudgetSummary['monthly'];
  pocket: BudgetSummary['pocket'][number];
  twoColumns: boolean;
  onOpenProtected: () => void;
}) {
  const { t, formatAmount, locale } = useLanguage();
  const percentFormatter = useMemo(() => new Intl.NumberFormat(locale, { style: 'percent' }), [locale]);
  const { colors } = useAppTheme();
  const styles = useStyles();
  const metrics = [
    { label: 'Income', icon: 'arrow-down-circle', value: totals.income, iconColor: colors.icons.income, amountColor: colors.icons.income },
    { label: 'Expenses', icon: 'arrow-up-circle', value: totals.expense, iconColor: colors.icons.expense },
    { label: 'Protected', icon: 'lock', value: totals.protected, iconColor: colors.icons.dashboard.shield },
  ] as const;

  return (
    <>
      <View style={styles.grid}>
        {metrics.map((metric) => {
          const metricStyle = [styles.metric, twoColumns && styles.largeMetric];
          const amount = formatAmount(metric.value);
          const content = (
            <>
              <View style={styles.icon}>
                <Feather name={metric.icon} size={20} color={metric.iconColor} accessible={false} />
              </View>
              <Text style={[styles.amount, 'amountColor' in metric && { color: metric.amountColor }]} adjustsFontSizeToFit numberOfLines={1}>
                {amount}
              </Text>
              <Text style={styles.label}>{t(metric.label)}</Text>
            </>
          );

          if (metric.label === 'Protected') {
            return (
              <Pressable
                key={metric.label}
                accessibilityRole="button"
                accessibilityLabel={`${t(label)}. ${t(metric.label)}: ${amount}`}
                accessibilityHint={t('Protected Money Log')}
                onPress={onOpenProtected}
                style={({ pressed }) => [...metricStyle, pressed && styles.pressed]}
              >
                {content}
              </Pressable>
            );
          }
          return <View key={metric.label} style={metricStyle}>{content}</View>;
        })}
        <View style={[styles.metric, twoColumns && styles.largeMetric]}>
          <View style={styles.icon}>
            <Feather name="credit-card" size={20} color={colors.icons.information} accessible={false} />
          </View>
          <Text style={styles.amount} adjustsFontSizeToFit numberOfLines={1}>
            {percentFormatter.format((budget.percent ?? 100) / 100)}
          </Text>
          <Text style={styles.label}>{t('Available budget')}</Text>
        </View>
      </View>
      {pocket.percent !== null && (
        <Text style={styles.caption}>
          {t(label === 'Today' ? 'Weekly Pocket Money' : 'Monthly Pocket Money')} · {t('{percent} left', {
            percent: percentFormatter.format(pocket.percent / 100),
          })}
        </Text>
      )}
    </>
  );
}

const useStyles = createThemedStyles((colors) => StyleSheet.create({
  overview: { gap: 16 },
  quickMenu: { gap: 8 },
  quickHeading: { ...dashboardType.heading, color: colors.ink, textAlign: 'left' },
  sectionCard: {
    marginHorizontal: -spacing.page, paddingBottom: 12, gap: 8, backgroundColor: colors.surface,
    borderBottomWidth: 1, borderColor: colors.cardDivider,
  },
  tabs: {
    flexDirection: 'row', paddingHorizontal: spacing.page, gap: 22, borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.cardDivider,
  },
  tab: { flexShrink: 1, minHeight: 44, justifyContent: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent' },
  selectedTab: { borderBottomColor: colors.primary },
  tabText: { ...dashboardType.heading, fontWeight: '400', color: colors.muted },
  selectedText: { color: colors.primary, fontWeight: '600' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 12 },
  metric: { width: '25%', minHeight: 108, paddingHorizontal: 3, gap: 4, alignItems: 'center' },
  largeMetric: { width: '50%' },
  pressed: { opacity: 0.7 },
  icon: {
    width: 38, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center', marginBottom: 3,
  },
  label: { color: colors.muted, ...typography.compact, textAlign: 'center' },
  amount: { ...dashboardType.amount, color: colors.primary, maxWidth: '100%', textAlign: 'center' },
  caption: { ...typography.compact, color: colors.muted, textAlign: 'center' },
}));
