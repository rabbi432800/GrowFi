import { Feather } from '@react-native-vector-icons/feather';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useLanguage } from '../i18n/LanguageProvider';
import { createThemedStyles, useAppTheme } from '../theme/AppThemeProvider';
import { BottomSheet } from '../ui/BottomSheet';
import type { Ledger } from './ledger';
import { SpendingBreakdown } from './SpendingBreakdown';

const destinations = [
  { label: 'Spending Breakdown', icon: 'pie-chart', href: null },
  { label: 'Savings & Investments', icon: 'trending-up', href: '/investment-reports' },
  { label: 'Dream Goals', icon: 'star', href: '/dream-goals' },
  { label: 'Protected Money', icon: 'shield', href: '/protected-money' },
  { label: 'Budget', icon: 'target', href: '/budget' },
  { label: 'Borrow & Lend', icon: 'repeat', href: '/loans' },
  { label: 'Accounts', icon: 'credit-card', href: '/cash-bank' },
  { label: 'Activity', icon: 'list', href: '/activity' },
  { label: 'Savings progress · Bloom', icon: 'sun', href: '/bloom' },
  { label: 'Financial health · Pulse', icon: 'activity', href: '/pulse' },
  { label: 'Daily allowance · SafeSpend', icon: 'calendar', href: '/safe-spend' },
] as const;

export function ReportMenu({ entries, now }: { entries: Ledger['entries']; now: Date }) {
  const [panel, setPanel] = useState<'list' | 'spending' | null>(null);
  const { t } = useLanguage();
  const { colors } = useAppTheme();
  const styles = useStyles();
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: panel !== null }}
        style={styles.trigger} onPress={() => setPanel('list')}>
        <Feather name="grid" size={16} color={colors.primary} accessible={false} />
        <Text style={styles.label}>{t('All reports')}</Text>
      </Pressable>
      <BottomSheet visible={panel !== null} title={t('All reports')} contentKey={panel ?? undefined}
        breadcrumb={panel === 'spending' ? ['Reports', 'All reports', 'Spending Breakdown'] : ['Reports', 'All reports']}
        onClose={() => setPanel(null)}>
        {panel === 'spending' ? (
          <>
            <Pressable accessibilityRole="button" style={styles.row} onPress={() => setPanel('list')}>
              <Feather name="arrow-left" size={18} color={colors.ink} accessible={false} />
              <Text style={styles.label}>{t('All reports')}</Text>
            </Pressable>
            <SpendingBreakdown entries={entries} now={now} />
          </>
        ) : panel === 'list' && (
          <View>
            {destinations.map(({ href, label, icon }) => (
              <Pressable key={label} accessibilityRole="button" style={({ pressed }) => [styles.row, pressed && styles.pressed]}
                onPress={() => {
                  if (!href) return setPanel('spending');
                  setPanel(null);
                  router.push({ pathname: href, params: { from: 'all-reports' } });
                }}>
                <Feather name={icon} size={17} color={colors.primary} accessible={false} />
                <Text style={[styles.label, styles.name]}>{t(label)}</Text>
                <Feather name="chevron-right" size={16} color={colors.ink} accessible={false} />
              </Pressable>
            ))}
          </View>
        )}
      </BottomSheet>
    </>
  );
}

const useStyles = createThemedStyles(colors => StyleSheet.create({
  trigger: { marginLeft: 'auto', minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 6 },
  label: { fontSize: 13, fontWeight: '600', color: colors.ink },
  name: { flex: 1 },
  row: { minHeight: 48, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.cardDivider },
  pressed: { backgroundColor: colors.cardDivider },
}));
