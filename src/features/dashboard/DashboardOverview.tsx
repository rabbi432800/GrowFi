import { Feather } from '@react-native-vector-icons/feather';
import { useMemo } from 'react';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import type { summarizeBudget } from '../budget/budget';
import { useLanguage } from '../i18n/LanguageProvider';
import { createThemedStyles, useAppTheme } from '../theme/AppThemeProvider';
import { typography } from '../theme/typography';
import type { summarize } from './ledger';

type BudgetSummary = ReturnType<typeof summarizeBudget>;

export function DashboardOverview({ totals, budget, onOpenProtected, children }: {
  totals: ReturnType<typeof summarize>;
  budget: BudgetSummary;
  onOpenProtected: () => void;
  children: ReactNode;
}) {
  const { fontScale } = useWindowDimensions();
  const styles = useStyles();
  const oneColumn = fontScale >= 1.5;
  const [dailyPocket, weeklyPocket, monthlyPocket] = budget.pocket;
  return (
    <View style={styles.overview}>
      <OverviewSection
        label="Today"
        totals={totals.today}
        budget={dailyPocket}
        pocket={weeklyPocket}
        oneColumn={oneColumn}
        onOpenProtected={onOpenProtected}
      />
      {children}
      <OverviewSection
        label="This month"
        totals={totals.month}
        budget={budget.monthly}
        pocket={monthlyPocket}
        oneColumn={oneColumn}
        onOpenProtected={onOpenProtected}
      />
    </View>
  );
}

function OverviewSection({ label, totals, budget, pocket, oneColumn, onOpenProtected }: {
  label: 'Today' | 'This month';
  totals: ReturnType<typeof summarize>['today'];
  budget: BudgetSummary['monthly'];
  pocket: BudgetSummary['pocket'][number];
  oneColumn: boolean;
  onOpenProtected: () => void;
}) {
  const { t, formatAmount } = useLanguage();
  const { colors } = useAppTheme();
  const styles = useStyles();
  const metrics = [
    { label: 'Total income', icon: 'arrow-down-circle', value: totals.income, iconColor: colors.icons.income, amountColor: colors.icons.income },
    { label: 'Total expenses', icon: 'arrow-up-circle', value: totals.expense, iconColor: colors.icons.expense },
    { label: 'Total protected', icon: 'lock', value: totals.protected, iconColor: colors.icons.dashboard.shield },
  ] as const;

  return (
    <View style={styles.sectionCard}>
      <Text accessibilityRole="header" style={styles.heading}>{t(label)}</Text>
      <View style={styles.headingDivider} />
      <View style={styles.grid}>
        {metrics.map((metric) => {
          const metricStyle = [styles.metric, oneColumn && styles.fullWidth];
          const amount = formatAmount(metric.value);
          const content = (
            <>
              <View style={[styles.icon, { backgroundColor: `${metric.iconColor}18` }]}>
                <Feather name={metric.icon} size={20} color={metric.iconColor} accessible={false} />
              </View>
              <Text style={[styles.amount, 'amountColor' in metric && { color: metric.amountColor }]} adjustsFontSizeToFit numberOfLines={1}>
                {amount}
              </Text>
              <Text style={styles.label}>{t(metric.label)}</Text>
            </>
          );

          if (metric.label === 'Total protected') {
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
        <AvailableBudget label={label} percent={budget.percent} pocket={pocket} oneColumn={oneColumn} />
      </View>
    </View>
  );
}

function AvailableBudget({ label, percent, pocket, oneColumn }: {
  label: 'Today' | 'This month';
  percent: number | null;
  pocket: BudgetSummary['pocket'][number];
  oneColumn: boolean;
}) {
  const styles = useStyles();
  const { colors } = useAppTheme();
  const { t, locale } = useLanguage();
  const percentFormatter = useMemo(() => new Intl.NumberFormat(locale, { style: 'percent' }), [locale]);

  return (
    <View style={[styles.metric, oneColumn && styles.fullWidth]}>
      <View style={[styles.icon, { backgroundColor: `${colors.icons.information}18` }]}>
        <Feather name="credit-card" size={20} color={colors.icons.information} accessible={false} />
      </View>
      <Text style={styles.amount} adjustsFontSizeToFit numberOfLines={1}>
        {percentFormatter.format((percent ?? 100) / 100)}
      </Text>
      <Text style={styles.label}>{t('Available budget')}</Text>
      {pocket.percent !== null && (
        <Text style={styles.caption}>
          {t(label === 'Today' ? 'Weekly Pocket Money' : 'Monthly Pocket Money')} · {t('{percent} left', {
            percent: percentFormatter.format(pocket.percent / 100),
          })}
        </Text>
      )}
    </View>
  );
}

const useStyles = createThemedStyles((colors) => StyleSheet.create({
  overview: { gap: 16 },
  sectionCard: {
    padding: 12, gap: 6, borderRadius: 14, borderWidth: 1,
    borderColor: colors.cardDivider, backgroundColor: colors.surface,
  },
  heading: { ...typography.sectionTitle, color: colors.ink, textAlign: 'center' },
  headingDivider: { height: StyleSheet.hairlineWidth, marginHorizontal: 6, backgroundColor: colors.cardDivider },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 2 },
  metric: { width: '50%', minWidth: 0, padding: 8, gap: 5, alignItems: 'center', justifyContent: 'center' },
  fullWidth: { width: '100%' },
  pressed: { opacity: 0.7 },
  icon: {
    width: 38, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center', marginBottom: 3,
  },
  label: { color: colors.muted, fontSize: 13, fontWeight: '400', textAlign: 'center' },
  amount: { ...typography.amount, fontSize: 21, color: colors.primary, maxWidth: '100%', textAlign: 'center' },
  caption: { fontSize: 12, lineHeight: 17, color: colors.muted, textAlign: 'center' },
}));
